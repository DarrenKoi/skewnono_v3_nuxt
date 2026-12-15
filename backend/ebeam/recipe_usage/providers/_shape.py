"""Redis 키 레지스트리와 mock·office 공용 집계.

provider 는 raw 로더만 제공합니다 -- `load_list_rows`, `load_usage_rows`,
`load_resident`, 그리고 VeritySEM 전용 `load_tool_meas_rows`. 값은 Redis 키의
컬럼 모양 그대로이고,
여기서 계약(`contracts.py`) 모양으로 접습니다. 집계가 한 곳에 있으므로 office
어댑터는 "Redis 를 읽고 타입을 맞추는" 일만 합니다(`office.py` 는 gitignore 된
사본이라, 거기 든 규칙은 한 대의 기계에만 배포됩니다).

스키마 원본: docs/datatables/veritysem/recipe_usage.txt

여기서 지키는 규칙 (user-confirmed 2026-11-12):

* 명부는 sem_list 뿐입니다. 키에는 있으나 명부에 없는 장비의 행은 버리고,
  명부에는 있으나 실적이 없는 장비는 0 으로 남깁니다.
* fab 범위는 명부의 fab_name 으로 정합니다. 키의 fab_name / fac_id 컬럼은 읽지
  않습니다(fac_id=R3 · fab_name=R4 조합이 실재합니다).
* list 키의 grain 은 (eqp_id, recipe_id, fab_id) 입니다. (eqp_id, recipe_id) 는
  유일하지 않으므로 fab_id 를 가로질러 n_uses 는 더하고 first/last 는 min/max
  합니다. fab_id 는 응답에 나가지 않습니다.
* VeritySEM 은 키에 split 컬럼이 없으므로 recipe_id 가 "/" 로 정확히 4조각일 때만
  <TYPE>/<Product>/<Layer>/<RecipeName> 으로 잘라 세 칸을 채웁니다 (사용자 요청
  2026-12-16, DEVICE=Product · JOB=RecipeName 대응은 OFFICE-VERIFY). 4조각이 아닌 id 가 실재하며, 그런 id 는 비워 둡니다. recipe_id 자체는
  언제나 원문 그대로입니다.
  Provision 의 split 컬럼은 키가 준 값을 우선 옮기고, 키에 행이 없는 장비 상주
  전용 recipe 만 "/" 로 정확히 3조각일 때 잘라 채웁니다 (user-confirmed 2026-11-16,
  나눠서 정렬하기 위해). 3조각이 아니면 비워 둡니다.
* usage 의 기간은 행의 dt 로만 셉니다. 90일 창을 가정하지 않습니다.
* 장비 상주는 VeritySEM 이 목록 key 의 in_snapshot, Provision 이 resident
  hash 입니다. VeritySEM 의 in_mes=False 행은 n_uses / 날짜를 세지 않습니다
  (user-confirmed 2026-11-30 스키마, 규칙은 이 저장소의 결정).
"""

from __future__ import annotations

import re
from collections import defaultdict
from datetime import date, timedelta
from typing import Iterable, Mapping, NamedTuple, NotRequired, TypedDict

from backend.ebeam._tool_specs import model_to_tool_type
from backend.ebeam.recipe_usage.contracts import (
    AmatToolType,
    CatalogResponse,
    LotsResponse,
    RecipeDetailResponse,
    StatusResponse,
)


SPLIT_COLUMNS = ("product_id", "layer_id", "recipe_name")
# VeritySEM 전용 (user-confirmed 2026-11-30). Provision 목록 key 에는 없습니다.
FLAG_COLUMNS = ("in_mes", "in_snapshot")
_LIST_COLUMNS = (
    "eqp_id", "fac_id", "fab_name", "fab_id", "recipe_id",
    "n_uses", "first_used", "last_used",
)
USAGE_COLUMNS = (
    "dt", "eqp_id", "fac_id", "fab_name", "recipe_id",
    "runs", "wafers", "meas_min", "meas_min_active", "fail_runs",
    "first_start", "last_start",
)

# VeritySEM 전용 lot 단위 측정 key (user-confirmed 2026-11-30).
TOOL_MEAS_COLUMNS = (
    "dt", "eqp_id", "fac_id", "fab_name", "recipe_id",
    "lot_id", "start_tm", "end_tm", "dur_min",
)

DEFAULT_WINDOW_DAYS = 14
MAX_WINDOW_DAYS = 366
# ponytail: 응답 행 상한. 화면은 표 하나라 이 이상은 읽히지 않습니다; 넘으면
# total 로 알리고, 페이지가 필요해지면 그때 offset 을 붙입니다.
LOTS_LIMIT = 2000


class WindowError(ValueError):
    """요청한 기간이 뒤집혔거나 너무 깁니다. 라우트가 400 으로 답합니다."""


class FamilyError(ValueError):
    """이 계열에는 그 key 가 없습니다(Provision 의 lot 단위 측정). 400 입니다."""


class FamilyKeys(NamedTuple):
    list_key: str
    list_columns: tuple[str, ...]
    usage_key: str
    # None = 읽지 않습니다. VeritySEM 의 장비 상주는 목록 key 의 in_snapshot 이
    # 대신합니다 (v3_verity_unique_rcp_list 는 그것으로 대체되었습니다).
    resident_hash: str | None
    # 문서에만 있고 읽지 않습니다: recipe -> [eqp_id] 는 장비 상주(VeritySEM 은
    # in_snapshot, Provision 은 resident_hash)를 뒤집은 것과 같은 관계라서, 읽으면
    # fab 마다 키 하나씩 왕복만 늘어납니다.
    tools_in_rcp_pattern: str
    # None = 이 계열에는 lot 단위 측정 key 가 없습니다.
    tool_meas_key: str | None


FAMILY_KEYS: dict[AmatToolType, FamilyKeys] = {
    "veritysem": FamilyKeys(
        list_key="v3_df_verity_recipes",
        list_columns=_LIST_COLUMNS + FLAG_COLUMNS,
        usage_key="v3_df_verity_recipe_usage",
        resident_hash=None,
        tools_in_rcp_pattern="v3_verity_tools_in_rcp_{fab}",
        tool_meas_key="v3_df_verity_tool_meas",
    ),
    "provision": FamilyKeys(
        list_key="v3_df_provision_recipes",
        list_columns=_LIST_COLUMNS + SPLIT_COLUMNS,
        usage_key="v3_df_provision_recipe_usage",
        # Provision 목록 key 에는 in_snapshot 이 없으므로 이 hash 를 계속 읽습니다
        # (이름 user-confirmed 2026-11-30).
        resident_hash="v3_provision_unique_rcp_list",
        tools_in_rcp_pattern="v3_provision_tools_in_rcp_{fab}",
        tool_meas_key=None,
    ),
}


class ListRow(TypedDict):
    eqp_id: str
    fac_id: str
    fab_name: str
    fab_id: str
    recipe_id: str
    n_uses: int
    first_used: str
    last_used: str
    in_mes: NotRequired[bool]          # VeritySEM 전용
    in_snapshot: NotRequired[bool]     # VeritySEM 전용
    product_id: NotRequired[str]
    layer_id: NotRequired[str]
    recipe_name: NotRequired[str]


class UsageRow(TypedDict):
    dt: str
    eqp_id: str
    fac_id: str
    fab_name: str
    recipe_id: str
    runs: int
    wafers: int
    meas_min: float
    meas_min_active: float
    fail_runs: int
    first_start: str
    last_start: str


class ToolMeasRow(TypedDict):
    dt: str
    eqp_id: str
    fac_id: str
    fab_name: str
    recipe_id: str
    lot_id: str
    start_tm: str
    end_tm: str
    dur_min: float


Resident = Mapping[str, Iterable[str]]


class RosterTool(NamedTuple):
    eqp_id: str
    fab_name: str
    eqp_model_cd: str


Roster = dict[str, RosterTool]


def family_roster(sem_rows: Iterable[Mapping], tool_type: AmatToolType) -> Roster:
    """sem_list 에서 이 계열 장비만, eqp_id 당 한 행(먼저 나온 행)으로."""
    roster: Roster = {}
    for row in sem_rows:
        if model_to_tool_type(row["eqp_model_cd"]) != tool_type:
            continue
        eqp_id = str(row["eqp_id"]).strip()
        if eqp_id:
            roster.setdefault(eqp_id, RosterTool(
                eqp_id, str(row["fab_name"]).strip(), str(row["eqp_model_cd"]).strip(),
            ))
    return roster


def _in_fabs(roster: Roster, fab_names: Iterable[str]) -> Roster:
    wanted = {name.strip().upper() for name in fab_names if name.strip()}
    if not wanted:
        return roster
    return {
        eqp_id: tool for eqp_id, tool in roster.items()
        if tool.fab_name.upper() in wanted
    }


def _earliest(a: str | None, b: str | None) -> str | None:
    return min(filter(None, (a, b)), default=None)


def _latest(a: str | None, b: str | None) -> str | None:
    return max(filter(None, (a, b)), default=None)


class _Seen:
    """list 키의 여러 행(fab_id 별)을 하나로 접은 것."""

    def __init__(self) -> None:
        self.n_uses = 0
        self.first_used: str | None = None
        self.last_used: str | None = None
        self.in_mes = False
        self.on_tool = False

    def add(self, row: ListRow) -> None:
        # Provision 목록 행은 플래그가 없고 전부 MES 실적입니다. VeritySEM 은
        # in_mes=False 행(스냅샷 전용)이 있으며, 그 행의 n_uses / 날짜는 MES
        # JobStart 가 아니므로 세지 않습니다. fab_id 행끼리는 OR 로 접습니다.
        if row.get("in_snapshot"):
            self.on_tool = True
        if not row.get("in_mes", True):
            return
        self.n_uses += row["n_uses"]
        self.first_used = _earliest(self.first_used, row["first_used"])
        self.last_used = _latest(self.last_used, row["last_used"])
        self.in_mes = True


def _has_evidence(row: ListRow) -> bool:
    """in_mes 도 in_snapshot 도 아닌 VeritySEM 행은 무엇의 근거도 아닙니다."""
    return bool(row.get("in_mes", True) or row.get("in_snapshot"))


class _CatalogCell(_Seen):
    def __init__(self) -> None:
        super().__init__()
        self.eqp_ids: set[str] = set()
        self.split = ("", "", "")


def _split_id(tool_type: AmatToolType, recipe_id: str) -> tuple[str, str, str]:
    """(product, layer, recipe name). 계열의 조각 수와 다르면 셋 다 빈 값입니다."""
    parts = recipe_id.split("/")
    if len(parts) != (4 if tool_type == "veritysem" else 3):
        return ("", "", "")
    return (parts[-3], parts[-2], parts[-1])


def build_catalog(
    tool_type: AmatToolType,
    fab_names: tuple[str, ...],
    roster: Roster,
    list_rows: Iterable[ListRow],
    resident: Resident,
) -> CatalogResponse:
    """(recipe_id, 명부 fab_name) 당 한 행. list 키와 장비 상주 hash 의 합집합."""
    scope = _in_fabs(roster, fab_names)
    cells: dict[tuple[str, str], _CatalogCell] = defaultdict(_CatalogCell)

    for row in list_rows:
        tool = scope.get(row["eqp_id"])
        if tool is None or not _has_evidence(row):
            continue
        cell = cells[(row["recipe_id"], tool.fab_name)]
        cell.add(row)
        cell.eqp_ids.add(tool.eqp_id)
        cell.split = (
            _split_id(tool_type, row["recipe_id"]) if tool_type == "veritysem"
            else tuple(row.get(column, "") for column in SPLIT_COLUMNS)
        )

    for eqp_id, recipe_ids in resident.items():
        tool = scope.get(eqp_id)
        if tool is None:
            continue
        for recipe_id in recipe_ids:
            cell = cells[(recipe_id, tool.fab_name)]
            cell.on_tool = True
            cell.eqp_ids.add(tool.eqp_id)
            if not cell.in_mes:
                cell.split = _split_id(tool_type, recipe_id)

    rows = [
        {
            "recipe_id": recipe_id,
            "fab_name": fab_name,
            "product_id": cell.split[0],
            "layer_id": cell.split[1],
            "recipe_name": cell.split[2],
            "eqp_ids": sorted(cell.eqp_ids),
            "n_uses": cell.n_uses,
            "first_used": cell.first_used,
            "last_used": cell.last_used,
            "source": (
                "both" if cell.in_mes and cell.on_tool
                else "mes" if cell.in_mes else "tool"
            ),
        }
        for (recipe_id, fab_name), cell in sorted(cells.items())
    ]
    return {
        "tool_type": tool_type,
        "fab_names": list(fab_names),
        "total": len(rows),
        "rows": rows,
    }


class _Totals:
    def __init__(self) -> None:
        self.runs = 0
        self.wafers = 0
        self.meas_min = 0.0
        self.meas_min_active = 0.0
        self.fail_runs = 0
        self.last_start: str | None = None

    def add(self, row: UsageRow) -> None:
        self.runs += row["runs"]
        self.wafers += row["wafers"]
        self.meas_min += row["meas_min"]
        self.meas_min_active += row["meas_min_active"]
        self.fail_runs += row["fail_runs"]
        self.last_start = _latest(self.last_start, row["last_start"])

    def sums(self) -> dict:
        return {
            "runs": self.runs,
            "wafers": self.wafers,
            "meas_min": round(self.meas_min, 2),
            "meas_min_active": round(self.meas_min_active, 2),
            "fail_runs": self.fail_runs,
        }

    def rated(self) -> dict:
        # avg_meas_min 은 fail_runs 가 많으면 낮게 나옵니다: JobEnd 가 없는 작업은
        # meas_min 이 0 인 채로 runs 에는 들어갑니다. 키가 이유를 저장하지 않으므로
        # 보정하지 않고 그대로 냅니다.
        return {
            **self.sums(),
            "fail_rate": round(self.fail_runs / self.runs, 4) if self.runs else 0.0,
            "avg_meas_min": round(self.meas_min / self.runs, 2) if self.runs else 0.0,
        }


def build_recipe_detail(
    tool_type: AmatToolType,
    recipe_id: str,
    fab_names: tuple[str, ...],
    roster: Roster,
    list_rows: Iterable[ListRow],
    usage_rows: Iterable[UsageRow],
    resident: Resident,
) -> RecipeDetailResponse:
    scope = _in_fabs(roster, fab_names)
    seen: dict[str, _Seen] = defaultdict(_Seen)

    for row in list_rows:
        if row["recipe_id"] == recipe_id and row["eqp_id"] in scope and _has_evidence(row):
            seen[row["eqp_id"]].add(row)
    for eqp_id, recipe_ids in resident.items():
        if eqp_id in scope and recipe_id in recipe_ids:
            seen[eqp_id].on_tool = True

    daily: dict[str, _Totals] = defaultdict(_Totals)
    for row in usage_rows:
        if row["recipe_id"] == recipe_id and row["eqp_id"] in scope:
            daily[row["dt"]].add(row)

    return {
        "tool_type": tool_type,
        "recipe_id": recipe_id,
        "fab_names": list(fab_names),
        "tools": [
            {
                "eqp_id": eqp_id,
                "fab_name": scope[eqp_id].fab_name,
                "n_uses": tool.n_uses,
                "first_used": tool.first_used,
                "last_used": tool.last_used,
                "on_tool": tool.on_tool,
            }
            for eqp_id, tool in sorted(seen.items())
        ],
        "daily": [{"date": dt, **daily[dt].sums()} for dt in sorted(daily)],
    }


_DAY = re.compile(r"\d{4}-\d{2}-\d{2}")


def parse_day(text: str) -> date:
    """엄격한 YYYY-MM-DD. `date.fromisoformat` 이 받는 20261101 · 2026-W44-7 은
    ValueError 입니다 -- 문자열 비교로 기간을 거르므로 한 가지 꼴만 받습니다."""
    if not _DAY.fullmatch(text):
        raise ValueError(f"not YYYY-MM-DD: {text!r}")
    return date.fromisoformat(text)


def _window(
    start: date | None, end: date | None, anchor: str | None, today: date
) -> tuple[date, date]:
    if end is None:
        # 오늘 dt 는 존재하지 않습니다 -- 행이 하나도 없을 때의 기본값도 전날입니다.
        end = date.fromisoformat(anchor) if anchor else today - timedelta(days=1)
    if start is None:
        try:
            start = end - timedelta(days=DEFAULT_WINDOW_DAYS - 1)
        except OverflowError:
            raise WindowError("date window starts before 0001-01-01") from None
    if end < start:
        raise WindowError("end_date is before start_date")
    if (end - start).days >= MAX_WINDOW_DAYS:
        raise WindowError(f"date window is longer than {MAX_WINDOW_DAYS} days")
    return start, end


def check_window(start: date | None, end: date | None) -> None:
    """key 를 읽기 전에 거절할 수 있는 기간을 거절합니다(502 가 아니라 400).

    end 가 주어지면 anchor 없이도 전부 판정됩니다. end 가 없으면 기본 end 가
    적재된 dt 에 달려 있으므로 `_window` 가 나중에 판정합니다.
    """
    if end is not None:
        _window(start, end, None, end)


def build_status(
    tool_type: AmatToolType,
    fab_names: tuple[str, ...],
    roster: Roster,
    usage_rows: Iterable[UsageRow],
    start: date | None,
    end: date | None,
    today: date,
) -> StatusResponse:
    """기간 요약. 기본 기간은 anchor_date 로 끝나는 14일입니다.

    `anchor_date` / `data_start` 는 fab 필터와 무관하게 이 계열 명부 장비의 행
    전체에서 구합니다 -- 적재된 데이터의 범위이지 선택한 fab 의 실적이 아니라서,
    fab 을 바꿀 때마다 날짜 선택기의 한계가 움직이면 안 됩니다.

    기간이 뒤집혔거나 `MAX_WINDOW_DAYS` 를 넘으면 `WindowError` 입니다.
    """
    family_rows = [row for row in usage_rows if row["eqp_id"] in roster]
    anchor = max((row["dt"] for row in family_rows), default=None)
    data_start = min((row["dt"] for row in family_rows), default=None)
    start, end = _window(start, end, anchor, today)
    start_date, end_date = start.isoformat(), end.isoformat()
    scope = _in_fabs(roster, fab_names)

    total = _Totals()
    by_day: dict[str, _Totals] = defaultdict(_Totals)
    by_recipe: dict[str, _Totals] = defaultdict(_Totals)
    by_tool: dict[str, _Totals] = defaultdict(_Totals)
    recipe_tools: dict[str, set[str]] = defaultdict(set)
    tool_recipe_runs: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))

    for row in family_rows:
        eqp_id, recipe_id = row["eqp_id"], row["recipe_id"]
        if eqp_id not in scope or not start_date <= row["dt"] <= end_date:
            continue
        for totals in (total, by_day[row["dt"]], by_recipe[recipe_id], by_tool[eqp_id]):
            totals.add(row)
        recipe_tools[recipe_id].add(eqp_id)
        tool_recipe_runs[eqp_id][recipe_id] += row["runs"]

    days = [
        (start + timedelta(days=offset)).isoformat()
        for offset in range((end - start).days + 1)
    ]
    recipes = [
        {
            "recipe_id": recipe_id,
            **totals.rated(),
            "eqp_ids": sorted(recipe_tools[recipe_id]),
            "fab_names": sorted({scope[e].fab_name for e in recipe_tools[recipe_id]}),
            "last_start": totals.last_start,
        }
        for recipe_id, totals in by_recipe.items()
    ]
    equipments = []
    for eqp_id, tool in scope.items():
        totals = by_tool.get(eqp_id) or _Totals()
        recipe_runs = tool_recipe_runs.get(eqp_id, {})
        equipments.append({
            "eqp_id": eqp_id,
            "fab_name": tool.fab_name,
            "eqp_model_cd": tool.eqp_model_cd,
            **totals.rated(),
            "recipe_count": len(recipe_runs),
            "top_recipe": min(
                recipe_runs, key=lambda r: (-recipe_runs[r], r), default=None
            ),
            "last_start": totals.last_start,
        })

    return {
        "tool_type": tool_type,
        "fab_names": list(fab_names),
        "start_date": start_date,
        "end_date": end_date,
        "anchor_date": anchor,
        "data_start": data_start,
        "summary": {
            **total.rated(),
            "recipe_count": len(by_recipe),
            "active_tool_count": sum(1 for t in by_tool.values() if t.runs > 0),
            "tool_count": len(scope),
        },
        "daily": [
            {"date": day, **(by_day.get(day) or _Totals()).sums()} for day in days
        ],
        "recipes": sorted(recipes, key=lambda r: (-r["meas_min"], r["recipe_id"])),
        "equipments": sorted(equipments, key=lambda r: (-r["meas_min"], r["eqp_id"])),
    }


_LOT_COLUMNS = ("dt", "eqp_id", "recipe_id", "lot_id", "start_tm", "end_tm", "dur_min")


def build_lots(
    tool_type: AmatToolType,
    fab_names: tuple[str, ...],
    roster: Roster,
    tool_meas_rows: Iterable[ToolMeasRow],
    eqp_id: str | None,
    recipe_id: str | None,
    start: date | None,
    end: date | None,
    today: date,
    limit: int = LOTS_LIMIT,
) -> LotsResponse:
    """한 장비 그리고/또는 한 recipe 의 lot 목록, 최신 시작 먼저.

    기본 기간은 status 와 같습니다 -- 이 계열 명부 장비의 최신 dt 로 끝나는 14일.
    """
    family_rows = [row for row in tool_meas_rows if row["eqp_id"] in roster]
    anchor = max((row["dt"] for row in family_rows), default=None)
    start, end = _window(start, end, anchor, today)
    start_date, end_date = start.isoformat(), end.isoformat()
    scope = _in_fabs(roster, fab_names)
    matched = sorted(
        (
            {column: row[column] for column in _LOT_COLUMNS}
            for row in family_rows
            if row["eqp_id"] in scope
            and start_date <= row["dt"] <= end_date
            and eqp_id in (None, row["eqp_id"])
            and recipe_id in (None, row["recipe_id"])
        ),
        key=lambda row: (row["start_tm"], row["eqp_id"], row["lot_id"]),
        reverse=True,
    )
    return {
        "tool_type": tool_type,
        "fab_names": list(fab_names),
        "eqp_id": eqp_id,
        "recipe_id": recipe_id,
        "start_date": start_date,
        "end_date": end_date,
        "total": len(matched),
        "rows": matched[:limit],
    }
