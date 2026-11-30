# TEMPLATE — copy to office.py at the office, then run. office.py is
# gitignored (backend/**/providers/office.py); this office_example.py
# is the tracked skeleton and the source of truth — edit it at home.
"""Phase 2/3 adapter for the AMAT recipe keys (Redis). NEVER RUN AT THE OFFICE YET.

Written at home from `docs/datatables/veritysem/recipe_usage.txt`
(user-confirmed 2026-11-12, schema refreshed 2026-11-30); nothing here has
touched the real keys.

This adapter only READS and NORMALIZES. It returns each key in its own column
shape and `data.py` + `providers/_shape.py` do every aggregation, the roster
join (`sem_list`) and the fab scoping -- so do not filter or sum here.

Sources per family (names in `_shape.FAMILY_KEYS`):

* list key   -- DataFrame, one row per (eqp_id, recipe_id, fab_id). VeritySEM
  adds bool `in_mes` / `in_snapshot`, normalized from numpy bool, 0/1,
  "True"/"False" text or null (null -> False).
* usage key  -- DataFrame, one row per (dt, eqp_id, recipe_id), incl. float
  `meas_min_active`.
* resident   -- Provision only: hash, field = eqp_id, value = JSON array of
  recipe full names. Its refresh is not guaranteed, so a missing or empty hash
  is an empty mapping, not an error. VeritySEM's hash is superseded by
  `in_snapshot` and not read (`FAMILY_KEYS` has None for it).
* tool_meas  -- VeritySEM only: DataFrame `v3_df_verity_tool_meas`, one row
  per lot job. Provision has none.
* `tools_in_rcp_{fab}` is documented and deliberately not read: it is the
  residency inverted. `v3_verity_tool_meas_cursor` (a collector checkpoint)
  and `v3_df_verity_avail` (legacy) are not read either.

OFFICE-VERIFY, in the order worth checking on the first run (`python -m
backend.ebeam.recipe_usage.providers.office` prints all of it):

1. The two DataFrame keys are parquet like `v3_df_sem_list`
   (`read_dataframe` also accepts JSON / pickle, so this fails soft).
2. VeritySEM in_mes=False rows: the smoke run prints their n_uses / dates.
   `_shape` ignores both on such rows; confirm they are 0 / empty.
3. `meas_min_active <= meas_min` on every usage row (printed as a count).
4. tool_meas rows per (dt, eqp_id, recipe_id) vs the usage key's `runs`, and
   how many lots have no end_tm (both printed).
5. The time columns are text. A datetime column is handled too and comes out
   as `YYYY-MM-DD HH:MM:SS`, the format the mock uses.

Null handling: the office note says the usage keys are null-free. This adapter
does not rely on it -- NaN/None become ""/0 and a row without an eqp_id or a
recipe_id is dropped, because neither can be keyed.

Connection settings come from ``REDIS_HOST`` / ``REDIS_PORT`` /
``REDIS_PASSWORD`` in ``backend/.env``. `sem_list` must resolve to office
too (`_OFFICE_DEPENDENCIES`): the roster is the join for every row here.
"""

from __future__ import annotations

import json
import math
from datetime import datetime
from typing import Callable

import pandas as pd

from backend._runtime.office_redis import (
    read_dataframe,
    redis_client,
    redis_text,
)
from backend.ebeam.recipe_usage.contracts import AmatToolType
from backend.ebeam.recipe_usage.providers._shape import (
    FAMILY_KEYS,
    TOOL_MEAS_COLUMNS,
    USAGE_COLUMNS,
    ListRow,
    ToolMeasRow,
    UsageRow,
    parse_day,
)


def _is_missing(value) -> bool:
    try:
        return bool(pd.isna(value))
    except (TypeError, ValueError):
        return False


def _text(value) -> str:
    return "" if _is_missing(value) else str(value).strip()


# A blank text cell counts as missing, like NaN: pd.isna("") is False, so a
# text-typed count column with one empty cell would otherwise raise ValueError.
def _int(value) -> int:
    return int(_float(value))


# NaN / None / blank are missing -> 0. "NaN" or "inf" TEXT and a numeric inf are
# not a missing cell but a broken one, and would serialize as bare NaN/Infinity
# (invalid JSON) -- so they raise like any other unreadable count.
def _float(value) -> float:
    if _text(value) == "":
        return 0.0
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(value)
    return number


_TRUE = {"true", "t", "1", "1.0", "y", "yes"}
_FALSE = {"false", "f", "0", "0.0", "n", "no", ""}


# numpy bool, 0/1, "True"/"False" text and nulls all arrive here. A null flag
# is False: the row then counts only for the flag that is set.
def _bool(value) -> bool:
    text = _text(value).lower()
    if text in _TRUE:
        return True
    if text in _FALSE:
        return False
    raise ValueError(value)


def _coerce(key: str, column: str, value):
    try:
        return _COERCE.get(column, _text)(value)
    except (TypeError, ValueError, OverflowError) as exc:
        # Bare LookupError (a JSON 502 naming the key), not a 500: the writer
        # put something non-numeric where a count belongs.
        raise LookupError(
            f"Redis key {key!r} column {column!r} has an unreadable value {value!r}"
        ) from exc


_STAMP = "%Y-%m-%d %H:%M:%S"


# One sortable text form, whatever arrived: lots are sorted and capped on it.
# Text that is no ISO timestamp is kept as-is rather than dropped -- the exact
# office format is still OFFICE-VERIFY.
def _stamp(value) -> str:
    if hasattr(value, "strftime") and not _is_missing(value):
        return value.strftime(_STAMP)
    text = _text(value)
    try:
        return datetime.fromisoformat(text).strftime(_STAMP) if text else ""
    except ValueError:
        return text


# Never re-parsed: a dt that is not literally YYYY-MM-DD must fail _is_date.
def _day(value) -> str:
    if hasattr(value, "strftime") and not _is_missing(value):
        return value.strftime("%Y-%m-%d")
    return _text(value)


def _is_date(text: str) -> bool:
    try:
        parse_day(text)
    except ValueError:
        return False
    return True


# Anything not named here is text.
_COERCE: dict[str, Callable] = {
    "n_uses": _int,
    "runs": _int,
    "wafers": _int,
    "fail_runs": _int,
    "meas_min": _float,
    "meas_min_active": _float,
    "dur_min": _float,
    "in_mes": _bool,
    "in_snapshot": _bool,
    "dt": _day,
    "first_used": _stamp,
    "last_used": _stamp,
    "first_start": _stamp,
    "last_start": _stamp,
    "start_tm": _stamp,
    "end_tm": _stamp,
}


# A VeritySEM in_mes=False row is no MES evidence: _shape ignores these three,
# so whatever junk they hold must not fail the whole key.
_MES_ONLY = {"n_uses": 0, "first_used": "", "last_used": ""}


def _normalize(df: pd.DataFrame, key: str, columns: tuple[str, ...]) -> list[dict]:
    """DataFrame -> rows with exactly `columns`, typed, unkeyable rows dropped."""
    missing = set(columns) - set(df.columns)
    if missing:
        # Bare LookupError: the app factory answers a JSON 502 for it.
        raise LookupError(
            f"Redis key {key!r} DataFrame is missing columns: {sorted(missing)} "
            f"(got {sorted(df.columns)})"
        )
    rows = []
    for record in df[list(columns)].to_dict(orient="records"):
        skipped = (
            _MES_ONLY
            if "in_mes" in record and not _coerce(key, "in_mes", record["in_mes"])
            else {}
        )
        row = {
            column: skipped[column] if column in skipped else _coerce(key, column, value)
            for column, value in record.items()
        }
        if not (row["eqp_id"] and row["recipe_id"]):
            continue
        if "end_tm" in row and not row["end_tm"]:
            # The contract: no end, no minutes -- the same as the mock.
            row["dur_min"] = 0.0
        if "dt" in row and not _is_date(row["dt"]):
            # A usage row without a date would surface as data_start == "".
            raise LookupError(
                f"Redis key {key!r} has a usage row with no valid dt "
                f"(eqp_id={row['eqp_id']!r}, recipe_id={row['recipe_id']!r})"
            )
        rows.append(row)
    return rows


# ponytail: every request re-reads and re-parses the whole key (the largest is
# ~77k rows). Add `_office_search.ttl_cache` here if the status page feels slow;
# the keys change once a day.
def _load(key: str, columns: tuple[str, ...]) -> list[dict]:
    raw = redis_client().get(key)
    if raw is None:
        raise LookupError(
            f"Redis key {key!r} not found — check REDIS_HOST/REDIS_PORT/"
            "REDIS_PASSWORD in backend/.env and that the daily recipe job "
            "has populated the key."
        )
    return _normalize(read_dataframe(raw, key), key, columns)


def load_list_rows(tool_type: AmatToolType) -> list[ListRow]:
    keys = FAMILY_KEYS[tool_type]
    return _load(keys.list_key, keys.list_columns)


def load_usage_rows(tool_type: AmatToolType) -> list[UsageRow]:
    return _load(FAMILY_KEYS[tool_type].usage_key, USAGE_COLUMNS)


def load_tool_meas_rows(tool_type: AmatToolType) -> list[ToolMeasRow]:
    key = FAMILY_KEYS[tool_type].tool_meas_key
    # Provision has no such key; data.get_lots refuses it before calling here.
    return _load(key, TOOL_MEAS_COLUMNS) if key else []


def _parse_resident(raw: dict) -> dict[str, list[str]]:
    """`hgetall` result -> {eqp_id: [recipe_id, ...]}; unparseable fields skipped."""
    resident: dict[str, list[str]] = {}
    for field, value in raw.items():
        try:
            recipe_ids = json.loads(redis_text(value))
        except ValueError:
            continue
        if isinstance(recipe_ids, list):
            resident[redis_text(field).strip()] = [
                str(recipe_id).strip() for recipe_id in recipe_ids
                if str(recipe_id).strip()
            ]
    return resident


def load_resident(tool_type: AmatToolType) -> dict[str, list[str]]:
    name = FAMILY_KEYS[tool_type].resident_hash
    # VeritySEM: in_snapshot on the list key replaced the hash; not read.
    return _parse_resident(redis_client().hgetall(name)) if name else {}


if __name__ == "__main__":
    from collections import Counter

    for family, family_keys in FAMILY_KEYS.items():
        listed = load_list_rows(family)
        used = load_usage_rows(family)
        on_tool = load_resident(family)
        days = sorted({row["dt"] for row in used})
        print(f"== {family}")
        print(f"  {family_keys.list_key}: {len(listed)} rows, "
              f"{len({r['eqp_id'] for r in listed})} tools, "
              f"{len({r['recipe_id'] for r in listed})} recipes")
        print(f"    slashes per recipe_id: {dict(Counter(r['recipe_id'].count('/') for r in listed))}")
        if "in_mes" in family_keys.list_columns:
            flags = Counter((r["in_mes"], r["in_snapshot"]) for r in listed)
            print(f"    (in_mes, in_snapshot): {dict(flags)}")
            snapshot_only = [r for r in listed if not r["in_mes"]]
            print(f"    in_mes=False n_uses: {dict(Counter(r['n_uses'] for r in snapshot_only).most_common(5))}, "
                  f"first_used set on {sum(1 for r in snapshot_only if r['first_used'])}")
        print(f"    sample: {listed[:1]}")
        print(f"  {family_keys.usage_key}: {len(used)} rows, dt {days[:1]} .. {days[-1:]}")
        print(f"    meas_min_active > meas_min on "
              f"{sum(1 for r in used if r['meas_min_active'] > r['meas_min'])} rows; "
              f"sum {sum(r['meas_min_active'] for r in used):.0f} / {sum(r['meas_min'] for r in used):.0f} min")
        print(f"    sample: {used[:1]}")
        if family_keys.resident_hash:
            print(f"  {family_keys.resident_hash}: {len(on_tool)} tools, "
                  f"{len({r for ids in on_tool.values() for r in ids})} recipes")
        if family_keys.tool_meas_key:
            lots = load_tool_meas_rows(family)
            per_key = Counter((r["dt"], r["eqp_id"], r["recipe_id"]) for r in lots)
            runs = {(r["dt"], r["eqp_id"], r["recipe_id"]): r["runs"] for r in used}
            print(f"  {family_keys.tool_meas_key}: {len(lots)} rows, "
                  f"{len({r['eqp_id'] for r in lots})} tools, "
                  f"dt {min((r['dt'] for r in lots), default=None)} .. {max((r['dt'] for r in lots), default=None)}")
            print(f"    lots == runs on {sum(1 for k, n in per_key.items() if runs.get(k) == n)} "
                  f"of {len(per_key)} (dt, eqp_id, recipe_id); no end_tm on "
                  f"{sum(1 for r in lots if not r['end_tm'])}")
            print(f"    sample: {lots[:1]}")
