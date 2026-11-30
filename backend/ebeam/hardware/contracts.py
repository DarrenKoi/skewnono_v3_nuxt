"""Canonical hardware API contract.

Raw beam_shape / reso_center / FDC / MDC / SCE sources can use different field
names per environment. This module defines the stable shape the Flask route
returns. Faithful raw docs ride in `docs` (time-series) / `settings`
(dict-of-dict); `cards`/`tables` carry the thin summary the page header reads.
"""

from typing import Literal, NotRequired, TypeAlias, TypedDict


ServiceKey = Literal[
    "bsm", "reso-center", "fdc", "fdc-fleet", "mdc", "sce", "bm-pm", "sharpness"
]
VALID_SERVICES: frozenset[str] = frozenset(
    {"bsm", "reso-center", "fdc", "fdc-fleet", "mdc", "sce", "bm-pm", "sharpness"}
)

MetricTone = Literal["neutral", "ok", "warning", "bad"]
RecordValue: TypeAlias = str | int | float | bool | None


class HardwareMetricCard(TypedDict):
    key: str
    label: str
    value: RecordValue
    unit: NotRequired[str]
    tone: NotRequired[MetricTone]


class HardwareTableColumn(TypedDict):
    key: str
    label: str
    # Long free-text columns (e.g. engr_note) render truncated with a
    # click-to-expand toggle instead of forcing a wide nowrap cell.
    expandable: NotRequired[bool]


class HardwareTableSection(TypedDict):
    key: str
    title: str
    columns: list[HardwareTableColumn]
    rows: list[dict[str, RecordValue]]


class FdcFleetDay(TypedDict):
    day: str  # YYYY-MM-DD
    temp_c: float


class FdcCounterRate(TypedDict):
    channel: str
    # (max - min) pin_counter / days between the channel's first and last doc;
    # None when that span is zero. A rate, never the raw counter.
    per_day: float | None


class FdcSpreadBin(TypedDict):
    judgment: str
    lo: float  # bin = [lo, lo + spread_bin_width)
    count: int


class FdcFleetTool(TypedDict):
    eqp_id: str
    eqp_model_cd: str | None
    # Window means; None when the tool has no docs of that key.
    temp_c: float | None
    temp_days: list[FdcFleetDay]  # ascending, days with data only
    laser_x1: float | None
    laser_y1: float | None
    # Deduped Contactpin doc counts per judgment; {} when none.
    pin_counts: dict[str, int]
    counter_rates: list[FdcCounterRate]
    # Contactpin margin histogram; per tool so a model subset sums its own.
    spread_bins: list[FdcSpreadBin]


class FdcFleet(TypedDict):
    tools: list[FdcFleetTool]
    spread_bin_width: float


# ── AMAT H/W monitor (`hw-monitor`) ─────────────────────────────────────────
# One index per AMAT family: verity_hw_monitor / provision_hw_monitor, one doc
# per (eqp_id, family, 10-min ts) (user-confirmed 2026-11-30). Not a
# `service`: it is AMAT-only and needs family/param arguments.
HW_MONITOR_TOOL_SLUGS: frozenset[str] = frozenset({"veritysem", "provision"})

# numeric: the docs carry <param>_avg/_min/_max (double).
# state: only <param>_last (keyword) / <param>_changes (long).
HwMonitorParamKind = Literal["numeric", "state"]


class HwMonitorParam(TypedDict):
    name: str
    kind: HwMonitorParamKind


class HwMonitorFamily(TypedDict):
    family: str
    params: list[HwMonitorParam]  # sorted by name


class HwMonitorPoint(TypedDict):
    ts: str  # offset-less KST wall clock, verbatim from the index
    # None when the doc lacks that field (dynamic templates write only what
    # the slot logged).
    avg: float | None
    min: float | None
    max: float | None
    last: str | None
    changes: int | None
    n_lines: int | None
    n_bad: int | None


class HwMonitorPayload(TypedDict):
    tool_slug: str
    eqp_id: str | None
    fab_name: str | None
    available: bool
    fetched_at: str
    summary: str
    families: list[HwMonitorFamily]  # families with docs in the window
    # What was actually served. An unknown request falls back to the first
    # family / param, so the page syncs its pickers to these.
    family: str | None
    param: str | None
    points: list[HwMonitorPoint]  # ascending ts
    truncated: bool


class HardwarePayload(TypedDict):
    tool_slug: str
    service: ServiceKey
    eqp_id: str | None
    fab_name: str | None
    available: bool
    fetched_at: str
    summary: str
    cards: list[HardwareMetricCard]
    tables: list[HardwareTableSection]
    # Faithful time-series raw docs (bsm / reso-center / fdc / sharpness /
    # mdc / sce history), ascending time.
    docs: NotRequired[list[dict]]
    # Faithful dict-of-dict (mdc / sce): selected eqp + in-fab siblings.
    settings: NotRequired[dict[str, dict]]
    # fdc-fleet: fab-wide native aggregations over the FDC side-fields.
    fleet: NotRequired[FdcFleet]
    raw: NotRequired[dict]
