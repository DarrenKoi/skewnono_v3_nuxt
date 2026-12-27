<template>
  <svg
    :viewBox="`0 0 ${use.length} 1`"
    preserveAspectRatio="none"
    class="h-5 w-full rounded-(--sk-r-sidebar) bg-(--sk-muted-surface)"
    role="img"
    :aria-label="label"
  >
    <title>{{ label }}</title>
    <path
      v-for="[count, at] in shades"
      :key="count"
      :d="at.map(day => `M${day} 0h1v1h-1z`).join('')"
      class="fill-(--sk-ink-muted)"
      :opacity="0.3 + 0.7 * count / peak"
    />
  </svg>
</template>

<script setup lang="ts">
import { daysAgoLabel } from '~/utils/afmRecipes'

// The days a recipe ran, oldest on the left and today on the right; darker is
// more measurements that day. Where the marks stop is where its use did.
const props = defineProps<{
  use: number[]
  // The busiest day of any recipe (usePeak).
  peak: number
}>()

const days = computed(() => props.use.flatMap((count, at) => count ? [at] : []))
// One path per shade: a list of hundreds of recipes draws thousands of days.
const shades = computed(() => Map.groupBy(days.value, at => props.use[at]!))
const ago = (at: number) => daysAgoLabel(props.use.length - 1 - at)
const label = computed(() => days.value.length
  ? `최근 ${props.use.length}일 중 ${days.value.length}일, 측정 ${props.use.reduce((sum, n) => sum + n, 0)}건 (첫날 ${ago(days.value[0]!)}, 마지막 ${ago(days.value.at(-1)!)})`
  : `최근 ${props.use.length}일에 측정 없음`)
</script>
