<template>
  <USlideover
    :open="!!eqpId"
    :title="eqpId ?? ''"
    :description="`${toolLabel} · ${start} ~ ${end} · Lot별 측정`"
    :ui="{ content: 'w-[96vw] sm:max-w-[860px]', title: 'font-mono' }"
    :content="{ onCloseAutoFocus: restoreFocus }"
    @update:open="(open: boolean) => { if (!open) emit('close') }"
  >
    <template #body>
      <p
        v-if="error"
        class="sk-body text-(--sk-bad-ink)"
      >
        Lot 목록을 불러오지 못했습니다.
      </p>
      <p
        v-else-if="!lots"
        class="sk-body"
      >
        Lot 목록을 불러오는 중입니다.
      </p>
      <p
        v-else-if="!lots.rows.length"
        class="sk-body"
      >
        이 기간에 이 장비의 lot 측정 기록이 없습니다.
      </p>
      <section
        v-else
        class="space-y-2"
      >
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="sk-title">
            Lot 목록
          </h3>
          <span class="sk-count-chip">{{ lots.total.toLocaleString() }}건</span>
          <span
            v-if="lots.total > lots.rows.length"
            class="sk-meta"
          >최근 {{ lots.rows.length.toLocaleString() }}건만 표시합니다.</span>
        </div>
        <div class="overflow-x-auto rounded-(--sk-r-chip) ring-1 ring-(--sk-border-soft)">
          <table class="min-w-full text-left">
            <thead class="bg-(--sk-muted-surface)">
              <tr>
                <th class="px-3 py-2 sk-label">
                  시작
                </th>
                <th class="px-3 py-2 sk-label">
                  종료
                </th>
                <th class="px-3 py-2 text-right sk-label">
                  소요
                </th>
                <th class="px-3 py-2 sk-label">
                  lot_id
                </th>
                <th class="px-3 py-2 sk-label">
                  recipe_id
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(lot, index) in lots.rows"
                :key="`${lot.start_tm}:${lot.lot_id}:${index}`"
                class="border-t border-(--sk-border-soft)"
              >
                <td class="whitespace-nowrap px-3 py-1.5 sk-value-num">
                  {{ lot.start_tm }}
                </td>
                <td class="whitespace-nowrap px-3 py-1.5 sk-value-num">
                  {{ lot.end_tm || '—' }}
                </td>
                <td class="whitespace-nowrap px-3 py-1.5 text-right sk-value-num">
                  {{ lot.end_tm ? formatSecondsAsDuration(lot.dur_min * 60) : '—' }}
                </td>
                <td class="whitespace-nowrap px-3 py-1.5 sk-value-num">
                  {{ lot.lot_id || '—' }}
                </td>
                <td class="px-3 py-1.5 font-mono sk-value break-all">
                  {{ lot.recipe_id }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="sk-meta leading-relaxed">
          종료 시각이 없는 lot은 장비에 종료 기록이 남지 않은 작업입니다.
        </p>
      </section>
    </template>
  </USlideover>
</template>

<script setup lang="ts">
import { formatSecondsAsDuration } from '~/composables/useRecipeTatApi'
import type { RecipeUsageToolType } from '~/composables/useRecipeUsageApi'

// Per-lot drill-down for one tool over the status window. VeritySEM only:
// Provision has no per-lot key, so its host never opens this.
const props = defineProps<{
  eqpId: string | null
  // The button that opened the drawer. It sits outside the slideover's trigger
  // slot, so Reka has nothing to return focus to on close unless told.
  returnFocus: HTMLElement | null
  fabs: string[]
  toolLabel: string
  toolType: RecipeUsageToolType
  start: string
  end: string
}>()

const emit = defineEmits<{ close: [] }>()

const { fetchRecipeUsageLots } = useRecipeUsageApi()

const cacheKey = computed(
  () => `recipe-usage-lots:${props.toolType}:${props.fabs.join(',') || 'ALL'}`
    + `:${props.eqpId ?? ''}:${props.start}:${props.end}`
)

// Each answer carries the key it was asked under: Nuxt seeds a new key with
// the previous result while fetching, so an eqp_id check alone would show the
// old window's lots under the new dates.
const { data, error } = useAsyncData(
  () => cacheKey.value,
  async () => {
    const key = cacheKey.value
    if (!props.eqpId) return null
    const body = await fetchRecipeUsageLots(props.toolType, props.fabs, {
      eqpId: props.eqpId,
      start: props.start,
      end: props.end
    })
    return { key, body }
  },
  { watch: [cacheKey], lazy: true }
)

const lots = computed(() =>
  data.value && data.value.key === cacheKey.value ? data.value.body : null)

const restoreFocus = (event: Event) => {
  if (!props.returnFocus) return
  event.preventDefault()
  props.returnFocus.focus()
}
</script>
