import logging

from flask import Blueprint, abort, jsonify, request

from backend.ebeam._tool_specs import resolve_tool_type_from_slug
from backend.ebeam.device_statistics.data import (
    get_catalog_lot_cds,
    get_family_activity,
    get_family_params,
    get_family_recipe_status,
    get_family_steps,
    get_device_desc,
    get_meas_activity,
    get_r3_device_grp,
    get_recipe_params,
    get_rules,
    get_weekly_trend_data,
)

from backend.ebeam.device_statistics.family_rules import (
    is_family_normal_step,
    is_family_sample_recipe,
)
from backend.ebeam.device_statistics.providers.recipe_population import is_image_step

bp = Blueprint("device_statistics", __name__)
_LOG = logging.getLogger(__name__)

# Rule 없는 계열만 아래 /<tool_slug>/device-statistics/* 를 씁니다. CD-SEM 은
# Rule 판정이 있는 /cdsem/device-statistics/* 가 따로 있습니다.
_FAMILY_SLUGS = ("hvsem", "veritysem", "provision")


@bp.get("/cdsem/device-statistics/r3-device-grp")
def r3_device_grp():
    return jsonify(get_r3_device_grp())


@bp.get("/cdsem/device-statistics/device-desc")
def device_desc():
    fac_id_param = request.args.get("fac_id", "")
    fac_ids = [value.strip() for value in fac_id_param.split(",") if value.strip()]

    rows = get_device_desc(fac_ids)
    return jsonify(rows)


@bp.get("/cdsem/device-statistics/meas-activity")
def meas_activity():
    # lot_cd 별 최근 90일 측정 건수 순위 (meas_count 내림차순). 빠른 필터의
    # "측정 상위 N" 이 소비합니다. fab 축이 없으면 순위가 의미를 잃으므로
    # fac_id 는 필수입니다 (rules 와 같은 방침).
    fac_id = request.args.get("fac_id", "").strip()
    if not fac_id:
        abort(400, description="fac_id query parameter is required")

    return jsonify(get_meas_activity(fac_id))


@bp.get("/cdsem/device-statistics/recipe-statistics")
def recipe_statistics():
    lot_cds_param = request.args.get("lot_cds", "")
    lot_cds = [value.strip() for value in lot_cds_param.split(",") if value.strip()]

    # NOTE: keep `points` at the default. `_seed_for(lot_cd, point_index)` in
    # statistics.py uses point_index, so reducing `points` shifts the index of
    # the "latest" date and changes the values for the same ISO date — the
    # deterministic-per-date guarantee documented in get_weekly_trend_data
    # breaks. The wasted dates are mock-data only and acceptable here.
    trend = get_weekly_trend_data(lot_cds or None)
    if not trend:
        return jsonify({"date": None, "buckets": {}})

    latest_date = next(reversed(trend))
    return jsonify({"date": latest_date, "buckets": trend[latest_date]})


@bp.get("/cdsem/device-statistics/recipe-params")
def recipe_params():
    lot_cds_param = request.args.get("lot_cds", "")
    lot_cds = [value.strip() for value in lot_cds_param.split(",") if value.strip()]
    return jsonify(get_recipe_params(lot_cds or None))


@bp.get("/cdsem/device-statistics/rules")
def measurement_rules():
    # Current rule version for a fab (D8/D15 seed). The frontend ruleEngine
    # consumes these cells client-side; this endpoint ships raw rules only.
    fac_id = request.args.get("fac_id", "").strip()
    if not fac_id:
        abort(400, description="fac_id query parameter is required")

    rules = get_rules(fac_id)
    if rules is None:
        abort(404, description=f"no rules for fac_id '{fac_id}'")

    return jsonify(rules)


@bp.get("/cdsem/device-statistics/recipe-trend")
def recipe_trend():
    lot_cds_param = request.args.get("lot_cds", "")
    lot_cds = [value.strip() for value in lot_cds_param.split(",") if value.strip()]
    start_date = request.args.get("start_date") or None
    end_date = request.args.get("end_date") or None

    # Same `points`-stability constraint as recipe_statistics: always
    # generate the full window, then slice by date string. ISO YYYY-MM-DD
    # is lexicographically sortable so direct >=/<= comparisons work.
    # Trend chart only consumes *_summary buckets, so skip rcp_info to
    # avoid serializing thousands of unused recipe rows.
    full = get_weekly_trend_data(lot_cds or None, include_recipes=False)

    dates = [
        d for d in full.keys()
        if (start_date is None or d >= start_date)
        and (end_date is None or d <= end_date)
    ]
    trend = {d: full[d] for d in dates}
    return jsonify({"dates": dates, "trend": trend})


# ── Rule 없는 계열 표 A~D (contracts.py 의 Family*Row) ─────────────────────


def _catalog_or_none() -> set[str] | None:
    """카탈로그 lot_cd. 읽지 못하면 None — in_catalog 는 "모름" 이 되고 표 A·D 는 그대로 나갑니다."""
    try:
        return get_catalog_lot_cds()
    except Exception:
        _LOG.exception("device_statistics: catalog read failed; in_catalog is unknown")
        return None


def _in_catalog(catalog: set[str] | None, lot_cd: str) -> bool | None:
    return None if catalog is None else lot_cd in catalog


def _family_tool_type(tool_slug: str):
    tool_type = resolve_tool_type_from_slug(tool_slug)
    if tool_slug.strip().lower() not in _FAMILY_SLUGS or tool_type is None:
        abort(400, description=f"tool_slug must be one of {', '.join(_FAMILY_SLUGS)}")
    return tool_type


@bp.get("/<tool_slug>/device-statistics/steps")
def family_steps(tool_slug: str):
    # 표 A + 화면 묶음 판정 두 개. 판정을 여기서 붙이는 것은 규칙(family_rules.py)을
    # 프론트에 한 벌 더 두지 않기 위해서입니다. AVIS/ICANS 이미지 step 은 all 에만
    # 듭니다 (planstep_r3.txt) — normal 은 마지막 토큰 규칙이 이미 거릅니다.
    tool_type = _family_tool_type(tool_slug)
    catalog = _catalog_or_none()
    return jsonify([
        {
            **row,
            # 카탈로그 밖 device 도 목록에 남깁니다 — 화면이 "카탈로그 없음" 으로 표시합니다.
            "in_catalog": _in_catalog(catalog, row["lot_cd"]),
            "normal": is_family_normal_step(tool_type, row["oper_desc"], row["skip_yn"]),
            "sample": is_family_sample_recipe(row["recipe_id"]) and not is_image_step(row["oper_desc"]),
        }
        for row in get_family_steps(tool_type)
    ])


@bp.get("/<tool_slug>/device-statistics/params")
def family_params(tool_slug: str):
    # 표 B 전체는 수만 행이라 recipe 하나씩만 내립니다.
    tool_type = _family_tool_type(tool_slug)
    recipe_id = request.args.get("recipe_id", "").strip()
    if not recipe_id:
        abort(400, description="recipe_id query parameter is required")
    return jsonify([row for row in get_family_params(tool_type) if row["recipe_id"] == recipe_id])


@bp.get("/<tool_slug>/device-statistics/recipe-status")
def family_recipe_status(tool_slug: str):
    return jsonify(get_family_recipe_status(_family_tool_type(tool_slug)))


@bp.get("/<tool_slug>/device-statistics/activity")
def family_activity(tool_slug: str):
    catalog = _catalog_or_none()
    return jsonify([
        {**row, "in_catalog": _in_catalog(catalog, row["lot_cd"])}
        for row in get_family_activity(_family_tool_type(tool_slug))
    ])
