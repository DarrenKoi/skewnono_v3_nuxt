"""mock 응답이 계약과 맞는지, 그리고 mock 이 사무실 사실을 실제로 담는지.

두 번째 묶음이 있는 이유: 이 feature 의 규칙(fab_id 를 가로지른 합산, 4조각이
아닌 id, 실적 0 장비)은 mock 이 그 경우를 만들어 낼 때만 집에서 보입니다.
난수 범위를 건드려 그 경우가 사라지면 화면은 멀쩡해 보이고 규칙만 눈에서
사라집니다.
"""

from collections import Counter
from datetime import date, timedelta
from typing import get_type_hints

import pytest

from backend.ebeam.recipe_usage import contracts, data
from backend.ebeam.recipe_usage.providers import mock
from backend.ebeam.recipe_usage.providers._shape import (
    FAMILY_KEYS,
    TOOL_MEAS_COLUMNS,
    USAGE_COLUMNS,
    family_roster,
)
from backend.sem_list.data import get_sem_list


FAMILIES = ("veritysem", "provision")


def _keys(typed_dict) -> set[str]:
    return set(get_type_hints(typed_dict))


def _assert_rows(rows, typed_dict):
    assert rows, f"no {typed_dict.__name__} rows to check"
    assert {frozenset(row) for row in rows} == {frozenset(_keys(typed_dict))}


@pytest.mark.parametrize("tool_type", FAMILIES)
def test_catalog_matches_the_contract(tool_type):
    catalog = data.get_catalog(tool_type, ())

    assert set(catalog) == _keys(contracts.CatalogResponse)
    assert catalog["total"] == len(catalog["rows"])
    _assert_rows(catalog["rows"], contracts.CatalogRow)
    assert {row["source"] for row in catalog["rows"]} == {"mes", "tool", "both"}
    for row in catalog["rows"]:
        assert (row["first_used"] is None) == (row["source"] == "tool")
        assert row["eqp_ids"] == sorted(row["eqp_ids"])


@pytest.mark.parametrize("tool_type", FAMILIES)
def test_recipe_detail_matches_the_contract(tool_type):
    recipe_id = mock.load_usage_rows(tool_type)[-1]["recipe_id"]

    detail = data.get_recipe_detail(tool_type, recipe_id, ())

    assert set(detail) == _keys(contracts.RecipeDetailResponse)
    _assert_rows(detail["tools"], contracts.RecipeToolRow)
    _assert_rows(detail["daily"], contracts.DailyPoint)
    assert all(point["runs"] > 0 for point in detail["daily"])


@pytest.mark.parametrize("tool_type", FAMILIES)
def test_status_matches_the_contract(tool_type):
    status = data.get_status(tool_type, (), None, None)

    assert set(status) == _keys(contracts.StatusResponse)
    assert set(status["summary"]) == _keys(contracts.StatusSummary)
    _assert_rows(status["daily"], contracts.DailyPoint)
    _assert_rows(status["recipes"], contracts.RecipeRankingRow)
    _assert_rows(status["equipments"], contracts.EquipmentRow)
    assert len(status["daily"]) == 14
    assert status["end_date"] == status["anchor_date"]
    # 최신 dt 는 전날입니다. 오늘 dt 는 없습니다.
    assert status["anchor_date"] == mock.ANCHOR_DATE.isoformat()
    assert mock.ANCHOR_DATE < date.today() + timedelta(days=1)
    roster = family_roster(get_sem_list(), tool_type)
    assert sorted(row["eqp_id"] for row in status["equipments"]) == sorted(roster)
    assert status["summary"]["tool_count"] == len(roster)
    assert status["summary"]["active_tool_count"] < len(roster)


def test_both_families_fill_the_three_name_columns():
    provision = data.get_catalog("provision", ())["rows"]
    verity = data.get_catalog("veritysem", ())["rows"]

    listed = [row for row in provision if row["source"] != "tool"]
    assert all(
        f"{row['product_id']}/{row['layer_id']}/{row['recipe_name']}" == row["recipe_id"]
        for row in listed
    )
    for row in verity:
        parts = row["recipe_id"].split("/")
        expected = parts[1:] if len(parts) == 4 else ["", "", ""]
        assert [row["product_id"], row["layer_id"], row["recipe_name"]] == expected
    # The mock keeps the office's odd ids, so both branches above really run.
    assert {bool(row["product_id"]) for row in verity} == {True, False}


@pytest.mark.parametrize("tool_type", FAMILIES)
def test_mock_rows_have_the_redis_column_shape(tool_type):
    keys = FAMILY_KEYS[tool_type]

    assert {frozenset(row) for row in mock.load_list_rows(tool_type)} == {
        frozenset(keys.list_columns)
    }
    assert {frozenset(row) for row in mock.load_usage_rows(tool_type)} == {
        frozenset(USAGE_COLUMNS)
    }


@pytest.mark.parametrize("tool_type", FAMILIES)
def test_mock_carries_the_office_facts(tool_type):
    listed = mock.load_list_rows(tool_type)
    used = mock.load_usage_rows(tool_type)
    roster = family_roster(get_sem_list(), tool_type)
    fab_names = {tool.fab_name for tool in roster.values()}

    pairs = Counter((row["eqp_id"], row["recipe_id"]) for row in listed)
    assert sum(1 for count in pairs.values() if count > 1) >= 5
    assert {"C2", "X1"} <= {row["fab_id"] for row in listed} - fab_names
    assert {(row["eqp_id"], row["recipe_id"]) for row in used} <= set(pairs)

    dts = sorted({row["dt"] for row in used})
    assert dts[-1] == mock.ANCHOR_DATE.isoformat()
    partition_start = mock.ANCHOR_DATE - timedelta(days=mock.PARTITION_DAYS - 1)
    assert dts[0] > partition_start.isoformat()
    per_day = Counter(row["dt"] for row in used)
    assert max(per_day[dt] for dt in dts[:5]) <= 2
    assert per_day[dts[-1]] > 10

    all_failed = [row for row in used if row["fail_runs"] == row["runs"]]
    assert len(all_failed) > len(used) // 10
    assert sum(1 for row in all_failed if row["meas_min"] == 0.0) > len(all_failed) // 2
    assert all(
        type(row["meas_min"]) is float and type(row["runs"]) is int for row in used
    )
    # 실측정 시간은 측정 시간의 일부입니다.
    assert all(
        type(row["meas_min_active"]) is float
        and 0.0 <= row["meas_min_active"] <= row["meas_min"] for row in used
    )
    assert any(0.0 < row["meas_min_active"] < row["meas_min"] for row in used)

    idle = set(roster) - {row["eqp_id"] for row in used}
    assert idle, "one roster tool must have no usage row"


def test_veritysem_mock_has_ids_that_are_not_four_parts_and_an_r3_r4_tool():
    listed = mock.load_list_rows("veritysem")

    slashes = Counter(row["recipe_id"].count("/") for row in listed)
    assert slashes[3] > 0
    assert sum(count for n, count in slashes.items() if n != 3) >= 4
    assert min(slashes) >= 2
    assert any(row["fac_id"] == "R3" and row["fab_name"] == "R4" for row in listed)


def test_mock_is_deterministic_per_family():
    mock._generate.cache_clear()
    first = mock.load_usage_rows("veritysem")
    mock._generate.cache_clear()

    assert mock.load_usage_rows("veritysem") == first
    assert mock.load_list_rows("veritysem") != mock.load_list_rows("provision")


def test_veritysem_mock_list_key_carries_snapshot_only_and_mes_only_rows():
    listed = mock.load_list_rows("veritysem")
    flags = Counter((row["in_mes"], row["in_snapshot"]) for row in listed)

    assert flags[(False, True)] > 0   # 스냅샷 전용 recipe
    assert flags[(True, False)] > 0   # MES 이력만
    assert flags[(True, True)] > 0
    assert all(type(row["in_mes"]) is bool for row in listed)
    assert all(
        row["n_uses"] == 0 and row["first_used"] == "" for row in listed if not row["in_mes"]
    )
    assert mock.load_resident("veritysem") == {}


def test_lots_match_the_contract_and_veritysem_only():
    usage = mock.load_usage_rows("veritysem")[-1]

    lots = data.get_lots(
        "veritysem", (), usage["eqp_id"], None, None, None
    )

    assert set(lots) == _keys(contracts.LotsResponse)
    _assert_rows(lots["rows"], contracts.LotRow)
    assert lots["end_date"] == mock.ANCHOR_DATE.isoformat()
    with pytest.raises(data.FamilyError):
        data.get_lots("provision", (), usage["eqp_id"], None, None, None)


def test_mock_tool_meas_has_one_lot_row_per_usage_run():
    used = mock.load_usage_rows("veritysem")
    lots = mock.load_tool_meas_rows("veritysem")

    per_key = Counter((row["dt"], row["eqp_id"], row["recipe_id"]) for row in lots)
    assert per_key == {
        (row["dt"], row["eqp_id"], row["recipe_id"]): row["runs"] for row in used
    }
    assert {frozenset(row) for row in lots} == {frozenset(TOOL_MEAS_COLUMNS)}
    # 끝 기록이 없는 lot 이 있습니다 (JobEnd 없는 작업).
    assert any(row["end_tm"] == "" and row["dur_min"] == 0.0 for row in lots)
    # 재측정: 같은 날 같은 lot 이 두 번 돕니다.
    assert any(count > 1 for count in Counter(
        (row["dt"], row["eqp_id"], row["lot_id"]) for row in lots
    ).values())


class _UnreachableProvider:
    def __getattr__(self, name):
        def load(*_args):
            raise LookupError(f"{name} must not run for an invalid window")
        return load


@pytest.mark.parametrize("call", [
    lambda: data.get_lots("veritysem", (), "VCD1", None, date(2026, 11, 10), date(2026, 11, 1)),
    lambda: data.get_lots("veritysem", (), "VCD1", None, date(2020, 1, 1), date(2026, 11, 1)),
    lambda: data.get_status("veritysem", (), date(2026, 11, 10), date(2026, 11, 1)),
])
def test_an_invalid_explicit_window_is_refused_before_any_key_is_read(monkeypatch, call):
    monkeypatch.setattr(data, "_provider", lambda: _UnreachableProvider())
    monkeypatch.setattr(data, "get_sem_list", lambda: [])

    with pytest.raises(data.WindowError):
        call()
