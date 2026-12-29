import type { MeasHistFacets } from '~/composables/useMeasHistApi'
import type { KnownValues } from '~/utils/measHistQuery'
import { TOOL_TYPES } from '~/utils/toolType'

// Facet options for the search filters. One shared useAsyncData cache key, so
// every dropdown and the query parser read the same fetch. Always all four
// families: the 카테고리 dropdown narrows the search, never the option universe
// or the parser's known-eq list.
export const useMeasHistFacets = () => {
  const { fetchMeasHistFacets } = useMeasHistApi()

  const { data: facets, pending, error } = useAsyncData<MeasHistFacets>(
    'meas-hist-facets',
    () => fetchMeasHistFacets(TOOL_TYPES),
    {
      default: () => ({
        tool_type: null,
        anchor: '',
        floor: '',
        retention_days: 60,
        fab: [],
        model: [],
        eq: []
      }),
      getCachedData: payloadCache
    }
  )

  // What the search-text parser needs to identify a token by exact match
  // rather than by guessing at its shape. No `recipe` list: recipes are never
  // faceted (see MeasHistFacets), so an otherwise-unclassified token is
  // sent through the parser's cross-field `q` fallback instead.
  const known = computed<KnownValues>(() => ({
    eq: (facets.value?.eq ?? []).map(v => v.value)
  }))

  // Empty until facets land; callers must not compute dates from wall clock.
  const anchor = computed(() => facets.value?.anchor ?? '')
  const floor = computed(() => facets.value?.floor ?? '')
  const retentionDays = computed(() => facets.value?.retention_days ?? 60)

  return { facets, pending, error, known, anchor, floor, retentionDays }
}
