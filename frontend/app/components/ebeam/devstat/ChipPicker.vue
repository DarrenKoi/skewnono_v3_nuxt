<template>
  <EbeamDevstatFilterCard
    :title="title"
    :field="`${field} · ${options.length}개 중 ${strip.chips.length}개 표시`"
  >
    <UInput
      v-model="search"
      class="w-48 shrink-0"
      size="md"
      color="neutral"
      variant="subtle"
      icon="i-lucide-search"
      :placeholder="placeholder"
    />
    <button
      v-for="value in strip.chips"
      :key="value"
      type="button"
      :class="[mono ? CHIP_BASE_MONO : CHIP_BASE, chipClass(selected.includes(value))]"
      @click="toggle(value)"
    >
      {{ value }}
    </button>
    <button
      v-if="strip.overflowCount > 0 || expanded"
      type="button"
      :class="[CHIP_BASE, 'bg-(--sk-muted-surface) text-(--sk-ink-muted) ring-(--sk-border-soft) hover:text-(--sk-ink)']"
      @click="expanded = !expanded"
    >
      {{ expanded ? '접기' : `전체 보기 +${strip.overflowCount}` }}
    </button>
  </EbeamDevstatFilterCard>
</template>

<script setup lang="ts">
import { CHIP_BASE, CHIP_BASE_MONO, chipClass } from '~/utils/chipClass'

const props = defineProps<{
  title: string
  field: string
  options: string[]
  placeholder: string
  /** 사람이 한 글자씩 대조하는 식별자(lot_cd)는 mono 로 세웁니다. */
  mono?: boolean
}>()

const selected = defineModel<string[]>('selected', { required: true })
const search = defineModel<string>('search', { required: true })
const expanded = defineModel<boolean>('expanded', { required: true })

// Surface a small budget of unselected options, always paired with any currently-selected
// ones so they remain togglable from the strip. 8, not 24: at 34px a 24-chip strip became
// four wrapped rows and pushed Step 2 below the fold. "전체 보기" lifts the cap.
const CHIP_BUDGET = 8

const strip = computed(() => {
  const term = search.value.trim().toLowerCase()
  const picked = new Set(selected.value)
  const pickedChips = props.options.filter(option => picked.has(option))
  const rest = props.options.filter(option =>
    !picked.has(option) && (!term || option.toLowerCase().includes(term)))
  const room = expanded.value ? rest.length : Math.max(0, CHIP_BUDGET - pickedChips.length)

  return {
    chips: [...pickedChips, ...rest.slice(0, room)],
    overflowCount: Math.max(0, rest.length - room)
  }
})

const toggle = (value: string) => {
  selected.value = selected.value.includes(value)
    ? selected.value.filter(current => current !== value)
    : [...selected.value, value]
}
</script>
