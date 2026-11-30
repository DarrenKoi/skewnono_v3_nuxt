"""Mock for the AMAT H/W monitor indices `verity_hw_monitor` / `provision_hw_monitor`.

Stands in for (schema of record: docs/datatables/veritysem/verity_hw_monitor.txt
and docs/datatables/provision/provision_hw_monitor.txt):

* One doc = (eqp_id, family, ts), ts on a 10-minute grid, offset-less KST wall
  clock (user-confirmed 2026-11-30). Emitted here as ``YYYY-MM-DDTHH:MM:SS``;
  the exact stored string is OFFICE-VERIFY.
* keyword ``eqp_id``, ``fab_name``, ``eqp_model_cd``, ``family``; date ``ts``,
  ``os_inserted``; long ``n_lines``, ``n_bad``; keyword[] ``unknown``
  (user-confirmed 2026-11-30). Only ``ts``/``n_lines``/``n_bad`` reach the
  page, so the rest is not fabricated here.
* Params ride on dynamic suffix templates: ``<param>_avg/_min/_max`` double,
  ``<param>_last`` keyword, ``<param>_changes`` long (user-confirmed
  2026-11-30). Whether every param gets all five is OFFICE-VERIFY; this mock
  splits them into numeric params (avg/min/max) and state params
  (last/changes), and the office adapter accepts any mix.
* Families. VeritySEM: Mec.GunVacuum, Mec.Hvps, Mec.Lcpm, Mec.Ucpm,
  Mec.eChuck, THM.FacilitiesLog (user-confirmed 2026-11-30; the user typed
  "Mec,eChuck", so the exact ``Mec.eChuck`` spelling is OFFICE-VERIFY).
  Provision: one family, "VDC status", with 21 params (user-confirmed
  2026-11-30; whether ``family`` holds exactly "VDC status" with the space is
  OFFICE-VERIFY).

Fabricated, all OFFICE-VERIFY: every param NAME below (the user knows the
families, not their params), the base values and spreads, which tools report
which families (here every tool of the index's family reports all of them),
the ~1% of docs that omit a param, the offline hours, and what ``n_lines`` /
``n_bad`` count (assumed: log lines aggregated into the slot / lines that
failed to parse).

Roster: a tool answers only if the sem_list mock lists it under this index's
family, the way the office term query matches nothing for any other eqp_id.
Which slots have a doc, and its n_lines / n_bad, are seeded per (eqp, family,
day) — document identity — and the catalog lists a family only if the window
holds one of those docs, as the office terms agg does. Param values are
seeded per (eqp, family, param, day), so overlapping windows agree.
"""

from __future__ import annotations

import hashlib
import math
import random
from datetime import datetime, timedelta

from backend.ebeam._tool_specs import model_to_tool_type, resolve_tool_type_from_slug
from backend.ebeam.hardware.contracts import HwMonitorFamily, HwMonitorPoint


SLOT = timedelta(minutes=10)
MAX_POINTS = 5000  # same cap as the office adapter

# (name, base) for numeric params; (name, states) for state params.
# Every name and value here is fabricated — OFFICE-VERIFY.
_Numeric = tuple[str, float]
_State = tuple[str, tuple[str, ...]]

FAMILIES: dict[str, dict[str, tuple[list[_Numeric], list[_State]]]] = {
    "veritysem": {
        "Mec.GunVacuum": (
            [("GunPressure", 1.8e-7), ("ColumnPressure", 4.5e-5),
             ("ChamberPressure", 3.2e-4), ("IonPumpCurrent", 0.85)],
            [("GunValve", ("Open", "Closed"))],
        ),
        "Mec.Hvps": (
            [("AccVoltage", 800.0), ("ExtractorVoltage", 4500.0),
             ("SuppressorVoltage", -300.0), ("EmissionCurrent", 180.0),
             ("FilamentCurrent", 2.3)],
            [("HvpsState", ("ON", "STANDBY"))],
        ),
        "Mec.Lcpm": (
            [("Condenser1Current", 1.42), ("Condenser2Current", 0.97),
             ("ObjectiveCurrent", 2.65), ("StigmatorX", 0.012),
             ("StigmatorY", -0.008)],
            [],
        ),
        "Mec.Ucpm": (
            [("UpperDeflectorX", 0.35), ("UpperDeflectorY", -0.21),
             ("AlignCoilX", 0.064), ("AlignCoilY", 0.051),
             ("BlankerVoltage", 12.0)],
            [],
        ),
        "Mec.eChuck": (
            [("ChuckVoltagePos", 1500.0), ("ChuckVoltageNeg", -1500.0),
             ("LeakageCurrent", 0.42), ("ChuckTemp", 23.1)],
            [("ClampState", ("Clamped", "Released"))],
        ),
        "THM.FacilitiesLog": (
            [("CleanroomTemp", 22.5), ("Humidity", 45.0),
             ("CoolingWaterTemp", 18.0), ("CoolingWaterFlow", 4.2),
             ("CdaPressure", 0.55), ("ExhaustPressure", -120.0)],
            [],
        ),
    },
    "provision": {
        "VDC status": (
            [("Vdc_P3V3", 3.3), ("Vdc_P1V8", 1.8), ("Vdc_P5V", 5.0),
             ("Vdc_P12V", 12.0), ("Vdc_N12V", -12.0), ("Vdc_P15V", 15.0),
             ("Vdc_N15V", -15.0), ("Vdc_P24V", 24.0), ("Vdc_P48V", 48.0),
             ("Idc_P5V", 3.1), ("Idc_P12V", 1.7), ("Idc_P24V", 4.4),
             ("Idc_P48V", 2.2), ("PsuTemp1", 38.5), ("PsuTemp2", 41.0),
             ("FanSpeed1", 3200.0), ("FanSpeed2", 3150.0),
             ("Ripple_P24V", 0.045)],
            [("PsuStatus", ("OK", "WARN")), ("InterlockStatus", ("CLOSED", "OPEN")),
             ("AcInputStatus", ("NORMAL", "LOW"))],
        ),
    },
}


def _seed(*parts: object) -> int:
    digest = hashlib.md5("|".join(map(str, parts)).encode("utf-8")).hexdigest()
    return int(digest[:8], 16)


def _roster_has(tool_slug: str, eqp_id: str) -> bool:
    # Imported here: sem_list's mock is heavy and only this path needs it.
    from backend.sem_list.providers.mock import get_sem_list

    wanted = resolve_tool_type_from_slug(tool_slug)
    return any(
        row["eqp_id"] == eqp_id and model_to_tool_type(row["eqp_model_cd"]) == wanted
        for row in get_sem_list()
    )


def _day_docs(eqp_id: str, family: str, day: datetime) -> dict[int, tuple[int, int]]:
    """slot index -> (n_lines, n_bad) for the docs that exist that day.

    Document-level, so seeded by (eqp, family, day) only: n_lines / n_bad are
    fields of the doc, identical whichever param the page asks for, and the
    offline hours (no doc at all) are shared by the catalog and the series.
    """
    rng = random.Random(_seed(eqp_id, family, day.date(), "doc"))
    dead_hours = {h for h in range(24) if rng.random() < 0.02}
    lines_base = 12 if family.startswith("THM.") else 60
    docs: dict[int, tuple[int, int]] = {}
    for k in range(144):
        n_lines = max(1, int(rng.gauss(lines_base, lines_base * 0.1)))
        n_bad = rng.choice((1, 2, 3)) if rng.random() < 0.03 else 0
        if (k // 6) not in dead_hours:
            docs[k] = (n_lines, n_bad)
    return docs


def _days(start: datetime, end: datetime):
    day = datetime(start.year, start.month, start.day)
    while day <= end:
        yield day
        day += timedelta(days=1)


def _has_doc(eqp_id: str, family: str, start: datetime, end: datetime) -> bool:
    return any(
        start <= day + k * SLOT <= end
        for day in _days(start, end)
        for k in _day_docs(eqp_id, family, day)
    )


def build_hw_monitor_catalog(
    tool_slug: str, eqp_id: str, start: datetime, end: datetime
) -> list[HwMonitorFamily]:
    """Families with at least one doc in the window, as the office terms agg
    over (eqp_id, ts range) would return."""
    families = FAMILIES.get(tool_slug)
    if not families or not _roster_has(tool_slug, eqp_id):
        return []
    return [
        {
            "family": family,
            "params": sorted(
                [{"name": n, "kind": "numeric"} for n, _ in numeric]
                + [{"name": n, "kind": "state"} for n, _ in states],
                key=lambda p: p["name"],
            ),
        }
        for family, (numeric, states) in sorted(families.items())
        if _has_doc(eqp_id, family, start, end)
    ]


def _day_points(tool_slug: str, eqp_id: str, family: str, param: str, day: datetime) -> list[HwMonitorPoint]:
    numeric, states = FAMILIES[tool_slug][family]
    base = dict(numeric).get(param)
    state_values = dict(states).get(param)
    docs = _day_docs(eqp_id, family, day)
    rng = random.Random(_seed(eqp_id, family, param, day.date()))
    # Tool-to-tool offset is per tool, not per day.
    offset = random.Random(_seed(eqp_id, family, param)).uniform(-0.02, 0.02)
    points: list[HwMonitorPoint] = []
    state = state_values[0] if state_values else None
    for k in range(144):
        ts = day + k * SLOT
        present = rng.random() >= 0.01
        values: dict = {}
        if base is not None:
            days = (ts - datetime(2026, 1, 1)).total_seconds() / 86400
            center = base * (1 + offset + 0.004 * math.sin(2 * math.pi * days / 7))
            avg = center + rng.gauss(0, abs(base) * 0.002)
            spread = abs(rng.gauss(0, abs(base) * 0.003))
            if present:
                values = {
                    "avg": float(f"{avg:.6g}"),
                    "min": float(f"{avg - spread:.6g}"),
                    "max": float(f"{avg + spread:.6g}"),
                }
        elif state_values:
            changes = 1 if rng.random() < 0.02 else 0
            if changes:
                state = state_values[1] if state == state_values[0] else state_values[0]
            if present:
                values = {"last": state, "changes": changes}
        if k in docs:
            n_lines, n_bad = docs[k]
            point: HwMonitorPoint = {
                "ts": ts.isoformat(), "avg": None, "min": None, "max": None,
                "last": None, "changes": None, "n_lines": n_lines, "n_bad": n_bad,
            }
            point.update(values)  # type: ignore[typeddict-item]
            points.append(point)
    return points


def build_hw_monitor_series(
    tool_slug: str, eqp_id: str, family: str, param: str, start: datetime, end: datetime
) -> tuple[list[HwMonitorPoint], bool]:
    points = [
        p
        for day in _days(start, end)
        for p in _day_points(tool_slug, eqp_id, family, param, day)
        if start <= datetime.fromisoformat(p["ts"]) <= end
    ]
    return points[:MAX_POINTS], len(points) > MAX_POINTS
