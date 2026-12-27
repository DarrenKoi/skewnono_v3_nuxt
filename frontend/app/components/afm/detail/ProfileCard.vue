<template>
  <AfmCard
    icon="i-lucide-grid-3x3"
    :title="isLine ? '라인 프로파일' : '높이 맵'"
    fill
    flush
  >
    <template
      v-if="ready && meta"
      #actions
    >
      <span class="sk-value-num">{{ meta.data_size }} · {{ axisTitle('Z', meta.z_unit) }}</span>
    </template>

    <AppLoadingState
      v-if="loading && !profile.length"
      variant="inline"
      class="min-h-40 flex-1"
      title="프로파일을 불러오는 중입니다."
    />
    <div
      v-else-if="failed"
      class="flex min-h-40 flex-1 flex-col items-center justify-center gap-3"
    >
      <p class="text-sm text-rose-600 dark:text-rose-400">
        프로파일을 불러오지 못했습니다.
      </p>
      <UButton
        size="sm"
        color="neutral"
        variant="outline"
        icon="i-lucide-rotate-ccw"
        label="다시 불러오기"
        @click="emit('retry')"
      />
    </div>
    <!-- No profile is an answer, and on some tools the only one: the place goes
         to the point's other images instead. -->
    <div
      v-else-if="!profile.length"
      class="flex min-h-0 flex-1 flex-col gap-2.5 p-4"
    >
      <p
        class="sk-body"
        :class="others.length ? '' : 'm-auto'"
      >
        이 포인트에는 프로파일이 없습니다.
      </p>
      <template v-if="others.length">
        <p class="sk-label">
          번호가 같은 다른 이미지
        </p>
        <div class="grid min-h-0 flex-1 auto-cols-fr grid-flow-col gap-3">
          <button
            v-for="other in others"
            :key="other.type"
            type="button"
            class="flex min-h-28 flex-col gap-1"
            @click="emit('type', other.type)"
          >
            <span class="relative w-full flex-1 overflow-hidden rounded-(--sk-r-chip) bg-(--sk-muted-surface) hover:outline-1 hover:outline-(--sk-ink-muted)">
              <img
                :key="other.image.url"
                :src="other.image.url"
                :alt="other.image.name"
                class="absolute inset-0 size-full object-contain"
                loading="lazy"
              >
            </span>
            <span class="w-full text-center sk-value">{{ afmImageLabel(other.type) }}</span>
          </button>
        </div>
      </template>
    </div>
    <!-- While the next point loads, the last one's charts are hidden (they are
         not its data) but stay mounted: a map disposed while it is still
         painting makes zrender throw. -->
    <div
      v-else
      class="relative flex min-h-0 flex-1 flex-col"
    >
      <AppLoadingState
        v-if="loading"
        variant="inline"
        class="absolute inset-0"
        title="프로파일을 불러오는 중입니다."
      />
      <div
        class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-2 pt-3"
        :class="loading ? 'invisible' : ''"
      >
        <AfmDetailHeatmapChart
          class="min-h-[140px] flex-1"
          :kept="filtered.kept"
          :grid="grid"
          :is-line="isLine"
          :meta="meta"
          :cut="tab === 'section' ? section?.y : null"
          :export-name="`${exportName}-heatmap`"
          @cut="cut = $event"
        />
        <div class="mt-1.5 flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 sk-meta">
          <USelect
            v-model="outlierMethod"
            :items="OUTLIER_METHODS"
            size="xs"
            class="min-w-32"
            aria-label="이상치 필터"
          />
          <UInput
            v-if="outlierMethod !== 'none'"
            v-model.number="threshold"
            type="number"
            size="xs"
            class="w-16"
            :step="0.1"
            aria-label="이상치 기준값"
          />
          <span
            v-for="item in statItems"
            :key="item.label"
          >{{ item.label }} <b class="sk-value-num">{{ item.value }}</b></span>
          <span
            v-if="thinned"
            title="파일의 샘플이 많아 화면에는 고르게 줄여서 그립니다. Excel 에는 모두 담습니다."
          >전체 <b class="sk-value-num">{{ total?.toLocaleString() }}</b></span>
          <UBadge
            v-if="filtered.removed > 0"
            :label="`${filtered.removed.toLocaleString()}개 제외`"
            color="warning"
            size="sm"
            variant="subtle"
          />
        </div>
        <div class="flex shrink-0 items-center justify-between gap-3">
          <SkNavPillGroup
            v-model="chosenTab"
            :items="tabs"
            label="높이 읽는 방법"
          />
          <label
            v-if="tab === 'section' && section && grid"
            class="flex min-w-0 items-center gap-2 whitespace-nowrap sk-meta"
            title="높이 맵을 누르거나 막대를 움직이면 단면 위치가 바뀝니다."
          >
            {{ axisTitle('Y', meta?.y_unit) }} <b class="sk-value-num">{{ section.y.toFixed(2) }}</b> · {{ section.lines }}줄 평균
            <input
              type="range"
              class="w-16 accent-(--sk-ink)"
              min="0"
              :max="grid.ys.length - 1"
              :value="grid.ys.indexOf(section.y)"
              aria-label="단면 위치"
              @input="cut = grid.ys[Number(($event.target as HTMLInputElement).value)] ?? null"
            >
          </label>
        </div>
        <AfmDetailSectionChart
          v-if="tab === 'section' && section"
          class="shrink-0"
          :section="section"
          :meta="meta"
          :export-name="`${exportName}-section`"
        />
        <AfmDetailHistogramChart
          v-else
          class="shrink-0"
          :profile="profile"
          :meta="meta"
          :export-name="`${exportName}-histogram`"
        />
      </div>
    </div>
  </AfmCard>
</template>

<script setup lang="ts">
import type { AfmImageType, AfmProfileMeta, AfmProfilePoint } from '~/composables/useAfmDetailApi'
import { afmImageLabel } from '~/composables/useAfmImages'
import type { OutlierMethod } from '~/utils/afmHeatmap'
import type { AfmPointImage } from '~/utils/afmDetail'

// The scan of ONE point: the height the tip read over that point's own X/Y
// window. A 2D scan also gives a section along a line; a 1D scan is one.
const props = defineProps<{
  profile: AfmProfilePoint[]
  meta?: AfmProfileMeta | null
  // Samples in the file, when the server sent fewer than that.
  total?: number
  loading?: boolean
  failed?: boolean
  // The point's images of the other types, shown when it has no profile.
  others: { type: AfmImageType, image: AfmPointImage }[]
  exportName: string
}>()
const emit = defineEmits<{ type: [type: AfmImageType], retry: [] }>()

const ready = computed(() => !props.loading && !props.failed && props.profile.length > 0)
const thinned = computed(() => !!props.total && props.total > props.profile.length)
const isLine = computed(() => isLineProfile(props.profile, props.meta?.data_size))
const grid = computed(() => isLine.value ? null : profileGrid(props.profile))

const OUTLIER_METHODS: { label: string, value: OutlierMethod }[] = [
  { label: '이상치 필터 없음', value: 'none' },
  { label: 'IQR', value: 'iqr' },
  { label: 'Z-Score', value: 'zscore' }
]
const outlierMethod = ref<OutlierMethod>('none')
const threshold = ref<number>(OUTLIER_DEFAULT_THRESHOLD.iqr)
watch(outlierMethod, (method) => {
  if (method !== 'none') threshold.value = OUTLIER_DEFAULT_THRESHOLD[method]
})
const filtered = computed(() =>
  filterProfileByOutlier(measuredPoints(props.profile), outlierMethod.value, threshold.value))
const statItems = computed(() => {
  const { count, min, max, mean } = heatmapStats(filtered.value.kept)
  const unit = props.meta?.z_unit
  return count
    ? [
        { label: 'min', value: formatZ(min, unit) },
        { label: 'max', value: formatZ(max, unit) },
        { label: 'μ', value: formatZ(mean, unit) },
        { label: '', value: `${count.toLocaleString()} pts` }
      ]
    : []
})

// Five lines are averaged so one noisy scan line is not read as a shape. The cut
// opens in the middle and stays where it was put, as the nearest line of the
// next point's scan.
const SECTION_LINES = 5
const cut = ref<number | null>(null)
const section = computed(() => {
  const ys = grid.value?.ys
  return ys && ys.length > 1
    ? profileSection(filtered.value.kept, ys, cut.value ?? ys[Math.floor(ys.length / 2)]!, SECTION_LINES)
    : null
})

const chosenTab = ref<'section' | 'hist'>('section')
const tab = computed(() => section.value ? chosenTab.value : 'hist')
const tabs = computed(() => [
  ...(section.value ? [{ value: 'section' as const, label: '점선 위치의 단면' }] : []),
  { value: 'hist' as const, label: 'Z값 분포' }
])
</script>
