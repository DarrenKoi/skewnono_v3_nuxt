import { offeredParameters, pickStillStands, standingPicks } from '~/utils/tttmRecipeScope'
import { checkIsStale, rosterFromSemList } from '~/utils/tttmRequest'
import { resolveSelection } from '~/utils/tttmFleetSubset'
import type { WindowWeeks } from '~/utils/analysisWindow'
import type { ToolType } from '~/utils/toolType'
import { useTttmApi } from '~/composables/useTttmApi'
import { useTttmSettings } from '~/composables/useTttmSettings'

/**
 * The (tools, recipe, parameter, window) scope the 실험실 page compares under,
 * the recipe catalogue its picker needs, and the skew payload the scope
 * selects.
 *
 * One persisted entry per (toolType, fab), which is what makes the 스큐 cards
 * and the PM 튜닝 cards describe the SAME group. It was written twice, once per
 * page, until the 2026-08-30 merge, and the two had already started to drift —
 * one clearing the parameter on a recipe change and the other not is enough to
 * make them disagree.
 *
 * The payload lives here too, because the parameter catalogue is ON it: the
 * procedure is tools + recipe → the recipe's measurement rows → the parameters
 * those rows carry, and the payload is that second step. It used to come from
 * recipe-open's .idp over FTP — a request that failed for reasons unrelated to
 * the recipe and could name features nobody measured — which is why the
 * parameter picker had an error caption and the views each fetched the payload
 * themselves.
 *
 * The recipe catalogue is its own request, so a slow catalogue never delays
 * the skew payload the pages are actually about.
 *
 * `manual` (TTTM since 2026-08-28): the payload is fetched only by
 * `requestCheck`, narrowed to the picked tools, and `stale` says whether it
 * still answers the scope on screen. The roster the picker offers then comes
 * from sem-list — the payload cannot carry it before the first request. A
 * page that leaves `manual` off keeps the auto-fetching, whole-fleet form.
 */
const NO_NAMES: string[] = []
const sameNames = (a: string[], b: string[]) =>
  a.length === b.length && a.every((name, i) => name === b[i])

export const useTttmScope = (
  toolType: string,
  fabName: string,
  { manual = false }: { manual?: boolean } = {}
) => {
  const settings = useTttmSettings()
  const scoped = computed(() => settings.read(toolType, fabName))
  const recipeId = computed(() => scoped.value.recipeId)
  const parameters = computed(() => scoped.value.parameters)
  const windowWeeks = computed(() => scoped.value.windowWeeks)
  /** Null until the knob has been moved — the payload's default stands in. */
  const storedTolerance = computed(() => scoped.value.tolerance)

  const { fetchTttmRecipes, useTttmCheck } = useTttmApi()

  // Sourced from measurement history, NOT recipe-search's Redis catalogue. The
  // catalogue lists every recipe that exists; here a recipe nobody ran carries
  // no information at all, so offering it can only waste a click on "no data".
  // The measured set is also far smaller, which is what makes this picker
  // usable where the 50,000-name catalogue needed a search box.
  //
  // Re-fetched when the window moves, under the same key: the list is what
  // the check will find IN THAT WINDOW, so a list from another window would
  // offer recipes the check then answers "no data" for.
  const { data: recipeList, pending: recipesPending } = useAsyncData(
    `tttm-recipes:${toolType}:${fabName}`,
    () => fetchTttmRecipes(toolType, fabName, windowWeeks.value),
    { watch: [windowWeeks] }
  )
  // Already sorted by evidence server-side (tools, then runs), and that order
  // is kept: the recipes that can actually support a comparison come first.
  // Re-sorting alphabetically here would throw that away.
  const recipeNames = computed(() =>
    (recipeList.value?.rows ?? []).map(row => row.recipe_id)
  )
  /** Recipes only ONE tool measured — pickable, but they cannot yield a pair. */
  const recipesWithoutAPair = computed(() =>
    new Set(
      (recipeList.value?.rows ?? [])
        .filter(row => row.tools < 2)
        .map(row => row.recipe_id)
    )
  )

  // A stored recipe that the fab has not measured is DROPPED, silently, back to
  // 전체. It is not merely a pick that answers "no data": at the office an
  // unmeasured recipe has no rows to answer with, and the stale pick is
  // invisible until someone opens the page on the company network. See
  // utils/tttmRecipeScope.
  //
  // `null` while the list is in flight or failed, so a slow or blipping
  // catalogue never throws away a working setup — the whole point of persisting
  // it. Clearing writes null, which reconciles to null, so this settles at once.
  watch(
    [recipeList, recipeId],
    () => {
      // `recipeNames` is the same mapping, already cached by Vue — but it folds
      // "no answer yet" into an empty array, and that distinction is the whole
      // guard here, so the null case is restored from `recipeList` itself.
      const measured = recipeList.value ? recipeNames.value : null
      if (!pickStillStands(recipeId.value, measured)) {
        settings.setRecipe(toolType, fabName, null)
      }
    },
    { immediate: true }
  )

  // The picker's roster, from the app-wide sem-list cache rather than from the
  // payload: in manual mode the payload is what the picker REQUESTS, so it
  // cannot also be where the picker's choices come from. The auto-fetching
  // page keeps reading the roster off its payload and ignores this.
  const { filterRows } = useSemListApi()
  const { data: semList, pending: rosterPending } = useSemList()
  const roster = computed(() =>
    rosterFromSemList(filterRows(semList.value, toolType as ToolType, fabName))
  )
  // The stored selection resolved against that roster: ids that no longer
  // exist are dropped. What the request names.
  const pickedTools = computed(() =>
    resolveSelection(roster.value.map(t => t.eqp_id), scoped.value.tools)
  )

  // Auto mode: the request still fires without a recipe, and must — the tool
  // roster the scope bar's model-group dropdowns are built from arrives on
  // this payload, so gating the FETCH would leave the user nothing to pick
  // from. Only the results are gated; the views own that empty state.
  // Manual mode: nothing fires until `requestCheck`.
  const { data: payload, pending, error, execute } = useTttmCheck(
    toolType,
    fabName,
    () => recipeId.value,
    () => parameters.value,
    () => windowWeeks.value,
    () => (manual ? pickedTools.value : []),
    { manual }
  )

  // Auto mode never lags its scope (every change refetches), so it is never
  // stale; the flag only means something where a request has to be asked for.
  const stale = computed(() =>
    manual && checkIsStale(payload.value, {
      recipeId: recipeId.value,
      parameters: parameters.value,
      windowWeeks: windowWeeks.value,
      tools: pickedTools.value
    })
  )
  const requestCheck = () => execute()

  // The picker's catalogue as the payload states it — the three-state reading
  // (no answer / answering another recipe / answer), computed once for the
  // list and the reconciliation below.
  const offered = computed(() => offeredParameters(payload.value, recipeId.value))

  // Whether the answer matches every condition but the parameters. Only such an
  // answer may refetch on a parameter pick, or drop a stored parameter it does
  // not offer: one to an older question landing late may do neither.
  const answersScope = computed(() => {
    const answer = payload.value
    return !!answer && !checkIsStale(answer, {
      recipeId: recipeId.value,
      parameters: answer.selected_parameters,
      windowWeeks: windowWeeks.value,
      tools: manual ? pickedTools.value : answer.tools.map(t => t.eqp_id)
    })
  })

  // The one scope axis that refetches on its own in manual mode (user
  // decision 2026-08-28): a parameter pick that sat stale until a second click
  // read as a picker that did not work. Never with the tools cleared: an empty
  // list asks the server for the whole fab.
  watch(parameters, () => {
    if (manual && offered.value !== null && answersScope.value) execute()
  })

  // Content-stable: the same array identity is kept while the names are the
  // same, so a refetch caused by the PARAMETER filter (same recipe, same list)
  // does not read as a new list downstream — the picker clears its search term
  // on list identity, and that must mean "the recipe changed".
  const parameterNames = computed<string[]>((prev) => {
    const next = offered.value ?? NO_NAMES
    return prev && sameNames(prev, next) ? prev : next
  })

  // The results gate: the recipe alone. The server does answer without one
  // (it folds every measured recipe together), but that answer is a fleet-wide
  // average nobody asked for and renders identically to a scoped one.
  const scopeReady = computed(() => recipeId.value !== null)

  // The PARAMETERS go stale the same way the recipe does: a recipe can
  // survive an .idp revision that renames or drops one of its features, and
  // a stored parameter then names nothing. The office filters its rows to
  // that name, finds none, and answers "측정 이력이 없습니다" — which blames the
  // recipe while the stale half is the parameter. Each pick is judged on its
  // own; the ones still offered stay.
  //
  // Same three-state rule as the recipe: a payload that is not an answer to
  // THIS recipe (`offered` null) must not erase a working pick.
  watch(
    [offered, parameters, answersScope],
    () => {
      const standing = standingPicks(parameters.value, answersScope.value ? offered.value : null)
      if (standing !== parameters.value) {
        settings.setParameters(toolType, fabName, [...standing])
      }
    },
    { immediate: true }
  )

  const onSelectedTools = (next: string[]) => settings.setTools(toolType, fabName, next)
  const onRecipe = (next: string | null) => settings.setRecipe(toolType, fabName, next)
  const onParameters = (next: string[]) => settings.setParameters(toolType, fabName, next)
  const onWindow = (next: WindowWeeks) => settings.setWindow(toolType, fabName, next)
  const onTolerance = (next: number) => settings.setTolerance(toolType, fabName, next)

  return {
    scoped,
    recipeId,
    parameters,
    windowWeeks,
    storedTolerance,
    recipeNames,
    recipesPending,
    recipesWithoutAPair,
    roster,
    rosterPending,
    pickedTools,
    payload,
    pending,
    error,
    stale,
    requestCheck,
    parameterNames,
    scopeReady,
    onSelectedTools,
    onRecipe,
    onParameters,
    onWindow,
    onTolerance
  }
}
