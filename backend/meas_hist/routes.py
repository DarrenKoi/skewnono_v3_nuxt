from datetime import datetime, timedelta

from flask import Blueprint, jsonify, request

from backend._core.request_args import parse_kst_wall, resolve_fab_name
from backend.ebeam._tool_specs import SLUG_TO_TOOL_TYPE
from backend.meas_hist.contracts import MeasHistWindowResponse
from backend.meas_hist.data import (
    DEFAULT_LIMIT,
    ToolType,
    find_meas_hist_in_window,
    get_meas_hist,
    get_meas_hist_facets,
    search_meas_hist,
)


bp = Blueprint("meas_hist", __name__)

# 하드코딩하지 않습니다. 계열이 늘어나면 레지스트리만 고칩니다.
VALID_TOOL_TYPES: frozenset[str] = frozenset(SLUG_TO_TOOL_TYPE.values())


class _UnknownToolType(Exception):
    pass


def _resolve_tool_type() -> ToolType | None:
    """미지정이면 None(= 전체), 미지의 값이면 예외.

    둘을 같은 None 으로 뭉개면 'veritysem 으로 필터했는데 전 장비가 나오는'
    조용한 오답이 됩니다. 400 이 정답입니다.
    """
    raw = (request.args.get("tool_type") or "").strip().lower()
    if not raw:
        return None
    if raw not in VALID_TOOL_TYPES:
        raise _UnknownToolType(raw)
    return raw  # type: ignore[return-value]


@bp.errorhandler(_UnknownToolType)
def _reject_unknown_tool_type(exc: _UnknownToolType):
    return jsonify({
        "error": f"unknown tool_type {exc.args[0]!r}; "
                 f"expected one of {sorted(VALID_TOOL_TYPES)}"
    }), 400


def _resolve_recipe_name() -> str | None:
    raw = (request.args.get("recipe_name") or "").strip()
    return raw or None


def _list_arg(name: str) -> list[str]:
    """Repeated query params (?eq=A&eq=B) — values within a field OR together."""
    return [value.strip() for value in request.args.getlist(name) if value.strip()]


def _int_arg(name: str, default: int) -> int:
    try:
        return int(request.args.get(name, default))
    except (TypeError, ValueError):
        return default


@bp.get("/meas-hist")
def meas_hist_index():
    return jsonify(get_meas_hist(
        tool_type=_resolve_tool_type(),
        fab_name=resolve_fab_name(),
        recipe_name=_resolve_recipe_name()
    ))


# 검색이 받는 인자. 응답 row 의 필드 이름(lot_id, eqp_id, fab_name, recipe_name)은
# 인자가 아닙니다. 반복하면 OR 인 것과 한 번만 받는 것(첫 값만 읽힙니다)을 나눠
# 적고, 허용 목록은 둘의 합입니다.
_LIST_ARGS = ("fab", "model", "eq", "recipe", "lot", "msr", "q")
_SINGLE_ARGS = ("tool_type", "from", "to", "offset", "limit")
_SEARCH_ARGS = frozenset(_LIST_ARGS + _SINGLE_ARGS)


@bp.get("/meas-hist/search")
def meas_hist_search():
    unknown = sorted(set(request.args) - _SEARCH_ARGS)
    if unknown:
        return jsonify({
            "error": f"unknown parameter {unknown}; "
                     f"expected one of {sorted(_SEARCH_ARGS)}"
        }), 400
    repeated = [name for name in _SINGLE_ARGS if len(request.args.getlist(name)) > 1]
    if repeated:
        return jsonify({"error": f"{repeated} may be given only once"}), 400
    # 날짜로 읽을 수 없는 값과 뒤집힌 기간만 400 입니다. 형식이 맞고 보관 기간만
    # 벗어난 조회는 adapter 가 200 + out_of_retention 으로 답합니다(화면의 "보존
    # 기간 밖입니다" 안내가 기댑니다). 형식은 adapter 의 _parse_date 와 같아야 합니다.
    bounds = {}
    for name in ("from", "to"):
        raw = (request.args.get(name) or "").strip()
        if not raw:
            continue
        try:
            bounds[name] = datetime.strptime(raw, "%Y-%m-%d")
        except ValueError:
            return jsonify({"error": f"{name}={raw!r} is not a date; expected YYYY-MM-DD"}), 400
    if len(bounds) == 2 and bounds["from"] > bounds["to"]:
        return jsonify({"error": "from is after to; expected from <= to"}), 400
    return jsonify(search_meas_hist(
        tool_type=_resolve_tool_type(),
        fab=_list_arg("fab"),
        model=_list_arg("model"),
        eq=_list_arg("eq"),
        recipe=_list_arg("recipe"),
        lot=_list_arg("lot"),
        msr=_list_arg("msr"),
        q=_list_arg("q"),
        date_from=request.args.get("from"),
        date_to=request.args.get("to"),
        offset=_int_arg("offset", 0),
        limit=_int_arg("limit", DEFAULT_LIMIT)
    ))


@bp.get("/meas-hist/facets")
def meas_hist_facets():
    return jsonify(get_meas_hist_facets(tool_type=_resolve_tool_type()))


# The hardware tabs ask which recipes ran around a clicked time (user decision
# 2026-09-29: +-30 min, a measurement counts when its span overlaps).
_WINDOW_HALF = timedelta(minutes=30)


@bp.get("/meas-hist/window")
def meas_hist_window():
    eqp_id = (request.args.get("eqp_id") or "").strip()
    at = parse_kst_wall(request.args.get("at"))
    if not eqp_id or at is None:
        return jsonify({"error": "eqp_id and an ISO `at` are required"}), 400
    start, end = at - _WINDOW_HALF, at + _WINDOW_HALF
    return jsonify(MeasHistWindowResponse(
        eqp_id=eqp_id,
        at=at.isoformat(timespec="seconds"),
        start=start.isoformat(timespec="seconds"),
        end=end.isoformat(timespec="seconds"),
        **find_meas_hist_in_window(eqp_id, start, end),
    ))
