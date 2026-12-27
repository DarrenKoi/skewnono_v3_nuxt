<template>
  <AfmCard
    icon="i-lucide-list-ordered"
    title="Recipe 구성"
    :count="named"
    flush
    fill
    class="shrink-0"
  >
    <template #actions>
      <span class="flex items-center gap-2">
        <span
          v-if="rows[0]?.change != null"
          class="sk-meta"
        >오른쪽 끝 = 앞 기간과의 차</span>
        <SkSegmentedToggle
          v-model="scope"
          :items="scopes"
          label="Recipe 구성 범위"
        />
      </span>
    </template>
    <p
      v-if="!rows.length"
      class="flex h-60 items-center justify-center sk-body"
    >
      측정 기록이 없습니다.
    </p>
    <ul
      v-else
      class="h-60 overflow-y-auto px-4 py-1.5"
    >
      <li
        v-for="row in rows"
        :key="row.recipe"
        class="grid h-8 grid-cols-[200px_minmax(0,1fr)_36px_44px] items-center gap-2.5"
      >
        <span
          class="truncate text-sm text-(--sk-ink)"
          :title="row.recipe"
        >{{ row.recipe || '이름 없음' }}</span>
        <span
          class="h-2.5 rounded-r-(--sk-r-sidebar) bg-(--sk-ink-subtle)/60"
          :style="{ width: `${100 * row.count / rows[0]!.count}%` }"
        />
        <b class="text-right sk-value-num">{{ row.count }}</b>
        <span class="text-right font-mono text-xs tabular-nums text-(--sk-ink-muted)">{{ row.change === null ? '' : signed(row.change) }}</span>
      </li>
    </ul>
  </AfmCard>
</template>

<script setup lang="ts">
import type { RecipeRank } from '~/utils/afmUsage'

const props = defineProps<{
  rows: RecipeRank[]
  scopes: { value: string, label: string }[]
}>()
const scope = defineModel<string>('scope', { required: true })

// Measurements with no recipe name are in the list, and are no recipe.
const named = computed(() => props.rows.filter(row => row.recipe).length)
const signed = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0'
</script>
