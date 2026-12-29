from collections.abc import Iterable
from datetime import date, datetime, timedelta

from flask import Blueprint, jsonify, request

from backend._core.request_args import parse_kst_wall, resolve_fab_name
from backend.ebeam._tool_specs import SLUG_TO_TOOL_TYPE
from backend.meas_hist.contracts import MeasHistWindowResponse
from backend.meas_hist.data import (
    DEFAULT_LIMIT,
    ToolScope,
    ToolType,
    find_meas_hist_in_window,
    get_meas_hist,
    get_meas_hist_facets,
    search_meas_hist,
)
from backend.meas_hist.lot_parameter import (
    DEFAULT_ITEMS,
    MAX_DAYS,
    MAX_ITEMS,
    MAX_POINTS,
    get_lot_parameter,
    resolve_period,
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


def _resolve_tool_scope() -> ToolScope:
    """반복된 tool_type 은 그 계열들을 함께 찾습니다. 하나면 문자열, 여럿이면 tuple."""
    picked = {value.lower() for value in _list_arg("tool_type")}
    unknown = sorted(picked - VALID_TOOL_TYPES)
    if unknown:
        raise _UnknownToolType(unknown[0])
    # 레지스트리 순서: 같은 조합이면 요청 순서와 무관하게 같은 검색입니다.
    scope = tuple(family for family in SLUG_TO_TOOL_TYPE.values() if family in picked)
    return scope if len(scope) > 1 else next(iter(scope), None)


@bp.errorhandler(_UnknownToolType)
def _reject_unknown_tool_type(exc: _UnknownToolType):
    return jsonify({
        "error": f"unknown tool_type {exc.args[0]!r}; "
                 f"expected one of {sorted(VALID_TOOL_TYPES)}"
    }), 400


class _BadArgument(Exception):
    """A 400 whose message says what was expected."""


@bp.errorhandler(_BadArgument)
def _reject_bad_argument(exc: _BadArgument):
    return jsonify({"error": exc.args[0]}), 400


def _check_names(allowed: Iterable[str], single: Iterable[str]) -> None:
    """A misspelt filter that is ignored answers a wider question than was asked."""
    unknown = sorted(set(request.args) - set(allowed))
    if unknown:
        raise _BadArgument(f"unknown parameter {unknown}; expected one of {sorted(allowed)}")
    repeated = [name for name in single if len(request.args.getlist(name)) > 1]
    if repeated:
        raise _BadArgument(f"{repeated} may be given only once")


def _period_args() -> tuple[date | None, date | None]:
    """``from`` and ``to``. The format must stay the adapters' ``_parse_date``."""
    bounds: list[date | None] = []
    for name in ("from", "to"):
        raw = (request.args.get(name) or "").strip()
        try:
            bounds.append(datetime.strptime(raw, "%Y-%m-%d").date() if raw else None)
        except ValueError:
            raise _BadArgument(f"{name}={raw!r} is not a date; expected YYYY-MM-DD") from None
    first, last = bounds
    if first and last and first > last:
        raise _BadArgument("from is after to; expected from <= to")
    return first, last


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
_LIST_ARGS = ("tool_type", "fab", "model", "eq", "recipe", "lot", "msr", "q")
_SINGLE_ARGS = ("from", "to", "offset", "limit")
_SEARCH_ARGS = frozenset(_LIST_ARGS + _SINGLE_ARGS)


@bp.get("/meas-hist/search")
def meas_hist_search():
    _check_names(_SEARCH_ARGS, _SINGLE_ARGS)
    # 날짜로 읽을 수 없는 값과 뒤집힌 기간만 400 입니다. 형식이 맞고 보관 기간만
    # 벗어난 조회는 adapter 가 200 + out_of_retention 으로 답합니다(화면의 "보존
    # 기간 밖입니다" 안내가 기댑니다).
    _period_args()
    return jsonify(search_meas_hist(
        tool_type=_resolve_tool_scope(),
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


_LOT_ARGS = (
    "lot", "from", "to", "recipe", "parameter", "fab", "tool_type", "eq", "view", "msr", "offset", "limit")


def _text_arg(name: str) -> str | None:
    return (request.args.get(name) or "").strip() or None


def _whole_number(name: str, default: int, low: int, high: int | None = None) -> int:
    """Unlike _int_arg: a typo must not quietly start again from the first page."""
    raw = _text_arg(name)
    if raw is None:
        return default
    if not (raw.isascii() and raw.isdigit() and len(raw) < 10) or not low <= int(raw) <= (high or int(raw)):
        raise _BadArgument(f"{name}={raw[:20]!r}; expected a whole number, {low} to {high or '...'}")
    return int(raw)


@bp.get("/meas-hist/lot-parameter")
def meas_hist_lot_parameter():
    _check_names(_LOT_ARGS, _LOT_ARGS)
    lot, msr, view = _text_arg("lot"), _text_arg("msr"), _text_arg("view") or "summary"
    if lot is None:
        raise _BadArgument("lot is required: one lot_id, e.g. lot=RJKT259738")
    if view not in ("summary", "rows"):
        raise _BadArgument(f"view={view!r}; expected summary or rows")
    if (view == "rows") != (msr is not None):
        raise _BadArgument("view=rows and msr go together: rows are the points of one msr")
    first, last = _period_args()
    if view == "summary":  # an MSR name is exact, so its points need no period
        first, last = resolve_period(first, last)
        if (last - first).days >= MAX_DAYS:
            raise _BadArgument(f"at most {MAX_DAYS} days at once (from and to included); split the period")
    most = MAX_POINTS if msr else MAX_ITEMS
    return jsonify(get_lot_parameter(
        lot.upper(), first, last,
        recipe=_text_arg("recipe"),
        parameter=_text_arg("parameter"),
        fab=resolve_fab_name("fab"),
        tool_type=_resolve_tool_type(),
        eq=_text_arg("eq"),
        msr=msr,
        offset=_whole_number("offset", 0, 0),
        limit=_whole_number("limit", MAX_POINTS if msr else DEFAULT_ITEMS, 1, most),
    ))


@bp.get("/meas-hist/facets")
def meas_hist_facets():
    return jsonify(get_meas_hist_facets(tool_type=_resolve_tool_scope()))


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
