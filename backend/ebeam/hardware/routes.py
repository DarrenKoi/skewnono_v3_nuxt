from datetime import datetime, timedelta, timezone

from flask import Blueprint, jsonify, request

from backend._core.request_args import parse_kst_wall as _parse_iso
from backend._core.request_args import resolve_fab_name
from backend.ebeam._slug_routes import (
    bad_tool_slug_response,
    is_sem_tool_slug,
)
from backend.ebeam.hardware.contracts import HW_MONITOR_TOOL_SLUGS, VALID_SERVICES
from backend.ebeam.hardware.data import get_hardware_service, get_hw_monitor


bp = Blueprint("hardware", __name__)

# Anchor matches the mock generators so the default 30-day window lines up
# with the data they fabricate.
_NOW = datetime(2026, 5, 24, 9, 0)
_DEFAULT_WINDOW_DAYS = 30
# hw-monitor: 31 days of 10-min docs is ~4.5k points, one fetch's worth.
_HW_MONITOR_MAX_DAYS = 31
_HW_MONITOR_DEFAULT_DAYS = 7
_KST = timezone(timedelta(hours=9), "KST")


def _resolve_eqp_id(raw_segment: str) -> str | None:
    seg = (raw_segment or "").strip()
    # "_" is the frontend's placeholder for "no tool selected yet".
    if not seg or seg == "_":
        return None
    return seg


def _resolve_window() -> tuple[datetime, datetime]:
    end = _parse_iso(request.args.get("end")) or _NOW
    start = _parse_iso(request.args.get("start")) or (end - timedelta(days=_DEFAULT_WINDOW_DAYS))
    if start > end:
        start, end = end, start
    return start, end


@bp.get("/<tool_slug>/hardware/<eqp_id>/<service>")
def hardware_service(tool_slug: str, eqp_id: str, service: str):
    if not is_sem_tool_slug(tool_slug):
        return bad_tool_slug_response()
    if service not in VALID_SERVICES:
        allowed = ", ".join(repr(s) for s in sorted(VALID_SERVICES))
        return jsonify({"error": f"service must be one of {allowed}"}), 400

    start, end = _resolve_window()
    payload = get_hardware_service(
        tool_slug,
        service,  # type: ignore[arg-type]
        _resolve_eqp_id(eqp_id),
        resolve_fab_name(),
        start,
        end,
    )
    return jsonify(payload)


# Declared with a literal `hw-monitor` segment, so Werkzeug ranks it ahead of
# the `<service>` rule above for the same path.
@bp.get("/<tool_slug>/hardware/<eqp_id>/hw-monitor")
def hw_monitor(tool_slug: str, eqp_id: str):
    slug = (tool_slug or "").strip().lower()
    if slug not in HW_MONITOR_TOOL_SLUGS:
        allowed = " or ".join(repr(s) for s in sorted(HW_MONITOR_TOOL_SLUGS))
        return jsonify({"error": f"tool_slug must be {allowed}"}), 400
    # Its own defaults: hw-monitor is live office data, so an omitted bound
    # anchors on the current KST wall clock, never the Hitachi mock's _NOW.
    end = _parse_iso(request.args.get("end")) or datetime.now(_KST).replace(tzinfo=None, microsecond=0)
    start = _parse_iso(request.args.get("start")) or (end - timedelta(days=_HW_MONITOR_DEFAULT_DAYS))
    if start > end:
        start, end = end, start
    if end - start > timedelta(days=_HW_MONITOR_MAX_DAYS):
        return jsonify({"error": f"window must be at most {_HW_MONITOR_MAX_DAYS} days"}), 400
    payload = get_hw_monitor(
        slug,
        _resolve_eqp_id(eqp_id),
        resolve_fab_name(),
        (request.args.get("family") or "").strip() or None,
        (request.args.get("param") or "").strip() or None,
        start,
        end,
    )
    return jsonify(payload)
