<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <AfmTrendAnswer
      :text="answer"
      :note="opened && points.length ? note : ''"
    >
      <template v-if="points.length && wanted.length">
        <label class="flex items-center gap-1.5">
          <span class="sk-label">포인트</span>
          <USelect
            v-model="shownPoint"
            :items="pointItems"
            size="xs"
            class="w-40"
            aria-label="포인트"
          />
        </label>
        <SkSegmentedToggle
          v-model="kind"
          :items="KINDS"
          label="스캔 종류"
        />
        <SkSegmentedToggle
          v-model="level"
          :items="LEVELS"
          label="레벨링"
        />
      </template>
    </AfmTrendAnswer>

    <p
      v-if="!points.length"
      class="flex min-h-72 flex-1 items-center justify-center sk-body"
    >
      고른 측정에 포인트가 없습니다.
    </p>
    <p
      v-else-if="nothing"
      class="flex min-h-72 flex-1 items-center justify-center sk-body"
    >
      {{ wanted.length ? `포인트 ${nameOf(shownPoint)} 의 프로파일이 있는 측정이 없습니다.` : '이 그룹의 측정에는 프로파일이 없습니다.' }}
    </p>
    <div
      v-else-if="!opened"
      class="flex min-h-72 flex-1 flex-col items-center justify-center gap-2"
    >
      <UButton
        size="sm"
        color="neutral"
        variant="outline"
        icon="i-lucide-download"
        :label="`프로파일 불러오기 (최대 ${wanted.length}건)`"
        @click="opened = true"
      />
      <span class="sk-hint">포인트를 바꿀 때마다 그 포인트의 프로파일을 측정마다 한 번씩 요청합니다.</span>
    </div>
    <template v-else>
      <AppLoadingState
        v-if="!overlay.drawn.length && pendingCount"
        variant="inline"
        class="min-h-72 flex-1"
        title="프로파일을 불러오는 중입니다."
      />
      <p
        v-else-if="!overlay.drawn.length"
        class="flex min-h-72 flex-1 items-center justify-center sk-body"
      >
        {{ sections ? '단면을 뽑을 2D 스캔이 없습니다.' : '겹쳐 그릴 1D 프로파일이 없습니다.' }}
      </p>
      <div
        v-else
        class="min-h-72 flex-1 px-3 pt-2"
      >
        <div
          ref="chartEl"
          class="h-full w-full"
        />
      </div>
      <p class="flex shrink-0 flex-wrap gap-x-3.5 gap-y-0.5 px-4 pb-2.5 pt-1 sk-meta">
        <span v-if="recipe">{{ recipe }}만</span>
        <!-- The legend names only the lines on the chart: with no selected
             measurement among them, nothing is drawn in ink. -->
        <span v-if="overlay.drawn.some(l => l.key !== selected)">— {{ overlay.drawn.some(l => l.key === selected) ? '다른 측정' : '측정' }}</span>
        <span
          v-if="overlay.drawn.some(l => l.key === selected)"
          class="text-(--sk-ink)"
        >— 고른 측정</span>
        <span>레벨링: {{ LEVEL_NOTE[level] }}</span>
        <span v-if="thinned">서버가 솎은 표본이 섞여 있습니다</span>
      </p>
      <div
        v-if="skipped.length"
        class="max-h-28 shrink-0 overflow-y-auto border-t border-(--sk-border) px-4 py-2.5"
      >
        <div class="flex items-center gap-2">
          <span class="sk-label">그리지 않은 측정 {{ skipped.length }}건</span>
          <UButton
            v-if="skipped.some(s => s.reason === 'failed')"
            size="xs"
            color="neutral"
            variant="outline"
            label="다시 시도"
            @click="run"
          />
        </div>
        <ul class="mt-1 grid grid-cols-1 gap-x-6 gap-y-0.5 sk-meta xl:grid-cols-3">
          <li
            v-for="s in skipped"
            :key="s.key"
          >
            <span :class="s.key === selected ? 'text-(--sk-ink)' : ''">{{ s.name }}</span> — {{ s.label }}
          </li>
        </ul>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import type { ProfileLoad, ProfileSkip } from '~/utils/afmProfile'
import type { TrendEntry } from '~/utils/afmTrend'

const props = defineProps<{
  tool: string
  // One recipe's measurements in time order: a mixed group is narrowed before it gets here.
  entries: TrendEntry[]
  // Set in a mixed group: the one recipe whose profiles are overlaid.
  recipe?: string
  selected: string | null
  // Filenames whose list row says the measurement has no profile: never requested.
  noProfile: Set<string>
  exportName: string
}>()
// The point the page is on; one this measurement does not have falls back to its first.
const point = defineModel<string>('point', { required: true })
// Requests start only once the user asks for this group's profiles.
const opened = defineModel<boolean>('opened', { required: true })

const LEVELS = [{ value: 'none', label: '저장된 높이' }, { value: 'line', label: '직선 제거' }]
const LEVEL_NOTE: Record<string, string> = {
  none: '없음 (파일에 저장된 높이 그대로이며, 측정마다 절대 높이가 다를 수 있습니다)',
  line: '직선 제거 (프로파일마다 자신의 최소제곱 직선을 뺀 높이이며, 저장된 높이가 아닙니다)'
}
const KINDS = [{ value: 'line', label: '1D 원본' }, { value: 'section', label: '2D 에서 뽑은 단면' }]
const SKIP_LABEL: Record<ProfileSkip, string> = {
  none: '이 포인트의 프로파일 없음',
  grid: '2D 스캔',
  line: '1D 스캔',
  nounit: '단위 정보 없음',
  failed: '불러오지 못함',
  unit: '단위 다름'
}

const sk = useChartPalette()
const { loadProfile, profileOf } = useAfmPointLoads(props.tool)

// The page mounts one tab at a time, so what is set here outlives the component.
const level = useState<string>('afm-trend:level', () => 'none')
const pickedKind = useState<string>('afm-trend:kind', () => '')

// The selected measurement names the points; the rest are asked for the same name.
const anchor = computed(() => props.entries.find(entry => entry.key === props.selected) ?? props.entries[0])
const points = computed(() => [...(anchor.value?.payload.available_points ?? [])].sort(comparePoints))
const names = computed(() => pointNames(points.value))
const nameOf = (p: string) => names.value.get(p)?.no ?? p
const pointItems = computed(() => points.value.map(value => ({ value, label: `${nameOf(value)} ${names.value.get(value)?.site ?? ''}`.trim() })))
const shownPoint = computed({
  get: () => points.value.includes(point.value) ? point.value : points.value[0] ?? '',
  set: (value) => {
    point.value = value
  }
})

const wanted = computed(() => props.entries.filter(entry => !props.noProfile.has(entry.key)).map(entry => entry.key))
const run = () => {
  if (opened.value && shownPoint.value) for (const name of wanted.value) void loadProfile(name, shownPoint.value)
}
watch([opened, shownPoint, () => wanted.value.join('|')], run, { immediate: true })

// Keyed by the current point, so an answer for another point is never shown as this one's.
const items = computed(() => props.entries.map((entry): { key: string, load?: ProfileLoad } => ({
  key: entry.key,
  load: props.noProfile.has(entry.key) ? { skip: 'none' } : profileOf(entry.key, shownPoint.value)
})))
const loaded = computed(() => items.value.flatMap(item => item.load ? [{ key: item.key, load: item.load }] : []))
const pendingCount = computed(() => opened.value ? items.value.length - loaded.value.length : 0)
// One empty state instead of a row per measurement: a tool that writes no profile.
const nothing = computed(() => items.value.every(({ load: got }) => got && 'skip' in got && got.skip === 'none'))
// Until it is picked by hand, the kind is what the point has: 1D lines, else the sections.
const kind = computed({
  get: () => pickedKind.value || (loaded.value.some(item => 'line' in item.load) || !loaded.value.some(item => 'section' in item.load) ? 'line' : 'section'),
  set: (value) => {
    pickedKind.value = value
  }
})
const sections = computed(() => kind.value === 'section')
const overlay = computed(() => overlayProfiles(loaded.value, props.selected, sections.value))

const answer = computed(() => {
  if (!points.value.length || nothing.value) return '겹칠 프로파일이 없습니다'
  if (!opened.value) return '한 포인트의 단면을 측정끼리 겹쳐 봅니다'
  const waiting = pendingCount.value ? ` · ${pendingCount.value}건 불러오는 중` : ''
  return `포인트 ${nameOf(shownPoint.value)} 의 ${sections.value ? '단면' : '1D 프로파일'} ${overlay.value.drawn.length}건을 겹쳤습니다${waiting}`
})
const note = computed(() => `${sections.value ? `스캔마다 가운데 ${sectionLines(overlay.value.drawn.map(d => d.line))}을 평균한 단면 · ` : ''}단위 변환과 X 맞춤은 하지 않습니다`)

const entryOf = computed(() => new Map(props.entries.map(entry => [entry.key, entry])))
const measurementOf = (key: string) => {
  const entry = entryOf.value.get(key)
  return entry ? `${entry.lot}·${entry.slot} ${shortTime(entry.time)}` : key
}
const skipped = computed(() => overlay.value.skipped.map(({ key, reason }) => {
  const got = profileOf(key, shownPoint.value)
  const line = got && ('line' in got ? got.line : got.section)
  const units = reason === 'unit' && line ? ` (X ${unitSymbol(line.xUnit)} · Z ${unitSymbol(line.zUnit)})` : ''
  // A 2D scan is on the other view; one with no section to take says why.
  const why = reason === 'grid' && sections.value ? '단면을 뽑을 수 없는 스캔 (단위 정보가 없거나 간격이 고르지 않음)' : SKIP_LABEL[reason]
  return { key, reason, name: measurementOf(key), label: `${why}${units}` }
}))
const thinned = computed(() => overlay.value.drawn.some(d => d.line.thinned))

// The selected measurement last, so it is drawn over the rest.
const drawn = computed(() => {
  const { drawn: lines } = overlay.value
  return [...lines.filter(l => l.key !== props.selected), ...lines.filter(l => l.key === props.selected)]
    .map(({ key, line }) => ({ key, data: level.value === 'line' ? levelLine(line.data) : line.data }))
})

const chartOption = computed<EChartsOption>(() => {
  const unit = overlay.value.unit
  const axis = (name: string, nameGap: number) => ({
    type: 'value' as const,
    scale: true,
    name,
    nameGap,
    nameLocation: 'middle' as const,
    nameTextStyle: CHART_LEGEND_LABEL,
    axisLabel: { ...CHART_AXIS_LABEL, hideOverlap: true }
  })
  return {
    grid: { left: 72, right: 16, top: 36, bottom: 48 },
    legend: { type: 'scroll', top: 0, textStyle: CHART_LEGEND_LABEL },
    // Axis-triggered: with no symbols drawn there is no item under the cursor to hit.
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown) => (Array.isArray(params) ? params : [params])
        .flatMap((p: { seriesName?: string, marker?: string, value?: unknown }) => {
          const value = p.value
          if (!Array.isArray(value) || typeof value[0] !== 'number' || typeof value[1] !== 'number') return []
          // Each profile keeps its own X grid, so each row prints its own sample's X.
          return [`${p.marker ?? ''}${escapeHtml(p.seriesName ?? '')} · X ${value[0].toFixed(2)} · Z ${formatZ(value[1], unit?.z)}`]
        })
        .join('<br/>')
    },
    xAxis: axis(axisTitle('X', unit?.x), 30),
    yAxis: axis(`${axisTitle('Z', unit?.z)}${level.value === 'line' ? ' · 직선 제거' : ''}`, 52),
    series: drawn.value.map(({ key, data }) => {
      const on = key === props.selected
      const color = on ? sk.value.ink : sk.value.muted
      return {
        name: measurementOf(key),
        type: 'line' as const,
        // A single sample has no segment to draw, so it alone gets a symbol.
        showSymbol: data.length === 1,
        // A line can hold 16384 samples; lttb keeps its shape at the canvas's width.
        sampling: 'lttb' as const,
        z: on ? 6 : 2,
        lineStyle: { color, width: on ? 2.2 : 1.2, opacity: on ? 1 : 0.55 },
        itemStyle: { color, opacity: on ? 1 : 0.55 },
        emphasis: { focus: 'none' as const, lineStyle: { width: on ? 2.2 : 1.2 } },
        data
      }
    })
  }
})

const chartEl = ref<HTMLDivElement | null>(null)
useEchart(chartEl, chartOption, { exportName: props.exportName })
</script>
