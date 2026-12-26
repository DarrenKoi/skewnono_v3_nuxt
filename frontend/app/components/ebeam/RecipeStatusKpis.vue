<template>
  <!-- The numbers of the whole period; the table below may be narrowed further. -->
  <section class="dashboard-surface flex flex-col overflow-hidden rounded-[var(--sk-r-card)]">
    <dl
      class="grid flex-1 [&>div]:border-(--sk-border-soft)"
      :class="wide ? 'grid-cols-4 [&>div:nth-child(4n+2)]:border-l [&>div:nth-child(4n+3)]:border-l [&>div:nth-child(4n)]:border-l [&>div:nth-child(n+5)]:border-t'
        : items.length === 3 ? 'grid-cols-3 [&>div+div]:border-l'
          : 'grid-cols-2 [&>div:nth-child(even)]:border-l [&>div:nth-child(n+3)]:border-t'"
    >
      <div
        v-for="item in items"
        :key="item.label"
        class="flex min-w-0 flex-col justify-center px-4 py-1.5"
      >
        <dt class="sk-meta font-semibold">
          {{ item.label }}
        </dt>
        <dd
          class="truncate font-mono font-bold leading-snug tabular-nums"
          :class="[wide ? 'text-base' : 'text-[22px]', recipeStatusSummaryValueClass(item.tone)]"
          :title="item.value"
        >
          {{ item.value }}
        </dd>
        <!-- A fixed line, so nothing moves when the comparison arrives late. -->
        <dd
          v-if="item.delta || item.sub"
          class="h-[18px] truncate font-mono text-xs leading-[18px] tabular-nums"
          :class="recipeStatusDeltaClass(item.delta?.tone ?? 'none')"
          :title="item.delta && recipeStatusDeltaTitle(item.delta)"
        >
          {{ item.delta?.text ?? item.sub }}
        </dd>
      </div>
    </dl>
    <p
      v-if="caption"
      class="border-t border-(--sk-border-soft) px-4 py-1 sk-meta"
    >
      {{ caption }}
    </p>
  </section>
</template>

<script setup lang="ts">
import {
  recipeStatusDeltaCaption,
  recipeStatusDeltaClass,
  recipeStatusDeltaTitle,
  recipeStatusSummaryValueClass,
  type RecipeStatusSummaryItem
} from '~/utils/recipeStatusSummary'

const props = defineProps<{
  items: readonly RecipeStatusSummaryItem[]
  /** The compared window still contains the unfinished anchor day. */
  anchorIncluded?: boolean
}>()

const wide = computed(() => props.items.length > 4)
const caption = computed(() => recipeStatusDeltaCaption(props.items, props.anchorIncluded))
</script>
