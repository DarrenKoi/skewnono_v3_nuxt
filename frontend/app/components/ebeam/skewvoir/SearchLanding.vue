<template>
  <div class="mx-auto flex w-full max-w-[1600px] flex-col gap-3 pb-20 xl:h-full xl:min-h-0 xl:pb-0">
    <div class="grid items-start gap-3 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-stretch">
      <main class="flex min-w-0 flex-col gap-3 xl:min-h-0">
        <!-- Search and the active measurement set share the master width
             equally. They are the two inputs to the result/analysis flow. -->
        <div class="grid gap-3 lg:grid-cols-2 lg:items-stretch">
          <div class="dashboard-surface rounded-(--sk-r-card) p-3">
            <EbeamSkewvoirSearchBar
              v-model="search.queryText.value"
              :parsed="search.parsed.value"
              :pending="search.pending.value"
              :disabled="search.searchDisabled.value"
              @search="search.search"
            />
            <EbeamSkewvoirSearchFilterBar
              :filters="search.filters.value"
              :options="search.filterOptions.value"
              :disabled="search.facetsPending.value"
              :anchor="search.anchor.value"
              :retention-days="search.retentionDays.value"
              :range="search.resolvedRange.value"
              @update:filters="search.filters.value = $event"
              @set-date-range="search.setDateRange"
              @reset="search.resetFilters"
            />
            <EbeamSkewvoirSearchScopeStrip
              :parsed="search.parsed.value"
              :range="search.resolvedRange.value"
              :retention-days="search.retentionDays.value"
              :searched="search.searched.value"
              :total="search.total.value"
              :capped="search.capped.value"
            />
          </div>

          <EbeamSkewvoirSearchSelectionWorkbench
            :selected="selection.selected.value"
            @remove="selection.remove"
            @clear="selection.clear"
            @analyze="openSet"
          />
        </div>

        <!-- Master: the results own the wide workspace and scroll internally
             on engineering desktop displays. -->
        <EbeamSkewvoirSearchResultTable
          class="xl:min-h-0 xl:flex-1"
          :rows="search.sortedRows.value"
          :total="search.total.value"
          :capped="search.capped.value"
          :out-of-retention="search.outOfRetention.value"
          :searched="search.searched.value"
          :pending="search.pending.value"
          :error="search.error.value"
          :has-more="search.hasMore.value"
          :narrow-text="search.narrowText.value"
          :retention-days="search.retentionDays.value"
          :selected="selection.selected.value"
          :sort="search.sort.value"
          :sort-is-partial="search.sortIsPartial.value"
          @update:narrow-text="search.narrowText.value = $event"
          @open="open"
          @toggle="selection.toggle"
          @select-rows="selection.setMany"
          @load-more="search.loadMore"
          @retry="search.search"
          @toggle-sort="search.toggleSort"
        />
      </main>

      <!-- Detail: recent history exclusively owns the desktop rail. -->
      <aside class="hidden min-h-0 xl:block">
        <EbeamSkewvoirSearchRecentMeasurementsRail
          :items="recent.items.value"
          @open="openRecent"
          @remove="recent.remove"
          @clear="recent.clear"
        />
      </aside>
    </div>

    <!-- Below desktop width the same detail component becomes an explicit
         drawer; the results table keeps the full available width. -->
    <div class="xl:hidden">
      <UButton
        class="fixed bottom-4 right-4 z-40 shadow-lg"
        color="primary"
        variant="solid"
        icon="i-lucide-history"
        :label="`최근 본 측정 · ${recent.items.value.length}`"
        @click="recentOpen = true"
      />
      <USlideover
        :open="recentOpen"
        title="최근 본 측정"
        description="최근 단일 측정과 Time-Series 분석"
        :ui="{ content: 'w-[92vw] sm:max-w-[390px]' }"
        @update:open="recentOpen = $event"
      >
        <template #body>
          <EbeamSkewvoirSearchRecentMeasurementsRail
            :items="recent.items.value"
            @open="openRecentFromRail"
            @remove="recent.remove"
            @clear="recent.clear"
          />
        </template>
      </USlideover>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { MeasHistRow, MeasHistToolType } from '~/composables/useMeasHistApi'
import type { SkewvoirRecentEntry } from '~/composables/useSkewvoirRecentlyViewed'
import type { SkewvoirSelection } from '~/composables/useSkewvoirWorkspace'
import { measHistRowToSelection } from '~/utils/skewvoirLinks'
import { toSkewvoirRecentMeasurement, type SkewvoirRecentMeasurement } from '~/utils/skewvoirRecent'
import { qstr } from '~/utils/skewvoirAnalysis/routeQuery'
import { landingToolType } from '~/utils/measHistCascade'

const props = defineProps<{
  toolLabel: string
  toolType: MeasHistToolType
}>()

const ws = useSkewvoirWorkspace(props.toolType, props.toolLabel)
// The toolType keys the search session so the CD-SEM and HV-SEM landings each
// keep their own; it does NOT narrow the query. The search still spans both
// SEM families, and the 카테고리 dropdown is the only thing that scopes it to
// one index.
const search = useMeasHistSearch(props.toolType)
// Deep link from another page (utils/skewvoirLinks.ts): `?q=eq:X recipe:Y&fab=R3`
// seeds the search bar + FAB filter, runs ONE search once facets are ready,
// and is then dropped from the URL so a reload keeps whatever the user typed.
const route = useRoute()
const router = useRouter()
const linkedQuery = qstr(route.query.q)
const linkedFab = qstr(route.query.fab)
if (linkedQuery || linkedFab) {
  if (linkedQuery) search.queryText.value = linkedQuery
  if (linkedFab) search.filters.value = { ...search.filters.value, fab: [linkedFab.toUpperCase()] }
  void router.replace({ path: route.path })
  if (!search.searchDisabled.value) {
    void search.search()
  } else {
    const stop = watch(search.searchDisabled, (disabled) => {
      if (disabled) return
      stop()
      void search.search()
    })
  }
}
const selection = useSkewvoirSearchSelection(props.toolType)
const recent = useSkewvoirRecentlyViewed(props.toolType)
const recentOpen = ref(false)

// Expiry in the recently-viewed list is judged against the backend's retention
// anchor, not wall clock.
watch(search.anchor, value => recent.setAnchor(value), { immediate: true })

const open = (row: MeasHistRow) => {
  recent.record('single', [toSkewvoirRecentMeasurement(row)])
  ws.openAnalysis(measHistRowToSelection(row))
}

const openSet = () => {
  const rows = selection.selected.value
  const first = rows[0]
  if (!first) return
  recent.record('time-series', rows.map(toSkewvoirRecentMeasurement))
  ws.openAnalysisSet(measHistRowToSelection(first), rows.map(r => r.msr), 'time-series')
}

// Recent stores full_name. A Hitachi full_name is `class/recipe`, so the class
// is stripped; an AMAT recipe_name IS the whole recipe_id, slashes included.
const recentSelection = (measurement: SkewvoirRecentMeasurement): SkewvoirSelection => ({
  lot: measurement.lot,
  recipe: measurement.recipe.includes('/') && !landingToolType(props.toolType)
    ? measurement.recipe.slice(measurement.recipe.indexOf('/') + 1)
    : measurement.recipe,
  eq: measurement.eq,
  mp: 'WAFER',
  msr: measurement.msr,
  capturedAt: measurement.capturedAt
})

const openRecent = (item: SkewvoirRecentEntry) => {
  const focus = item.measurements[0]
  if (!focus) return
  // Reopening an entry makes it recent again and moves it to the top.
  recent.record(item.mode, item.measurements)
  const focusSelection = recentSelection(focus)
  if (item.mode === 'time-series') {
    ws.openAnalysisSet(
      focusSelection,
      item.measurements.map(measurement => measurement.msr),
      'time-series'
    )
    return
  }

  ws.openAnalysis(focusSelection)
}

const openRecentFromRail = (item: SkewvoirRecentEntry) => {
  recentOpen.value = false
  openRecent(item)
}
</script>
