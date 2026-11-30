"""SWAP SURFACE for recipe_usage (VeritySEM / Provision).

Routes import only this module. What is swapped is three RAW loaders --
``load_list_rows`` / ``load_usage_rows`` / ``load_resident`` (and the
VeritySEM-only ``load_tool_meas_rows``) in
``providers/mock.py`` or ``providers/office.py`` -- returning the Redis keys'
own column shape. The aggregation into ``contracts.py`` happens here, once,
through ``providers/_shape.py``, so the gitignored ``office.py`` copy carries
no rule that could go stale.

The roster is ``sem_list``'s own dispatcher, never a provider of this feature:
at the office that pairing is declared in ``_OFFICE_DEPENDENCIES``.
"""

from datetime import date, datetime, timedelta, timezone

from backend._runtime.data_provider import get_data_provider
from backend.ebeam.recipe_usage.contracts import (
    AmatToolType,
    CatalogResponse,
    LotsResponse,
    RecipeDetailResponse,
    StatusResponse,
)
from backend.ebeam.recipe_usage.providers._shape import (
    FAMILY_KEYS,
    FamilyError,
    Roster,
    WindowError,
    build_catalog,
    build_lots,
    build_recipe_detail,
    build_status,
    check_window,
    family_roster,
    parse_day,
)
from backend.sem_list.data import get_sem_list


__all__ = [
    "FamilyError", "WindowError",
    "get_catalog", "get_lots", "get_recipe_detail", "get_status", "parse_day",
]

_KST = timezone(timedelta(hours=9), "KST")


def _provider():
    if get_data_provider("recipe_usage") == "office":
        from backend.ebeam.recipe_usage.providers import office
        return office
    from backend.ebeam.recipe_usage.providers import mock
    return mock


def _roster(tool_type: AmatToolType) -> Roster:
    return family_roster(get_sem_list(), tool_type)


def get_catalog(
    tool_type: AmatToolType, fab_names: tuple[str, ...]
) -> CatalogResponse:
    return build_catalog(
        tool_type,
        fab_names,
        _roster(tool_type),
        _provider().load_list_rows(tool_type),
        _provider().load_resident(tool_type),
    )


def get_recipe_detail(
    tool_type: AmatToolType, recipe_id: str, fab_names: tuple[str, ...]
) -> RecipeDetailResponse:
    return build_recipe_detail(
        tool_type,
        recipe_id,
        fab_names,
        _roster(tool_type),
        _provider().load_list_rows(tool_type),
        _provider().load_usage_rows(tool_type),
        _provider().load_resident(tool_type),
    )


def get_status(
    tool_type: AmatToolType,
    fab_names: tuple[str, ...],
    start: date | None,
    end: date | None,
) -> StatusResponse:
    """Raises `WindowError` for a reversed or over-long window."""
    check_window(start, end)
    return build_status(
        tool_type,
        fab_names,
        _roster(tool_type),
        _provider().load_usage_rows(tool_type),
        start,
        end,
        today=datetime.now(_KST).date(),
    )


def get_lots(
    tool_type: AmatToolType,
    fab_names: tuple[str, ...],
    eqp_id: str | None,
    recipe_id: str | None,
    start: date | None,
    end: date | None,
) -> LotsResponse:
    """Raises `FamilyError` for a family without the key, `WindowError` as status."""
    if FAMILY_KEYS[tool_type].tool_meas_key is None:
        raise FamilyError(f"{tool_type} has no per-lot measurement key")
    check_window(start, end)
    return build_lots(
        tool_type,
        fab_names,
        _roster(tool_type),
        _provider().load_tool_meas_rows(tool_type),
        eqp_id,
        recipe_id,
        start,
        end,
        today=datetime.now(_KST).date(),
    )
