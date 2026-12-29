"""Stable response contracts for meas_hist endpoints."""

from __future__ import annotations

from typing import Literal, TypedDict

from backend.ebeam._tool_specs import ToolType


__all__ = [
    "MeasHistRow",
    "MeasHistResponse",
    "MeasHistRecipeName",
    "MeasHistSearchResponse",
    "MeasHistFacetValue",
    "MeasHistFacetsResponse",
    "LotParameterResponse",
]


class MeasHistRow(TypedDict):
    id: str
    fac_id: str
    fab_name: str
    vendor_nm: Literal["HITACHI", "AMAT"]
    eqp_id: str
    eqp_ip: str
    eqp_model_cd: str
    tool_type: ToolType
    lot_cd: str
    lot_id: str
    class_name: str
    recipe_name: str
    full_name: str
    timestamp: str
    start_time: str
    end_time: str
    meastime: int
    msr: str
    msr_check: Literal["Yes", "No"]
    align_fail: Literal["Pass", "Fail", "NA"]
    total_images: int
    fail_images: int
    fail_ratio: float  # PERCENT, 0..100 — 4.57 means 4.57%. Never a fraction.
    idp_name: str
    idw_name: str


class MeasHistResponse(TypedDict):
    tool_type: ToolType | None
    fab_name: str | None
    recipe_name: str | None
    total: int
    rows: list[MeasHistRow]


class MeasHistRecipeName(TypedDict):
    """One distinct (recipe, fab) the current recipe filter matched.

    The pair grain exists for multi-fab recipe-search: the fallback probe
    tags every discovered name with the fab it was measured in, so the UI
    can badge and owner-route it exactly like a catalog row. ``fab_name``
    may be ``""`` when the source documents carry no fab (dirty office
    data) — "name known, owner unknown", never a reason to hide the name.
    """

    full_name: str
    fab_name: str


class MeasHistSearchResponse(TypedDict):
    total: int
    capped: bool
    recipe_names: list[MeasHistRecipeName]
    recipe_names_complete: bool
    offset: int
    limit: int
    range: dict[str, str]
    out_of_retention: bool
    rows: list[MeasHistRow]


class MeasHistFacetValue(TypedDict):
    value: str
    count: int


class MeasHistFacetsResponse(TypedDict):
    tool_type: ToolType | None
    anchor: str
    # First day still searched. anchor - retention_days, or earlier when one of
    # the families asked for has older data than the rest (a stalled loader).
    floor: str
    retention_days: int
    fab: list[MeasHistFacetValue]
    model: list[MeasHistFacetValue]
    eq: list[MeasHistFacetValue]


class MeasHistWindowRows(TypedDict):
    """A provider's answer for one window. `capped` = more rows matched than
    were returned; the page says so instead of dropping them silently."""
    rows: list[MeasHistRow]
    capped: bool


class MeasHistWindowResponse(TypedDict):
    """Measurements of one tool whose start-end span overlaps `start`..`end`.

    `at` is the hardware timestamp the window was built around; all three are
    offset-less KST wall clock, like the hardware indices.
    """
    eqp_id: str
    at: str
    start: str
    end: str
    rows: list[MeasHistRow]
    capped: bool


class LotParameterItem(TypedDict):
    """One parameter of one measurement."""
    msr: str
    measured_at: str  # KST with its offset, unlike MeasHistRow's Z
    fab_name: str
    tool_type: ToolType
    eqp_id: str
    eqp_model_cd: str
    recipe: str
    parameter: str
    unit: str
    count: int  # points that have a value
    mean: float
    std: float | None  # sample (n-1); None when one point cannot have a spread
    min: float
    max: float


class LotParameterPoint(TypedDict):
    sequence: int
    chip_number: str
    cd_value: float | None


class LotRecipeCandidate(TypedDict):
    fab_name: str
    tool_type: ToolType
    recipe: str
    measurements: int
    eqp_ids: list[str]  # the way in when fab_name is blank


class LotParameterCandidate(TypedDict):
    parameter: str
    msr_count: int
    valid_count: int


class LotParameterRange(TypedDict):
    """What one family could be asked. Each has its own loader, so each has its own
    newest day, and "no measurement" is only true up to that day."""
    tool_type: ToolType
    state: Literal["searched", "retention_expired", "not_yet_available"]
    searched_from: str | None
    searched_to: str | None
    data_until: str


LotParameterCoverage = TypedDict("LotParameterCoverage", {
    "history": int,            # measurements of the chosen recipe in the period
    "msr": int,                # of those, how many carry a file name
    "read": int,               # files read for THIS page
    "file_missing": int,       # past retention, or never stored
    "unreadable": int,         # there, but reading it failed
    "parameter_missing": int,  # read, and the parameter is not in it
    "no_valid_value": int,     # read, and every point of the parameter is null
})


class LotParameterResponse(TypedDict):
    status: Literal[
        "ok", "partial", "choose_recipe", "choose_parameter", "too_many",
        "no_measurement", "retention_expired", "not_yet_available",
    ]
    view: Literal["summary", "rows"]
    lot: str
    recipe: str | None
    parameter: str | None
    fab: str | None
    tool_type: ToolType | None
    eq: str | None
    requested: dict[str, str | None]
    ranges: list[LotParameterRange]
    fetched_at: str
    coverage: LotParameterCoverage
    recipes: list[LotRecipeCandidate]
    parameters: list[LotParameterCandidate]
    items: list[LotParameterItem]
    rows: list[LotParameterPoint]
    offset: int
    limit: int
    next_offset: int | None
    warnings: list[str]
    page_url: str | None
