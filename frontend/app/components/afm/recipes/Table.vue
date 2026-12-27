<template>
  <section
    class="dashboard-surface flex min-h-0 min-w-0 flex-col overflow-hidden rounded-(--sk-r-card)"
    aria-label="Recipe 목록"
  >
    <div
      v-if="!recipes.length"
      class="flex flex-1 flex-col items-center justify-center gap-1.5 text-center"
    >
      <p class="sk-body font-semibold">
        조건에 맞는 Recipe 가 없습니다.
      </p>
      <UButton
        size="sm"
        color="neutral"
        variant="outline"
        icon="i-lucide-rotate-ccw"
        label="조건 초기화"
        @click="emit('reset')"
      />
    </div>
    <div
      v-else
      class="min-h-0 flex-1 overflow-auto"
    >
      <table class="w-full border-collapse">
        <thead class="sticky top-0 z-10 bg-(--sk-surface) shadow-[inset_0_-1px_0_var(--sk-border)]">
          <tr>
            <th
              v-for="col in COLUMNS"
              :key="col.label"
              class="px-2.5 whitespace-nowrap first:pl-4 last:pr-4"
              :class="col.num ? 'text-right' : 'text-left'"
              :title="col.hint"
              :aria-sort="col.key ? (sort.key === col.key ? (sort.desc ? 'descending' : 'ascending') : 'none') : undefined"
            >
              <button
                v-if="col.key"
                type="button"
                class="inline-flex items-center gap-1 py-2.5 sk-label hover:text-(--sk-ink)"
                @click="sortBy(col.key)"
              >
                {{ col.label }}
                <UIcon
                  :name="sort.key !== col.key ? 'i-lucide-arrow-up-down' : sort.desc ? 'i-lucide-arrow-down' : 'i-lucide-arrow-up'"
                  class="size-3"
                  :class="sort.key === col.key ? 'text-(--sk-ink)' : 'opacity-50'"
                />
              </button>
              <span
                v-else
                class="sk-label"
              >{{ col.label }}</span>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-(--sk-border-soft)">
          <tr
            v-for="r in recipes"
            :key="r.recipe"
            class="h-10 cursor-pointer hover:bg-(--sk-muted-surface)"
            :class="r.recipe === picked ? 'bg-(--sk-muted-surface) shadow-[inset_2px_0_0_var(--sk-ink)]' : ''"
            @click="emit('pick', r.recipe)"
          >
            <td class="max-w-64 pl-4 pr-2.5">
              <button
                type="button"
                class="block max-w-full truncate text-left text-sm font-semibold text-(--sk-ink)"
                :title="r.recipe"
                :aria-pressed="r.recipe === picked"
              >
                {{ r.recipe }}
              </button>
            </td>
            <td
              class="px-2.5 whitespace-nowrap sk-value-num"
              :title="r.last ?? undefined"
            >
              {{ dayText(r.last) }}
              <span
                class="font-sans text-xs"
                :class="r.daysAgo !== null && r.daysAgo > STALE_DAYS ? 'font-semibold text-(--sk-warn-ink)' : 'text-(--sk-ink-muted)'"
              >{{ daysAgoLabel(r.daysAgo) }}</span>
            </td>
            <td
              class="px-2.5 whitespace-nowrap sk-value-num"
              :title="r.first ?? undefined"
            >
              {{ dayText(r.first) }}
            </td>
            <td class="px-2.5">
              <span class="flex items-center gap-2">
                <b class="w-8 text-right sk-value-num">{{ r.count }}</b>
                <span class="w-14"><span
                  class="block h-2 rounded-r-(--sk-r-sidebar) bg-(--sk-ink-subtle)/60"
                  :style="{ width: `${100 * r.count / most}%` }"
                /></span>
              </span>
            </td>
            <td class="px-2.5">
              <AfmRecipesUseStrip
                class="min-w-36"
                :use="r.use"
                :peak="peak"
              />
            </td>
            <td class="px-2.5 text-right sk-value-num">
              {{ r.lots }}
            </td>
            <td class="px-2.5 text-right whitespace-nowrap sk-value-num">
              {{ pointLabel(r) }}
            </td>
            <td class="px-2.5">
              <span class="flex gap-2.5 whitespace-nowrap sk-meta">
                <span
                  v-for="file in r.files"
                  :key="file.label"
                  :title="`${file.label} ${file.count} / ${r.count}건`"
                >{{ fileLabel(file, r.count) }}</span>
              </span>
            </td>
            <td class="pl-2.5 pr-4">
              <span
                v-if="r.failed === null"
                class="sk-meta"
              >미기록</span>
              <span
                v-else
                class="flex items-center gap-2"
              >
                <span class="flex h-2 w-10 shrink-0 overflow-hidden rounded-full bg-(--sk-border-soft)"><span
                  class="bg-(--sk-bad)"
                  :style="{ width: `${100 * r.failed / r.failedOf}%` }"
                /></span>
                <span
                  class="whitespace-nowrap sk-value-num"
                  :class="r.failed ? 'font-semibold text-(--sk-bad-ink)' : ''"
                >{{ failedLabel(r) }}</span>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  STALE_DAYS,
  USE_DAYS,
  daysAgoLabel,
  failedLabel,
  fileLabel,
  pointLabel,
  type AfmRecipeSort,
  type AfmRecipeSortKey,
  type RecipeSummary
} from '~/utils/afmRecipes'

defineProps<{
  recipes: RecipeSummary[]
  // The scales the bars and the strips share, over every recipe of the tool.
  most: number
  peak: number
  picked: string | null
}>()
const emit = defineEmits<{ pick: [recipe: string], reset: [] }>()
const sort = defineModel<AfmRecipeSort>('sort', { required: true })

const COLUMNS: { label: string, key?: AfmRecipeSortKey, num?: boolean, hint?: string }[] = [
  { label: 'Recipe', key: 'recipe' },
  { label: '마지막 측정', key: 'last' },
  { label: '처음', key: 'first' },
  { label: '측정 건수', key: 'count' },
  { label: `${USE_DAYS}일 사용`, hint: '왼쪽이 오래된 날, 오른쪽 끝이 오늘입니다. 진할수록 그날 측정이 많습니다.' },
  { label: 'Lot', key: 'lots', num: true },
  { label: 'Point', key: 'point', num: true, hint: '스캔한 위치 수의 최소–최대' },
  { label: '볼 수 있는 자료', hint: '일부 측정에만 있으면 건수를 함께 적습니다.' },
  { label: '미완료 / 기록 있음', key: 'failed', hint: '미완료 행이 있는 측정 / 값이 기록된 측정. 미완료가 있는 측정의 건수로 정렬합니다.' }
]

// `MM/DD`: the list keeps three months.
const dayText = (day: string | null) => day ? day.slice(5).replace('-', '/') : '–'

// A new column starts with its biggest or newest on top; names start at A.
const sortBy = (key: AfmRecipeSortKey) => {
  sort.value = { key, desc: sort.value.key === key ? !sort.value.desc : key !== 'recipe' }
}
</script>
