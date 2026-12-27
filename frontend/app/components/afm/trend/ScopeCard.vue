<template>
  <AfmCard
    icon="i-lucide-sliders-horizontal"
    title="무엇을 비교하나"
    class="shrink-0"
    fill
  >
    <div class="flex flex-col gap-3">
      <p class="truncate font-mono text-sm font-bold text-(--sk-ink)">
        {{ recipes.length > 1 ? `Recipe ${recipes.length}종` : recipes[0] }}
      </p>
      <div class="grid grid-cols-[minmax(0,1fr)_104px] gap-2">
        <label class="flex min-w-0 flex-col gap-1">
          <span class="sk-label">블록</span>
          <USelect
            v-model="block"
            :items="blocks"
            size="sm"
            class="w-full"
            aria-label="블록"
          />
        </label>
        <label class="flex min-w-0 flex-col gap-1">
          <span class="sk-label">통계</span>
          <USelect
            v-model="stat"
            :items="AFM_SUMMARY_ITEMS"
            size="sm"
            class="w-full"
            aria-label="통계 항목"
          />
        </label>
      </div>
      <!-- Chips while they fit; a 51-column recipe searches a list instead. -->
      <div
        v-if="columns.length <= 6"
        class="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="측정 항목"
      >
        <SkChip
          v-for="c in columns"
          :key="c"
          size="sm"
          tone="ink"
          :label="columnLabel(c)"
          :active="column === c"
          @click="column = c"
        />
      </div>
      <label
        v-else
        class="flex flex-col gap-1"
      >
        <span class="sk-label">측정 항목 {{ columns.length }}개</span>
        <USelectMenu
          v-model="column"
          :items="columns"
          size="sm"
          class="w-full"
          aria-label="측정 항목"
        />
      </label>
      <dl class="grid grid-cols-3 gap-2 border-t border-(--sk-border-soft) pt-2.5">
        <div
          v-for="fact in facts"
          :key="fact.label"
          class="min-w-0"
          :title="fact.hint"
        >
          <dt class="truncate sk-label">
            {{ fact.label }}
          </dt>
          <dd
            class="font-mono text-base font-semibold tabular-nums"
            :class="fact.alert ? 'text-(--sk-brand-ink)' : 'text-(--sk-ink)'"
          >
            {{ fact.value }}
          </dd>
        </div>
      </dl>
    </div>
  </AfmCard>
</template>

<script setup lang="ts">
import { AFM_SUMMARY_ITEMS, type AfmSummaryItem } from '~/composables/useAfmDetailApi'

// block × column × statistic: what every tab beside this rail reads.
export interface ScopeFact {
  label: string
  value: string
  hint?: string
  alert?: boolean
}

defineProps<{
  recipes: string[]
  blocks: string[]
  columns: string[]
  facts: ScopeFact[]
}>()
const block = defineModel<string>('block', { required: true })
const column = defineModel<string>('column', { required: true })
const stat = defineModel<AfmSummaryItem>('stat', { required: true })
</script>
