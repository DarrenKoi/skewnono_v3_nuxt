"""Office adapter template (`providers/office_example.py`), without a cluster.

The tests import the tracked template, never the gitignored `office.py`, and
feed fabricated DataFrames / hash payloads to its normalizers. What they pin
is the adapter's whole job: hand `_shape` rows a mock could have produced,
whatever pandas made of the parquet (NaN, NaT, Timestamp, numpy ints).

The adapter has never run at the office; these cases are the nulls and dtypes
the home mock cannot emit.
"""

import datetime as dt

import pandas as pd
import pytest

from backend.ebeam.recipe_usage.providers import office_example as office
from backend.ebeam.recipe_usage.providers._shape import (
    FAMILY_KEYS,
    TOOL_MEAS_COLUMNS,
    USAGE_COLUMNS,
    build_status,
    family_roster,
)


class _FakeRedis:
    def __init__(self, values=None, hashes=None):
        self.values = values or {}
        self.hashes = hashes or {}

    def get(self, key):
        return self.values.get(key)

    def hgetall(self, key):
        return self.hashes.get(key, {})


def _parquet(rows: list[dict]) -> bytes:
    return pd.DataFrame(rows).to_parquet()


USAGE = {
    "dt": "2026-11-10", "eqp_id": "VCD1", "fac_id": "M14", "fab_name": "M14A",
    "recipe_id": "FI/S2/POM/S2_POM", "runs": 3, "wafers": 30, "meas_min": 45.5,
    "meas_min_active": 40.0, "fail_runs": 1, "first_start": "2026-11-10 01:00:00",
    "last_start": "2026-11-10 22:15:00",
}


def test_usage_key_round_trips_through_parquet_into_plain_python(monkeypatch):
    key = FAMILY_KEYS["veritysem"].usage_key
    monkeypatch.setattr(office, "redis_client", lambda: _FakeRedis({key: _parquet([USAGE])}))

    rows = office.load_usage_rows("veritysem")

    assert rows == [USAGE]
    assert [
        type(rows[0][c]) for c in ("runs", "wafers", "fail_runs", "meas_min", "meas_min_active")
    ] == [int, int, int, float, float]


def test_list_key_reads_the_family_columns(monkeypatch):
    listed = {
        "eqp_id": "PCD9", "fac_id": "R3", "fab_name": "R4", "fab_id": "C2",
        "recipe_id": "4S8/4S8_CBL_C0A_UPH_4P/AVIS", "n_uses": 12,
        "first_used": "2026-01-01 00:00:00", "last_used": "2026-02-01 00:00:00",
        "product_id": "4S8", "layer_id": "4S8_CBL_C0A_UPH_4P", "recipe_name": "AVIS",
    }
    key = FAMILY_KEYS["provision"].list_key
    monkeypatch.setattr(
        office, "redis_client",
        lambda: _FakeRedis({key: _parquet([{**listed, "extra_column": 1}])}),
    )

    assert office.load_list_rows("provision") == [listed]


def test_nulls_and_datetime_columns_are_normalized_at_the_boundary():
    df = pd.DataFrame([
        {**USAGE, "dt": dt.date(2026, 11, 10), "runs": 3.0, "meas_min": None,
         "meas_min_active": float("nan"),
         "last_start": pd.Timestamp("2026-11-10 22:15:00"), "first_start": pd.NaT},
        {**USAGE, "eqp_id": None},
        {**USAGE, "recipe_id": float("nan")},
        {**USAGE, "eqp_id": " VCD2 ", "wafers": float("nan")},
    ])

    rows = office._normalize(df, "some_key", USAGE_COLUMNS)

    assert rows == [
        {**USAGE, "meas_min": 0.0, "meas_min_active": 0.0, "first_start": "",
         "last_start": "2026-11-10 22:15:00"},
        {**USAGE, "eqp_id": "VCD2", "wafers": 0},
    ]
    assert type(rows[0]["runs"]) is int


def test_a_blank_text_count_is_zero():
    df = pd.DataFrame([{**USAGE, "runs": "", "meas_min": "  "}])
    rows = office._normalize(df, "some_key", USAGE_COLUMNS)
    assert (rows[0]["runs"], rows[0]["meas_min"]) == (0, 0.0)


def test_a_non_numeric_count_is_an_upstream_error_not_a_500():
    df = pd.DataFrame([{**USAGE, "runs": "-"}])
    with pytest.raises(LookupError, match="'runs'"):
        office._normalize(df, "some_key", USAGE_COLUMNS)


@pytest.mark.parametrize("bad_dt", [pd.NaT, "2026-02-30"])
def test_a_usage_row_without_a_date_is_an_upstream_error(bad_dt):
    df = pd.DataFrame([{**USAGE, "dt": bad_dt}])
    with pytest.raises(LookupError, match="no valid dt"):
        office._normalize(df, "some_key", USAGE_COLUMNS)


def test_normalized_rows_feed_the_shared_shaping():
    df = pd.DataFrame([USAGE, {**USAGE, "eqp_id": "NOT_IN_ROSTER", "runs": 99}])
    roster = family_roster(
        [{"eqp_id": "VCD1", "eqp_model_cd": "VERITYSEM_4", "fab_name": "M14A"}],
        "veritysem",
    )

    status = build_status(
        "veritysem", (), roster, office._normalize(df, "k", USAGE_COLUMNS),
        None, None, today=dt.date(2026, 11, 12),
    )

    assert status["anchor_date"] == "2026-11-10"
    assert status["summary"]["runs"] == 3
    assert status["equipments"][0]["avg_meas_min"] == 15.17


def test_a_missing_key_is_an_upstream_error(monkeypatch):
    monkeypatch.setattr(office, "redis_client", lambda: _FakeRedis())

    with pytest.raises(LookupError, match="v3_df_verity_recipe_usage") as caught:
        office.load_usage_rows("veritysem")
    # The app factory maps only the bare type to a 502.
    assert type(caught.value) is LookupError


def test_missing_columns_are_an_upstream_error_naming_them():
    df = pd.DataFrame([USAGE]).drop(columns=["fail_runs"])

    with pytest.raises(LookupError, match="fail_runs") as caught:
        office._normalize(df, "some_key", USAGE_COLUMNS)
    assert type(caught.value) is LookupError


def test_resident_hash_is_json_per_tool_and_tolerates_junk(monkeypatch):
    name = FAMILY_KEYS["provision"].resident_hash
    monkeypatch.setattr(office, "redis_client", lambda: _FakeRedis(hashes={name: {
        b"VCD1": b'["FI/S2/POM/S2_POM", "MON/S2/DAILY", " "]',
        b"VCD2": b"not json",
        b"VCD3": b'{"a": 1}',
        b"VCD4": b"[]",
    }}))

    assert office.load_resident("provision") == {
        "VCD1": ["FI/S2/POM/S2_POM", "MON/S2/DAILY"],
        "VCD4": [],
    }


def test_an_absent_resident_hash_is_empty_not_an_error(monkeypatch):
    monkeypatch.setattr(office, "redis_client", lambda: _FakeRedis())

    assert office.load_resident("provision") == {}


VERITY_LISTED = {
    "eqp_id": "VCD1", "fac_id": "M14", "fab_name": "M14A", "fab_id": "M14A",
    "recipe_id": "FI/S2/POM/S2_POM", "n_uses": 4,
    "first_used": "2026-01-01 00:00:00", "last_used": "2026-02-01 00:00:00",
    "in_mes": True, "in_snapshot": False,
}


def test_veritysem_list_key_carries_the_two_flags_as_python_bools(monkeypatch):
    key = FAMILY_KEYS["veritysem"].list_key
    monkeypatch.setattr(office, "redis_client", lambda: _FakeRedis({key: _parquet([VERITY_LISTED])}))

    rows = office.load_list_rows("veritysem")

    assert rows == [VERITY_LISTED]
    assert type(rows[0]["in_mes"]) is bool


@pytest.mark.parametrize(("raw", "expected"), [
    (True, True), (False, False), (1, True), (0, False), (1.0, True),
    ("True", True), ("false", False), (" 1 ", True), ("0", False),
    (None, False), (float("nan"), False), ("", False),
])
def test_flags_accept_numpy_bools_ints_text_and_nulls(raw, expected):
    df = pd.DataFrame([{**VERITY_LISTED, "in_snapshot": raw}])

    rows = office._normalize(df, "k", FAMILY_KEYS["veritysem"].list_columns)

    assert rows[0]["in_snapshot"] is expected


def test_a_flag_that_is_no_boolean_is_an_upstream_error():
    df = pd.DataFrame([{**VERITY_LISTED, "in_mes": "maybe"}])

    with pytest.raises(LookupError, match="'in_mes'"):
        office._normalize(df, "k", FAMILY_KEYS["veritysem"].list_columns)


def test_veritysem_no_longer_reads_the_resident_hash(monkeypatch):
    class _Refuses(_FakeRedis):
        def hgetall(self, key):
            raise AssertionError(f"read {key}")

    monkeypatch.setattr(office, "redis_client", lambda: _Refuses())

    assert office.load_resident("veritysem") == {}


def test_the_provision_list_key_has_no_flags():
    assert "in_mes" not in FAMILY_KEYS["provision"].list_columns
    assert FAMILY_KEYS["provision"].resident_hash == "v3_provision_unique_rcp_list"


TOOL_MEAS = {
    "dt": "2026-11-10", "eqp_id": "VCD1", "fac_id": "M14", "fab_name": "M14A",
    "recipe_id": "FI/S2/POM/S2_POM", "lot_id": "M10001.1",
    "start_tm": "2026-11-10 07:30:00", "end_tm": "2026-11-10 07:41:00", "dur_min": 11.0,
}


def test_tool_meas_key_reads_per_lot_rows(monkeypatch):
    key = FAMILY_KEYS["veritysem"].tool_meas_key
    monkeypatch.setattr(office, "redis_client", lambda: _FakeRedis({key: _parquet([TOOL_MEAS])}))

    rows = office.load_tool_meas_rows("veritysem")

    assert rows == [TOOL_MEAS]
    assert type(rows[0]["dur_min"]) is float


def test_tool_meas_nulls_and_timestamps_are_normalized():
    df = pd.DataFrame([
        {**TOOL_MEAS, "start_tm": pd.Timestamp("2026-11-10 07:30:00"),
         "end_tm": pd.NaT, "dur_min": None, "lot_id": None},
    ])

    assert office._normalize(df, "k", TOOL_MEAS_COLUMNS) == [
        {**TOOL_MEAS, "end_tm": "", "dur_min": 0.0, "lot_id": ""},
    ]


def test_provision_has_no_tool_meas_key(monkeypatch):
    monkeypatch.setattr(office, "redis_client", lambda: _FakeRedis())

    assert FAMILY_KEYS["provision"].tool_meas_key is None
    assert office.load_tool_meas_rows("provision") == []


# --- review 2026-11-30 -------------------------------------------------------

@pytest.mark.parametrize(("column", "raw"), [
    ("dur_min", "NaN"), ("dur_min", float("inf")), ("dur_min", "-inf"),
])
def test_a_non_finite_lot_minute_is_an_upstream_error(column, raw):
    df = pd.DataFrame([{**TOOL_MEAS, column: raw}])
    with pytest.raises(LookupError, match=f"'{column}'"):
        office._normalize(df, "k", TOOL_MEAS_COLUMNS)


@pytest.mark.parametrize(("column", "raw"), [
    ("meas_min_active", float("inf")), ("meas_min", "nan"), ("runs", float("inf")),
])
def test_a_non_finite_usage_number_is_an_upstream_error(column, raw):
    df = pd.DataFrame([{**USAGE, column: raw}])
    with pytest.raises(LookupError, match=f"'{column}'"):
        office._normalize(df, "k", USAGE_COLUMNS)


def test_a_non_mes_row_skips_the_mes_only_columns():
    df = pd.DataFrame([{
        **VERITY_LISTED, "in_mes": "False", "in_snapshot": 1,
        "n_uses": "N/A", "first_used": "junk", "last_used": pd.NaT,
    }])

    rows = office._normalize(df, "k", FAMILY_KEYS["veritysem"].list_columns)

    assert rows == [{
        **VERITY_LISTED, "in_mes": False, "in_snapshot": True,
        "n_uses": 0, "first_used": "", "last_used": "",
    }]


@pytest.mark.parametrize("bad_dt", ["2026-W46-2", "20261110", "2026-11-1 "])
def test_a_non_calendar_dt_is_an_upstream_error(bad_dt):
    for columns, row in ((USAGE_COLUMNS, USAGE), (TOOL_MEAS_COLUMNS, TOOL_MEAS)):
        df = pd.DataFrame([{**row, "dt": bad_dt}])
        with pytest.raises(LookupError, match="no valid dt"):
            office._normalize(df, "k", columns)


def test_timestamp_text_is_normalized_to_one_sortable_form():
    df = pd.DataFrame([
        {**TOOL_MEAS, "start_tm": "2026-11-10T07:30:00", "end_tm": "2026-11-10 07:41:00.250"},
        {**TOOL_MEAS, "start_tm": "not a time"},
    ])

    rows = office._normalize(df, "k", TOOL_MEAS_COLUMNS)

    assert (rows[0]["start_tm"], rows[0]["end_tm"]) == (
        "2026-11-10 07:30:00", "2026-11-10 07:41:00",
    )
    # 형식이 아직 OFFICE-VERIFY 라서 못 읽는 값은 버리지 않고 그대로 둡니다.
    assert rows[1]["start_tm"] == "not a time"


def test_a_lot_without_an_end_has_zero_minutes():
    df = pd.DataFrame([{**TOOL_MEAS, "end_tm": pd.NaT, "dur_min": 11.0}])

    rows = office._normalize(df, "k", TOOL_MEAS_COLUMNS)

    assert (rows[0]["end_tm"], rows[0]["dur_min"]) == ("", 0.0)
