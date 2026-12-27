<template>
  <AfmCard
    icon="i-lucide-list-tree"
    title="Recipe 에 몰렸나"
    flush
    fill
  >
    <template #actions>
      <span class="sk-meta">이 팁의 모든 측정 <b class="sk-value-num">{{ unit.points.length }}</b>건 중 밖 <b class="sk-value-num">{{ unit.outside.size }}</b>건</span>
    </template>
    <div class="min-h-0 flex-1 overflow-y-auto">
      <button
        v-for="row in rows"
        :key="row.recipe"
        type="button"
        class="block w-full border-b border-(--sk-border-soft) px-4 py-2 text-left hover:bg-(--sk-muted-surface)"
        :aria-pressed="recipe === row.recipe"
        :title="recipe === row.recipe ? '모든 Recipe 로 되돌립니다' : '이 Recipe 의 측정만으로 기준 범위와 상태를 다시 계산합니다'"
        @click="recipe = recipe === row.recipe ? null : row.recipe"
      >
        <span class="flex items-baseline justify-between gap-3">
          <span class="truncate text-sm text-(--sk-ink)">{{ row.recipe }}</span>
          <span class="shrink-0 sk-value-num"><b :class="row.out ? 'text-(--sk-bad-ink)' : ''">{{ row.out }}</b> / {{ row.count }}</span>
        </span>
        <!-- Length is how often the recipe ran, against the most used one. -->
        <span class="mt-1 block h-1.5 rounded-full bg-(--sk-border-soft)">
          <span
            class="block h-full overflow-hidden rounded-full bg-(--sk-ink-subtle)/45"
            :style="{ width: `${100 * row.count / most}%` }"
          >
            <span
              class="block h-full bg-(--sk-bad)"
              :style="{ width: `${100 * row.out / row.count}%` }"
            />
          </span>
        </span>
      </button>
    </div>
    <template #footer>
      <p class="sk-meta">
        붉은 부분 = 기준 범위 밖 · 누르면 그 Recipe 만으로 다시 판정합니다
      </p>
    </template>
  </AfmCard>
</template>

<script setup lang="ts">
import { recipeSpread, type TipUnit } from '~/utils/afmTips'

const props = defineProps<{ unit: TipUnit }>()
// The recipe the whole page is judged in; null = every one.
const recipe = defineModel<string | null>('recipe', { required: true })

const rows = computed(() => recipeSpread(props.unit))
const most = computed(() => Math.max(...rows.value.map(row => row.count)))
</script>
