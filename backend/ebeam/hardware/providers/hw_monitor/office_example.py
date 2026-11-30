# TEMPLATE — copy to office.py at the office, then verify against real data.
# office.py is gitignored; this file (office_example.py) is the tracked skeleton.
"""Office H/W monitor adapter — OpenSearch ``verity_hw_monitor`` / ``provision_hw_monitor``.

Schema of record: ``docs/datatables/veritysem/verity_hw_monitor.txt`` and
``docs/datatables/provision/provision_hw_monitor.txt``. Both indices share one
mapping (user-confirmed 2026-11-30), so one adapter serves both families and
picks the index by tool slug:

* one doc = (eqp_id, family, ts); ``ts`` is a 10-minute slot, offset-less KST
  wall clock. The route's start/end are KST wall clock too, so the bounds go
  out as naive ISO strings and compare like-for-like. A stored offset is
  refused (``_ts``) rather than passed on to slide the chart 9h.
* ``eqp_id`` / ``family`` are ``keyword``, so the BARE field takes the term
  (unlike network_fdc_cdsem's ``.keyword``).
* params are dynamic suffix fields: ``<param>_avg/_min/_max`` double,
  ``_last`` keyword, ``_changes`` long. The catalog reads them off recent docs.

OFFICE-VERIFY, check on the first run: the exact ``family`` strings
(``Mec.eChuck``; ``VDC status`` with its space), the stored ``ts`` string,
whether one (eqp_id, family, ts) ever appears twice (rollover copies, as
network_fdc_cdsem has; ``build_hw_monitor_series`` keeps the first), and
that the catalog sample below sees every param a family logs.

One office.py switches BOTH indices on. Both exist today, so the combined
switch is accurate; split the folder per family only if one index has to go
dark alone. Until this file is copied, the hardware dispatcher answers 501.
"""

from datetime import datetime
from typing import Any

from backend.ebeam._office_search import (
    aggregate,
    fetch_hits,
    query as _query,
    text as _text,
    top_hits,
)
from backend.ebeam.hardware.contracts import HwMonitorFamily, HwMonitorPoint


__all__ = ["build_hw_monitor_catalog", "build_hw_monitor_series"]


INDEX_BY_SLUG = {
    "veritysem": "verity_hw_monitor",
    "provision": "provision_hw_monitor",
}
TS_FIELD = "ts"
NUMERIC_SUFFIXES = ("avg", "min", "max")
STATE_SUFFIXES = ("last", "changes")
SUFFIXES = NUMERIC_SUFFIXES + STATE_SUFFIXES

# ponytail: the catalog is the union of keys in each family's latest
# CATALOG_SAMPLE docs (~3h at 10 min). A param silent for longer than that
# drops out of the picker; switch to a field-caps/mapping read if it bites.
CATALOG_SAMPLE = 20
# 31 days x 144 slots = 4464 docs per (eqp, family); one request holds it.
MAX_POINTS = 5000


def _window(start: datetime, end: datetime) -> dict[str, Any]:
    return {"range": {TS_FIELD: {"gte": start.isoformat(), "lte": end.isoformat()}}}


def build_hw_monitor_catalog(
    tool_slug: str, eqp_id: str, start: datetime, end: datetime
) -> list[HwMonitorFamily]:
    index = INDEX_BY_SLUG[tool_slug]
    aggs = {
        "families": {
            "terms": {"field": "family", "size": 50, "order": {"_key": "asc"}},
            "aggs": {
                "recent": top_hits(
                    CATALOG_SAMPLE,
                    sort=[{TS_FIELD: {"order": "desc"}}],
                    source=[f"*_{s}" for s in SUFFIXES],
                )
            },
        }
    }
    result = aggregate(index, aggs, _query([{"term": {"eqp_id": eqp_id}}, _window(start, end)]))
    families: list[HwMonitorFamily] = []
    for bucket in result.get("families", {}).get("buckets", []):
        family = _text(bucket.get("key"))
        if not family:
            continue
        kinds: dict[str, str] = {}
        for hit in bucket.get("recent", {}).get("hits", {}).get("hits", []):
            for key in hit.get("_source") or {}:
                name, _, suffix = key.rpartition("_")
                if not name or suffix not in SUFFIXES:
                    continue
                if suffix in NUMERIC_SUFFIXES:
                    kinds[name] = "numeric"
                else:
                    kinds.setdefault(name, "state")
        families.append({
            "family": family,
            "params": [{"name": n, "kind": k} for n, k in sorted(kinds.items())],  # type: ignore[typeddict-item]
        })
    return families


def _float(value: Any) -> float | None:
    if not _text(value):  # None, NaN, "None", ""
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _int(value: Any) -> int | None:
    number = _float(value)
    return None if number is None else int(number)


def _ts(value: Any) -> str:
    stamp = _text(value)
    if stamp and (stamp.endswith("Z") or "+" in stamp[10:] or "-" in stamp[10:]):
        raise ValueError(
            f"hw_monitor: ts {stamp!r} carries a UTC offset; the index is "
            "documented as offset-less KST. Check the writer before charting."
        )
    return stamp


def build_hw_monitor_series(
    tool_slug: str, eqp_id: str, family: str, param: str, start: datetime, end: datetime
) -> tuple[list[HwMonitorPoint], bool]:
    hits = fetch_hits(
        INDEX_BY_SLUG[tool_slug],
        _query([
            {"term": {"eqp_id": eqp_id}},
            {"term": {"family": family}},
            _window(start, end),
        ]),
        size=MAX_POINTS + 1,
        sort=[{TS_FIELD: {"order": "asc"}}],
        source=[TS_FIELD, "n_lines", "n_bad", *(f"{param}_{s}" for s in SUFFIXES)],
        require_complete=True,  # a timed-out / failed-shard answer is not a chart
    )
    truncated = len(hits) > MAX_POINTS
    points: list[HwMonitorPoint] = []
    seen: set[str] = set()
    for doc in hits[:MAX_POINTS]:
        stamp = _ts(doc.get(TS_FIELD))
        if not stamp or stamp in seen:
            continue
        seen.add(stamp)
        points.append({
            "ts": stamp,
            "avg": _float(doc.get(f"{param}_avg")),
            "min": _float(doc.get(f"{param}_min")),
            "max": _float(doc.get(f"{param}_max")),
            "last": _text(doc.get(f"{param}_last")) or None,
            "changes": _int(doc.get(f"{param}_changes")),
            "n_lines": _int(doc.get("n_lines")),
            "n_bad": _int(doc.get("n_bad")),
        })
    return points, truncated


if __name__ == "__main__":
    # Office smoke run: python -m backend.ebeam.hardware.providers.hw_monitor.office <slug> <eqp_id>
    import sys
    from datetime import timedelta

    slug, eqp = sys.argv[1], sys.argv[2]
    stop = datetime.now().replace(microsecond=0)
    begin = stop - timedelta(days=1)
    catalog = build_hw_monitor_catalog(slug, eqp, begin, stop)
    for fam in catalog:
        print(fam["family"], [p["name"] for p in fam["params"]])
    if catalog and catalog[0]["params"]:
        pts, cut = build_hw_monitor_series(slug, eqp, catalog[0]["family"], catalog[0]["params"][0]["name"], begin, stop)
        print(len(pts), "points", "truncated" if cut else "", pts[:2])
