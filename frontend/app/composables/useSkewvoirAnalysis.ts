import type { MeasHistResponse, MeasHistRow } from '~/composables/useMeasHistApi'
import type { MsrFileResponse, MsrParamSummary, MsrFileRow } from '~/composables/useMsrFileApi'
import type { SkewvoirViewKind, SkewvoirWorkspace } from '~/composables/useSkewvoirWorkspace'
import { formatRecipeTimestamp } from '~/utils/recipeView'
import type { CombinedVerdict } from '~/utils/anomaly'
import { overviewSites, type OverviewSites } from '~/utils/overview'
import { parseWaferGeometry, type WaferGeometry } from '~/utils/waferGeometry'
import { buildAnalysisManifest, extractSignature, siteKeysFromRows, type SignatureSource } from '~/utils/skewvoirAnalysis/compatibility'
import type { AnalysisManifest, ReferenceDescriptor } from '~/utils/skewvoirAnalysis/types'
import {
  featureRows as computeFeatureRows,
  featureRegistry as computeFeatureRegistry,
  type FeatureSource,
  type MsrFeatureRow,
  type FeatureDefinition
} from '~/utils/skewvoirAnalysis/features'
import { paramLabel, sortByRowMpOrder } from '~/utils/skewvoirAnalysis/paramOrder'
import { activeParamPool, resolveActiveParam } from '~/utils/skewvoirAnalysis/activeParam'
import {
  buildSequenceSeries,
  buildSetDistributionGroups,
  buildToolSkew,
  buildTrendSeries,
  distinctToolCount,
  setIntegrity,
  setParamOptions,
  type TrendPoint
} from '~/utils/skewvoirAnalysis/timeSeries'
import { splitBaseline } from '~/utils/skewvoirAnalysis/baselineCompare'
import { isSetColdLoading, isSetPoolComplete, resolveSetRows, setComparedMembers, setLoadIssues, setOverflow, shouldLoadSet, shownView, unresolvedPicks } from '~/utils/skewvoirAnalysis/curatedSet'
import { landingToolType } from '~/utils/measHistCascade'
import { cacheFocusFile, isFocusStillCurrent, lookupFocusFile } from '~/utils/skewvoirAnalysis/focusCache'
import { focusIdentityFromRow } from '~/utils/skewvoirAnalysis/routeQuery'
import { toggleKey, siteKey } from '~/utils/mpSelection'
import { assignSiteColors } from '~/utils/siteColors'
import { SK_SITE, SK_SITE_OVERFLOW } from '~/utils/chartPalette'

// The analysis route's data layer. Given the URL-pinned selection (focus `msr`)
// and the curated comparison set (URL `msrs`), it resolves two shapes of data:
//   • focusFile  — the single MsrFile for the Dashboard (one measurement)
//   • trendPoints — mean ± min/max band across the curated set (Time-Series)
// The active parameter is the URL `mp`. The trend fetch is lazy (only on the
// Time-Series view) so the Dashboard never pays for the set fan-out.
export const useSkewvoirAnalysis = (ws: SkewvoirWorkspace) => {
  const { fetchMeasHist, searchMeasHist } = useMeasHistApi()
  const { fetchMsrFile, fetchMsrFiles } = useMsrFileApi()

  // Active scoring method + thresholds for every anomaly verdict. Range is the
  // authoritative default; stddev is a diagnostic lens. URL-carried (`anom`),
  // edited in the left rail.
  const anomalyCfg = ws.anomalyCfg

  const histKey = `skewvoir-meas-hist:${ws.toolType}`

  // Shares the search landing's cached meas-hist payload (same key). It is the
  // picker's candidate pool and a fallback for the pick lookup below — never
  // the thing a selected msr must be found in. It holds the latest N rows of
  // one family (10,000 at the office), so a set resolved against it lost every
  // pick outside that slice, and a slow or failed fetch blocked the whole set.
  const { data: hist } = useAsyncData<MeasHistResponse>(
    histKey,
    () => fetchMeasHist({ toolType: ws.toolType }),
    {
      default: () => ({ tool_type: ws.toolType, fab_name: null, recipe_name: null, total: 0, rows: [] }),
      getCachedData: payloadCache
    }
  )

  const rows = computed<MeasHistRow[]>(() => hist.value?.rows ?? [])

  // The OTHER SEM family's history — picker candidates only, fetched lazily the
  // first time a looked-up pick turns out to belong to that family (search
  // spans both, so a curated set may legitimately mix them). Only CD-SEM/HV-SEM
  // have a pair (otherSemFamily); an AMAT family has none, so this never fires
  // for it.
  const otherToolType: MeasHistToolType | null = otherSemFamily(ws.toolType)
  const { data: otherHist, execute: loadOtherHist } = useAsyncData<MeasHistResponse>(
    `skewvoir-meas-hist:${otherToolType ?? 'none'}`,
    () => fetchMeasHist({ toolType: otherToolType as MeasHistToolType }),
    {
      immediate: false,
      default: () => ({ tool_type: otherToolType, fab_name: null, recipe_name: null, total: 0, rows: [] }),
      getCachedData: payloadCache
    }
  )

  // The URL picks' own history rows, asked for BY ID through the search
  // endpoint (full retention, both Hitachi families) — see unresolvedPicks.
  const pickedRows = ref<MeasHistRow[]>([])
  const pickFallbacks = ref(new Map<string, MeasHistRow>())
  // Failed IDs leave the tried set so the next selection change or retry can ask again.
  const pickedTried = new Set<string>()
  const pickedFailed = ref(new Set<string>())
  const pickedPending = ref(new Set<string>())
  const historyRows = computed(() => [...rows.value, ...(otherHist.value?.rows ?? [])])

  // The histories, with each looked-up pick's own row taking the place of the
  // history's copy (the exact answer for that id is what the file batch should
  // be built from), then the picks no history holds. Everything that resolves
  // an msr to its history row (focus, curated set, picker candidates) reads
  // THIS list.
  const allRows = computed<MeasHistRow[]>(() => {
    const base = historyRows.value
    if (!pickedRows.value.length) return base
    const picked = new Map(pickedRows.value.map(r => [r.msr, r]))
    const seen = new Set<string>()
    const merged = base.map((r) => {
      seen.add(r.msr)
      return picked.get(r.msr) ?? r
    })
    return [...merged, ...pickedRows.value.filter(r => !seen.has(r.msr))]
  })

  // The URL-pinned focus msr, independent of whether meas_hist has a matching
  // row (a deep-link msr may not) — the reliable "which chip is active" key
  // for the focus-switcher chip strip.
  const focusMsr = computed<string | null>(() => ws.selection.value?.msr ?? null)

  let otherHistWanted = false
  watch([pickedRows, () => ws.msrList.value], ([picked, ids]) => {
    if (otherToolType === null || otherHistWanted) return
    if (picked.some(r => r.tool_type === otherToolType && ids.includes(r.msr))) {
      otherHistWanted = true
      loadOtherHist()
    }
  })

  const lookupFailed = computed(() => ws.msrList.value.some(id => pickedFailed.value.has(id)))
  const picksResolving = computed(() =>
    ws.msrList.value.some(id => pickedPending.value.has(id))
  )

  // Ask the search for every pick it has not answered for. No tool_type on a
  // Hitachi landing = both Hitachi families, matching the search the picks came
  // from; an AMAT landing is pinned to its own family.
  const lookupPicks = async () => {
    const missing = unresolvedPicks(
      [focusMsr.value, ...ws.msrList.value],
      new Set(pickedRows.value.map(r => r.msr)),
      pickedTried
    )
    if (!missing.length) return
    for (const id of missing) {
      pickedTried.add(id)
      pickedFailed.value.delete(id)
      pickedPending.value.add(id)
    }
    const remaining = new Set(missing)
    const found: MeasHistRow[] = []
    try {
      let offset = 0
      while (remaining.size) {
        const res = await searchMeasHist({
          toolType: landingToolType(ws.toolType),
          msr: [...remaining],
          offset,
          limit: 500
        })
        const before = remaining.size
        for (const row of res.rows) {
          if (remaining.delete(row.msr)) found.push(row)
        }
        offset += res.rows.length
        if (offset >= res.total) break
        // Drop resolved IDs from the next query so their duplicate hits cannot fill it.
        if (remaining.size < before) offset = 0
        else if (!res.rows.length) throw new Error('MSR lookup exceeded the search window')
      }
    } catch {
      for (const id of remaining) {
        pickedTried.delete(id)
        pickedFailed.value.add(id)
      }
    } finally {
      if (found.length) pickedRows.value = [...pickedRows.value, ...found]
      // Snapshot cached fallbacks at settlement. Later candidate updates must
      // not change the membership of a batch that has already started.
      for (const row of historyRows.value) {
        if (remaining.delete(row.msr)) pickFallbacks.value.set(row.msr, row)
      }
      for (const id of missing) pickedPending.value.delete(id)
    }
  }
  // Watched as a joined string: every URL write (axis, parameter, lens) hands
  // out a fresh `msrList` array, and waking on identity would silently re-ask
  // for failed ids — and re-hold the batch — on each of them.
  watch([() => ws.msrList.value.join('|'), focusMsr], lookupPicks, { immediate: true })
  const focusRow = computed<MeasHistRow | null>(() =>
    allRows.value.find(r => r.msr === focusMsr.value) ?? null
  )

  // --- Single measurement (Dashboard) ---
  // shallow: replaced whole, never mutated — and a deep ref proxies every read of
  // every row, seconds of it on a >100k-point Provision wafer.
  const focusFile = shallowRef<MsrFileResponse | null>(null)
  const focusPending = ref(false)
  // Focus load failure. When set, consumers show an error + retry rather than
  // keeping the PREVIOUS msr's data rendered as if it were the new focus.
  const focusError = ref<Error | null>(null)

  // Declared here (ahead of its populating watcher further down) purely so
  // loadFocus below — which is invoked immediately by a `watch(..., {
  // immediate: true })` a few lines later — can read it without tripping the
  // temporal-dead-zone: `setFiles` must already be initialized by the time
  // that first synchronous loadFocus call runs.
  const setFiles = shallowRef<Map<string, MsrFileResponse>>(new Map()) // shallow: as focusFile

  // Session cache for focus MsrFile responses, keyed by msr — bounded and
  // evicted by cacheFocusFile (utils/skewvoirAnalysis/focusCache.ts, which owns
  // that rule). A plain Map (not a ref): it's a resolution-order optimization,
  // not reactive UI state.
  const focusCache = new Map<string, MsrFileResponse>()

  // Key on the URL msr itself (not the meas-hist row): the backend resolves the
  // parent class_name/total_images on its own, so a deep/shared link still loads
  // even when the row isn't in the currently-loaded meas-hist list. When the row
  // IS known, pass its fields to skip that backend lookup.
  //
  // lookupFocusFile owns the resolution order (session cache → the curated set's
  // `setFiles`) and isFocusStillCurrent the stale-response guard; this function
  // owns the refs, the await, and the network fetch — the only path left when
  // the lookup misses. Note the synchronous in-memory hit is race-free (nothing
  // to await) but still only ASSIGNS when the focus hasn't moved on; populating
  // focusCache happens unconditionally either way.
  const loadFocus = async (msr: string | undefined) => {
    if (!msr) {
      focusFile.value = null
      focusError.value = null
      return
    }
    const requestedMsr = msr

    const hit = lookupFocusFile(msr, focusCache, setFiles.value)
    if (hit) {
      cacheFocusFile(focusCache, msr, hit.file) // touch recency
      if (isFocusStillCurrent(ws.selection.value?.msr, requestedMsr)) {
        focusFile.value = hit.file
        focusPending.value = false
        focusError.value = null
      }
      return
    }

    const row = focusRow.value
    focusPending.value = true
    focusError.value = null
    try {
      const res = await fetchMsrFile({
        msr,
        className: row?.class_name,
        totalImages: row?.total_images
      })
      cacheFocusFile(focusCache, msr, res)
      if (!isFocusStillCurrent(ws.selection.value?.msr, requestedMsr)) return
      focusFile.value = res
    } catch (err) {
      if (!isFocusStillCurrent(ws.selection.value?.msr, requestedMsr)) return
      focusError.value = err instanceof Error ? err : new Error('focus load failed')
      focusFile.value = null
    } finally {
      if (isFocusStillCurrent(ws.selection.value?.msr, requestedMsr)) focusPending.value = false
    }
  }

  watch(() => ws.selection.value?.msr, loadFocus, { immediate: true })

  const retryFocus = () => loadFocus(ws.selection.value?.msr)

  // The focus run took images and measured no CD. Only an explicit `true` counts:
  // a run the document says nothing about is an ordinary CD run.
  const imageOnlyRun = computed(() => focusFile.value?.image_only === true)
  // What the workspace draws and the rail highlights (see shownView).
  const shownKind = computed(() => shownView(ws.activeKind.value, ws.scope.value, imageOnlyRun.value))

  // Presentation order everywhere (navigator chips, 파라미터 요약, fallback
  // param) follows the rows' mp_number → sequence, not the backend array order.
  // The unnamed dummy MP is measured first, so it legitimately leads this list —
  // it is selectable (it has images to review), just never the default below.
  const paramSummaries = computed<MsrParamSummary[]>(() =>
    sortByRowMpOrder(focusFile.value?.parameters ?? [], focusFile.value?.rows ?? [])
  )
  const availableParams = computed(() => paramSummaries.value.map(p => p.parameter))

  // Parameters carried by ANY loaded measurement in the curated set, with HOW
  // MANY carry each. Empty until the set files land, which is what keeps the
  // dashboard case safe.
  //
  // The counts are what let resolveActiveParam default to a parameter the set
  // can actually compare. They are built here, in the one loop that already
  // walks every loaded file, rather than derived from `paramOptions` further
  // down — that computed is declared after this one, and reading it from up
  // here would hit its temporal dead zone the same way `setFiles` does.
  const setParamCoverage = computed<Map<string, number>>(() => {
    const counts = new Map<string, number>()
    for (const file of setFiles.value.values()) {
      for (const p of file.parameters) {
        counts.set(p.parameter, (counts.get(p.parameter) ?? 0) + 1)
      }
    }
    return counts
  })

  const setParams = computed<string[]>(() => [...setParamCoverage.value.keys()])

  // Effective parameter: honor the URL `mp` when a measurement that gets a vote
  // actually has it, else fall back to the first NAMED parameter (recipes
  // differ — the sample's WAFER param doesn't exist in a GATE_CD recipe). Which
  // measurements get a vote is scope-dependent, and resolveActiveParam
  // (utils/skewvoirAnalysis/activeParam.ts) owns that rule — including the
  // empty-set carve-out that keeps a scope=set + view=dashboard screen judging
  // against the focus file alone.
  const paramInput = computed(() => ({
    scope: ws.scope.value,
    urlMp: ws.mpParam.value,
    focusParams: availableParams.value,
    setParams: setParams.value,
    setCoverage: setParamCoverage.value
  }))

  const activeParam = computed(() => resolveActiveParam(paramInput.value))

  // What the focus file's Provision columns are; {} for the other families.
  const paramLabels = computed(() => focusFile.value?.parameter_labels ?? {})

  // Display form of the active parameter — the unnamed MP renders as a stand-in
  // label instead of an empty string. Components interpolating the parameter
  // into user-facing text use this; row filtering always uses activeParam.
  const activeParamLabel = computed(() =>
    imageOnlyRun.value && ws.scope.value === 'single' ? '이미지 전용' : paramLabel(activeParam.value, paramLabels.value[activeParam.value]))

  // --- Parameter multi-selection (compare several params side by side) ---
  // The URL `mp` stays the PRIMARY parameter (drives the single-param panels:
  // wafer map, radius, SEM image, distribution). This extra set holds the
  // parameters compared alongside it; tables that can show several params at
  // once (Measurement Points, 파라미터 요약 highlight) read `selectedParams`.
  // useState so it survives remounts; membership is re-validated against the
  // loaded file, so a param from a different recipe never lingers.
  const extraParams = useState<string[]>(`skewvoir-extra-params-${ws.toolType}`, () => [])

  // Effective selection: primary + extras, in the mp-ordered availableParams
  // order (so "display together" follows the same mp_number sort as the chips).
  const selectedParams = computed<string[]>(() => {
    const chosen = new Set(extraParams.value)
    chosen.add(activeParam.value)
    return availableParams.value.filter(p => chosen.has(p))
  })

  // Chip/row click contract: a plain click focuses ONE parameter (clears the
  // comparison), a modifier click (⌘/Ctrl/⇧) toggles membership. The primary
  // can only be removed when another selected param remains to take over.
  const toggleParam = (parameter: string, additive = false) => {
    if (!additive) {
      extraParams.value = []
      ws.setParam(parameter)
      return
    }
    const current = new Set(selectedParams.value)
    if (current.has(parameter)) {
      if (current.size <= 1) return // never empty the selection
      current.delete(parameter)
      if (parameter === activeParam.value) {
        const next = availableParams.value.find(p => current.has(p))
        if (next) ws.setParam(next)
      }
    } else {
      current.add(parameter)
    }
    extraParams.value = [...current]
  }

  const activeSummary = computed<MsrParamSummary | null>(() =>
    paramSummaries.value.find(p => p.parameter === activeParam.value) ?? null
  )
  // Focus first (unchanged for single scope); then any loaded set measurement
  // that carries the parameter. Without this, widening activeParam to the set
  // would strip the unit off the very parameters the widening exists to reach.
  const activeUnit = computed(() => {
    const focusUnit = activeSummary.value?.unit
    if (focusUnit) return focusUnit
    for (const file of setFiles.value.values()) {
      const hit = file.parameters.find(p => p.parameter === activeParam.value)
      if (hit?.unit) return hit.unit
    }
    return ''
  })
  const siteRows = computed<MsrFileRow[]>(() => focusFile.value?.rows ?? [])

  // Physical wafer geometry (size, centre, die pitch) parsed from the focus
  // file's exe_detail_info — the single source for placing points on the wafer
  // map and measuring radius, so the map, radius plot and table agree on units.
  const waferGeo = computed<WaferGeometry>(() => parseWaferGeometry(focusFile.value?.exe_detail_info))

  // Focused measurement point (sequence) — shared inspection state for linked
  // selection across the overview panels. useState so it survives remounts;
  // resets whenever the focus MSR or active parameter changes (a sequence only
  // identifies a point within one measurement + parameter).
  const focusedSequence = useState<number | null>(`skewvoir-focused-seq-${ws.toolType}`, () => null)
  const setFocusedSequence = (seq: number | null) => {
    focusedSequence.value = seq
  }
  watch([() => ws.selection.value?.msr, activeParam], () => {
    focusedSequence.value = null
  })

  // Measurement-point multi-selection (checkboxes in the points table). Keyed by
  // a composite (parameter, sequence) so the same sequence number under two
  // compared parameters never collides. Highlights sites on the wafer map /
  // radius plot and scopes the copy/Excel export. Independent of focusedSequence
  // (the single keyboard/SEM cursor). useState so it survives remounts; cleared
  // when the focus MSR (wafer) changes, KEPT across activeParam changes since a
  // selection may span parameters.
  const selectedSites = useState<string[]>(`skewvoir-selected-sites-${ws.toolType}`, () => [])
  const toggleSelectedSite = (param: string, seq: number) => {
    selectedSites.value = toggleKey(selectedSites.value, siteKey(param, seq))
  }
  const setSelectedSites = (list: string[]) => {
    selectedSites.value = list
  }
  const clearSelectedSites = () => {
    selectedSites.value = []
  }
  watch(() => ws.selection.value?.msr, () => {
    selectedSites.value = []
  })

  // The selected sequences BELONGING TO the active parameter - what the wafer map
  // and radius plot (single-parameter views) highlight. Membership-only (never
  // parses a key): reconstructs each candidate key via siteKey() from the known
  // (parameter, sequence) of each row and tests membership, so a separator char
  // inside a parameter name can never cause a mis-parse. After a parameter switch
  // only that parameter's picks light up.
  const selectedSeqsForActiveParam = computed<number[]>(() => {
    const p = activeParam.value
    const sel = new Set(selectedSites.value)
    const seqs = new Set<number>()
    for (const r of siteRows.value) {
      if (r.parameter === p && sel.has(siteKey(p, r.sequence))) seqs.add(r.sequence)
    }
    return [...seqs]
  })

  // Identity color per selected site — one deterministic source shared by the
  // wafer map, radius plot, distribution and points table (see utils/siteColors).
  // Keyed by the same (param, seq) key as selectedSites; picks past the palette
  // cap return null so each consumer can paint them its own neutral tone.
  const siteColorMap = computed<Record<string, string>>(() =>
    assignSiteColors(selectedSites.value, SK_SITE))
  const siteColor = (param: string, seq: number): string | null =>
    siteColorMap.value[siteKey(param, seq)] ?? null

  // The active-parameter selection as a finished seq → color map — every pick
  // resolved to its identity color or the shared overflow neutral. The wafer
  // map, radius plot and distribution all read this one source rather than each
  // re-deriving it (and re-deciding the neutral). The points table stays on the
  // raw siteColor() because it spans parameters, not just the active one.
  const seqColorsForActiveParam = computed<Record<number, string>>(() => {
    const param = activeParam.value
    const out: Record<number, string> = {}
    for (const seq of selectedSeqsForActiveParam.value) {
      out[seq] = siteColor(param, seq) ?? SK_SITE_OVERFLOW
    }
    return out
  })

  // Focused canonical site key — shared linked-site state across the analysis
  // views, carried in the URL `site` param so a shared link restores it. useState
  // so it survives remounts; seeded from the URL. Its full consumers are later
  // spatial/gallery tasks; here we own its lifecycle + reset.
  const focusedSite = useState<string | null>(
    `skewvoir-focused-site-${ws.toolType}`,
    () => ws.siteParam.value ?? null
  )
  const setFocusedSite = (siteKey: string | null) => {
    focusedSite.value = siteKey
    ws.setSite(siteKey)
  }
  // Focus a site AND hand the reader to the view that actually draws it — the
  // gallery's 「wafer 위치 이동」 selects a site only the 위치 비교 wafer map
  // renders, so setting the state without the view move looks like a dead
  // button. ONE patchQuery, not setFocusedSite() + openView(): those are two
  // router.replace calls in the same tick, and the second rebuilds its query
  // from the one it read at call time — which is still the pre-navigation
  // query, so it silently drops the `site` the first just wrote.
  const openSiteInView = (siteKey: string, view: SkewvoirViewKind) => {
    focusedSite.value = siteKey
    ws.patchQuery({ site: siteKey, view })
  }
  // The site keys the current focus can address (Phase-1: die identity from
  // chip_number). When the active parameter or focus group changes and the held
  // site key is no longer among them, reset the linked site so a stale key from
  // a different measurement/parameter never lingers.
  const validSiteKeys = computed(() => new Set(siteRows.value.map(r => r.chip_number)))
  watch([activeParam, () => ws.selection.value?.msr], () => {
    if (focusedSite.value && !validSiteKeys.value.has(focusedSite.value)) {
      setFocusedSite(null)
    }
  })

  // The B1 overview roll-up (coverage, outlier count, status, table rows) for the
  // ACTIVE parameter. overviewFor() computes the same for any parameter (navigator).
  const activeOverview = computed<OverviewSites>(() =>
    overviewSites(siteRows.value, activeParam.value, anomalyCfg.value)
  )
  const overviewFor = (parameter: string): OverviewSites =>
    overviewSites(siteRows.value, parameter, anomalyCfg.value)

  // --- Curated set (Time-Series + Position Stack), fetched lazily ---
  // Both views consume the same batch-fetched MsrFiles of the URL `msrs` set:
  // Time-Series builds the trend, Position Stack builds the composite map.
  // shouldLoadSet owns the rule (see utils/skewvoirAnalysis/curatedSet.ts).
  const wantSet = computed(() => shouldLoadSet(ws.scope.value, shownKind.value))

  // meas_hist row lookup by msr, for resolving the curated set + picker labels.
  // Built over BOTH families' rows so a cross-family pick resolves like any other.
  const rowByMsr = computed(() => new Map(allRows.value.map(r => [r.msr, r])))

  // Chip-strip label for an msr in the URL `msrs` set: the row's eqp_id +
  // timestamp when meas_hist has loaded a row for it, else the bare msr id
  // (deep-link msr with no row). Rendering a label never requires an msr_file
  // fetch — it only reads the already-loaded meas_hist list.
  const msrLabel = (msr: string): string => {
    const row = rowByMsr.value.get(msr)
    if (!row) return msr
    return `${row.eqp_id} · ${formatRecipeTimestamp(row.timestamp)}`
  }

  // Move the focus to another MSR in place (no history entry): rewrites the URL
  // `msr` and the focus identity `lot`/`eq`/`cap` from the new focus's meas_hist
  // row (so LeftRail never shows a stale identity), while preserving
  // `msrs`/`view`/`mp`. A deep-link MSR with no row keeps the existing identity.
  const setFocusedMsr = (msr: string) => {
    if (!msr || msr === ws.selection.value?.msr) return
    ws.setFocus(focusIdentityFromRow(msr, rowByMsr.value.get(msr)))
  }

  // All analyzable measurements — the candidate pool for the Time-Series picker.
  // Spans both families once the other family's history has been pulled in.
  const candidateRows = computed<MeasHistRow[]>(() =>
    allRows.value.filter(r => r.msr_check === 'Yes')
  )

  // The EXPLICIT curated comparison set, resolved from the URL `msrs` list (in
  // its authored order, capped defensively at TREND_LIMIT).
  const setHistoryByMsr = computed(() => new Map([
    ...pickFallbacks.value,
    ...pickedRows.value.map(row => [row.msr, row] as const)
  ]))
  const setRows = computed(() => resolveSetRows(ws.msrList.value, setHistoryByMsr.value))

  // setFiles itself is declared earlier (ahead of loadFocus's TDZ boundary);
  // this watcher is its only populating side effect.
  const setPending = ref(false)

  // Which set key the files in `setFiles` were fetched for. Size alone cannot
  // answer that: the catch below deliberately keeps the previous map on failure,
  // and two different sets of equal size are indistinguishable by count.
  const setFilesKey = ref('')

  const setKey = computed(() =>
    wantSet.value ? setRows.value.map(r => r.msr).sort().join('|') : ''
  )

  // The last set batch failed. The previous map is kept on screen (see the
  // catch below), so without this flag a failed batch is indistinguishable from
  // a set that simply has fewer loadable members.
  const setError = ref(false)

  // The key of the batch in flight, so the gate below does not start a second
  // copy of it when only the lookup flag changed.
  let loadingBatch: { key: string } | undefined

  const loadSet = async (key: string) => {
    if (key && (picksResolving.value || loadingBatch?.key === key)) return
    loadingBatch = undefined
    setError.value = false
    if (!key) {
      // scope flipped away from 'set' (or the set key is otherwise empty): drop
      // the prior set's files so manifest.counts stops reflecting a stale set
      // while the analysis views (left rail) are showing a non-set scope. No new fetch here —
      // the lazy-load invariant only fires when setKey is non-empty.
      setFiles.value = new Map()
      setFilesKey.value = ''
      setPending.value = false
      return
    }
    // A non-empty key means a non-empty `setRows` — the key IS the joined msr
    // list — so there is no empty-list case left to guard here.
    //
    // INCREMENTAL: only the msrs not already in `setFiles` are fetched, and the
    // ones still wanted are carried over. Without this, every set edit (one
    // add/remove in the 세트 편집 picker) re-downloaded the ENTIRE batch — ~2 MB
    // per click at mock scale, and at office latencies whole seconds of spinner
    // for files the browser already held.
    const list = setRows.value
    const have = setFiles.value
    const carried = new Map(
      list.filter(r => have.has(r.msr)).map(r => [r.msr, have.get(r.msr)!] as const)
    )
    const missing = list.filter(r => !have.has(r.msr))

    if (missing.length === 0) {
      // Pure removal (or reorder): nothing to fetch, so the map narrows to the
      // wanted msrs synchronously and the spinner never shows.
      setFiles.value = carried
      setFilesKey.value = key
      setPending.value = false
      return
    }

    setPending.value = true
    const batch = { key }
    loadingBatch = batch
    try {
      const res = await fetchMsrFiles(missing.map(r => ({
        msr: r.msr,
        className: r.class_name,
        totalImages: r.total_images
      })))
      // A slow batch must not land on a screen that has moved on. setKey is ''
      // for a non-set view, so without this a late response repopulates a map
      // the empty-key branch already cleared — and activeParam (and the URL it
      // writes back) would then judge against a set the screen is not showing.
      // fetchMsrFiles retries on 429, so that window is seconds, not microtasks.
      if (loadingBatch !== batch || key !== setKey.value) return
      const next = new Map(carried)
      for (const f of res) next.set(f.msr, f)
      setFiles.value = next
      setFilesKey.value = key
    } catch {
      // Leave the previous map in place on failure rather than blanking the
      // chart — but say so: setError drives the rail's retry notice.
      if (loadingBatch === batch && key === setKey.value) setError.value = true
    } finally {
      if (loadingBatch === batch) {
        loadingBatch = undefined
        setPending.value = false
      }
    }
  }
  // Held while a pick lookup is out: the cached history can name PART of the
  // set before the lookup names the rest, and a batch fired then would load
  // the set in two requests and draw a partial chart in between. An empty key
  // (scope left `set`) is never held — clearing needs no rows.
  watch([setKey, picksResolving], ([key]) => {
    void loadSet(key)
  }, { immediate: true })
  const retrySet = () => loadSet(setKey.value)

  // Picks the 30-member cap dropped (see setOverflow).
  const setOverflowCount = computed(() => setOverflow(ws.msrList.value, setHistoryByMsr.value))

  // The whole-view waiting state for the set-scope views (Time-Series, Position
  // Stack, FDC): nothing of the current selection is on screen yet AND a fetch
  // is still running. isSetColdLoading owns the rule
  // (utils/skewvoirAnalysis/curatedSet.ts) and its comment carries the why;
  // this is the reactive binding of it.
  //
  // `setPending` alone is not that flag. It covers the msr_file batch only, and
  // the batch is the SECOND half of the wait — the first half is the pick
  // lookup the set rows resolve against, during which the batch is held, so
  // `setPending` is (correctly) false and the views would render their empty
  // states. Eight measurements at office latency spent that whole first stretch
  // telling the user their set was empty.
  const setColdLoading = computed(() => isSetColdLoading({
    wantSet: wantSet.value,
    loaded: setFiles.value.size,
    historyPending: picksResolving.value,
    filesPending: setPending.value
  }))

  // --- URL write-back for the active parameter ---
  //
  // Once the file loads, if the URL `mp` isn't one of the parameters that get a
  // vote the charts fall back to the first param — but the rail/breadcrumb and
  // any saved link still show the stale `mp`. Write the effective param back to
  // the URL so the displayed selection (and saved views) match what's plotted.
  //
  // Sited HERE, below the curated-set state, rather than beside activeParam:
  // watch() evaluates its source once at setup, so reading setPending/setRows
  // from up there would hit their temporal dead zone.
  //
  // Authority, not just membership, is what gates the write. A pool narrowed to
  // the focus file — or to a part-loaded set — is the right thing to RENDER and
  // the wrong thing to canonicalize the URL from, because a rewrite destroys a
  // pick the user made and nothing restores it. activeParamPool owns that call
  // (utils/skewvoirAnalysis/activeParam.ts); this watcher only obeys it.
  const writeBackPool = computed(() => activeParamPool({
    ...paramInput.value,
    setComplete: isSetPoolComplete({
      // A pick still being looked up is a member the set does not hold yet —
      // canonicalizing `mp` from the part that did load would erase the pick.
      // Nor is a set whose lookup failed: the history may hold only part.
      pending: setPending.value || picksResolving.value || lookupFailed.value,
      loadedKey: setFilesKey.value,
      wantedKey: setKey.value,
      loaded: setFiles.value.size,
      expected: setRows.value.length
    })
  }))

  // Watched field by field, not as the whole object: writeBackPool builds a new
  // object on every recompute, so watching it directly would wake this callback
  // far more often than the state it cares about actually changes. `params` is
  // one of the underlying computed arrays, so its identity is stable.
  //
  // `mp != null` rather than a truthy test: the unnamed settling MP's name is
  // the empty string, and a truthy test would treat an explicit pick of it as
  // absent and rewrite it away.
  watch([
    () => writeBackPool.value.authoritative,
    () => writeBackPool.value.params,
    () => ws.mpParam.value
  ], ([authoritative, pool, mp]) => {
    if (!authoritative) return
    if (pool.length === 0) return
    if (mp != null && pool.includes(mp)) return
    if (activeParam.value !== mp) ws.setParam(activeParam.value)
  })

  // The set rows reduced to exactly what the Time-Series derivations need.
  // Centralises the label so the trend and distribution lenses always agree on
  // it, and carries recipe_name for the integrity badge.
  const trendRowInputs = computed(() => setRows.value.map(r => ({
    msr: r.msr,
    label: msrLabel(r.msr),
    eqpId: r.eqp_id,
    timestamp: r.timestamp,
    recipeName: r.recipe_name
  })))

  // The set files that carry CD. The charts would draw nothing for an image-only
  // run anyway; this keeps it out of their counts ("3/4 측정") as well.
  const cdFiles = computed(() =>
    new Map([...setFiles.value].filter(([, file]) => file.image_only !== true)))

  // One trend point per measurement in the curated set, at its meas_hist
  // timestamp, for the active param. Sorted by time; carries both the raw
  // statistics and the baseline-applied display values (see timeSeries.ts).
  const trendPoints = computed<TrendPoint[]>(() => buildTrendSeries(
    trendRowInputs.value,
    setFiles.value,
    activeParam.value,
    { baseline: ws.tsBaseline.value, config: anomalyCfg.value }
  ))

  // One box per measurement, from the site rows already loaded in setFiles.
  const distributionGroups = computed(() => buildSetDistributionGroups(
    trendRowInputs.value, setFiles.value, activeParam.value
  ))

  // Every loaded measurement's internal sequence for the active parameter —
  // the Sequence Trend overlay (one line per measurement, colored by tool).
  const sequenceGroups = computed(() => buildSequenceSeries(
    trendRowInputs.value, setFiles.value, activeParam.value
  ))

  // Per-equipment offset with the recipe level removed, plus the counts the
  // panel needs to tell "no rows because one tool" from "no rows because recipe
  // and tool are the same fact here".
  const toolSkew = computed(() => buildToolSkew(trendPoints.value))

  // Set-aware parameter list with coverage, for the Time-Series parameter picker.
  const paramOptions = computed(() => setParamOptions(trendRowInputs.value, cdFiles.value))

  // requested / resolved / loaded counts + the confounding recipe count.
  const integrity = computed(() => setIntegrity(ws.msrList.value, trendRowInputs.value, setFiles.value))

  // URL picks with no history row from any source, and how many of those
  // are missing because their lookup request failed (the rest were answered).
  const unresolvedIds = computed(() => ws.msrList.value.filter(id => !setHistoryByMsr.value.has(id)))
  const setUnresolvedCount = computed(() => unresolvedIds.value.length)
  const setLookupFailedCount = computed(() =>
    unresolvedIds.value.filter(id => pickedFailed.value.has(id)).length
  )

  // A lookup or a batch is out for the CURRENT set. Wider than `setPending`:
  // during a lookup the batch is held, so that flag alone reads "settled".
  const setBusy = computed(() => picksResolving.value || setPending.value)

  // Where the set lost members (setLoadIssues). Empty while anything is still
  // in flight: a count taken mid-load accuses a request that has not answered.
  const setIssues = computed(() => setBusy.value
    ? []
    : setLoadIssues({
        unresolved: setUnresolvedCount.value,
        resolved: integrity.value.resolved,
        loaded: integrity.value.loaded,
        failed: setLookupFailedCount.value,
        filesFailed: setError.value
      }))

  // Distinct equipment in the trend — lets the skew panel tell "one tool" apart
  // from "no data", both of which yield no skew rows.
  const toolCount = computed(() => distinctToolCount(trendPoints.value))

  // Watch/abnormal counts across the curated trend, for the panel meta.
  // NB: the local counter is `watchCount`, not `watch` — a bare `let watch`
  // declaration makes Nuxt's unimport treat `watch` as user-provided and skip
  // auto-importing Vue's `watch`, which then throws ReferenceError at every
  // watcher above. The returned key stays `watch` (public shape unchanged).
  const trendSummary = computed(() => {
    let watchCount = 0, abnormal = 0
    for (const p of trendPoints.value) {
      if (p.verdict?.severity === 'abnormal') abnormal++
      else if (p.verdict?.severity === 'watch') watchCount++
    }
    return { watch: watchCount, abnormal }
  })

  // Verdict for the focused measurement (if it is in the curated trend set), for the badge.
  const focusVerdict = computed<CombinedVerdict | null>(() =>
    trendPoints.value.find(p => p.msr === focusRow.value?.msr)?.verdict ?? null
  )

  // --- Cross-MSR compatibility manifest + reference (shared analysis context) ---
  // The manifest assembles the loaded MSRs — focus first, then the curated set
  // members (deduped, focus included) — and computes inclusion / exclusion /
  // groups / readiness against the focus for the active parameter. `requestedMsrs`
  // is the URL set so `counts.selected` (picked) and `counts.loaded` (fetched)
  // stay distinct.
  //
  // siteKeys ARE passed, derived from the rows that loaded. This used to be
  // skipped on the belief that "the Phase-1 mock carries no canonical site keys"
  // — which was never true: every MsrFileRow carries chip_number and mp_number,
  // and that pair IS a CanonicalSiteKey. The claim came from the extraction
  // being deferred to a later task, and was then read by everyone afterwards as
  // a fact about the data. Without them, every layout-dependent capability
  // reported 불가 at home and 분석 준비 상태 could say nothing actionable.
  const manifest = computed<AnalysisManifest>(() => {
    const focusMsr = ws.selection.value?.msr ?? ''
    const focus = focusFile.value
    if (!focus || !focusMsr) {
      // No focus loaded yet — a safe, degenerate manifest (never throws).
      return buildAnalysisManifest(focusMsr, [], activeParam.value, {
        requestedMsrs: ws.msrList.value
      })
    }
    const sources: SignatureSource[] = [focus]
    const seen = new Set<string>([focus.msr])
    for (const file of setFiles.value.values()) {
      if (seen.has(file.msr)) continue
      seen.add(file.msr)
      sources.push(file)
    }
    return buildAnalysisManifest(focusMsr, sources, activeParam.value, {
      requestedMsrs: ws.msrList.value,
      siteKeys: siteKeysFromRows(sources, activeParam.value)
    })
  })

  // The members every set-scope number is taken over: compatible AND loaded.
  const comparedMembers = computed(() => setComparedMembers(manifest.value.included, setFiles.value, ws.scope.value))
  // S7 — the hand-split baseline (URL `base`) and the rest of the set as the
  // target, both narrowed to those members. A focus the 30-member cap left out
  // of the set files is not a target: it has values, just not in this pool,
  // and counting it made the block say its parameter was missing.
  const baselineGroups = computed(() =>
    splitBaseline(ws.msrList.value, ws.baseline.value, comparedMembers.value)
  )
  // A chip index names one physical site across the set only when the included
  // measurements share a layout. `included` does not guarantee that (a pitch
  // mismatch still includes), so the per-site Δ map and the receipt's site
  // sheet both ask this before pairing sites.
  const siteDeltaReady = computed(() => manifest.value.readiness.multiMsrDelta.status !== 'unavailable')

  // The focus MSR described as the reference every candidate is compared against
  // (consumed by the spatial / sequence / hand-off tasks). Null until a focus
  // file has loaded.
  const reference = computed<ReferenceDescriptor | null>(() => {
    const focus = focusFile.value
    const focusMsr = ws.selection.value?.msr
    if (!focus || !focusMsr) return null
    return {
      msr: focusMsr,
      parameter: activeParam.value,
      scope: manifest.value.scope,
      signature: extractSignature(focus, activeParam.value)
    }
  })

  // --- Shared feature table (Task 4) ---
  // The SAME per-MSR feature source Time-Series (Task 8) and multi-MSR
  // Correlation (Task 10) read from, so neither recomputes its own
  // level/spread/spatial/FDC numbers. Sources: focus first, then the curated
  // set's loaded files, deduped by msr (mirrors `manifest` above) — featureRows
  // dedupes defensively too, so passing an already-deduped list here is just
  // an optimization, not a correctness requirement.
  const featureSources = computed<FeatureSource[]>(() => {
    const focus = focusFile.value
    const list: FeatureSource[] = []
    const seen = new Set<string>()
    if (focus && !imageOnlyRun.value) {
      list.push(focus)
      seen.add(focus.msr)
    }
    for (const file of cdFiles.value.values()) {
      if (seen.has(file.msr)) continue
      seen.add(file.msr)
      list.push(file)
    }
    return list
  })

  const featureRows = computed<MsrFeatureRow[]>(() =>
    // rowByMsr supplies meastime for the display-only 측정점당 소요 시간 axis.
    computeFeatureRows(featureSources.value, activeParam.value, anomalyCfg.value, rowByMsr.value)
  )
  // The rows a set-scope RELATION may use: members the manifest found
  // compatible. A measurement excluded for its unit or recipe is on screen as
  // 제외, and a coefficient that still counted it would mix units.
  const comparedFeatureRows = computed<MsrFeatureRow[]>(() => {
    const compared = new Set(comparedMembers.value)
    return featureRows.value.filter(row => compared.has(row.msr))
  })
  const featureRegistry = computed<FeatureDefinition[]>(() =>
    computeFeatureRegistry(featureSources.value, activeParam.value)
  )

  return {
    focusMsr,
    focusRow,
    focusFile,
    focusPending,
    focusError,
    retryFocus,
    setError,
    retrySet,
    retryPicks: lookupPicks,
    setIssues,
    setUnresolvedCount,
    setLookupFailedCount,
    setBusy,
    setOverflowCount,
    imageOnlyRun,
    shownKind,
    activeParam,
    activeParamLabel,
    paramLabels,
    availableParams,
    // Re-exported so the Data Summary rows can switch the plotted parameter.
    // It replaced the header's parameter select, which read as dead chrome.
    setParam: ws.setParam,
    selectedParams,
    toggleParam,
    paramSummaries,
    activeSummary,
    activeUnit,
    siteRows,
    waferGeo,
    focusedSequence,
    setFocusedSequence,
    selectedSites,
    toggleSelectedSite,
    setSelectedSites,
    clearSelectedSites,
    selectedSeqsForActiveParam,
    siteColor,
    seqColorsForActiveParam,
    focusedSite,
    setFocusedSite,
    openSiteInView,
    setFocusedMsr,
    // URL-carried X/Y param picks (Correlation single-scope explorer) and the
    // Gallery review-queue filter preset — raw passthrough of the URL params +
    // their setters, same opaque treatment as siteParam/setSite above. Consumers
    // seed local component state from these on mount and write back on change.
    xParam: ws.xParam,
    yParam: ws.yParam,
    setXY: ws.setXY,
    acrossX: ws.acrossX,
    acrossY: ws.acrossY,
    setAcrossAxes: ws.setAcrossAxes,
    // FDC 분석 axis mode — same opaque URL-passthrough treatment as xParam/setXY
    // above; SequenceWorkbench reads it and writes back on toggle.
    fdcAxis: ws.fdcAxis,
    setFdcAxis: ws.setFdcAxis,
    filterParam: ws.filterParam,
    setFilter: ws.setFilter,
    // For the overview focus-switcher chip strip: chip order comes from
    // ws.msrList directly, labels from rowByMsr/msrLabel — no msr_file fetch.
    rowByMsr,
    msrLabel,
    msrList: ws.msrList,
    scope: ws.scope,
    manifest,
    baseline: ws.baseline,
    baselineGroups,
    siteDeltaReady,
    reference,
    activeOverview,
    overviewFor,
    candidateRows,
    setRows,
    setFiles,
    setPending,
    setKey,
    setFilesKey,
    setColdLoading,
    trendPoints,
    distributionGroups,
    sequenceGroups,
    toolSkew,
    toolCount,
    paramOptions,
    integrity,
    anomalyCfg,
    radialModel: ws.radialModel,
    setRadialModel: ws.setRadialModel,
    trendSummary,
    focusVerdict,
    featureRows,
    comparedMembers,
    comparedFeatureRows,
    featureRegistry
  }
}

export type SkewvoirAnalysis = ReturnType<typeof useSkewvoirAnalysis>
