<template>
  <section class="dashboard-surface flex min-w-0 flex-col rounded-(--sk-r-card) p-3">
    <header class="flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <div class="flex items-center gap-2">
          <h2 class="sk-title">
            측정 작업 세트
          </h2>
          <span class="rounded-(--sk-r-chip) bg-(--sk-brand-soft) px-1.5 py-0.5 font-mono text-xs font-semibold text-(--sk-brand-ink)">
            {{ selected.length }}
          </span>
        </div>
        <p class="mt-1 truncate sk-meta tabular-nums">
          {{ coverage.recipes }} RECIPE · {{ coverage.lots }} LOT · {{ coverage.equipment }} EQ
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-1.5">
        <span
          v-if="selected.length > 30"
          class="font-mono text-xs text-(--sk-bad-ink)"
        >최대 30개 표시</span>
        <UButton
          color="primary"
          variant="solid"
          size="sm"
          icon="i-lucide-trending-up"
          label="Time-Series"
          :disabled="!selected.length || mixed"
          @click="emit('analyze')"
        />
        <UButton
          v-if="selected.length"
          color="neutral"
          variant="ghost"
          size="sm"
          icon="i-lucide-trash-2"
          aria-label="선택 비우기"
          @click="emit('clear')"
        />
      </div>
    </header>

    <div class="mt-3 flex min-h-12 max-h-28 min-w-0 flex-1 flex-wrap content-start items-start gap-1.5 overflow-y-auto border-t border-(--sk-border-soft) pt-2.5">
      <p
        v-if="!selected.length"
        class="self-center sk-body"
      >
        검색 결과의 체크박스로 여러 검색의 측정을 모으세요.
      </p>
      <p
        v-if="mixed"
        class="w-full text-xs text-(--sk-bad-ink)"
      >
        {{ families.map(categoryOfToolType).join(', ') }} 측정이 섞여 있습니다. Time-Series는 한 계열만 비교할 수 있으니 나머지를 빼 주세요.
      </p>
      <span
        v-for="row in selected"
        :key="row.msr"
        class="group inline-flex max-w-56 shrink-0 items-center gap-1 rounded-(--sk-r-chip) bg-(--sk-chip-bg) py-1 pl-2 pr-1 font-mono text-xs text-(--sk-ink)"
        :title="`${categoryOfToolType(row.tool_type)} · ${row.full_name} · ${row.lot_id} · ${row.eqp_id}`"
      >
        <span class="truncate">{{ mixed ? `${categoryOfToolType(row.tool_type)} · ` : '' }}{{ row.lot_id }} · {{ row.eqp_id }}</span>
        <button
          type="button"
          class="rounded p-0.5 text-(--sk-ink-subtle) transition hover:bg-(--sk-bad)/10 hover:text-(--sk-bad-ink)"
          :aria-label="`${row.full_name} 선택 제거`"
          @click="emit('remove', row.msr)"
        >
          <UIcon
            name="i-lucide-x"
            class="h-3 w-3"
          />
        </button>
      </span>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { MeasHistRow } from '~/composables/useMeasHistApi'
import { categoryOfToolType } from '~/utils/measHistCascade'
import { selectionFamilies, summarizeSelectionCoverage } from '~/utils/skewvoirSearchUi'

const props = defineProps<{
  selected: MeasHistRow[]
}>()

const emit = defineEmits<{
  remove: [msr: string]
  clear: []
  analyze: []
}>()

const families = computed(() => selectionFamilies(props.selected))
const mixed = computed(() => families.value.length > 1)
const coverage = computed(() => summarizeSelectionCoverage(props.selected))
</script>
