# device_statistics — office migration

## Status (2026-07-31)

`providers/office_example.py` is **implemented, not yet office-verified.** All
five functions are written against the real sources; `cp office_example.py
office.py` at the office and run the Verify command at the bottom.

주차 스냅샷 스케줄러는 이제 존재합니다(`backend/_scheduler/`). 월요일
01:00 에 `write_weekly_snapshot()`, 02:30 에 `sweep_weekly_snapshots()` 가
돕니다. 사무실에서는 `cp office_example.py office.py` 만 하면 켜집니다.

One fact is easy to re-break: **`skip_yn` — `"Y"` means skipped, and the field
has THREE values** (`"Y"`, `"N"`, and `"D"`; blank is 0 rows in all four
planstep indexes, office 확인 2026-11-04). Selecting measured steps is
`!= "Y"`, never `== "N"` — the latter silently drops every `"D"` step.
Both the adapter and the mock funnel this through one `_is_measuring()`.

The remaining OFFICE-VERIFY items are listed in the adapter's module
docstring.

## Rules

- Edit ONLY `providers/office.py`. Never touch `routes.py`, `data.py`,
  `providers/mock.py`, `providers/snapshot_store.py`, `providers/statistics.py`,
  `providers/recipe_params.py`, `providers/rules.py`, `contracts.py`, or
  `tests/`. (`data.py` 는 2026-08-01 에 스케줄러 진입점 두 개가 추가되면서 한 번
  바뀌었습니다 — dispatcher 에 함수를 더한 것이며 `_provider()` 선택 로직은
  그대로입니다. 사무실 방문에서는 여전히 건드리지 않습니다.)
- Normalize every result to the shapes in `contracts.py` before returning.
- Definition of done: the Verify command at the bottom is green.
- Implement **all five** functions here: `get_r3_device_grp`,
  `get_device_desc`, `get_recipe_params`, `get_weekly_trend_data`,
  `get_rules`. These back six GET endpoints (`recipe-statistics` and
  `recipe-trend` both call `get_weekly_trend_data`, just with different
  arguments and different route-level post-processing).
- **일곱 개**를 구현합니다: 기존 다섯 개에 더해 `write_weekly_snapshot`,
  `sweep_weekly_snapshots`. 뒤의 두 개는 스케줄러가 부르며 화면이 부르지
  않습니다.
- **External importer — do not break this.** `backend/ebeam/_analytics.py`'s `lot_metadata()` lazily imports `get_device_desc` and
  `get_r3_device_grp` from `device_statistics.data` (the switch you are
  implementing here) — it powers Recipe TAT's device quick-filter chips.
  Once office is selected, `lot_metadata()` will read office data
  automatically; make sure `get_device_desc()`/`get_r3_device_grp()` keep
  returning the same row shapes (`lot_cd`, `fac_id`, `prod_catg_cd`,
  `tech_nm` are the fields it actually reads).
- **Do NOT touch `providers/mock.py`'s `_lot_index` export or the recipe_tat
  import that reads it.** `backend/ebeam/recipe_tat/providers/mock.py` imports `_lot_index` directly from
  `device_statistics.providers.mock` — NOT from `device_statistics.data` —
  by design. That import intentionally bypasses this office switch: Recipe
  TAT's own mock provider needs a mock lot pool regardless of which
  provider device_statistics itself is running, since Recipe TAT has no
  office adapter of its own here. Nothing in this office migration should
  change that import path.

## Endpoint: GET /api/cdsem/device-statistics/r3-device-grp

- Handler: `routes.py` → `r3_device_grp()` → `data.get_r3_device_grp()`, no
  query params.
- Contract: `list[R3DeviceGrpRow]` —

  ```python
  class R3DeviceGrpRow(TypedDict):
      id: str
      fac_id: str
      plan_catg_type: str
      prod_catg_cd: str
      tech_cd: str
      den_type: str
      prod_grp_typ: str
      gen_typ: str
      lot_cd: str
      plan_grade_cd: str
      lake_load_tm: str
      ctn_desc: str
  ```

- Mock behavior: a fixed, memoized (`lru_cache`) universe of 2000 rows
  generated once per process, all with `fac_id: "R3"` and unique
  `lot_cd`/`id` values (`R{base36 index}` / `R3-####`). Deterministic per
  process via a fixed RNG seed (`20260426`) — the same rows every call
  within a process, not necessarily byte-identical across process restarts
  if the generator changes, but stable within a running server.
- Office data source: Redis `r3_device_grp` (parquet DataFrame). Columns map
  1:1 except `plan_catg_typ`→`plan_catg_type` and `den_typ`→`den_type`; `id`
  has no source column and is synthesized as `{fac_id}-{lot_cd}` (a row index
  would move every device's id whenever the catalog changes). See
  `docs/datatables/hitachi/r3_device_grp.txt`.
- Notes: **this endpoint has no query params** — unlike
  `recipe-statistics`/`recipe-params`/`recipe-trend` below, there is no
  lot-narrowing here to preserve. `lot_cd` is the join key shared with
  `device-desc` below — office must keep both tables' `lot_cd` vocabularies
  compatible for `recipe-params`/`recipe-statistics`/`recipe-trend`'s
  downstream lot lookups to work at all.
- Office activity filter (user-confirmed 2026-08-04): the office adapter
  intersects the catalog with the unique `lot_cd` set from the last 90 days
  of `ebeam_tas_lot_hist` (`_active_lot_cds`, same window as the M-fab step
  query) so the picker only lists devices with recent measurement activity —
  the raw catalog still contains retired lots. The mock does NOT stand in
  for this filter (it cannot know which lots are genuinely recent) and
  returns the full universe; only the office adapter narrows. OFFICE-VERIFY:
  confirm R3 lot codes actually appear in `ebeam_tas_lot_hist.lot_cd` (the
  recipe_tat adapter joins the same set against `r3_device_grp`, so they
  should).

## Endpoint: GET /api/cdsem/device-statistics/device-desc

- Handler: `routes.py` → `device_desc()`. Reads `fac_id` from the query
  string as a comma-separated list (`?fac_id=M11,M10`), splits and strips
  it, then calls `data.get_device_desc(fac_ids)` (empty list becomes
  `None`, meaning "no filter").
- Contract: `list[DeviceDescRow]` —

  ```python
  class DeviceDescRow(TypedDict):
      id: str
      fac_id: str
      lot_cd: str
      ctn_desc: str
      chg_tm: str
      tech_nm: str
      rnd_connector: str
  ```

- Mock behavior: a fixed, memoized 2000-row universe (400 rows per fab)
  spread across `M10`/`M11`/`M14`/`M15`/`M16`, generated once with RNG seed
  `20260427` independently of `r3_device_grp` — `rnd_connector` (the R&D
  code name a device carried pre-mass-production) is deliberately NOT
  derived from any r3_device_grp field, matching real-world data
  provenance (~90% of rows get a non-empty `rnd_connector`, ~10% get `""`).
  When `fac_ids` is provided, filtering is by exact (normalized-uppercase)
  `fac_id` match; an empty/all-falsy `fac_ids` list (after stripping)
  behaves identically to `None` — full unfiltered table.
- Office data source: Redis `device_desc` (parquet DataFrame), filtered by
  uppercase `fac_id`. The description column is `ctn_desc`, with `stn_desc`
  accepted as a fallback since that name has been recorded both ways. `id` is
  synthesized as `{fac_id}-{lot_cd}` like `r3-device-grp` above. See
  `docs/datatables/hitachi/device_desc.txt`.
- Notes: like `r3-device-grp`, this endpoint returns the full (or
  fac_id-filtered) table with no lot-narrowing — no huge-payload concern
  here relative to the trend/params endpoints below, but the unfiltered
  call is still ~2000 rows; office does not need to artificially cap it.
  The same 90-day `ebeam_tas_lot_hist` activity filter as `r3-device-grp`
  applies office-side (user-confirmed 2026-08-04, see the note there).

## Endpoint: GET /api/cdsem/device-statistics/meas-activity

- Handler: `routes.py` → `meas_activity()`. Requires `fac_id` (400 without
  it, same policy as `rules` — a ranking without a fab axis is meaningless).
  Calls `data.get_meas_activity(fac_id)`.
- Contract: `list[MeasActivityRow]` (`{lot_cd, meas_count}`), **sorted by
  `meas_count` descending** — the contract promises the order because the
  frontend's 측정 상위 N quick filter takes the first N entries after
  intersecting with the visible catalog. An unknown fab returns `[]`, never
  another fab's ranking.
- Mock behavior: deterministic per-lot fake counts (hash of `lot_cd`,
  pressed into a heavy tail — a few busy devices, a long quiet tail) over
  the fab's catalog lots. Absolute values are fabricated; only the ranking
  behavior is being stood in for.
- Office data source: the same `ebeam_tas_lot_hist` terms aggregation as
  `_active_lot_cds`, narrowed by `fab_id` term + 90-day `dt.keyword` range (not `event_tm`,
  office 확인 2026-11-04);
  `doc_count` per `lot_cd.keyword` bucket is the measurement count
  (`ebeam_tas_lot_hist.txt` activity-count usage). OFFICE-VERIFY: confirm
  R3 documents carry `fab_id="R3"` — if not, R3 ranks come back empty and
  the 측정 상위 filter silently blanks the R3 table only.

## Endpoint: GET /api/cdsem/device-statistics/recipe-statistics

- Handler: `routes.py` → `recipe_statistics()`. Reads `lot_cds` from the
  query string (comma-separated, e.g. `?lot_cds=R000,R001`), calls
  `data.get_weekly_trend_data(lot_cds or None)` (defaults: `points=8`,
  `interval_days=7`, `include_recipes=True`), then takes ONLY the latest
  date's bucket from the returned dict and reshapes it to
  `{"date": <iso>, "buckets": <TrendBucket>}` — an empty trend dict becomes
  `{"date": None, "buckets": {}}`.
- Contract (of `get_weekly_trend_data` itself — the wire response is a
  route-level reshape of this, not a separate data-layer shape):

  ```python
  class TrendBucket(TypedDict, total=False):
      all_rcp_info: list[RecipeInfoRow]
      all_summary: list[SummaryRow]
      only_normal_rcp_info: list[RecipeInfoRow]
      only_normal_summary: list[SummaryRow]
      mother_normal_rcp_info: list[RecipeInfoRow]
      mother_normal_summary: list[SummaryRow]
      only_sample_rcp_info: list[RecipeInfoRow]
      only_sample_summary: list[SummaryRow]

  # get_weekly_trend_data(...) -> dict[str, TrendBucket]  (ISO date -> bucket)
  ```

  `RecipeInfoRow`/`SummaryRow` are the per-recipe and per-lot-aggregate row
  shapes — see `contracts.py` for the full field lists (22 and 17 fields
  respectively; both carry the five ranged `para_*` counts plus their
  `_percent` siblings — `para_buckets.py` owns the boundaries).
- Mock behavior: buckets recipes into 4 categories per lot per date
  (`all`, `only_normal`, `mother_normal`, `only_sample`), each with its own
  recipe-count range (widest for `all`, narrowest for `only_sample`), and
  pairs each `*_rcp_info` list with a `*_summary` aggregate row. Generation
  is deterministic per `(lot_cd, date_index)` via `_seed_for` — repeated
  calls with the same lot/date give byte-identical output. `points`/
  `interval_days` govern how many weekly dates are generated (always the
  full window is built, then only the latest is surfaced by this route) —
  **do not change `points` from its default**: `_seed_for` keys off
  `point_index`, so reducing `points` shifts which index is "latest" and
  changes that date's generated values, breaking the deterministic-per-date
  guarantee documented on `get_weekly_trend_data`.
- **A `RecipeInfoRow` is a step, not a recipe.** Its identity is
  `(oper_seq, samp_seq)` — the identity of one `sknn-planstep-r3` document.
  `recipe_id` repeats within a lot because several steps run the same
  measurement recipe, so it is a join key only; keying rows or UI lists on it
  silently collapses steps. The mock reproduces the reuse
  (`recipe_population.SHARED_RECIPE_RATIO`, ~4% of steps), and steps sharing a
  recipe carry an identical `para_*` block because office derives those counts
  from the recipe's parameters, not from the step.
- Office data source: the **latest** weekly point is computed live from the
  step sources (R3 `sknn-planstep-r3-cd` by `prod_id` in `lot_cd + "_BASE"` /
  `lot_cd + "_CAP_BASE"`, M-fab
  `ebeam_tas_lot_hist` over the last 90 days), joined to `cdsem_idp_ver` for
  each recipe's newest `parameters` blob. Because this route only ever reads
  the latest date, it never touches the weekly snapshots. Bucket membership
  (all / only_normal / mother_normal / only_sample) is derived from the step
  name, the recipe name, and — for `mother_normal` only — the per-parameter
  mother flag. See `docs/datatables/hitachi/planstep_r3.txt` "화면의 네 버킷" and the
  **mother_para 출처** section at the end of this file.
- Notes: **huge-payload endpoint.** Called with no `lot_cds` filter, this
  fans out over every lot in the mock (2000 R3 + 2000 M-fab = 4000 lots)
  and returns a full cross-product — this is how the original capture
  produced a 1.07 GB golden file before the parity harness pinned it down
  to a single lot. The frontend
  (`frontend/app/composables/useRecipeStatisticsApi.ts`) always joins
  a user-selected lot list into `lot_cds` before calling; an unfiltered
  call is not a realistic usage pattern. The parity harness pins
  `?lot_cds=R000` (a real R3 lot, ~165 KB response) — office's realistic
  per-request size for the documented, expected usage (a handful of
  user-selected lots) should stay in the tens-to-low-hundreds of KB range,
  not the multi-GB unfiltered case.

## Endpoint: GET /api/cdsem/device-statistics/recipe-params

- Handler: `routes.py` → `recipe_params()`. Reads `lot_cds` from the query
  string (comma-separated), calls
  `data.get_recipe_params(lot_cds or None)` and returns the flat list
  directly (no route-level reshape).
- Contract: `list[RecipeParamsRow]` —

  ```python
  class ParameterRow(TypedDict):
      name: str
      point_count: int

  class RecipeParamsRow(TypedDict):
      lot_cd: str
      recipe_id: str
      fac_id: str
      ctn_desc: str
      prod_catg_cd: str
      recipe_class: Literal["Main", "Sample"]
      family: Literal["Core", "Pool", "Other"] | None   # None = 표준 포맷 아님 → Gray
      phase: Literal["EV", "tEV", "DTV", "TTV", "TV", "PV"] | None
      memory_class_auto: Literal["DRAM", "NAND", "unknown"]
      parameters: list[ParameterRow]
  ```

- Mock behavior: 100–200 recipes per requested lot (`RECIPE_COUNT_RANGE`),
  deterministic per lot via a seeded RNG (`_seed_for(lot_cd, 4242)`).
  `prod_catg_cd` is reused from the lot's own `r3_device_grp` row when it
  is an R3 lot; M-fab `device_desc` rows carry no `prod_catg_cd`, so it
  falls back to a deterministic pick. `memory_class_auto` is derived
  purely from `prod_catg_cd` (`DRAM`→`DRAM`, `NAND`/`FLASH`→`NAND`,
  anything else→`unknown`, meaning manual classification per D7). ~8% of
  recipes are deliberately "bloated" (many extra `OTHER`-type parameters)
  and ~5% deliberately carry a point-count outlier (one `EDGE_R` parameter
  pushed to 40–60 points) — these are intentional signal, not noise, so
  both the outlier-detection view and R3 compliance checks have real data
  to validate against. Parameter names are chosen from fixed per-type
  pools (`WAFER_*`, `LEVEL_*`, `EDGE_*`, `EDGE_EX_*`, plus an `OTHER` bag)
  specifically to exercise the frontend's longest-prefix type derivation
  (`EDGE_EX` > `EDGE` > `WAFER` > `LEVEL` > everything else = `OTHER`).
- Office data source: the same step sources as `recipe-statistics`, one row
  per distinct `recipe_id`, with `parameters` from `cdsem_idp_ver`'s newest
  version. The mock matches that grain: it walks the step population but
  emits the first row per `recipe_id` only, so a recipe reused by two steps
  still has exactly one parameter set — the adapter takes one blob per
  `full_name` (highest `version`, then newest `modified`; since 2026-10-13
  the index holds one document per version fingerprint, so that one may be a
  single drifted tool's copy — which is intended: the highest version is the
  newest regardless of how many tools hold it, user-confirmed 2026-10-13). `recipe_class` / `family` / `phase` / `memory_class_auto` are
  derived, not stored — the derivation table is in
  `docs/datatables/hitachi/recipe_params.txt` "사무실 파생 규칙".
- Notes: **huge-payload endpoint**, same shape of concern as
  `recipe-statistics` above — an unfiltered call fans out over all ~4000
  lots (the original capture was 578 MB). The parity harness pins
  `?lot_cds=R000` (~100 KB). The frontend
  (`frontend/app/composables/useDeviceStatisticsApi.ts`) always
  passes a selected lot list. `lot_cd`/`fac_id` here must stay joinable
  with `r3-device-grp`/`device-desc`'s own `lot_cd`/`fac_id` columns.

## Endpoint: GET /api/cdsem/device-statistics/rules

- Handler: `routes.py` → `measurement_rules()`. Requires `fab` as a query
  param (`400 invalid_request`-equivalent `abort(400)` if missing/blank —
  via Flask's `abort`, not the project's `error_json` helper, so the error
  body shape differs from other 4xx responses in this codebase). Calls
  `data.get_rules(fab)`; a `None` result is translated to `abort(404)` by
  the route itself, not by `data.py`/the provider.
- Contract: `RuleVersion` —

  ```python
  class NameOverride(TypedDict):
      patterns: list[str]
      match: Literal["contains", "affix"]
      cap: int | None  # None = exempt (unlimited)

  class Selector(TypedDict, total=False):
      fab: str                                    # required (see SelectorBase)
      recipe_class: Literal["Main", "Sample"]      # required (see SelectorBase)
      family: Literal["Core", "Pool", "Other"]
      phase_in: list[str]
      memory_class: Literal["DRAM", "NAND"]

  class RuleCell(TypedDict):
      id: str
      selector: Selector
      caps: dict[str, int]        # WAFER/LEVEL/EDGE/EDGE_EX/_other
      name_overrides: list[NameOverride]

  class Thresholds(TypedDict):
      yellow_at: float
      red_at: float

  class RuleVersion(TypedDict):
      fab: str
      version: int
      edited_by: str
      edited_at: str
      cells: list[RuleCell]
      thresholds: Thresholds
  ```

  (`fab`/`recipe_class` on `Selector` are structurally required — modeled
  as `SelectorBase` in `contracts.py` with `Selector` extending it via
  `total=False` for the remaining optional keying axes — see
  `contracts.py` for the exact split.)
- Mock behavior: a single seeded rule version for fab `"R3"` only
  (`version: 1`): seven rows (Core early DRAM/NAND, Core TV·PV, Pool제
  DRAM/NAND/기타, Other) each emitted once for `Main` and once for `Sample`
  (same WAFER/LEVEL/EDGE/EDGE_EX, `_other` 9 vs 0). Every cell names a
  `family`, so a recipe whose device description is not in the agreed
  `[phase / memory] …` format (`family: None`) matches nothing and is gray.
  Any other `fab` value returns `None`. **Backend serves raw
  rule cells only** — violation judgment and traffic-light coloring are
  computed client-side by the frontend's `ruleEngine.ts` (§8-bis
  principle); this endpoint never evaluates or filters against real
  parameter data. Cell match order matters: `r3-sample-core-tvpv` must
  precede the general `r3-sample-dram`/`r3-sample-nand` cells so the
  frontend's first-match selection picks the more specific cell — today no
  two cells of one recipe_class overlap, so order only fixes the matrix
  layout.
- Office data source: **none — the office adapter returns the same in-code
  seed (`providers/rules.py`) as the mock.** In-app rule editing will not be
  built (decided 2026-08-04): rule changes are made by editing `rules.py`
  and deploying, so git history is the version history and the two
  providers can never diverge. The earlier design (publish to the Redis
  hash `v3_device_statistics_rules`, seeded by a script) was discarded —
  it bought nothing without a save path and produced a 404 for every fab
  until someone remembered to publish (which is exactly what happened
  office-side on 2026-08-04). `fac_id` values without a seed entry still
  404, by contract.
- Notes: not a huge-payload endpoint — one fab's rule set is a handful of
  cells.
- Troubleshooting — **comparison page shows 판정 범위 `0 / N` for every R3
  lot**. Two known causes, told apart by the coverage-cell tooltip:
  1. `rules?fac_id=R3` returns 404 (tooltip: "계측 룰이 없습니다") — with
     the current adapter this can only be a **stale `office.py`** still
     reading the discarded Redis hash. Refresh it:
     `python -m scripts.adapters.sync_office_adapters device_statistics`.
  2. Rules load but every recipe falls out as gray — the device `ctn_desc`
     is not in the agreed `[phase / DRAM|NAND|기타] …` format (reason
     "description 포맷 미준수"; the stage chip shows `?`). Check the raw
     string for full-width `［／］` before suspecting the parser
     (`desc_format.py`). The tooltip lists the per-reason gray
     counts ("룰은 있으나 전 recipe 가 판정에서 제외 — …") so the blocking
     derivation can be identified on the spot.

## Endpoint: GET /api/cdsem/device-statistics/recipe-trend

- Handler: `routes.py` → `recipe_trend()`. Reads `lot_cds` (comma-separated),
  `start_date`, `end_date` from the query string. Calls
  `data.get_weekly_trend_data(lot_cds or None, include_recipes=False)` —
  **same underlying function as `recipe-statistics`, called with
  `include_recipes=False`** so the `*_rcp_info` keys are omitted from each
  bucket (this route only consumes `*_summary` data for its trend chart,
  and skipping `rcp_info` avoids serializing thousands of unused recipe
  rows). The route then filters the full date range down to
  `[start_date, end_date]` via lexicographic ISO-string comparison (dates
  are always `YYYY-MM-DD`, which sorts correctly as plain strings) and
  returns `{"dates": [...], "trend": {date: bucket, ...}}`.
- Contract: same `dict[str, TrendBucket]` as `recipe-statistics` above,
  except every bucket in practice only has the four `*_summary` keys
  populated (the `*_rcp_info` keys are `TypedDict`-optional via
  `total=False` specifically so both call shapes validate against the same
  `TrendBucket` contract).
- Mock behavior: same trend-generation logic as `recipe-statistics`
  (identical `_seed_for`-driven determinism, identical "don't change
  `points`" caveat), just with the recipe-detail lists stripped before
  return and a date-range slice applied by the route afterward instead of
  "take only the latest date."
- Office data source: **MinIO weekly snapshots** —
  `device_statistics/weekly_trend/YYYY-MM-DD.json`, summary-only, one object
  per week keyed by that week's Monday. The step index is a current-state
  index with no usable history, so past weeks cannot be reconstructed by
  query; a separate scheduler writes the snapshots via
  `write_weekly_snapshot()`. The current week has no snapshot yet and is
  computed live. A past week whose snapshot is missing is **omitted from the
  response** rather than emitted empty — an empty bucket would draw a
  0 on the trend chart and assert "nothing was measured that week". See
  `docs/datatables/hitachi/device_statistics_weekly_trend.txt`.
- Notes: **huge-payload endpoint**, same class of concern as
  `recipe-statistics`/`recipe-params` — the original capture was 70 MB
  unfiltered. The parity harness pins `?lot_cds=R000` (~12 KB). Because
  this variant already omits recipe-level detail, its realistic per-request
  size (a handful of lots × 8 weekly points × 4 summary rows) is smaller
  than `recipe-statistics`'s even before any date-range narrowing is
  applied.

## mother_para 출처 — 해결됨 (office 확인 2026-08-10)

`mother_normal` 버킷은 파라미터마다의 mother 플래그를 필요로 합니다. 오랫동안
사무실에서 채울 방법이 없다고 보고 이 버킷을 비워 두었는데, 출처가 이미 있었습니다.

| 원천 | 상태 |
| --- | --- |
| `cdsem_idp_ver.raw_data` | **정본.** parameter 별 row 에 `Mother_Para` 가 있습니다 (office 확인 2026-08-10) |
| `cdsem_idp_ver.parameters` | `{name: point_count}` — 플래그를 담을 자리 없음. 여기만 보고 "출처 없음" 이라고 판단했던 것이 오진이었습니다 |
| 장비 FTP `{idp_name}.idp` | 같은 값의 원본. recipe 1건당 파일 1개라 이 화면 규모에서는 못 씁니다 |

FTP 경로를 못 쓰는 이유는 그대로입니다 — device 4000개 × recipe 100~200개.
recipe open 화면(`recipe_search`)이 그 경로를 쓰는 것은 사용자가 **한 recipe** 를
지목해 열기 때문입니다.

어댑터의 현재 동작 (`providers/office_example.py`):

1. `_IDP_SOURCE` 가 `raw_data` 를 **통째로가 아니라** `raw_data.Parameter` /
   `raw_data.Mother_Para` / `raw_data.Region` 세 경로로만 내려받습니다. 통째로
   받으면 recipe 1건의 parameter 표에 device 당 recipe 100~200 개가 곱해집니다.
2. `_raw_data_rows` 가 blob 을 row 목록으로 펴고 `_mother_names` 가 플래그를
   읽습니다. 확인된 형태는 row dict 의 list 이고, 나머지 분기(column 지향,
   이름-key, 세 table 을 감싼 형태)는 적재 표기가 바뀌었을 때를 위한 관용입니다.
3. `_flag` 는 **문자열을 추측하지 않습니다.** `bool("False")` 가 True 라서
   그냥 캐스팅하면 모든 parameter 가 mother 가 됩니다.
4. 읽을 수 없으면(`None`) 경고를 남기고, 읽혔는데 True 가 하나도 없으면 **다른**
   경고를 남깁니다. 두 상태는 화면상 똑같이 빈 버킷이지만 원인이 정반대입니다.

`only_normal` 로 슬쩍 대체하지 않는 것은 그대로입니다 — 그러면 요약은 숫자를
보여주는데 프론트엔드의 health 는 판정할 파라미터가 없어 0/0 이 되어, 한 표의
열들이 서로 다른 답을 하는 화면이 됩니다. 빈 버킷은 눈에 보이고, 이유는 로그가
말합니다.

## Region — SEQ 그룹의 키 (user-confirmed 2026-08-18)

`Mother_Para` 와 **같은 row** 에 `Region` 이 있고, 그것이 son 을 mother 밑에 묶는
근거입니다. 같은 `Region` 인 파라미터들이 한 image definition 을 공유하며 화면에는
"1/8, 2/8, 3/8 …" 으로 보입니다(분모는 `Last_SEQ`). 그 안의 `Mother_Para` 하나가
image 의 주인이고 나머지는 son 입니다.

프론트엔드의 계측 룰 판정이 이 묶음을 씁니다 — son 은 mother 와 같은 image 에서
자기 cd_value 를 꺼내므로 **자기 이름의 타입 cap 이 아니라 mother 의 cap** 으로
잽니다 (`frontend/app/utils/ruleEngine.ts` 의 `groupCaps`/`effectiveCap`).
이것이 없으면 WAFER(13) mother 의 son 인 `CELL_SP`·`LWR` 이 이름이 OTHER 라는
이유로 `_other`(9)에 걸려, recipe 를 고쳐서 없앨 수 없는 위반이 무더기로 잡힙니다.
룰 자체(WAFER 13 / LEVEL 4)는 전 셀 공통이고 바뀐 적이 없습니다.

어댑터에서 이 값을 나르는 자리는 세 곳이며 **함께** 움직여야 합니다.

| 자리 | 하는 일 |
| --- | --- |
| `_IDP_SOURCE` | `raw_data.Region` 을 내려받습니다. 빠지면 아래 둘이 볼 것이 없습니다 |
| `_raw_data_rows` | column 지향 blob 을 row 로 되조립할 때 Region 컬럼도 함께 실습니다 |
| `_param_regions` | row 목록에서 `{이름: Region}` 을 읽습니다. 판별 불가는 빈 dict |

`_mother_names` 와 달리 "판별 불가" 를 `None` 으로 구분하지 않습니다 — Region 이
없으면 프론트엔드가 예전 판정(파라미터별 자기 cap)으로 되돌아가는 안전한 기본값이
있기 때문입니다. 대신 한 recipe 에서도 Region 을 못 읽으면 **경고를 남깁니다**:
화면은 오류 없이 위반 수만 부풀므로 로그가 유일한 신호입니다.

**남은 확인** — `Region` 이 실제로 이 index 의 `raw_data` 에 실려 있는지
(`_param_regions` 는 없으면 조용히 빈 dict 이고, 위 경고가 그때 뜹니다). 그리고
한 묶음의 크기 — 관찰된 예는 8개인데 mock 은 `MOTHER_SHARE` 때문에 2~4 개입니다.

**남은 확인** — `Mother_Para` 가 index 에도 진짜 bool 로 실려 있는지. 파서 쪽은
bool 이 확인되었지만(`docs/datatables/hitachi/recipe_idp.txt`) 적재를 거치며 문자열이
되었을 수 있고, 그 경우 위 4번의 두 번째 경고가 뜹니다.

## Endpoints: GET /api/{hvsem,veritysem,provision}/device-statistics/* — Rule 없는 계열

HV-SEM, VeritySEM, Provision 의 표 A~D 입니다. 계약은 `contracts.py` 의 `Family*Row`,
mock 은 `providers/family_tables.py`, office 는 `office_example.py` 의 "Rule 없는 계열"
절입니다. 화면은 `/ebeam/<tool_type>/device-statistics` 입니다. `cdsem` 슬러그는 400 입니다 —
CD-SEM 은 위의 Rule 화면을 씁니다.

| 경로 | 반환 | 원천 (office) |
| --- | --- | --- |
| `steps` | 표 A + `normal` / `sample` 판정 | R3: `sknn-planstep-r3-{hv,verity,provision}`, M fab: `ebeam_tas_lot_hist` |
| `params?recipe_id=` | 표 B, recipe 하나 (`recipe_id` 필수) | HV-SEM 만 `hvsem_idp_ver` |
| `recipe-status` | 표 C | 표 A 의 recipe + idp 조회 결과 |
| `activity` | 표 D | `ebeam_tas_lot_hist` 90일, 그 계열 장비 |

계열 planstep index 의 문서는 `-cd` 와 같은 planstep 문서입니다(user-confirmed
2026-11-30). 그래서 R3 step 은 CD-SEM 과 같은 `_planstep_hits` 로 읽고, index 이름만
`FAMILY_PLANSTEP_INDEX` 에서 고릅니다. prod_id 는 index 에서 terms 집계로 모으고 20개씩
나눠 읽습니다 — 카탈로그로 고르면 카탈로그 밖 device(33 / 19 / 47)가 빠집니다.

사무실에서 필요한 것은 다음과 같습니다.

1. `cp office_example.py office.py` 입니다. 이 기능의 다른 엔드포인트와 같은 스위치입니다.
2. `sem_list` 가 office 로 풀려 있어야 합니다. 계열 판정은 lot_hist `eqp_id` → sem_list
   `eqp_model_cd` 이고(U5), sem_list 가 mock 이면 M fab step 과 표 D 가 오류 없이 0건이 됩니다.
3. 스모크: `.venv/bin/python -m backend.ebeam.device_statistics.providers.office all` 입니다.
   계열마다 한 줄을 찍으며, 회신 숫자(planstep lots 193 / 216 / 294, C ok 575 / 0 / 0)와
   자릿수가 맞는지 봅니다. 적재가 이어지므로 숫자는 조금씩 늘어납니다.

OFFICE-VERIFY 는 다음과 같습니다.

- lot_hist `eqp_id.keyword` 가 있는지입니다. 없으면 M fab step 과 표 D 가 조용히 0건입니다.
- 표 B 의 point 수입니다. raw_data 행에 point 수 column 이 확인되지 않아 `parameters`
  blob 을 이름으로 찾습니다. 이름이 한 행뿐일 때만 값을 내고, 빈 이름·겹치는 이름·blob 에
  없는 이름은 `null`(화면 `미확인`)입니다.
- `fab_name` 이 없는 idp 문서입니다. terms 집계의 `missing: ""` 로 빈 fab 에 모읍니다.

표 B 는 idp 문서가 실제로 가진 `fab_name` 으로 나갑니다. 표 A 의 fab 에 문서가 없으면 그
fab 의 행이 없고, 화면이 (recipe_id, fab_name) 으로 이어 "원천 문서 없음" 을 보입니다. fab
마다 최신 문서를 따로 판정하고(raw_data 행 위치 보존, parameters 만 있으면 failed, modified
없으면 failed), 하나라도 ok 면 표 C 가 ok 입니다. 표 B·C 는 표 A 와 캐시가 달라 idp 장애가
`/steps` 를 막지 않습니다. 표 C 의 `fabs` 가 fab 마다의 판정(ok / empty / failed)이고,
다른 fab 이 ok 여도 실패한 fab 의 사유는 `note` 에 남습니다. `/steps`·`/activity` 행에는
`in_catalog` 가 붙고, 카탈로그(Redis)를 읽지 못하면 `null`(모름)로 두고 표는 그대로 나갑니다.
- M fab step 에서 R fab(`fab_id` 가 R 로 시작)을 빼는 것입니다. R step 은 planstep 이
  원천이라 두 번 세지 않으려는 것입니다.
- VeritySEM·Provision 은 파라미터 원천이 없어 표 B 가 비고 표 C 가 전부 `not_found`
  입니다(U1 / U7). AMAT 측정 결과 파서가 생기면 `FAMILY_IDP_INDEX` 옆에 원천을 더합니다.

## Verify

    SKEWNONO_DEVICE_STATISTICS_PROVIDER=office .venv/bin/pytest backend/ebeam/device_statistics
