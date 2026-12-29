"""VeritySEM / Provision 측정 이력 (office 확인 2026-12-07).

Pins the routing rule both providers share: a named AMAT family reads only its
own alias, ``tool_type=None`` stays the Hitachi pair, and an msr lookup spans
all four and recovers the family from the hit's ``_index``.
"""

from datetime import datetime, timezone

import pytest

from backend.ebeam import _office_meas_hist
from backend.meas_hist.providers import mock, office_example
from backend.msr_file.providers import office_example as msr_file_office


class _RecordingSearch:
    """What ``search(indices)`` returns: answers every query with ``hits``."""

    def __init__(self, hits):
        self._hits = hits

    def search_raw(self, _body):
        return {"hits": {"total": {"value": len(self._hits)}, "hits": self._hits}}


def _patch_search(monkeypatch, module, hits=()):
    calls: list[str] = []

    def fake(indices):
        calls.append(indices)
        return _RecordingSearch(list(hits))

    monkeypatch.setattr(module, "_os_search", fake)
    return calls


def _hit(index, msr):
    return {"_index": index, "_id": msr, "_source": {"msr": msr, "eqp_model_cd": "VERITYSEM_5"}}


def test_msr_indices_cover_all_four_families_and_hitachi_pair_is_unchanged():
    assert _office_meas_hist.ALL_INDICES == "meas_hist_cdsem,meas_hist_hvsem"
    assert set(_office_meas_hist.MSR_INDICES.split(",")) == {
        "meas_hist_cdsem", "meas_hist_hvsem", "meas_hist_veritysem", "meas_hist_provision",
    }


@pytest.mark.parametrize(
    ("tool_type", "index"),
    [
        ("veritysem", "meas_hist_veritysem"),
        ("provision", "meas_hist_provision"),
        ("cd-sem", "meas_hist_cdsem"),
        (None, "meas_hist_cdsem,meas_hist_hvsem"),
    ],
)
def test_office_search_reads_the_family_alias(monkeypatch, tool_type, index):
    calls = _patch_search(monkeypatch, office_example)
    monkeypatch.setattr(office_example, "get_anchor_time", lambda: mock.NOW)
    monkeypatch.setitem(office_example._AMAT_ANCHOR, "veritysem", lambda: mock.NOW)
    monkeypatch.setitem(office_example._AMAT_ANCHOR, "provision", lambda: mock.NOW)
    office_example.search_meas_hist(tool_type=tool_type)
    assert calls == [index]


def test_office_amat_window_follows_its_own_latest_data(monkeypatch):
    """A Hitachi anchor older than the AMAT data must not cut the AMAT rows
    off: the AMAT ceiling is that family's own latest timestamp, while the
    Hitachi pair keeps the shared anchor its other readers use."""
    hitachi = datetime(2026, 12, 6, 23, 0, tzinfo=timezone.utc)
    provision = datetime(2026, 12, 7, 9, 0, tzinfo=timezone.utc)
    monkeypatch.setattr(office_example, "get_anchor_time", lambda: hitachi)
    monkeypatch.setitem(office_example._AMAT_ANCHOR, "provision", lambda: provision)
    calls = _patch_search(monkeypatch, office_example)

    page = office_example.search_meas_hist(
        tool_type="provision", date_from="2026-12-07", date_to="2026-12-07"
    )
    assert page["out_of_retention"] is False and calls == ["meas_hist_provision"]
    assert page["range"]["anchor"] == "2026-12-07"
    assert office_example._retention_window(None)[1] == hitachi


@pytest.mark.parametrize(
    ("index", "family"),
    [
        ("meas_hist_veritysem", "veritysem"),
        ("meas_hist_provision-000002", "provision"),
        ("meas_hist_hvsem", "hv-sem"),
        ("meas_hist_cdsem", "cd-sem"),
    ],
)
def test_office_msr_lookup_spans_every_alias_and_tags_the_family(monkeypatch, index, family):
    calls = _patch_search(monkeypatch, office_example, [_hit(index, "M1")])
    monkeypatch.setattr(office_example, "_try_bridge", lambda: {})
    row = office_example.find_meas_hist_by_msr("M1")
    assert calls == [_office_meas_hist.MSR_INDICES]
    assert row is not None and row["tool_type"] == family


def test_msr_file_parent_lookup_spans_every_alias(monkeypatch):
    """The AMAT parent's minio_pkl reaches the pickle fetch untouched."""
    pkl = "amat_sem/provision/dict_pkl/2026/12/07/M1.pkl"
    hit = _hit("meas_hist_provision", "M1")
    hit["_source"]["minio_pkl"] = pkl
    calls = _patch_search(monkeypatch, msr_file_office, [hit])
    fetched: list[str] = []
    monkeypatch.setattr(msr_file_office, "_fetch_payload", lambda key: fetched.append(key))
    msr_file_office.get_msr_file("M1")
    assert calls == [_office_meas_hist.MSR_INDICES]
    assert fetched == [pkl]


@pytest.mark.parametrize("family", ["veritysem", "provision"])
def test_mock_family_search_facets_and_exact_msr(family):
    page = mock.search_meas_hist(tool_type=family, limit=1000)
    assert page["total"] > 0
    assert {row["tool_type"] for row in page["rows"]} == {family}
    assert {row["vendor_nm"] for row in page["rows"]} == {"AMAT"}

    facets = mock.get_meas_hist_facets(family)
    prefix = "VERITYSEM" if family == "veritysem" else "PROVISION"
    assert facets["model"] and all(f["value"].startswith(prefix) for f in facets["model"])

    row = page["rows"][0]
    # The loader's conventions: recipe_id kept whole, class = before the last "/".
    assert row["recipe_name"] == row["full_name"] and "/" in row["recipe_name"]
    assert row["class_name"] == row["recipe_name"].rsplit("/", 1)[0]
    assert row["msr_check"] == "Yes" and row["meastime"] > 0
    # A whole msr finds exactly that one measurement, by either search path.
    assert mock.search_meas_hist(tool_type=family, q=[row["msr"]])["total"] == 1
    assert mock.search_meas_hist(tool_type=family, msr=[row["msr"]])["total"] == 1
    assert mock.find_meas_hist_by_msr(row["msr"])["tool_type"] == family


def test_mock_family_date_filter_and_equipment_filter():
    rows = mock.search_meas_hist(tool_type="veritysem", limit=1000)["rows"]
    day = rows[0]["timestamp"][:10]
    eq = rows[0]["eqp_id"]
    by_day = mock.search_meas_hist(tool_type="veritysem", date_from=day, date_to=day, limit=1000)
    assert by_day["total"] >= 1 and all(r["timestamp"][:10] == day for r in by_day["rows"])
    by_eq = mock.search_meas_hist(tool_type="veritysem", eq=[eq], limit=1000)
    assert by_eq["total"] >= 1 and {r["eqp_id"] for r in by_eq["rows"]} == {eq}


def test_mock_no_tool_type_stays_the_hitachi_pair():
    """The CD/HV landings, recipe-search 측정 이력, tttm and lateral_recipe
    all ask with None — AMAT rows they cannot open must not appear there."""
    families = {r["tool_type"] for r in mock.search_meas_hist(limit=10000)["rows"]}
    assert families == {"cd-sem", "hv-sem"}
    assert {r["tool_type"] for r in mock.get_meas_hist()["rows"]} <= {"cd-sem", "hv-sem"}
    models = {f["value"] for f in mock.get_meas_hist_facets()["model"]}
    assert not any(m.startswith(("VERITY", "PROVISION")) for m in models)


def test_office_several_families_search_together(monkeypatch):
    """The unified 스큐보아 search: only the named aliases, the newest of their
    clocks (Provision data newer than Hitachi's must stay in), and a per-hit family."""
    hitachi = datetime(2026, 12, 6, 23, 0, tzinfo=timezone.utc)
    provision = datetime(2026, 12, 7, 9, 0, tzinfo=timezone.utc)
    monkeypatch.setattr(office_example, "get_anchor_time", lambda: hitachi)
    monkeypatch.setitem(office_example._AMAT_ANCHOR, "provision", lambda: provision)
    monkeypatch.setattr(office_example, "_try_bridge", lambda: {})
    calls = _patch_search(
        monkeypatch, office_example,
        [_hit("meas_hist_provision", "P1"), _hit("meas_hist_cdsem", "C1")],
    )
    page = office_example.search_meas_hist(tool_type=("cd-sem", "provision"))
    assert calls == ["meas_hist_cdsem,meas_hist_provision"]
    assert page["range"]["anchor"] == "2026-12-07"
    assert [row["tool_type"] for row in page["rows"]] == ["provision", "cd-sem"]


def test_office_stalled_family_keeps_its_own_window(monkeypatch):
    """VeritySEM stopped in October while the rest run on. Its last 60 days must
    survive a joint search, and the start the screen shows must reach them."""
    monkeypatch.setattr(
        office_example, "get_anchor_time",
        lambda: datetime(2026, 12, 30, 12, 0, 0, 123000, tzinfo=timezone.utc),
    )
    monkeypatch.setitem(
        office_example._AMAT_ANCHOR, "veritysem", lambda: datetime(2026, 10, 1, tzinfo=timezone.utc)
    )
    monkeypatch.setattr(office_example, "_aggregate", lambda *_a: {})
    _patch_search(monkeypatch, office_example)
    facets = office_example.get_meas_hist_facets(("cd-sem", "veritysem"))
    assert (facets["floor"], facets["anchor"]) == ("2026-08-02", "2026-12-30")
    # The screen sends that range with a single family picked: still its own data.
    alone = office_example.search_meas_hist(
        tool_type="veritysem", date_from=facets["floor"], date_to=facets["anchor"]
    )
    assert alone["out_of_retention"] is False and alone["range"]["to"] == "2026-10-01"
    # A fractional newest timestamp is rounded up, not cut off.
    assert office_example._retention_window(("cd-sem", "veritysem"))[1].second == 1


def test_mock_several_families_search_together():
    pair = ("cd-sem", "provision")
    page = mock.search_meas_hist(tool_type=pair, limit=500)
    each = [mock.search_meas_hist(tool_type=family)["total"] for family in pair]
    assert page["total"] == sum(each) and min(each) > 0
    facets = mock.get_meas_hist_facets(pair)
    assert facets["tool_type"] is None
    assert sum(f["count"] for f in facets["model"]) == sum(each)


def test_office_amat_anchor_rounds_a_fractional_max_up(monkeypatch):
    """The ceiling is sent at whole seconds; a .500 max must not fall past it."""
    monkeypatch.setattr(
        office_example, "_aggregate",
        lambda *_a: {"max_ts": {"value_as_string": "2026-12-07T09:00:00.500"}},
    )
    anchor = office_example._family_anchor("meas_hist_provision")()
    assert office_example._ts(anchor) == "2026-12-07T09:00:01"
