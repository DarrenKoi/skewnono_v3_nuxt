<template>
  <div class="flex items-center gap-2.5">
    <label
      :for="id"
      class="sk-label"
    >허용 오차</label>
    <!-- The knob reads in nm because the server's tolerance_range does, but the
         grouping is CD-relative. Without the tip the same position would
         silently mean different things per cell. -->
    <SkInfoTip
      label="허용 오차"
      :text="`모니터 웨이퍼 ${MONITOR_WAFER_CD_NM} nm 기준이며, 파라미터마다 그 CD에 비례해 적용합니다. 범위는 ${range.min.toFixed(2)}~${range.max.toFixed(2)} nm입니다.`"
    />
    <input
      :id="id"
      type="range"
      :min="range.min"
      :max="range.max"
      :step="range.step"
      :value="modelValue"
      :aria-valuetext="`${modelValue.toFixed(3)} nm`"
      class="w-52 accent-(--sk-brand)"
      @input="emit('update:modelValue', Number(($event.target as HTMLInputElement).value))"
      @change="emit('commit', Number(($event.target as HTMLInputElement).value))"
    >
    <span class="w-[8.5rem] whitespace-nowrap text-right font-mono text-sm font-semibold tabular-nums text-(--sk-ink)">
      {{ modelValue.toFixed(3) }} nm · {{ toleranceIndex.toFixed(2) }}×
    </span>
  </div>
</template>

<script setup lang="ts">
import { MONITOR_WAFER_CD_NM } from '~/utils/tttmLimits'

defineProps<{
  modelValue: number
  range: { min: number, max: number, step: number }
  /** The nm value read as a fraction of CD's 1% — what grouping actually uses. */
  toleranceIndex: number
}>()
const emit = defineEmits<{
  'update:modelValue': [value: number]
  /**
   * The drag finished. Split from `update:modelValue` because the two have
   * different costs: the model updates on every frame so the results follow the
   * thumb, while THIS is the one worth writing to the persisted scope.
   */
  'commit': [value: number]
}>()

const id = useId()
</script>
