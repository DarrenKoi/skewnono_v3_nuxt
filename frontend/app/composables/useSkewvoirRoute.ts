import { skewvoirBasePath } from '~/utils/skewvoirLinks'
import type { MeasHistToolType } from '~/composables/useMeasHistApi'
import type { SkewvoirSelection, SkewvoirViewKind } from '~/composables/useSkewvoirWorkspace'
import type { MethodConfig } from '~/utils/anomaly/types'
import type { AnalysisScope, SequenceAxisMode, TsAxisMode, TsBaseline, TsView } from '~/utils/skewvoirAnalysis/types'
import {
  DEFAULT_VIEW,
  applyQueryPatch,
  encodeAnomalyCfg,
  encodeBaseline,
  encodeFdcAxis,
  encodeRadialModel,
  decodeParam,
  encodeParam,
  encodeTsAxis,
  encodeTsBaseline,
  encodeTsView,
  parseAnomalyCfg,
  parseBaseline,
  parseFdcAxis,
  parseMsrList,
  parseRadialModel,
  parseScope,
  parseSelection,
  parseTsAxis,
  parseTsBaseline,
  parseTsView,
  parseView,
  qstr,
  toAnalysisQuery,
  type FocusIdentity,
  type QueryPatch,
  type SharedRadialModel
} from '~/utils/skewvoirAnalysis/routeQuery'

// URL <-> analysis-state bridge. The analysis workspace keeps no private copy
// of "what am I looking at" — the URL query is the single source of truth, which
// is exactly what makes an analysis screen shareable: paste the link, get the
// same screen (live re-query, not a frozen snapshot).
//
// Every parsing / serialisation / patching rule lives in
// utils/skewvoirAnalysis/routeQuery.ts (pure, unit-tested); this composable only
// binds those rules to the router.

export const useSkewvoirRoute = (toolType: MeasHistToolType) => {
  const route = useRoute()
  const router = useRouter()

  // Every landing keeps its own family in the URL — the old cd-sem/hv-sem
  // ternary sent a VeritySEM analysis to /ebeam/cd-sem/skewvoir/analysis.
  const basePath = skewvoirBasePath(toolType)
  const analysisPath = `${basePath}/analysis`

  const selection = computed<SkewvoirSelection | null>(() => parseSelection(route.query))

  // The URL `mp` AS WRITTEN — undefined when absent. `selection.mp` defaults an
  // absent mp to WAFER, which is right for display but makes a placeholder
  // indistinguishable from a pick; the active-parameter rule needs the raw one.
  const mpParam = computed<string | undefined>(() => decodeParam(route.query.mp))

  const view = computed<SkewvoirViewKind>(() => parseView(route.query.view, toolType))

  // The Time-Series comparison set — an EXPLICIT, user-curated list of msr ids
  // carried in the URL (?msrs=a,b,c).
  const msrList = computed<string[]>(() => parseMsrList(route.query))

  // Analysis scope (single | set), normalised from the URL.
  const scope = computed<AnalysisScope>(() => parseScope(route.query))

  // New shareable params — Task 3 only PARSES/NORMALISES/PRESERVES them; their
  // consumers are later tasks. `site` = focused canonical site key; `ref` =
  // reference-MSR override; the rest are opaque passthrough strings for now.
  const siteParam = computed<string | undefined>(() => qstr(route.query.site))
  const refParam = computed<string | undefined>(() => qstr(route.query.ref))
  const metricParam = computed<string | undefined>(() => qstr(route.query.metric))
  const grainParam = computed<string | undefined>(() => qstr(route.query.grain))
  // FDC 분석 sequence axis: 'param' (default, the active parameter's own rows)
  // or 'all' (the whole-MSR union). In the URL so the axis a screenshot was
  // taken on travels with the link.
  const fdcAxis = computed<SequenceAxisMode>(() => parseFdcAxis(route.query.fdcaxis))
  // Time-Series lens state, all shareable: `tsview` = which lens (추이 / 분포 /
  // 장비 편차), `tsx` = the trend x-axis (시간 or 측정 순서), `tsb` = whether the
  // trend plots raw values or residuals against the 세트 기준.
  const tsView = computed<TsView>(() => parseTsView(route.query.tsview))
  const tsAxis = computed<TsAxisMode>(() => parseTsAxis(route.query.tsx))
  const tsBaseline = computed<TsBaseline>(() => parseTsBaseline(route.query.tsb))
  // The anomaly thresholds every verdict is judged by — in the URL so a shared
  // link reproduces the verdict, not just the data (see parseAnomalyCfg).
  // Parsed from the raw string, not from `route.query`: the query object is
  // replaced on every URL patch, and a fresh config would re-run every verdict.
  const anomRaw = computed(() => qstr(route.query.anom))
  const anomalyCfg = computed<MethodConfig>(() => parseAnomalyCfg(anomRaw.value))
  // Radial trend degree, shared by 측정 개요 and 위치 비교 (see parseRadialModel).
  const radialModel = computed<SharedRadialModel>(() => parseRadialModel(route.query.rfit))
  // The hand-picked baseline group inside the curated set (see parseBaseline).
  // Same reason: an unchanged list keeps its identity across URL patches.
  const baseline = computed<string[]>((old) => {
    const next = parseBaseline(route.query)
    return old?.join() === next.join() ? old : next
  })
  const xParam = computed<string | undefined>(() => qstr(route.query.x))
  const yParam = computed<string | undefined>(() => qstr(route.query.y))
  // The set-scope Correlation (Across-MSR) axis pick: feature-axis ids, not the
  // parameter names `x`/`y` carry. Resolved against the loaded axes — and its
  // default kept out of the URL — by acrossMsr.ts (resolve/encodeAcrossMsrAxes).
  const acrossX = computed<string | undefined>(() => qstr(route.query.ax))
  const acrossY = computed<string | undefined>(() => qstr(route.query.ay))
  // Gallery review-queue filter preset (e.g. 'priority' — the 이상·실패 우선
  // hand-off from the overview). Same opaque-passthrough treatment as
  // site/ref/metric/grain above.
  const filterParam = computed<string | undefined>(() => qstr(route.query.filter))

  // Navigate from search into analysis for a single picked measurement.
  const openAnalysis = (sel: SkewvoirSelection, v: SkewvoirViewKind = DEFAULT_VIEW) =>
    navigateTo({ path: analysisPath, query: toAnalysisQuery(sel, v) })

  // Navigate from search into analysis with a curated comparison set (focus +
  // the explicit msr list); defaults to the Time-Series view.
  const openAnalysisSet = (
    focus: SkewvoirSelection,
    msrs: string[],
    v: SkewvoirViewKind = 'time-series'
  ) => navigateTo({ path: analysisPath, query: toAnalysisQuery(focus, v, msrs, 'set') })

  // Switch the active view without losing the rest of the selection. replace()
  // keeps view changes out of the back-stack so Back returns to search.
  const setView = (v: SkewvoirViewKind) =>
    router.replace({ path: analysisPath, query: { ...route.query, view: v } })

  // Rewrite the curated comparison set in place (used by the Time-Series picker).
  const setMsrs = (list: string[]) =>
    router.replace({ path: analysisPath, query: { ...route.query, msrs: list.filter(Boolean).join(',') } })

  // Change the active parameter (URL `mp`) in place. encodeParam so the unnamed
  // dummy MP is selectable too — its empty name would otherwise write a blank
  // `mp` that reads straight back as absent.
  const setParam = (mp: string) =>
    router.replace({ path: analysisPath, query: { ...route.query, mp: encodeParam(mp) } })

  // Low-level in-place query patch (same replace/no-history pattern as the
  // setters above). Three-valued per key — see QueryPatch.
  const patchQuery = (patch: QueryPatch) =>
    router.replace({ path: analysisPath, query: applyQueryPatch(route.query, patch) })

  // Move the focus MSR in place — rewrites `msr` and the focus identity fields
  // `lot`/`eq`/`cap`, while PRESERVING `msrs`/`view`/`mp` (and everything else).
  // A no-history replace, so Back still returns to search. Identity fields that
  // are absent (deep-link MSR with no meas_hist row) are left untouched so we
  // never blank a still-correct lot/eq/cap.
  const setFocus = (focus: FocusIdentity) => patchQuery(focus)

  // Setters for the new shareable params (consumed by later tasks). `null`
  // clears the param from the URL.
  const setSite = (siteKey: string | null) => patchQuery({ site: siteKey })
  const setRef = (msr: string | null) => patchQuery({ ref: msr })
  const setMetric = (metric: string | null) => patchQuery({ metric })
  const setGrain = (grain: string | null) => patchQuery({ grain })
  // The mapping itself (default → null, so the URL stays clean) lives in
  // encodeFdcAxis, tested as a pure round-trip with parseFdcAxis.
  const setFdcAxis = (mode: SequenceAxisMode) => patchQuery({ fdcaxis: encodeFdcAxis(mode) })
  // In-place (no history entry), same pattern as setFdcAxis right above — and
  // the same default → null rule, so a shared Time-Series link carries only the
  // lens state that actually differs from the default.
  const setTsView = (v: TsView) => patchQuery({ tsview: encodeTsView(v) })
  const setTsAxis = (v: TsAxisMode) => patchQuery({ tsx: encodeTsAxis(v) })
  const setTsBaseline = (v: TsBaseline) => patchQuery({ tsb: encodeTsBaseline(v) })
  const setAnomalyCfg = (cfg: MethodConfig) => patchQuery({ anom: encodeAnomalyCfg(cfg) })
  const setRadialModel = (m: SharedRadialModel) => patchQuery({ rfit: encodeRadialModel(m) })
  const setBaseline = (ids: string[]) => patchQuery({ base: encodeBaseline(ids) })
  const setXY = (x: string | null, y: string | null) => patchQuery({ x, y })
  // Both keys in ONE replace: an axis pick is one user action.
  const setAcrossAxes = (axes: { ax: string | null, ay: string | null }) => patchQuery(axes)
  const setFilter = (filter: string | null) => patchQuery({ filter })

  const goSearch = () => navigateTo(basePath)

  // The canonical shareable link for the current screen.
  const shareUrl = () => (import.meta.client ? window.location.href : analysisPath)

  return {
    basePath,
    analysisPath,
    selection,
    mpParam,
    view,
    msrList,
    scope,
    siteParam,
    refParam,
    metricParam,
    grainParam,
    fdcAxis,
    tsView,
    tsAxis,
    tsBaseline,
    anomalyCfg,
    radialModel,
    baseline,
    xParam,
    yParam,
    acrossX,
    acrossY,
    filterParam,
    openAnalysis,
    openAnalysisSet,
    setView,
    setMsrs,
    setParam,
    patchQuery,
    setFocus,
    setSite,
    setRef,
    setMetric,
    setGrain,
    setFdcAxis,
    setTsView,
    setTsAxis,
    setTsBaseline,
    setAnomalyCfg,
    setRadialModel,
    setBaseline,
    setXY,
    setAcrossAxes,
    setFilter,
    goSearch,
    shareUrl
  }
}
