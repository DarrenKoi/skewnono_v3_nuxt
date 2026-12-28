"""GET /api/meas-hist/lot-parameter — one Lot's CD values, without the files.

Everything is observed through the endpoint. Only the two data functions it is
built from are ever replaced, and only for what the mock cannot show: a file past
retention, a file that breaks, a family whose loader is behind, a capped search.
"""

from datetime import date

import pytest

from backend import create_app
from backend._core.contract_check import assert_matches
from backend._runtime.data_provider import get_data_provider
from backend.meas_hist import lot_parameter
from backend.meas_hist.contracts import LotParameterResponse

pytestmark = pytest.mark.skipif(
    get_data_provider("meas_hist") == "office", reason="asks for a Lot that only the mock has")

# The Lot the mock measures over and over (mock._lot_history_rows): five CD-SEM runs of
# one recipe on three tools, an HV-SEM recipe, a Provision recipe, and one run weeks before.
LOT = "RJKT259738"
RECIPE = "ADI/ADI_CD_BIAS_001"
WEEK = "from=2026-05-04&to=2026-05-10"


@pytest.fixture
def get():
    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as client:
        client.set_cookie("LASTUSER", "local-dev")

        def _get(query: str, status: int = 200) -> dict:
            response = client.get(f"/api/meas-hist/lot-parameter?{query}")
            assert response.status_code == status, response.get_data(as_text=True)
            payload = response.get_json()
            if status == 200:
                assert_matches(payload, LotParameterResponse)
            return payload

        yield _get


def _row(msr: str, day: str, time: str = "12:00:00", **changes) -> dict:
    row = {
        "msr": msr, "timestamp": f"{day}T{time}Z", "fab_name": "R3", "tool_type": "cd-sem", "eqp_id": "ECDX172",
        "eqp_model_cd": "CG6300", "full_name": RECIPE, "lot_id": LOT,
    }
    return row | changes


@pytest.fixture
def history(monkeypatch):
    """Replace what ONE family's search answers."""
    real = lot_parameter.search_meas_hist

    def replace(family, rows, *, total=None, capped=False, out=False, anchor="2026-05-10", when=None):
        def search(**kwargs):
            if kwargs["tool_type"] != family:
                return real(**kwargs)
            rows = when(everything)(kwargs) if when else everything
            return {
                "total": len(rows) if total is None else total, "capped": capped,
                "rows": rows[kwargs["offset"]:kwargs["offset"] + kwargs["limit"]],
                "range": {
                    "from": kwargs["date_from"] or "2026-03-11",
                    "to": min(kwargs["date_to"] or anchor, anchor), "anchor": anchor,
                },
                "out_of_retention": out,
            }
        everything = rows
        monkeypatch.setattr(lot_parameter, "search_meas_hist", search)
    return replace


@pytest.fixture
def files(monkeypatch):
    """Replace what reading each file gives: a payload, None, or an error."""
    def replace(**by_msr):
        def read(msr):
            found = by_msr[msr]
            if isinstance(found, Exception):
                raise found
            return found
        monkeypatch.setattr("backend.msr_file.data.get_msr_file", read)
    return replace


def test_a_lot_a_recipe_and_a_parameter_give_one_line_per_measurement(get):
    data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}&parameter=CD_BOTTOM")
    assert data["status"] == "ok"
    assert (data["lot"], data["recipe"], data["parameter"]) == (LOT, RECIPE, "CD_BOTTOM")
    assert (data["tool_type"], data["fab"]) == ("cd-sem", "R3")
    times = [item["measured_at"] for item in data["items"]]
    assert len(times) == 5 and times == sorted(times, reverse=True)
    # An offset, because the search's own Z is KST and readers add nine hours to it.
    assert all(t.endswith("+09:00") and "2026-05-04" <= t[:10] <= "2026-05-10" for t in times)
    assert len({item["eqp_id"] for item in data["items"]}) == 3
    for item in data["items"]:
        assert item["unit"] == "nm" and item["count"] > 1
        assert item["min"] <= item["mean"] <= item["max"] and item["std"] > 0
    assert data["coverage"]["read"] == data["coverage"]["msr"] == 5
    assert data["next_offset"] is None
    assert data["page_url"] == f"/ebeam/cd-sem/skewvoir?q=lot%3A{LOT}"


# ── it asks instead of guessing ──────────────────────────────────────────────

def test_several_recipes_are_listed_and_no_file_is_read(get):
    data = get(f"lot={LOT}&{WEEK}")
    assert data["status"] == "choose_recipe"
    assert {(c["fab_name"], c["tool_type"], c["recipe"], c["measurements"]) for c in data["recipes"]} == {
        ("R3", "cd-sem", RECIPE, 5),
        ("R3", "hv-sem", "CNT/CNT_HOLE_001", 1),
        ("R3", "provision", "P2B/P2B_CT_02_HR/HOLE_CD", 1),
    }
    assert data["items"] == [] and data["recipe"] is None and data["coverage"]["read"] == 0


def test_the_only_recipe_in_scope_is_taken_and_its_parameters_are_listed(get):
    data = get(f"lot={LOT}&{WEEK}&tool_type=provision")
    assert (data["status"], data["recipe"]) == ("choose_parameter", "P2B/P2B_CT_02_HR/HOLE_CD")
    # The unnamed parameter is the setup shots before the measurement, not a choice.
    # Nor is DM001, which the file's legend calls a Roughness.
    assert {c["parameter"] for c in data["parameters"]} == {"DM000", "DM002"}
    assert get(f"lot={LOT}&{WEEK}&tool_type=provision&parameter=DM001")["status"] == "choose_parameter"
    assert all(c["msr_count"] == 1 and c["valid_count"] == 34 for c in data["parameters"])


def test_the_only_parameter_is_taken(get):
    data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}")
    assert (data["status"], data["parameter"], len(data["items"])) == ("ok", "CD_BOTTOM", 5)


@pytest.mark.parametrize("wrong", ["ADI/ADI_CD_BIAS_00", "ADI_CD_BIAS_001"])
def test_a_recipe_name_that_is_only_close_gives_the_real_names_and_no_numbers(get, wrong):
    data = get(f"lot={LOT}&{WEEK}&recipe={wrong}&parameter=CD_BOTTOM")
    assert data["status"] == "choose_recipe" and data["items"] == []
    assert RECIPE in {c["recipe"] for c in data["recipes"]}
    assert any(wrong in w for w in data["warnings"])


def test_a_parameter_no_file_has_gives_the_real_names(get):
    data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}&parameter=CD_TOP")
    assert data["status"] == "choose_parameter"
    assert [c["parameter"] for c in data["parameters"]] == ["CD_BOTTOM"]
    assert data["coverage"]["parameter_missing"] == 5


def test_one_recipe_name_in_two_fabs_is_two_recipes(get, history):
    history("cd-sem", [_row("A", "2026-05-08"), _row("B", "2026-05-07", fab_name="M16A")])
    data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}&parameter=CD_BOTTOM")
    assert data["status"] == "choose_recipe"
    assert {c["fab_name"] for c in data["recipes"]} == {"R3", "M16A"}


def test_a_tool_whose_fab_is_unknown_can_still_be_chosen(get, history):
    # An empty fab cannot be sent back as an argument. The tool can.
    history("cd-sem", [_row("A", "2026-05-08"), _row("B", "2026-05-07", fab_name="", eqp_id="ECDX999")])
    data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}")
    assert {(c["fab_name"], *c["eqp_ids"]) for c in data["recipes"]} == {("R3", "ECDX172"), ("", "ECDX999")}
    assert any("eq" in w for w in data["warnings"])


def test_measurements_without_a_full_name_are_not_one_recipe(get, history):
    history("cd-sem", [
        _row("A", "2026-05-08", full_name="", class_name="ADI", recipe_name="ONE"),
        _row("B", "2026-05-07", full_name="", class_name="ADI", recipe_name="TWO"),
    ])
    data = get(f"lot={LOT}&{WEEK}&tool_type=cd-sem")
    assert data["status"] == "choose_recipe"
    assert {c["recipe"] for c in data["recipes"]} == {"ADI/ONE", "ADI/TWO"}


def test_more_measurements_than_can_be_searched_is_not_answered(get, history):
    history("cd-sem", [_row(str(n), "2026-05-08") for n in range(500)], total=10_001, capped=True)
    data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}")
    assert data["status"] == "too_many" and data["recipes"] == [] and data["items"] == []
    assert any("10,000" in w for w in data["warnings"])


# ── "nothing" says which nothing ─────────────────────────────────────────────

@pytest.mark.parametrize("query, status", [
    (f"lot=RJKT999999&{WEEK}", "no_measurement"),
    (f"lot={LOT}&from=2026-01-01&to=2026-01-07", "retention_expired"),
    (f"lot={LOT}&from=2026-08-01&to=2026-08-07", "not_yet_available"),
    (f"lot={LOT}&from=9999-12-25&to=9999-12-31", "not_yet_available"),
])
def test_the_reason_there_is_nothing(get, query, status):
    data = get(query)
    assert data["status"] == status and data["items"] == [] and data["recipes"] == []
    assert data["warnings"]


def test_a_product_code_is_not_a_lot_and_the_answer_says_so(get):
    data = get(f"lot=RJKT&{WEEK}")
    assert data["status"] == "no_measurement" and any("lot_cd" in w for w in data["warnings"])


def test_an_ordinary_empty_answer_does_not_blame_the_lot_number(get):
    assert not any("lot_cd" in w for w in get(f"lot=RJKT999999&{WEEK}")["warnings"])


def test_the_first_day_of_retention_is_searched_although_it_began_in_the_afternoon(get, history):
    # The office keeps 60 days back from the newest measurement's time of day. The
    # search calls that whole first day expired when it is the last day asked for.
    def expired_unless_the_next_day_is_asked_for(rows):
        return lambda kwargs: [] if kwargs["date_to"] <= "2026-03-11" else rows
    history("cd-sem", [_row("A", "2026-03-11", "18:00:00")], when=expired_unless_the_next_day_is_asked_for)
    data = get(f"lot={LOT}&from=2026-03-05&to=2026-03-11&tool_type=cd-sem&recipe={RECIPE}")
    assert data["coverage"]["history"] == 1
    assert data["ranges"][0]["searched_to"] == "2026-03-11"
    assert any("2026-03-11" in w for w in data["warnings"])


def test_a_period_that_starts_before_retention_says_where_it_was_cut(get):
    data = get("lot=RJKT999999&from=2026-03-08&to=2026-03-14&tool_type=cd-sem")
    assert data["ranges"][0]["searched_from"] == "2026-03-11"
    assert any("2026-03-11" in w for w in data["warnings"])


def test_a_family_whose_data_stops_earlier_is_named(get, history):
    history("veritysem", [], out=True, anchor="2026-05-01")
    data = get(f"lot=RJKT999999&{WEEK}")
    state = {r["tool_type"]: (r["state"], r["data_until"]) for r in data["ranges"]}
    assert state["veritysem"] == ("not_yet_available", "2026-05-01")
    assert state["cd-sem"][0] == "searched"
    assert data["status"] == "no_measurement"
    assert any("veritysem" in w and "2026-05-01" in w for w in data["warnings"])


def test_fractions_of_a_second_are_kept_and_ordered(get, history, files):
    history("cd-sem", [
        _row("EARLY", "2026-05-08", "12:00:00"), _row("LATE", "2026-05-08", "12:00:00.900"),
    ])
    files(EARLY=_file(30.0, 31.0), LATE=_file(30.0, 31.0))
    items = get(f"lot={LOT}&{WEEK}&tool_type=cd-sem&recipe={RECIPE}&parameter=CD_BOTTOM")["items"]
    assert [i["measured_at"][11:] for i in items] == ["12:00:00.900+09:00", "12:00:00+09:00"]


def test_midnight_of_the_next_day_is_not_in_the_period(get, history):
    history("cd-sem", [_row("A", "2026-05-09", "00:00:00"), _row("B", "2026-05-08")])
    data = get(f"lot={LOT}&from=2026-05-04&to=2026-05-08&tool_type=cd-sem&recipe={RECIPE}")
    assert data["coverage"]["history"] == 1


# ── files that are not there ─────────────────────────────────────────────────

class _Gone(Exception):
    code = "NoSuchKey"


def _file(*points, parameter="CD_BOTTOM"):
    values = [p for p in points if p is not None]
    return {
        "parameters": [{
            "parameter": parameter, "count": len(values), "unit": "nm", "mean": sum(values) / len(values),
            "std": 0.0, "min": min(values), "max": max(values),
        }] if values else [],
        "rows": [
            {"parameter": parameter, "sequence": n, "chip_number": f"{n},0", "cd_value": p}
            for n, p in enumerate(points, start=1)
        ],
    }


def test_each_way_a_measurement_gives_no_number_is_counted_apart(get, history, files):
    history("cd-sem", [_row(name, "2026-05-08") for name in "ABCDEFG"] + [_row("", "2026-05-08")])
    files(
        A=_file(30.0, 32.0), B=None, C=_Gone(), D=ValueError("bad pickle"),
        E=_file(10.0, parameter="OTHER"), F=_file(None, None), G=_file(31.0, None),
    )
    data = get(f"lot={LOT}&{WEEK}&tool_type=cd-sem&recipe={RECIPE}&parameter=CD_BOTTOM")
    assert data["status"] == "partial"
    assert data["coverage"] == {
        "history": 8, "msr": 7, "read": 4, "file_missing": 2, "unreadable": 1,
        "parameter_missing": 1, "no_valid_value": 1,
    }
    by_msr = {item["msr"]: item for item in data["items"]}
    assert set(by_msr) == {"A", "G"}
    # One point has no spread. 0.0 would read as "perfectly stable".
    assert by_msr["G"]["std"] is None and by_msr["G"]["count"] == 1
    assert data["warnings"]


def test_a_real_history_with_a_mock_file_store_is_refused(get, monkeypatch):
    # Every value would be "missing", or invented for a name the mock happens to know.
    monkeypatch.setattr(lot_parameter, "get_data_provider", lambda f: "office" if f == "meas_hist" else "mock")
    assert "msr_file" in str(get(f"lot={LOT}&{WEEK}&recipe={RECIPE}", status=503)["error"])


@pytest.mark.parametrize("query", [
    f"{WEEK}&tool_type=cd-sem&recipe={RECIPE}&parameter=CD_BOTTOM",
    "view=rows&msr=A&parameter=CD_BOTTOM&tool_type=cd-sem",
])
def test_storage_that_is_down_is_an_error_from_the_first_file(get, history, files, query):
    history("cd-sem", [_row("A", "2026-05-08")])
    files(A=RuntimeError("minio unreachable"))
    get(f"lot={LOT}&{query}", status=503)


def test_files_with_only_unnamed_points_are_reported(get, history, files):
    history("cd-sem", [_row("A", "2026-05-08")])
    files(A=_file(30.0, 31.0, parameter=""))
    data = get(f"lot={LOT}&{WEEK}&tool_type=cd-sem&recipe={RECIPE}")
    assert (data["status"], data["items"], data["coverage"]["parameter_missing"]) == ("partial", [], 1)
    assert data["warnings"]


def test_a_wrong_parameter_is_noticed_on_a_later_page_too(get):
    data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}&parameter=oops&limit=1&offset=1")
    assert data["status"] == "partial" and data["next_offset"] == 2
    assert [c["parameter"] for c in data["parameters"]] == ["CD_BOTTOM"]
    assert any("oops" in w for w in data["warnings"])


def test_pages_follow_next_offset_to_every_measurement_once(get):
    seen, offset = [], 0
    while offset is not None:
        data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}&parameter=CD_BOTTOM&limit=2&offset={offset}")
        seen += [item["msr"] for item in data["items"]]
        offset = data["next_offset"]
    assert len(seen) == len(set(seen)) == 5


def test_one_parameter_so_far_is_not_the_only_one_while_files_are_unread(get):
    data = get(f"lot={LOT}&{WEEK}&recipe={RECIPE}&limit=2")
    assert data["status"] == "choose_parameter" and data["next_offset"] == 2


# ── the points of one measurement ────────────────────────────────────────────

def test_rows_gives_the_points_of_one_measurement(get):
    msr = "20260505_ADI_CD_BIAS_001_RJKT259738_ECDX172"
    data = get(f"lot={LOT}&view=rows&msr={msr}&parameter=CD_BOTTOM")  # the MSR needs no period
    assert data["status"] == "ok" and data["recipe"] == RECIPE
    assert [i["msr"] for i in data["items"]] == [msr]
    values = [p["cd_value"] for p in data["rows"] if p["cd_value"] is not None]
    assert len(values) == data["items"][0]["count"] == 35
    first = get(f"lot={LOT}&view=rows&msr={msr}&parameter=CD_BOTTOM&limit=10")
    assert first["rows"] == data["rows"][:10] and first["next_offset"] == 10


def test_rows_of_another_lots_measurement_are_not_given(get):
    data = get("lot=6LD257421&view=rows&parameter=CD_BOTTOM&msr=20260505_ADI_CD_BIAS_001_RJKT259738_ECDX172")
    assert data["status"] == "no_measurement" and data["rows"] == []


# ── what is refused ──────────────────────────────────────────────────────────

@pytest.mark.parametrize("query, names", [
    ("", "lot"),
    (f"lot_id={LOT}", "lot"),
    (f"lot={LOT}&lot=RJKT259739", "lot"),
    (f"lot={LOT}&eqp_id=ECDX172", "eq"),
    (f"lot={LOT}&from=2026-5-1x", "YYYY-MM-DD"),
    (f"lot={LOT}&from=2026-05-09&to=2026-05-01", "from"),
    (f"lot={LOT}&from=2026-05-01&to=2026-05-08", "7"),
    (f"lot={LOT}&{WEEK}&limit=201", "200"),
    (f"lot={LOT}&{WEEK}&limit=ten", "limit"),
    (f"lot={LOT}&{WEEK}&limit={'9' * 4301}", "limit"),
    (f"lot={LOT}&{WEEK}&offset={'9' * 4301}", "offset"),
    (f"lot={LOT}&{WEEK}&offset=-1", "offset"),
    (f"lot={LOT}&{WEEK}&view=raw", "summary"),
    (f"lot={LOT}&{WEEK}&view=rows", "msr"),
    (f"lot={LOT}&{WEEK}&msr=X", "rows"),
    (f"lot={LOT}&{WEEK}&tool_type=zz-sem", "tool_type"),
    (f"lot={LOT}&{WEEK}&fab=R3,M16A", "fab"),
])
def test_a_request_that_could_be_misread_is_refused_with_the_reason(get, query, names):
    assert names in str(get(query, status=400)["error"])


def test_the_last_day_a_date_can_have_is_not_an_error(get):
    msr = "20260505_ADI_CD_BIAS_001_RJKT259738_ECDX172"
    assert get(f"lot={LOT}&view=rows&msr={msr}&parameter=CD_BOTTOM&to=9999-12-31")["status"] == "ok"


def test_the_default_period_is_the_last_seven_days_including_today(get, monkeypatch):
    monkeypatch.setattr(lot_parameter, "today", lambda: date(2026, 5, 10))
    assert get(f"lot={LOT}")["requested"] == {"from": "2026-05-04", "to": "2026-05-10"}
    assert get(f"lot={LOT}&to=2026-05-08")["requested"] == {"from": "2026-05-02", "to": "2026-05-08"}
    assert get(f"lot={LOT}&from=2026-05-08")["requested"] == {"from": "2026-05-08", "to": "2026-05-10"}
