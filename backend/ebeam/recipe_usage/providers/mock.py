"""Deterministic Phase 1 adapter for recipe_usage (VeritySEM / Provision).

Office counterpart -- schema of record:
`docs/datatables/veritysem/recipe_usage.txt`. The loaders return rows in the
Redis keys' OWN column shape; `_shape.py` folds them into the contract for
both providers.

What this stands in for (user-confirmed 2026-11-12 unless marked):

    v3_df_verity_recipes / v3_df_provision_recipes            list keys
        one row per (eqp_id, recipe_id, fab_id). Real scale: 24,352 rows /
        55 tools / 9,451 recipes (VeritySEM), 27,386 / 54 / 11,040 (Provision).
        VeritySEM adds bool `in_mes` / `in_snapshot` (user-confirmed
        2026-11-30): residency rides on the list key, and a snapshot-only
        recipe is a row with in_mes=False. Provision has neither flag.
    v3_df_verity_recipe_usage / v3_df_provision_recipe_usage  usage keys
        one row per (dt, eqp_id, recipe_id). Real scale: 76,995 rows / 54
        tools / 2,220 recipes (VeritySEM), 27,358 / 53 / 1,708 (Provision).
        12 columns incl. float `meas_min_active` (user-confirmed 2026-11-30).
    v3_provision_unique_rcp_list                              resident hash
        Provision only now (name user-confirmed 2026-11-30): field = eqp_id,
        value = JSON array of recipe full names found on the tool. VeritySEM's
        `v3_verity_unique_rcp_list` is superseded by `in_snapshot`, so the
        VeritySEM mock answers {} for it.
    v3_df_verity_tool_meas                                    per-lot key
        VeritySEM only (user-confirmed 2026-11-30): one row per lot job,
        [dt, eqp_id, fac_id, fab_name, recipe_id, lot_id, start_tm, end_tm,
        dur_min]. Provision has no such key; its mock answers ().
    v3_verity_tool_meas_cursor / v3_df_verity_avail           not mocked
        The first is the tool_meas collector's checkpoint, the second is
        legacy and unused (both user-confirmed 2026-11-30). Neither is read,
        so neither has a loader here.

Properties copied from the office, each of which a tidier mock would hide:

* `(eqp_id, recipe_id)` is NOT unique in the list keys: some pairs appear
  under two `fab_id`s. `fab_id` is MES history and includes C2 / X1, which are
  no `fab_name`.
* VeritySEM `recipe_id` is `<TYPE>/<DEVICE>/<LAYER>/<JOB>` (DEVICE is the
  product, JOB the recipe name; user-confirmed 2026-12-16) -- except for a
  handful that do not have exactly 3 slashes (10 rows at the office). Provision
  is `<ProductID>/<LayerID>/<RecipeName>` and ships those three as columns.
* The roster's `fac_id=R3, fab_name=R4` tools are kept as they are.
* The latest `dt` is YESTERDAY; today never exists. The loaded partitions span
  90 days but the rows start later and the first days hold 1-2 rows each.
* `fail_runs == runs` rows are common, and a run with no JobEnd contributes
  `meas_min` 0. No nulls; `meas_min` and `meas_min_active` are the only
  floats (and `dur_min` in tool_meas).
* Every usage `(eqp_id, recipe_id)` is also in the list key, the list key's
  `n_uses` is never below the runs in the usage key, and a recipe absent from
  the usage key was last used before the partitions start.
* One roster tool has no usage row at all: it must still appear, with zeros.
* VeritySEM list rows come in all three flag states: MES only, MES + on the
  tool, and snapshot only (in_mes=False).

Where this deliberately differs or guesses:

* Scale is a few hundred recipes per family, not ~10k.
* OFFICE-VERIFY: an in_mes=False row carries n_uses 0 and empty
  first_used / last_used, and its fab_id is the tool's fab_name. `_shape`
  ignores those three columns on such rows whatever they hold.
* OFFICE-VERIFY: `meas_min_active` is 60-92% of each run's minutes. Only the
  column name and its float type are confirmed; the share, and that it stays
  below `meas_min`, are invented. Nothing outside this mock relies on it.
* OFFICE-VERIFY: tool_meas has exactly one row per usage `runs`, placed between
  that day's first_start and last_start; dt is the start date; a run without
  JobEnd has end_tm "" and dur_min 0.0; about 12% of runs re-measure the
  previous lot; lot ids look like "M04194.3". All of this is guessed.
* OFFICE-VERIFY: `first_used` / `last_used` / `first_start` / `last_start`
  are written `YYYY-MM-DD HH:MM:SS`. The office note says "HH:MMSS".
* OFFICE-VERIFY: a row's `fab_id` usually equals the tool's `fab_name`. Only
  "C2 and X1 exist and are not fab_names" is confirmed.
* OFFICE-VERIFY: VeritySEM tools whose roster `veridity` is not "On" never
  have in_snapshot=True. The snapshot is parsed from `Veridity/Reports/*.KLA`;
  which tools it actually misses is unknown.
* The recipe vocabulary and every number are fabricated.

Like recipe_tat's ANCHOR_TIME, the anchor is the wall clock at module load, so
a dev server left running over midnight keeps yesterday's "yesterday".
"""

from __future__ import annotations

import random
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from typing import NamedTuple

from backend.ebeam._tool_specs import model_to_tool_type
from backend.ebeam.recipe_usage.contracts import AmatToolType
from backend.ebeam.recipe_usage.providers._shape import (
    SPLIT_COLUMNS,
    ListRow,
    ToolMeasRow,
    UsageRow,
)
from backend.sem_list.providers.mock import get_sem_list


__all__ = [
    "ANCHOR_DATE", "load_list_rows", "load_resident", "load_tool_meas_rows",
    "load_usage_rows",
]

KST = timezone(timedelta(hours=9), "KST")
ANCHOR_DATE = datetime.now(KST).date() - timedelta(days=1)

N_RECIPES = 240
N_TOOL_ONLY = 16          # resident on a tool, never started via MES (real: ~7%)
N_BOTH = 28               # in the list key AND resident (real: ~11%)
PARTITION_DAYS = 90
FIRST_ROW_DAYS_AGO = 74   # rows start later than the partitions do
SPARSE_HEAD_DAYS = 15     # ... and the first days are nearly empty
STRAY_FAB_IDS = ("C2", "X1")

_PRODUCTS = ("4S8", "5T2", "7H1", "3D9", "6K4", "8V3")
_LAYERS = ("CBL", "POM", "WL", "BL", "SN", "GATE", "M0", "M1", "VIA", "ACT")
_STEPS = ("C0A", "D1B", "E2A", "F0C")
_OPTIONS = ("UPH_4P", "STD", "HR_2P", "FULL")
_PROVISION_NAMES = ("AVIS", "CDU", "OVL_CHK", "PROFILE", "INLINE", "MON")
_VERITY_TYPES = ("FI", "DI", "AEI", "ADI", "MON")
_VERITY_DEVICES = ("S2", "T5", "H7", "D9", "K4", "V3")
# The office has ids like these: fewer or more than 3 slashes. The catalog
# leaves product / layer / recipe name blank for them instead of splitting.
_VERITY_ODD_IDS = ("MON/S2/DAILY", "MON/T5/WEEKLY", "FI/S2/POM/S2_POM/REWORK", "DI/H7/BL/H7_BL/V2/OLD")


class _Raw(NamedTuple):
    list_rows: tuple[ListRow, ...]
    usage_rows: tuple[UsageRow, ...]
    resident: dict[str, list[str]]
    tool_meas: tuple[ToolMeasRow, ...]


def _stamp(moment: datetime) -> str:
    return moment.strftime("%Y-%m-%d %H:%M:%S")


def _recipes(tool_type: AmatToolType, rng: random.Random) -> list[dict[str, str]]:
    """Recipe ids, with the Provision split columns the list key carries."""
    odd_ids = _VERITY_ODD_IDS if tool_type == "veritysem" else ()
    recipes: dict[str, dict[str, str]] = {}
    while len(recipes) < N_RECIPES - len(odd_ids):
        layer = rng.choice(_LAYERS)
        if tool_type == "provision":
            product = rng.choice(_PRODUCTS)
            layer_id = f"{product}_{layer}_{rng.choice(_STEPS)}_{rng.choice(_OPTIONS)}"
            name = rng.choice(_PROVISION_NAMES)
            recipes[f"{product}/{layer_id}/{name}"] = dict(
                zip(SPLIT_COLUMNS, (product, layer_id, name), strict=True)
            )
        else:
            device = rng.choice(_VERITY_DEVICES)
            job = f"{device}_{layer}" + rng.choice(("", "", "_V2", "_HR"))
            recipes[f"{rng.choice(_VERITY_TYPES)}/{device}/{layer}/{job}"] = {}
    # Last, so they land among the MES recipes: the odd ids are list-key rows.
    recipes.update({recipe_id: {} for recipe_id in odd_ids})
    return [{"recipe_id": recipe_id, **split} for recipe_id, split in recipes.items()]


_LOT_LETTERS = "ABDMPT"


def _lots(
    usage: UsageRow, minutes: list[float], no_jobend: int, side: random.Random
) -> list[ToolMeasRow]:
    """One lot job per run, between the usage row's first and last start.

    A run without JobEnd has no end on the tool either (OFFICE-VERIFY), and a
    re-measure re-runs the previous lot.
    """
    runs = usage["runs"]
    first = datetime.fromisoformat(usage["first_start"])
    last = datetime.fromisoformat(usage["last_start"])
    span = int((last - first).total_seconds())
    starts = [first, *sorted(
        first + timedelta(seconds=side.randint(0, span)) for _ in range(runs - 2)
    ), last][:runs]
    durations: list[float | None] = [*minutes, *([None] * no_jobend)]
    side.shuffle(durations)
    lots: list[ToolMeasRow] = []
    lot_id = ""
    for start, duration in zip(starts, durations, strict=True):
        if not lot_id or side.random() > 0.12:
            lot_id = f"{side.choice(_LOT_LETTERS)}{side.randrange(10**5):05d}.{side.randint(1, 3)}"
        lots.append(ToolMeasRow(
            dt=usage["dt"], eqp_id=usage["eqp_id"], fac_id=usage["fac_id"],
            fab_name=usage["fab_name"], recipe_id=usage["recipe_id"], lot_id=lot_id,
            start_tm=_stamp(start),
            end_tm="" if duration is None else _stamp(start + timedelta(minutes=duration)),
            dur_min=0.0 if duration is None else round(duration, 2),
        ))
    return lots


def _usage_row(
    tool: dict, recipe_id: str, day: date, rng: random.Random
) -> tuple[UsageRow, list[ToolMeasRow]]:
    runs = rng.randint(1, 12)
    roll = rng.random()
    if roll < 0.18:
        fail_runs = runs
    elif roll < 0.30 and runs > 1:
        fail_runs = rng.randint(1, runs - 1)
    else:
        fail_runs = 0
    # Most failures are a missing JobEnd, which records 0 minutes; the rest
    # ended but were not adopted by MES and keep their time. A day where
    # nothing finished is usually one cause, hence a whole row at 0 minutes.
    if fail_runs == runs and rng.random() < 0.75:
        no_jobend = runs
    else:
        no_jobend = sum(1 for _ in range(fail_runs) if rng.random() < 0.8)
    minutes = [rng.uniform(3, 45) for _ in range(runs - no_jobend)]
    # A side stream, so adding columns never re-rolls the rows after this one.
    side = random.Random(f"{day}:{tool['eqp_id']}:{recipe_id}")
    # OFFICE-VERIFY: the active share of a job's minutes is fabricated.
    active = [m * side.uniform(0.6, 0.92) for m in minutes]
    midnight = datetime.combine(day, datetime.min.time())
    first, last = sorted(rng.randrange(86400) for _ in range(2))
    if runs == 1:
        last = first
    row = UsageRow(
        dt=day.isoformat(),
        eqp_id=tool["eqp_id"],
        fac_id=tool["fac_id"],
        fab_name=tool["fab_name"],
        recipe_id=recipe_id,
        runs=runs,
        wafers=sum(rng.randint(1, 25) for _ in range(runs)),
        meas_min=round(sum(minutes, 0.0), 2),
        meas_min_active=round(sum(active, 0.0), 2),
        fail_runs=fail_runs,
        first_start=_stamp(midnight + timedelta(seconds=first)),
        last_start=_stamp(midnight + timedelta(seconds=last)),
    )
    return row, _lots(row, minutes, no_jobend, side)


@lru_cache(maxsize=None)
def _generate(tool_type: AmatToolType) -> _Raw:
    rng = random.Random(f"recipe_usage:{tool_type}")
    # Same rule as the roster the responses are built from: this family only,
    # first row per eqp_id (the sem_list mock repeats a few ids).
    by_id: dict[str, dict] = {}
    for row in get_sem_list():
        if model_to_tool_type(row["eqp_model_cd"]) == tool_type:
            by_id.setdefault(row["eqp_id"], row)
    tools = [by_id[eqp_id] for eqp_id in sorted(by_id)]
    idle_tool = tools[-1]["eqp_id"]
    fab_names = sorted({tool["fab_name"] for tool in tools})

    recipes = _recipes(tool_type, rng)
    tool_only = recipes[:N_TOOL_ONLY]
    in_mes = recipes[N_TOOL_ONLY:]
    both = {recipe["recipe_id"] for recipe in in_mes[:N_BOTH]}

    # (tool, recipe) pairs the list key knows, and which of them ran recently.
    pairs: list[tuple[dict, dict, float]] = []
    for recipe in in_mes:
        active = rng.random() < 0.25
        for tool in rng.sample(tools, rng.choice((1, 1, 2, 2, 3, 4))):
            running = active and tool["eqp_id"] != idle_tool and rng.random() < 0.8
            pairs.append((tool, recipe, rng.uniform(0.15, 0.7) if running else 0.0))

    first_day = ANCHOR_DATE - timedelta(days=FIRST_ROW_DAYS_AGO)
    partition_start = datetime.combine(
        ANCHOR_DATE - timedelta(days=PARTITION_DAYS - 1), datetime.min.time()
    )
    running_pairs = [pair for pair in pairs if pair[2]]
    usage: dict[tuple[str, str, str], UsageRow] = {}
    lots: dict[tuple[str, str, str], list[ToolMeasRow]] = {}
    for offset in range(FIRST_ROW_DAYS_AGO + 1):
        day = first_day + timedelta(days=offset)
        if offset < SPARSE_HEAD_DAYS:
            todays = rng.sample(running_pairs, rng.randint(1, 2))
        else:
            todays = [pair for pair in running_pairs if rng.random() < pair[2]]
        for tool, recipe, _rate in todays:
            row, row_lots = _usage_row(tool, recipe["recipe_id"], day, rng)
            usage[(row["dt"], row["eqp_id"], row["recipe_id"])] = row
            lots[(row["dt"], row["eqp_id"], row["recipe_id"])] = row_lots
    usage_rows = tuple(usage[key] for key in sorted(usage))
    tool_meas = tuple(lot for key in sorted(lots) for lot in lots[key])

    recent: dict[tuple[str, str], list[UsageRow]] = {}
    for row in usage_rows:
        recent.setdefault((row["eqp_id"], row["recipe_id"]), []).append(row)

    list_rows: list[ListRow] = []
    for tool, recipe, _rate in pairs:
        runs = recent.get((tool["eqp_id"], recipe["recipe_id"]), [])
        n_uses = sum(row["runs"] for row in runs) + rng.randint(0 if runs else 1, 400)
        first_used = partition_start - timedelta(seconds=rng.randrange(86400, 800 * 86400))
        last_used = (
            max(row["last_start"] for row in runs) if runs
            else _stamp(first_used + (partition_start - first_used) * rng.random())
        )
        base = {
            "eqp_id": tool["eqp_id"],
            "fac_id": tool["fac_id"],
            "fab_name": tool["fab_name"],
            **recipe,
        }
        other_fab_ids = [*STRAY_FAB_IDS, *(f for f in fab_names if f != tool["fab_name"])]
        roll = rng.random()
        if roll < 0.10 and n_uses > 1:
            # The same (tool, recipe) under two fab_ids: the earlier history
            # sits under the other one.
            earlier = rng.randint(1, n_uses - 1)
            handover = first_used + (partition_start - first_used) * rng.random()
            list_rows.append(ListRow(
                **base, fab_id=rng.choice(other_fab_ids), n_uses=earlier,
                first_used=_stamp(first_used), last_used=_stamp(handover),
            ))
            list_rows.append(ListRow(
                **base, fab_id=tool["fab_name"], n_uses=n_uses - earlier,
                first_used=_stamp(handover), last_used=max(last_used, _stamp(handover)),
            ))
        else:
            list_rows.append(ListRow(
                **base,
                fab_id=rng.choice(STRAY_FAB_IDS) if roll < 0.14 else tool["fab_name"],
                n_uses=n_uses, first_used=_stamp(first_used), last_used=last_used,
            ))

    resident: dict[str, set[str]] = {
        tool["eqp_id"]: set() for tool in tools
        if tool_type != "veritysem" or tool.get("veridity") == "On"
    }
    hosts = [tool for tool in tools if tool["eqp_id"] in resident]
    for tool, recipe, _rate in pairs:
        if recipe["recipe_id"] in both and tool["eqp_id"] in resident:
            resident[tool["eqp_id"]].add(recipe["recipe_id"])
    snapshot_only: list[tuple[dict, dict]] = []
    for recipe in tool_only:
        for tool in rng.sample(hosts, rng.randint(1, 3)):
            resident[tool["eqp_id"]].add(recipe["recipe_id"])
            snapshot_only.append((tool, recipe))

    if tool_type == "provision":
        return _Raw(
            tuple(list_rows),
            usage_rows,
            {eqp_id: sorted(recipe_ids) for eqp_id, recipe_ids in resident.items()},
            (),  # Provision has no tool_meas key.
        )

    # VeritySEM: the same residency rides on the list key as in_snapshot, and a
    # snapshot-only recipe is a list row with in_mes=False. The hash is gone.
    for row in list_rows:
        row["in_mes"] = True
        row["in_snapshot"] = row["recipe_id"] in resident.get(row["eqp_id"], ())
    for tool, recipe in snapshot_only:
        list_rows.append(ListRow(
            eqp_id=tool["eqp_id"], fac_id=tool["fac_id"], fab_name=tool["fab_name"],
            fab_id=tool["fab_name"], recipe_id=recipe["recipe_id"],
            n_uses=0, first_used="", last_used="", in_mes=False, in_snapshot=True,
        ))
    return _Raw(tuple(list_rows), usage_rows, {}, tool_meas)


def load_list_rows(tool_type: AmatToolType) -> tuple[ListRow, ...]:
    return _generate(tool_type).list_rows


def load_usage_rows(tool_type: AmatToolType) -> tuple[UsageRow, ...]:
    return _generate(tool_type).usage_rows


def load_resident(tool_type: AmatToolType) -> dict[str, list[str]]:
    return _generate(tool_type).resident


def load_tool_meas_rows(tool_type: AmatToolType) -> tuple[ToolMeasRow, ...]:
    return _generate(tool_type).tool_meas
