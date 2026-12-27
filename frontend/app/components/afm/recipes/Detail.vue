<template>
  <div class="flex min-h-0 min-w-0 flex-col gap-3">
    <AfmCard
      icon="i-lucide-scan-search"
      :title="recipe.recipe"
      class="shrink-0"
      fill
    >
      <div class="flex flex-col gap-3">
        <dl class="flex flex-wrap gap-x-7 gap-y-2">
          <div
            v-for="fact in facts"
            :key="fact.label"
          >
            <dt class="sk-label">
              {{ fact.label }}
            </dt>
            <dd
              class="font-mono text-base font-semibold tabular-nums"
              :class="fact.bad ? 'text-(--sk-bad-ink)' : 'text-(--sk-ink)'"
            >
              {{ fact.value }}
            </dd>
          </div>
        </dl>
        <div>
          <p class="flex items-baseline justify-between gap-2">
            <span class="sk-label">일별 측정 건수</span>
            <span
              v-if="recipe.undated"
              class="sk-meta"
            >날짜 없는 측정 {{ recipe.undated }}건 제외</span>
          </p>
          <AfmRecipesDailyChart
            v-if="days.length"
            :key="recipe.recipe"
            :days="days"
            :export-name="`${toolId}-recipe-${recipe.recipe}`"
          />
          <p
            v-else
            class="sk-meta"
          >
            날짜가 있는 측정이 없어 그리지 않았습니다.
          </p>
        </div>
        <div
          v-if="tips.length"
          class="flex max-h-16 flex-wrap items-center gap-1.5 overflow-y-auto"
        >
          <span class="sk-label">사용한 팁</span>
          <UBadge
            v-for="tip in tips"
            :key="tip.tip"
            color="neutral"
            variant="subtle"
            class="font-mono"
          >
            {{ tip.tip }} <span class="font-semibold text-(--sk-ink)">{{ tip.count }}</span>
          </UBadge>
          <span
            v-if="recipe.noTip"
            class="sk-meta"
          >팁 값 없는 측정 {{ recipe.noTip }}건 제외</span>
        </div>
      </div>
    </AfmCard>

    <AfmCard
      icon="i-lucide-list"
      title="측정"
      :count="runs.length"
      flush
      fill
      class="min-h-60 flex-1"
    >
      <template #actions>
        <span class="flex items-center gap-1">
          <SkChip
            size="sm"
            label="전체"
            :active="!onlyOpen"
            @click="onlyOpen = false"
          />
          <SkChip
            size="sm"
            label="미완료만"
            :count="recipe.failed ?? undefined"
            :active="onlyOpen"
            @click="onlyOpen = true"
          />
        </span>
      </template>
      <!-- Another recipe or filter starts from its first row. -->
      <div
        :key="`${recipe.recipe}|${onlyOpen}`"
        class="min-h-0 flex-1 overflow-y-auto"
      >
        <p
          v-if="!runs.length"
          class="px-4 py-10 text-center sk-body"
        >
          {{ recipe.failed === null ? '이 Recipe 의 측정에는 미완료 행 수가 기록되지 않았습니다.' : `미완료 행 수가 기록된 ${recipe.failedOf}건 중 미완료 있는 측정이 없습니다.` }}
        </p>
        <table
          v-else
          class="w-full border-collapse"
        >
          <thead class="sticky top-0 z-[1] bg-(--sk-surface) shadow-[inset_0_-1px_0_var(--sk-border)]">
            <tr>
              <th
                v-for="col in COLUMNS"
                :key="col.label"
                class="px-2.5 py-2 whitespace-nowrap sk-label first:pl-4 last:pr-4"
                :class="col.num ? 'text-right' : 'text-left'"
              >
                {{ col.label }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-(--sk-border-soft)">
            <tr
              v-for="row in runs"
              :key="row.filename"
              class="h-8 cursor-pointer hover:bg-(--sk-muted-surface)"
              @click="openRow(row)"
            >
              <td class="pl-4 pr-2.5 whitespace-nowrap sk-value-num">
                <NuxtLink
                  :to="hrefOf(row)"
                  class="hover:underline"
                  :title="row.filename"
                  :aria-label="`${timeText(row)} ${row.lot_id ?? ''} 측정 상세, ${row.filename}`"
                  @click.stop="visit(row)"
                >{{ timeText(row) }}</NuxtLink>
              </td>
              <td class="px-2.5 whitespace-nowrap sk-value-num">
                {{ row.lot_id || '–' }}·{{ row.slot_number || '–' }}
              </td>
              <td class="px-2.5 text-right sk-value-num">
                {{ row.point_count ?? '–' }}
              </td>
              <td
                class="px-2.5 text-right sk-value-num"
                :class="row.not_completed_count ? 'font-semibold text-(--sk-bad-ink)' : ''"
              >
                {{ row.not_completed_count ?? '–' }}
              </td>
              <td
                class="pl-2.5 pr-4 text-right sk-value-num"
                :class="row.invalid_count ? 'font-semibold text-(--sk-warn-ink)' : ''"
              >
                {{ row.invalid_count ?? '–' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <template #footer>
        <p class="sk-meta">
          최근 측정부터 · 행을 누르면 측정 상세가 열립니다
        </p>
      </template>
    </AfmCard>
  </div>
</template>

<script setup lang="ts">
import type { AfmFileRow } from '~/composables/useAfmDetailApi'
import { dailyCounts, failedLabel, pointLabel, tipUsage, type RecipeSummary } from '~/utils/afmRecipes'

// One recipe: when it ran, with which tips, and its measurements.
const props = defineProps<{
  toolId: string
  recipe: RecipeSummary
}>()
const onlyOpen = defineModel<boolean>('onlyOpen', { required: true })

const facts = computed(() => {
  const r = props.recipe
  return [
    { label: '측정', value: `${r.count}건` },
    { label: 'Lot', value: `${r.lots}개` },
    { label: 'Point', value: `${pointLabel(r)}${r.noPoint ? ` (${r.noPoint}건 없음)` : ''}` },
    { label: '미완료 / 기록 있음', value: r.failed === null ? '미기록' : failedLabel(r), bad: !!r.failed },
    { label: '기간', value: r.first ? `${dayLabel(r.first)} – ${dayLabel(r.last!)}` : '날짜 없음' }
  ]
})
const days = computed(() => dailyCounts(props.recipe))
const tips = computed(() => tipUsage(props.recipe))
const runs = computed(() => onlyOpen.value ? props.recipe.rows.filter(row => row.not_completed_count) : props.recipe.rows)

const timeText = (row: AfmFileRow) => `${measuredAt(row) || '시각 없음'}${row.formatted_date && isSessionTime(row) ? ' 세션' : ''}`

const COLUMNS = [
  { label: '측정 시각' }, { label: 'Lot · Slot' },
  { label: 'Point', num: true }, { label: '미완료 행', num: true }, { label: '무효', num: true }
]

const cart = useAfmCart(props.toolId)
const hrefOf = (row: AfmFileRow) => `/afm/${props.toolId}/${encodeURIComponent(row.filename)}`
const visit = (row: AfmFileRow) => cart.addToHistory(toMeasurement(row))
const openRow = (row: AfmFileRow) => {
  // A drag that selected a Lot to copy also ends in a click.
  if (window.getSelection()?.toString()) return
  visit(row)
  navigateTo(hrefOf(row))
}
</script>
