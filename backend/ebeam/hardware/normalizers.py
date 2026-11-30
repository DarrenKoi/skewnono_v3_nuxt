"""Normalize environment-specific hardware data into the public API shape."""

from datetime import datetime, timezone

from backend.ebeam.hardware.contracts import (
    FdcFleet,
    HardwareMetricCard,
    HardwarePayload,
    HardwareTableSection,
    HwMonitorPayload,
    RecordValue,
    ServiceKey,
)


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# bsm / reso-center / sce / sharpness / fdc-fleet are CD-SEM-only checks.
CDSEM_ONLY_SERVICES: frozenset[str] = frozenset(
    {"bsm", "reso-center", "sce", "sharpness", "fdc-fleet"}
)

_CDSEM_ONLY_MSG: dict[str, str] = {
    "bsm": "BSM는 CD-SEM 장비에서만 제공됩니다.",
    "reso-center": "Reso Center는 CD-SEM 장비에서만 제공됩니다.",
    "sce": "SCE는 CD-SEM 장비에서만 제공됩니다.",
    "sharpness": "Sharpness는 CD-SEM 장비에서만 제공됩니다.",
    "fdc-fleet": "FDC fab 집계는 CD-SEM 장비에서만 제공됩니다.",
}

_EMPTY_HINT: dict[str, str] = {
    "bsm": "장비를 선택하면 BSM 추세와 360° 빔 형상을 확인할 수 있습니다.",
    "reso-center": "장비를 선택하면 Reso Center 추세를 확인할 수 있습니다.",
    "fdc": "장비를 선택하면 FDC 신호/판정 추세를 확인할 수 있습니다.",
    "fdc-fleet": "장비를 선택하면 그 fab 의 FDC 집계를 확인할 수 있습니다.",
    "mdc": "장비를 선택하면 MDC 보정 계수와 동일 fab skew를 확인할 수 있습니다.",
    "sce": "장비를 선택하면 SCE 설정과 계수 곡선을 확인할 수 있습니다.",
    "bm-pm": "장비를 선택하면 BM/PM 작업 이력과 예정 작업을 확인할 수 있습니다.",
    "sharpness": "장비를 선택하면 chamber stub sharpness 추세와 360° 빔 형상을 확인할 수 있습니다.",
}


def service_gate(
    tool_slug: str,
    service: ServiceKey,
    eqp_id: str | None,
    fab_name: str | None,
) -> HardwarePayload | None:
    """Provider-independent short-circuits shared by mock and office.

    Returns the finished payload when the request needs no data lookup
    (CD-SEM-only service on a non-CD-SEM tool, or no tool selected yet),
    else None so the provider dispatches per service.
    """
    if service in CDSEM_ONLY_SERVICES and tool_slug != "cdsem":
        return unavailable_payload(
            service, tool_slug, eqp_id, fab_name, _CDSEM_ONLY_MSG[service]
        )
    if eqp_id is None:
        # No tool picked yet — available-but-empty so the page shows a hint.
        return {
            "tool_slug": tool_slug,
            "service": service,
            "eqp_id": None,
            "fab_name": fab_name,
            "available": True,
            "fetched_at": now_iso(),
            "summary": _EMPTY_HINT[service],
            "cards": [],
            "tables": [],
        }
    return None


def unavailable_payload(
    service: ServiceKey,
    tool_slug: str,
    eqp_id: str | None,
    fab_name: str | None,
    summary: str,
) -> HardwarePayload:
    return {
        "tool_slug": tool_slug,
        "service": service,
        "eqp_id": eqp_id,
        "fab_name": fab_name,
        "available": False,
        "fetched_at": now_iso(),
        "summary": summary,
        "cards": [],
        "tables": [],
    }


def bm_pm_history_payload(
    tool_slug: str,
    eqp_id: str | None,
    fab_name: str | None,
    *,
    past_rows: list[dict[str, RecordValue]],
    future_rows: list[dict[str, RecordValue]],
    cards: dict[str, RecordValue],
) -> HardwarePayload:
    """Build the BM/PM payload from generated past/future work records.

    Rows arrive sorted from the provider — past newest Down first, future
    soonest-first. Future is shown as-is; past is re-ordered here by its
    Uploaded stamp, newest first, because the 이력 list is read as "what was
    reported last" and a note written late would otherwise sit far down the
    list. The sort lives here rather than in the adapters so the mock and the
    office copy cannot disagree on it. `cards` were derived by the provider
    from the Down order and are untouched: "Last BM" is the last tool-down.
    """
    # TS_FMT strings sort chronologically as text. Stable, so equal stamps keep
    # the provider's Down order, and a row with no stamp ("") lands last.
    past_rows = sorted(
        past_rows, key=lambda row: str(row.get("timestamp") or ""), reverse=True
    )
    metric_cards: list[HardwareMetricCard] = [
        {
            "key": "last_bm",
            "label": "Last BM",
            "value": cards.get("last_bm", "—"),
            "tone": "neutral",
        },
        {
            "key": "next_pm",
            "label": "Next PM",
            "value": cards.get("next_pm", "—"),
            "tone": "ok",
        },
        {
            "key": "planned_count",
            "label": "예정 작업",
            "value": cards.get("planned_count", 0),
            "unit": "건",
            "tone": "warning" if cards.get("planned_count") else "neutral",
        },
        {
            "key": "recent_count",
            "label": "최근 작업",
            "value": cards.get("recent_count", 0),
            "unit": "건",
            "tone": "neutral",
        },
    ]

    tables: list[HardwareTableSection] = [
        {
            "key": "past_work",
            "title": "최근 작업 이력 (Past Work)",
            "columns": [
                {"key": "eqp_id", "label": "EQP ID"},
                {"key": "job_starts", "label": "Down"},
                {"key": "job_end", "label": "Up"},
                {"key": "category", "label": "Category"},
                {"key": "pm_type", "label": "PM Type"},
                {"key": "eq_event", "label": "Event"},
                {"key": "lot_id", "label": "Lot"},
                {"key": "last_recipe_id", "label": "Last Recipe"},
                {"key": "note_comment", "label": "Comment", "expandable": True},
                {"key": "zzproblem", "label": "Problem", "expandable": True},
                {"key": "hltext", "label": "Highlight", "expandable": True},
                {"key": "timestamp", "label": "Uploaded"},
            ],
            "rows": past_rows,
        },
        {
            "key": "future_work",
            "title": "예정 작업 (Future Work)",
            "columns": [
                {"key": "eqp_id", "label": "EQP ID"},
                {"key": "job_starts", "label": "Start"},
                {"key": "job_end", "label": "End"},
                {"key": "category", "label": "Category"},
                {"key": "event_name", "label": "Event"},
                {"key": "work_item_nm", "label": "Work Item", "expandable": True},
                {"key": "work_user_cd", "label": "Worker"},
                {"key": "timestamp", "label": "Registered"},
            ],
            "rows": future_rows,
        },
    ]

    return {
        "tool_slug": tool_slug,
        "service": "bm-pm",
        "eqp_id": eqp_id,
        "fab_name": fab_name,
        "available": True,
        "fetched_at": now_iso(),
        "summary": "선택한 장비의 BM/PM 작업 이력과 예정 작업을 최신순으로 표시합니다.",
        "cards": metric_cards,
        "tables": tables,
    }


def docs_payload(
    service: ServiceKey,
    tool_slug: str,
    eqp_id: str | None,
    fab_name: str | None,
    *,
    docs: list[dict],
    summary: str,
    extra_cards: list[HardwareMetricCard] | None = None,
) -> HardwarePayload:
    """Wrap a faithful time-series doc list (bsm / reso-center / fdc).

    Thin summary cards only: doc count + latest timestamp. The page reads
    chart axes straight off `docs` (data-driven selectors).
    """
    latest = docs[-1].get("timestamp", "—") if docs else "—"
    cards: list[HardwareMetricCard] = [
        {"key": "doc_count", "label": "문서 수", "value": len(docs), "unit": "건", "tone": "neutral"},
        {"key": "latest_ts", "label": "최신 측정", "value": latest, "tone": "neutral"},
    ]
    if extra_cards:
        cards.extend(extra_cards)
    return {
        "tool_slug": tool_slug,
        "service": service,
        "eqp_id": eqp_id,
        "fab_name": fab_name,
        "available": True,
        "fetched_at": now_iso(),
        "summary": summary,
        "cards": cards,
        "tables": [],
        "docs": docs,
    }


def fleet_payload(
    tool_slug: str,
    eqp_id: str | None,
    fab_name: str | None,
    *,
    fleet: FdcFleet,
) -> HardwarePayload:
    """Wrap the fab-wide FDC aggregation (fdc-fleet)."""
    return {
        "tool_slug": tool_slug,
        "service": "fdc-fleet",
        "eqp_id": eqp_id,
        "fab_name": fab_name,
        "available": True,
        "fetched_at": now_iso(),
        "summary": "network_fdc_cdsem side-field 를 fab 단위로 집계합니다. "
                   "side-field 는 적재 배포 이후 문서에만 있어 약 30일에 걸쳐 채워집니다.",
        "cards": [
            {"key": "fleet_tools", "label": "집계 장비", "value": len(fleet["tools"]),
             "unit": "대", "tone": "neutral"},
        ],
        "tables": [],
        "fleet": fleet,
    }


def settings_payload(
    service: ServiceKey,
    tool_slug: str,
    eqp_id: str | None,
    fab_name: str | None,
    *,
    settings: dict[str, dict],
    as_of: str,
    summary: str,
    tables: list[HardwareTableSection] | None = None,
    docs: list[dict] | None = None,
) -> HardwarePayload:
    """Wrap a faithful dict-of-dict (mdc / sce): eqp + in-fab siblings.

    Thin cards: as-of date + sibling count. `tables` optional (e.g. the sce
    settings-compare is built frontend-side off `settings`). `docs` optionally
    carries the selected tool's timestamped history (mdc/sce 시계열), ascending.
    """
    sibling_count = max(0, len(settings) - 1)
    cards: list[HardwareMetricCard] = [
        {"key": "as_of", "label": "기준일", "value": as_of, "tone": "neutral"},
        {"key": "sibling_count", "label": "동일 fab 장비", "value": sibling_count, "unit": "대", "tone": "neutral"},
    ]
    payload: HardwarePayload = {
        "tool_slug": tool_slug,
        "service": service,
        "eqp_id": eqp_id,
        "fab_name": fab_name,
        "available": True,
        "fetched_at": now_iso(),
        "summary": summary,
        "cards": cards,
        "tables": tables or [],
        "settings": settings,
    }
    if docs is not None:
        payload["docs"] = docs
    return payload


def hw_monitor_payload(
    build_catalog,
    build_series,
    tool_slug: str,
    eqp_id: str | None,
    fab_name: str | None,
    family: str | None,
    param: str | None,
    start: datetime,
    end: datetime,
) -> HwMonitorPayload:
    """Catalog + one param's series, from a `hw_monitor` mock or office module.

    `build_catalog` / `build_series` are that module's
    `build_hw_monitor_catalog` / `build_hw_monitor_series`.
    An unknown or stale family/param (the window moved and it left the
    catalog) falls back to the first one; `family`/`param` in the payload
    name what was served so the page can follow.
    """
    payload: HwMonitorPayload = {
        "tool_slug": tool_slug,
        "eqp_id": eqp_id,
        "fab_name": fab_name,
        "available": False,
        "fetched_at": now_iso(),
        "summary": "장비를 선택하면 H/W 모니터 추세를 확인할 수 있습니다.",
        "families": [],
        "family": None,
        "param": None,
        "points": [],
        "truncated": False,
    }
    if not eqp_id:
        return payload
    families = build_catalog(tool_slug, eqp_id, start, end)
    payload["families"] = families
    # A family whose sampled docs held only counters has nothing to pick, so
    # neither a request nor the default may land on it.
    selectable = [f for f in families if f["params"]]
    chosen = next((f for f in selectable if f["family"] == family), selectable[0] if selectable else None)
    if chosen is None:
        payload["summary"] = "선택한 기간에 이 장비의 H/W 모니터 기록이 없습니다."
        return payload
    names = [p["name"] for p in chosen["params"]]
    served = param if param in names else names[0]
    points, truncated = build_series(
        tool_slug, eqp_id, chosen["family"], served, start, end
    )
    payload.update(
        available=True,
        summary="10분 단위로 집계된 H/W 모니터 값을 family · 항목별로 제공합니다.",
        family=chosen["family"],
        param=served,
        points=points,
        truncated=truncated,
    )
    return payload
