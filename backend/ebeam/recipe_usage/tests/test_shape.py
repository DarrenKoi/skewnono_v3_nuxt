"""`_shape` 의 집계 규칙. 손으로 적은 raw 행과 문자 그대로의 기댓값만 씁니다."""

from datetime import date

import pytest

from backend.ebeam.recipe_usage.providers._shape import (
    WindowError,
    build_catalog,
    build_lots,
    build_recipe_detail,
    build_status,
    family_roster,
)


SEM_ROWS = [
    {"eqp_id": "VCD1", "eqp_model_cd": "VERITYSEM_4", "fab_name": "M14A", "fac_id": "M14"},
    # fac_id 로 fab 을 추측하면 틀리는 조합입니다.
    {"eqp_id": "VCD2", "eqp_model_cd": "VERITYSEM_5", "fab_name": "R4", "fac_id": "R3"},
    {"eqp_id": "VCD3", "eqp_model_cd": " veritysem_4 ", "fab_name": "M14A", "fac_id": "M14"},
    # sem_list mock 은 eqp_id 를 몇 개 반복합니다: 먼저 나온 행이 이깁니다.
    {"eqp_id": "VCD1", "eqp_model_cd": "VERITYSEM_4", "fab_name": "M16B", "fac_id": "M16"},
    {"eqp_id": "PCD9", "eqp_model_cd": "PROVISION_10", "fab_name": "M14A", "fac_id": "M14"},
    {"eqp_id": "ECDX1", "eqp_model_cd": "CG6300", "fab_name": "M14A", "fac_id": "M14"},
]
ROSTER = family_roster(SEM_ROWS, "veritysem")

RCP = "FI/S2/POM/S2_POM"
ODD = "MON/S2/DAILY"  # "/" 가 2개뿐인 VeritySEM id


def _listed(eqp_id, recipe_id, fab_id, n_uses, first_used, last_used, **extra):
    return {
        "eqp_id": eqp_id, "fac_id": "ignored", "fab_name": "ignored", "fab_id": fab_id,
        "recipe_id": recipe_id, "n_uses": n_uses,
        "first_used": first_used, "last_used": last_used, **extra,
    }


def _used(dt, eqp_id, recipe_id, runs, wafers, meas_min, active, fail_runs, last_start=None):
    return {
        "dt": dt, "eqp_id": eqp_id, "fac_id": "ignored", "fab_name": "ignored",
        "recipe_id": recipe_id, "runs": runs, "wafers": wafers,
        "meas_min": meas_min, "meas_min_active": active, "fail_runs": fail_runs,
        "first_start": f"{dt} 00:00:01",
        "last_start": last_start or f"{dt} 12:00:00",
    }


LIST_ROWS = [
    # 같은 (eqp_id, recipe_id) 가 fab_id 두 개에 걸쳐 있습니다.
    _listed("VCD1", RCP, "M14A", 10, "2026-03-01 08:00:00", "2026-11-10 09:00:00"),
    _listed("VCD1", RCP, "C2", 5, "2025-01-05 10:00:00", "2026-02-27 23:00:00"),
    _listed("VCD3", RCP, "M14A", 2, "2026-05-01 00:00:00", "2026-05-02 00:00:00"),
    _listed("VCD2", RCP, "X1", 7, "2026-06-01 00:00:00", "2026-06-09 00:00:00"),
    _listed("VCD1", ODD, "M14A", 1, "2026-07-01 00:00:00", "2026-07-01 00:00:00"),
    _listed("GHOST", RCP, "M14A", 999, "2020-01-01 00:00:00", "2026-11-11 00:00:00"),
]
RESIDENT = {
    "VCD1": [RCP, "MON/INTERNAL/ONLY/HERE"],
    "GHOST": ["NOT/IN/THE/ROSTER"],
}


def test_roster_is_the_family_only_and_one_row_per_eqp_id():
    assert {eqp_id: tool.fab_name for eqp_id, tool in ROSTER.items()} == {
        "VCD1": "M14A", "VCD2": "R4", "VCD3": "M14A",
    }
    assert ROSTER["VCD3"].eqp_model_cd == "veritysem_4"


def test_catalog_sums_across_fab_id_and_unions_the_resident_hash():
    catalog = build_catalog("veritysem", (), ROSTER, LIST_ROWS, RESIDENT)

    assert catalog["tool_type"] == "veritysem"
    assert catalog["fab_names"] == []
    assert catalog["total"] == 4
    assert catalog["rows"] == [
        {
            "recipe_id": RCP, "fab_name": "M14A",
            "product_id": "S2", "layer_id": "POM", "recipe_name": "S2_POM",
            "eqp_ids": ["VCD1", "VCD3"],
            "n_uses": 17,
            "first_used": "2025-01-05 10:00:00",
            "last_used": "2026-11-10 09:00:00",
            "source": "both",
        },
        {
            "recipe_id": RCP, "fab_name": "R4",
            "product_id": "S2", "layer_id": "POM", "recipe_name": "S2_POM",
            "eqp_ids": ["VCD2"],
            "n_uses": 7,
            "first_used": "2026-06-01 00:00:00",
            "last_used": "2026-06-09 00:00:00",
            "source": "mes",
        },
        {
            "recipe_id": "MON/INTERNAL/ONLY/HERE", "fab_name": "M14A",
            "product_id": "INTERNAL", "layer_id": "ONLY", "recipe_name": "HERE",
            "eqp_ids": ["VCD1"],
            "n_uses": 0, "first_used": None, "last_used": None,
            "source": "tool",
        },
        {
            # 4조각이 아닌 id 는 세 칸을 비우고 통짜로만 나옵니다.
            "recipe_id": ODD, "fab_name": "M14A",
            "product_id": "", "layer_id": "", "recipe_name": "",
            "eqp_ids": ["VCD1"],
            "n_uses": 1,
            "first_used": "2026-07-01 00:00:00",
            "last_used": "2026-07-01 00:00:00",
            "source": "mes",
        },
    ]


def test_catalog_fab_filter_follows_the_roster_not_the_key_columns():
    catalog = build_catalog("veritysem", ("R4",), ROSTER, LIST_ROWS, RESIDENT)

    assert catalog["fab_names"] == ["R4"]
    assert [(row["recipe_id"], row["eqp_ids"]) for row in catalog["rows"]] == [
        (RCP, ["VCD2"]),
    ]


def test_catalog_carries_the_provision_split_columns_from_the_key():
    roster = family_roster(SEM_ROWS, "provision")
    rows = [_listed(
        "PCD9", "4S8/4S8_CBL_C0A_UPH_4P/AVIS", "M14A", 3,
        "2026-01-01 00:00:00", "2026-01-02 00:00:00",
        product_id="4S8", layer_id="4S8_CBL_C0A_UPH_4P", recipe_name="AVIS",
    )]

    row = build_catalog("provision", (), roster, rows, {})["rows"][0]

    assert (row["product_id"], row["layer_id"], row["recipe_name"]) == (
        "4S8", "4S8_CBL_C0A_UPH_4P", "AVIS",
    )


USAGE_ROWS = [
    _used("2026-11-08", "VCD1", RCP, 4, 40, 60.0, 48.0, 1, "2026-11-08 20:00:00"),
    _used("2026-11-10", "VCD1", RCP, 2, 10, 0.0, 0.0, 2, "2026-11-10 07:30:00"),  # 전부 no_jobend
    _used("2026-11-10", "VCD2", RCP, 3, 30, 45.5, 40.25, 0, "2026-11-10 22:15:00"),
    _used("2026-11-10", "VCD1", ODD, 1, 5, 12.25, 10.0, 0, "2026-11-10 03:00:00"),
    _used("2026-09-01", "VCD1", RCP, 1, 1, 9.0, 7.5, 0),      # 희박한 초반부
    _used("2026-11-11", "GHOST", RCP, 50, 500, 900.0, 800.0, 0),  # 명부에 없는 장비
]


def test_recipe_detail_lists_each_roster_tool_once_and_every_loaded_day():
    detail = build_recipe_detail(
        "veritysem", RCP, (), ROSTER, LIST_ROWS, USAGE_ROWS, RESIDENT
    )

    assert detail["recipe_id"] == RCP
    assert detail["tools"] == [
        {
            "eqp_id": "VCD1", "fab_name": "M14A", "n_uses": 15,
            "first_used": "2025-01-05 10:00:00",
            "last_used": "2026-11-10 09:00:00", "on_tool": True,
        },
        {
            "eqp_id": "VCD2", "fab_name": "R4", "n_uses": 7,
            "first_used": "2026-06-01 00:00:00",
            "last_used": "2026-06-09 00:00:00", "on_tool": False,
        },
        {
            "eqp_id": "VCD3", "fab_name": "M14A", "n_uses": 2,
            "first_used": "2026-05-01 00:00:00",
            "last_used": "2026-05-02 00:00:00", "on_tool": False,
        },
    ]
    assert detail["daily"] == [
        {"date": "2026-09-01", "runs": 1, "wafers": 1, "meas_min": 9.0,
         "meas_min_active": 7.5, "fail_runs": 0},
        {"date": "2026-11-08", "runs": 4, "wafers": 40, "meas_min": 60.0,
         "meas_min_active": 48.0, "fail_runs": 1},
        {"date": "2026-11-10", "runs": 5, "wafers": 40, "meas_min": 45.5,
         "meas_min_active": 40.25, "fail_runs": 2},
    ]


def test_recipe_detail_for_a_resident_only_or_unknown_recipe():
    resident_only = build_recipe_detail(
        "veritysem", "MON/INTERNAL/ONLY/HERE", (), ROSTER, LIST_ROWS, USAGE_ROWS, RESIDENT
    )
    unknown = build_recipe_detail(
        "veritysem", "NOT/IN/THE/ROSTER", (), ROSTER, LIST_ROWS, USAGE_ROWS, RESIDENT
    )

    assert resident_only["tools"] == [{
        "eqp_id": "VCD1", "fab_name": "M14A", "n_uses": 0,
        "first_used": None, "last_used": None, "on_tool": True,
    }]
    assert resident_only["daily"] == []
    assert (unknown["tools"], unknown["daily"]) == ([], [])


def test_status_default_window_is_14_days_ending_at_the_latest_dt_with_rows():
    status = build_status(
        "veritysem", (), ROSTER, USAGE_ROWS, None, None, today=date(2026, 11, 12)
    )

    # GHOST 의 2026-11-11 행은 명부에 없으므로 anchor 를 밀지 못합니다.
    assert status["anchor_date"] == "2026-11-10"
    assert status["data_start"] == "2026-09-01"
    assert (status["start_date"], status["end_date"]) == ("2026-10-28", "2026-11-10")
    assert status["summary"] == {
        "runs": 10, "wafers": 85, "meas_min": 117.75, "meas_min_active": 98.25, "fail_runs": 3,
        "fail_rate": 0.3, "avg_meas_min": 11.78,
        "recipe_count": 2, "active_tool_count": 2, "tool_count": 3,
    }


def test_status_daily_is_zero_filled_over_the_requested_window():
    status = build_status(
        "veritysem", (), ROSTER, USAGE_ROWS,
        date(2026, 11, 8), date(2026, 11, 11), today=date(2026, 11, 12),
    )

    assert status["daily"] == [
        {"date": "2026-11-08", "runs": 4, "wafers": 40, "meas_min": 60.0,
         "meas_min_active": 48.0, "fail_runs": 1},
        {"date": "2026-11-09", "runs": 0, "wafers": 0, "meas_min": 0.0,
         "meas_min_active": 0.0, "fail_runs": 0},
        {"date": "2026-11-10", "runs": 6, "wafers": 45, "meas_min": 57.75,
         "meas_min_active": 50.25, "fail_runs": 2},
        {"date": "2026-11-11", "runs": 0, "wafers": 0, "meas_min": 0.0,
         "meas_min_active": 0.0, "fail_runs": 0},
    ]


def test_status_ranks_recipes_and_keeps_the_idle_roster_tool_with_zeros():
    status = build_status(
        "veritysem", (), ROSTER, USAGE_ROWS, None, None, today=date(2026, 11, 12)
    )

    assert status["recipes"] == [
        {
            "recipe_id": RCP, "runs": 9, "wafers": 80, "meas_min": 105.5, "meas_min_active": 88.25,
            "fail_runs": 3, "fail_rate": 0.3333, "avg_meas_min": 11.72,
            "eqp_ids": ["VCD1", "VCD2"], "fab_names": ["M14A", "R4"],
            "last_start": "2026-11-10 22:15:00",
        },
        {
            "recipe_id": ODD, "runs": 1, "wafers": 5, "meas_min": 12.25, "meas_min_active": 10.0,
            "fail_runs": 0, "fail_rate": 0.0, "avg_meas_min": 12.25,
            "eqp_ids": ["VCD1"], "fab_names": ["M14A"],
            "last_start": "2026-11-10 03:00:00",
        },
    ]
    assert status["equipments"] == [
        {
            "eqp_id": "VCD1", "fab_name": "M14A", "eqp_model_cd": "VERITYSEM_4",
            "runs": 7, "wafers": 55, "meas_min": 72.25, "meas_min_active": 58.0,
            "fail_runs": 3, "fail_rate": 0.4286, "avg_meas_min": 10.32,
            "recipe_count": 2, "top_recipe": RCP,
            "last_start": "2026-11-10 07:30:00",
        },
        {
            "eqp_id": "VCD2", "fab_name": "R4", "eqp_model_cd": "VERITYSEM_5",
            "runs": 3, "wafers": 30, "meas_min": 45.5, "meas_min_active": 40.25,
            "fail_runs": 0, "fail_rate": 0.0, "avg_meas_min": 15.17,
            "recipe_count": 1, "top_recipe": RCP,
            "last_start": "2026-11-10 22:15:00",
        },
        {
            "eqp_id": "VCD3", "fab_name": "M14A", "eqp_model_cd": "veritysem_4",
            "runs": 0, "wafers": 0, "meas_min": 0.0, "meas_min_active": 0.0,
            "fail_runs": 0, "fail_rate": 0.0, "avg_meas_min": 0.0,
            "recipe_count": 0, "top_recipe": None, "last_start": None,
        },
    ]


def test_status_fab_filter_scopes_the_sums_but_not_the_loaded_date_range():
    status = build_status(
        "veritysem", ("R4",), ROSTER, USAGE_ROWS, None, None, today=date(2026, 11, 12)
    )

    assert status["fab_names"] == ["R4"]
    assert (status["anchor_date"], status["data_start"]) == ("2026-11-10", "2026-09-01")
    assert status["summary"]["runs"] == 3
    assert status["summary"]["tool_count"] == 1
    assert [row["eqp_id"] for row in status["equipments"]] == ["VCD2"]


def test_status_with_no_rows_ends_yesterday_and_still_lists_the_roster():
    status = build_status(
        "veritysem", (), ROSTER, [], None, None, today=date(2026, 11, 12)
    )

    assert (status["anchor_date"], status["data_start"]) == (None, None)
    assert (status["start_date"], status["end_date"]) == ("2026-10-29", "2026-11-11")
    assert len(status["daily"]) == 14
    assert [row["eqp_id"] for row in status["equipments"]] == ["VCD1", "VCD2", "VCD3"]
    assert status["summary"]["fail_rate"] == 0.0


@pytest.mark.parametrize(("start", "end"), [
    (date(2026, 11, 10), date(2026, 11, 9)),
    (date(2025, 1, 1), date(2026, 11, 10)),
])
def test_status_refuses_a_reversed_or_over_long_window(start, end):
    with pytest.raises(WindowError):
        build_status("veritysem", (), ROSTER, USAGE_ROWS, start, end, today=date(2026, 11, 12))


def test_a_resident_only_provision_recipe_is_split_into_its_three_columns():
    roster = family_roster(SEM_ROWS, "provision")
    resident = {"PCD9": ["4S8/4S8_CBL_C0A_UPH_4P/AVIS", "ODD/NAME", "A/B/C/D"]}

    rows = build_catalog("provision", (), roster, [], resident)["rows"]

    assert [(r["recipe_id"], r["product_id"], r["layer_id"], r["recipe_name"]) for r in rows] == [
        ("4S8/4S8_CBL_C0A_UPH_4P/AVIS", "4S8", "4S8_CBL_C0A_UPH_4P", "AVIS"),
        ("A/B/C/D", "", "", ""),
        ("ODD/NAME", "", "", ""),
    ]


def test_the_provision_key_columns_win_over_splitting_a_resident_id():
    roster = family_roster(SEM_ROWS, "provision")
    recipe_id = "4S8/4S8_CBL/AVIS"
    row = _listed(
        "PCD9", recipe_id, "M14A", 1, "2026-01-01 00:00:00", "2026-01-01 00:00:00",
        product_id="4S8", layer_id="4S8_CBL", recipe_name="FROM_KEY",
    )

    rows = build_catalog("provision", (), roster, [row], {"PCD9": [recipe_id]})["rows"]

    assert [(r["source"], r["recipe_name"]) for r in rows] == [("both", "FROM_KEY")]


def test_a_veritysem_recipe_is_split_only_when_it_has_exactly_four_parts():
    roster = family_roster(SEM_ROWS, "veritysem")
    resident = {next(iter(roster)): ["FI/S2/POM", "FI/S2/POM/S2_POM", "FI/S2/POM/S2_POM/REWORK"]}

    rows = build_catalog("veritysem", (), roster, [], resident)["rows"]

    assert [(r["recipe_id"], r["product_id"], r["layer_id"], r["recipe_name"]) for r in rows] == [
        ("FI/S2/POM", "", "", ""),
        ("FI/S2/POM/S2_POM", "S2", "POM", "S2_POM"),
        ("FI/S2/POM/S2_POM/REWORK", "", "", ""),
    ]


# VeritySEM 목록 key 는 in_mes / in_snapshot 을 싣습니다 (user-confirmed 2026-11-30).
# 장비 상주는 이 플래그에서 오고 unique_rcp_list hash 는 읽지 않습니다.
def _flagged(eqp_id, recipe_id, fab_id, in_mes, in_snapshot, n_uses=0, first="", last=""):
    return _listed(
        eqp_id, recipe_id, fab_id, n_uses, first, last,
        in_mes=in_mes, in_snapshot=in_snapshot,
    )


FLAGGED = [
    # MES 이력이 있고 지금 장비에도 있습니다 -- 다만 fab_id 두 행에 플래그가 나뉘어 있습니다.
    _flagged("VCD1", RCP, "M14A", True, False, 10, "2026-03-01 08:00:00", "2026-11-10 09:00:00"),
    _flagged("VCD1", RCP, "C2", False, True),
    # MES 만.
    _flagged("VCD2", RCP, "R4", True, False, 7, "2026-06-01 00:00:00", "2026-06-09 00:00:00"),
    # 스냅샷만: n_uses / 날짜 칸에 값이 있어도 MES 실적이 아니므로 세지 않습니다.
    _flagged("VCD3", "MON/INTERNAL/ONLY/HERE", "M14A", False, True, 99, "2020-01-01 00:00:00", "2020-01-02 00:00:00"),
    # 어느 쪽도 아닌 행은 근거가 없으므로 버립니다.
    _flagged("VCD3", ODD, "M14A", False, False, 5, "2026-01-01 00:00:00", "2026-01-01 00:00:00"),
]


def test_veritysem_catalog_takes_on_tool_and_in_mes_from_the_list_flags():
    rows = build_catalog("veritysem", (), ROSTER, FLAGGED, {})["rows"]

    assert [
        (r["recipe_id"], r["fab_name"], r["eqp_ids"], r["n_uses"], r["first_used"], r["source"])
        for r in rows
    ] == [
        (RCP, "M14A", ["VCD1"], 10, "2026-03-01 08:00:00", "both"),
        (RCP, "R4", ["VCD2"], 7, "2026-06-01 00:00:00", "mes"),
        ("MON/INTERNAL/ONLY/HERE", "M14A", ["VCD3"], 0, None, "tool"),
    ]


def test_veritysem_detail_on_tool_comes_from_in_snapshot():
    detail = build_recipe_detail("veritysem", RCP, (), ROSTER, FLAGGED, [], {})

    assert [(t["eqp_id"], t["n_uses"], t["on_tool"]) for t in detail["tools"]] == [
        ("VCD1", 10, True), ("VCD2", 7, False),
    ]
    snapshot_only = build_recipe_detail(
        "veritysem", "MON/INTERNAL/ONLY/HERE", (), ROSTER, FLAGGED, [], {}
    )
    assert snapshot_only["tools"] == [{
        "eqp_id": "VCD3", "fab_name": "M14A", "n_uses": 0,
        "first_used": None, "last_used": None, "on_tool": True,
    }]


def _lot(dt, eqp_id, recipe_id, lot_id, start, end, dur):
    return {
        "dt": dt, "eqp_id": eqp_id, "fac_id": "ignored", "fab_name": "ignored",
        "recipe_id": recipe_id, "lot_id": lot_id,
        "start_tm": start, "end_tm": end, "dur_min": dur,
    }


LOTS = [
    _lot("2026-11-10", "VCD1", RCP, "M10001.1", "2026-11-10 07:30:00", "2026-11-10 07:41:00", 11.0),
    _lot("2026-11-10", "VCD1", RCP, "M10002.1", "2026-11-10 01:00:00", "", 0.0),  # 끝 기록 없음
    _lot("2026-11-10", "VCD1", ODD, "M10003.1", "2026-11-10 03:00:00", "2026-11-10 03:12:15", 12.25),
    _lot("2026-11-10", "VCD2", RCP, "M10004.1", "2026-11-10 22:15:00", "2026-11-11 00:01:00", 105.75),
    _lot("2026-10-01", "VCD1", RCP, "M09999.1", "2026-10-01 05:00:00", "2026-10-01 05:09:00", 9.0),
    _lot("2026-11-11", "GHOST", RCP, "X1.1", "2026-11-11 00:00:00", "2026-11-11 00:10:00", 10.0),
]
LOT_KEYS = ("dt", "eqp_id", "recipe_id", "lot_id", "start_tm", "end_tm", "dur_min")


def test_lots_for_a_tool_in_the_default_window_newest_first():
    lots = build_lots(
        "veritysem", (), ROSTER, LOTS, "VCD1", None, None, None, today=date(2026, 11, 12)
    )

    # GHOST 의 11-11 행은 명부에 없으므로 기본 기간의 끝을 밀지 못합니다.
    assert (lots["start_date"], lots["end_date"]) == ("2026-10-28", "2026-11-10")
    assert (lots["eqp_id"], lots["recipe_id"], lots["total"]) == ("VCD1", None, 3)
    assert lots["rows"] == [
        {k: row[k] for k in LOT_KEYS} for row in (LOTS[0], LOTS[2], LOTS[1])
    ]


def test_lots_for_a_recipe_follow_the_roster_fab_and_an_explicit_window():
    lots = build_lots(
        "veritysem", ("R4",), ROSTER, LOTS, None, RCP,
        date(2026, 11, 1), date(2026, 11, 11), today=date(2026, 11, 12),
    )

    assert [row["lot_id"] for row in lots["rows"]] == ["M10004.1"]
    assert lots["fab_names"] == ["R4"]


def test_lots_are_capped_but_the_total_is_not():
    lots = build_lots(
        "veritysem", (), ROSTER, LOTS, None, RCP, date(2026, 10, 1), date(2026, 11, 10),
        today=date(2026, 11, 12), limit=2,
    )

    assert lots["total"] == 4
    assert [row["lot_id"] for row in lots["rows"]] == ["M10004.1", "M10001.1"]


def test_lots_refuse_a_reversed_window():
    with pytest.raises(WindowError):
        build_lots(
            "veritysem", (), ROSTER, LOTS, "VCD1", None,
            date(2026, 11, 10), date(2026, 11, 9), today=date(2026, 11, 12),
        )


def test_a_default_start_before_the_calendar_is_a_window_error():
    with pytest.raises(WindowError):
        build_lots(
            "veritysem", (), ROSTER, LOTS, "VCD1", None,
            None, date.min, today=date(2026, 11, 12),
        )
