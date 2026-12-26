<template>
  <div class="flex h-full min-h-0 flex-col gap-3">
    <EbeamMetaBar
      flat
      :eyebrow="`${toolLabel} · ${fabs.join(' + ')}`"
      title="Recipe 현황"
      :as-of="asOf[activeTab === 'tat' ? 'tat' : 'fail']"
      cadence="1시간 주기"
    >
      <template #toggle>
        <SkNavPillGroup
          :model-value="activeTab"
          :items="TABS"
          label="Recipe 현황 탭"
          @update:model-value="selectTab"
        />
      </template>
    </EbeamMetaBar>

    <!-- KeepAlive stays outside Suspense so a new tab root can trigger the
         fallback while cached views retain filters, table state, and data.
         Align/Meas share one FailIssueView instance (only section changes). -->
    <KeepAlive>
      <Suspense :timeout="0">
        <EbeamRecipeTatView
          v-if="activeTab === 'tat'"
          v-model:include-today="includeToday"
          :fabs="fabs"
          :tool-type="recipeTatToolType"
          @as-of="asOf.tat = $event"
        />
        <EbeamFailIssueView
          v-else
          v-model:include-today="includeToday"
          :fabs="fabs"
          :tool-type="toolType"
          :section="activeTab"
          @as-of="asOf.fail = $event"
        />

        <template #fallback>
          <AppLoadingState title="Recipe 현황 데이터를 불러오는 중입니다." />
        </template>
      </Suspense>
    </KeepAlive>
  </div>
</template>

<script setup lang="ts">
import type { FailIssueToolType } from '~/composables/useFailIssueApi'
import type { RecipeTatToolType } from '~/composables/useRecipeTatApi'
import { matchFeatureFromPath } from '~/utils/features'

const props = defineProps<{
  fabs: string[]
  toolLabel: string
  toolType: FailIssueToolType
}>()

// recipe-tat is Hitachi-only (no AMAT adapter) while FailIssueToolType covers
// the full ToolType registry — narrow here, at the one place this view
// forwards its shared toolType prop into EbeamRecipeTatView's narrower prop.
const recipeTatToolType = computed<RecipeTatToolType>(() =>
  props.toolType === 'hv-sem' ? 'hv-sem' : 'cd-sem')

type RecipeStatusTab = 'tat' | 'align' | 'meas'

const TABS = [
  { value: 'tat', label: 'Recipe TAT', icon: 'i-lucide-timer' },
  { value: 'align', label: 'Align Fail', icon: 'i-lucide-crosshair' },
  { value: 'meas', label: 'Meas Fail', icon: 'i-lucide-image-off' }
] as const

const isTab = (v: unknown): v is RecipeStatusTab =>
  v === 'tat' || v === 'align' || v === 'meas'

const route = useRoute()
const router = useRouter()

// The URL is the single source of truth for the active tab. The useState only
// remembers the last-viewed tab (same policy as the hardware page's section
// tabs) as the fallback when a navigation arrives without ?tab=.
const lastTab = useState<RecipeStatusTab>('recipe-status-tab', () => 'tat')

// Chart-only display preference. It is shared across the three kept-alive
// views for this page visit but deliberately resets on reload/re-entry.
const includeToday = ref(false)

// The anchor date each kept-alive view last loaded. Per source, because the
// hidden one can still finish a fetch of its own.
const asOf = reactive<{ tat?: string, fail?: string }>({})

const queryTab = computed(() => {
  const raw = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
  return isTab(raw) ? raw : null
})

const activeTab = computed<RecipeStatusTab>(() => queryTab.value ?? lastTab.value)

watch(activeTab, (tab) => {
  lastTab.value = tab
}, { immediate: true })

// Keep the URL carrying the visible tab (shareable/reload-safe) without
// stacking history entries. Runs on mount (deep link without ?tab=) and when
// a same-route navigation drops or garbles the query. Path guard: this
// watcher must never rewrite the query of a route we are navigating away to.
watch(() => [route.path, route.query.tab] as const, ([path]) => {
  if (matchFeatureFromPath(path) !== 'recipe-status') return
  if (queryTab.value !== activeTab.value) {
    router.replace({ query: { ...route.query, tab: activeTab.value } })
  }
}, { immediate: true })

const selectTab = (tab: RecipeStatusTab) => {
  router.replace({ query: { ...route.query, tab } })
}
</script>
