<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <AfmTrendAnswer
      :text="answer"
      :note="base && target ? `기준 ${titleOf(base)} → 대상 ${titleOf(target)}` : ''"
    >
      <AfmTrendPointPick
        v-if="base && target && points.length"
        :points="points"
        :point="shownPoint"
        @pick="emit('selectPoint', $event)"
      />
    </AfmTrendAnswer>
    <p
      v-if="!base || !target"
      class="flex min-h-72 flex-1 items-center justify-center px-6 text-center sk-body"
    >
      같은 Recipe 로 잰 측정이 2건 이상이어야 대조합니다.
    </p>
    <div
      v-else
      class="flex min-h-0 flex-1 flex-col overflow-y-auto"
    >
      <section class="shrink-0 border-b border-(--sk-border-soft) px-4 pb-1.5 pt-3">
        <div class="flex flex-wrap items-baseline gap-x-3">
          <h3 class="sk-title">
            포인트마다 얼마나 달라졌나
          </h3>
          <span class="sk-meta">차이가 큰 순{{ compared.pairs.length > bars.length ? ` · ${compared.pairs.length}포인트 중 ${bars.length}개` : '' }} · ○ 기준 ● 대상 · 아래 숫자 = 대상 − 기준 (nm)</span>
          <span
            v-if="compared.missing.length"
            class="ml-auto truncate sk-meta"
            :title="compared.missing.map(nameOf).join(', ')"
          >어느 한쪽이라도 유효한 값이 없어 뺀 포인트 {{ compared.missing.length }}개 <b class="sk-value-num">{{ compared.missing.slice(0, 6).map(nameOf).join(', ') }}{{ compared.missing.length > 6 ? ' …' : '' }}</b></span>
        </div>
        <div
          v-if="bars.length"
          ref="barEl"
          class="h-[clamp(170px,24vh,250px)] w-full"
        />
        <p
          v-else
          class="flex h-32 items-center justify-center sk-body"
        >
          두 측정에 함께 있는 유효한 값이 없습니다.
        </p>
      </section>

      <div
        class="grid min-h-[380px] flex-1 grid-cols-1 divide-x divide-(--sk-border-soft)"
        :class="hasSites ? 'lg:grid-cols-[minmax(0,370fr)_minmax(0,730fr)_minmax(0,370fr)]' : 'lg:grid-cols-[minmax(0,1fr)_370px]'"
      >
        <section
          v-if="hasSites"
          class="min-w-0 pt-3"
        >
          <h3 class="px-4 sk-title">
            Site 배열로 본 차이
          </h3>
          <AfmDetailSiteGrid
            :rows="deltaRows"
            :column="column"
            :names="names"
            :selected="shownPoint"
            delta
            :export-name="`${exportName}-site-delta`"
            @select="emit('selectPoint', $event)"
          />
        </section>

        <section class="flex min-h-0 min-w-0 flex-col gap-2 px-4 py-3">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 class="font-mono text-sm font-bold text-(--sk-ink)">
              {{ nameOf(shownPoint) }} <span class="font-medium text-(--sk-ink-muted)">{{ names.get(shownPoint)?.site }}</span>
            </h3>
            <span
              v-if="shownPair"
              class="sk-value-num"
            >{{ fmt2(shownPair.base) }} → {{ fmt2(shownPair.target) }} nm</span>
            <SkSegmentedToggle
              v-model="imageType"
              class="ml-auto"
              :items="IMAGE_TYPES"
              label="이미지 종류"
            />
          </div>
          <div class="grid min-h-0 flex-1 grid-cols-2 gap-3">
            <figure
              v-for="side in sides"
              :key="side.role"
              class="flex min-h-0 flex-col gap-1"
            >
              <div class="relative min-h-0 flex-1 overflow-hidden rounded-(--sk-r-chip) bg-(--sk-muted-surface)">
                <img
                  v-if="side.image && !broken.has(side.image.url)"
                  :key="side.image.url"
                  :src="side.image.url"
                  :alt="side.image.name"
                  class="absolute inset-0 size-full object-contain"
                  @error="broken.add(side.image!.url)"
                >
                <p
                  v-else
                  class="absolute inset-0 flex items-center justify-center px-3 text-center sk-meta"
                >
                  {{ side.image ? '이미지를 불러오지 못했습니다.' : side.empty }}
                </p>
              </div>
              <figcaption class="flex items-center gap-2 sk-meta">
                <span :style="{ color: side.color }">━</span>
                <b class="text-(--sk-ink)">{{ side.role }}</b>
                <span class="truncate font-mono">{{ side.name }}</span>
                <NuxtLink
                  :to="`/afm/${toolId}/${encodeURIComponent(side.key)}`"
                  class="ml-auto shrink-0 font-semibold text-(--sk-ink) underline underline-offset-2"
                >
                  측정 상세
                </NuxtLink>
              </figcaption>
            </figure>
          </div>
          <div class="flex shrink-0 items-center gap-3 border-t border-(--sk-border-soft) pt-2 sk-meta">
            <span>{{ cutNote }}</span>
            <UCheckbox
              v-if="lines.drawn.length"
              v-model="levelled"
              label="직선 제거"
              size="sm"
              class="ml-auto"
            />
          </div>
          <div
            v-if="lines.drawn.length"
            ref="lineEl"
            class="h-[136px] w-full shrink-0"
          />
        </section>

        <section class="min-w-0 pt-3">
          <h3 class="px-4 sk-title">
            두 측정의 조건
          </h3>
          <table class="mt-1.5 w-full table-fixed border-collapse">
            <thead>
              <tr class="border-b border-(--sk-border)">
                <th class="w-[34%] py-1.5 pl-4 text-left sk-label" />
                <th class="px-2 py-1.5 text-left sk-label">
                  기준
                </th>
                <th class="px-2 py-1.5 text-left sk-label">
                  대상
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="c in conditions"
                :key="c.label"
                class="border-b border-(--sk-border-soft)"
              >
                <td class="py-1.5 pl-4 sk-label">
                  {{ c.label }}
                </td>
                <td class="break-words px-2 py-1.5 sk-value-num">
                  {{ c.base }}
                </td>
                <td
                  class="break-words px-2 py-1.5 sk-value-num"
                  :class="c.base === c.target ? 'text-(--sk-ink-muted)' : 'font-bold'"
                >
                  {{ c.target }}
                </td>
              </tr>
            </tbody>
          </table>
          <p class="px-4 py-2 sk-meta">
            굵은 값 = 기준과 다른 항목
          </p>
        </section>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { EChartsOption, SeriesOption } from 'echarts'
import { shallowReactive } from 'vue'
import type { AfmDetailRow, AfmImageType } from '~/composables/useAfmDetailApi'
import type { HealthPoint, TrendRow } from '~/utils/afmTrend'
import { SK_SCALE } from '~/utils/chartPalette'
import { mean } from '~/utils/stats'

const props = defineProps<{
  toolId: string
  rows: TrendRow[]
  health: HealthPoint[]
  block: string
  column: string
  // Filenames. 대상 is the page's selected measurement; 기준 is this tab's own.
  base: string | null
  target: string | null
  point: string
  noProfile: Set<string>
  exportName: string
}>()
const emit = defineEmits<{ selectPoint: [point: string] }>()

// The chart prints a number under every bar, which fits this many side by side.
const BARS = 36
const IMAGE_TYPES = [{ value: 'tiff', label: 'Result' }, { value: 'capture', label: 'Capture' }, { value: 'tip', label: 'Tip' }]
const imageType = useState<string>('afm-trend:image', () => 'tiff')
const levelled = useState('afm-trend:pair-level', () => false)

const sk = useChartPalette()
const { surface } = useEchartsTheme()
const tool = props.toolId.toUpperCase()
const { loadProfile, profileOf, loadImages, imagesOf } = useAfmPointLoads(tool)

const rowOf = (key: string | null) => props.rows.find(row => row.entry.key === key)
const base = computed(() => rowOf(props.base))
const target = computed(() => rowOf(props.target))
const titleOf = ({ entry }: TrendRow) => `${entry.lot}·${entry.slot} ${shortTime(entry.time)}`

// A comparison reads good readings only, whatever the 포함 · 제외 choice of the matrix.
const blockRowsOf = (row: TrendRow | undefined) => row?.entry.rowsByBlock.get(props.block) ?? []
const compared = computed(() => base.value && target.value
  ? pairPoints([...new Set([base.value, target.value].flatMap(row => blockRowsOf(row).map(r => r.measurement_point)))], pointValues(base.value.entry, props.block, props.column, true), pointValues(target.value.entry, props.block, props.column, true))
  : { pairs: [], missing: [] })
const bars = computed(() => compared.value.pairs.slice(0, BARS))
// The points either measurement went to in this block. Files without a data table
// name theirs by what was scanned.
const points = computed(() => {
  const sides = [base.value, target.value]
  const own = sides.flatMap(row => blockRowsOf(row).map(r => r.measurement_point))
  const scanned = sides.some(row => row?.entry.payload.data.length) ? [] : sides.flatMap(row => row?.entry.payload.available_points ?? [])
  return [...new Set([...own, ...scanned])].sort(comparePoints)
})
const names = computed(() => pointNames(points.value))
const nameOf = (point: string) => names.value.get(point)?.no ?? point

const answer = computed(() => {
  if (!base.value || !target.value) return '대조할 측정이 없습니다'
  const { pairs } = compared.value
  if (!pairs.length) return '두 측정에 함께 있는 유효한 값이 없습니다'
  const up = pairs.filter(p => p.delta > 0).length
  const down = pairs.filter(p => p.delta < 0).length
  return `대상이 기준보다 평균 ${formatSignedNm(mean(pairs.map(p => p.delta)), 2)} nm · 비교한 ${pairs.length}포인트 중 ${up}개가 커지고 ${down}개가 작아졌습니다`
})

// ---- the open point: the page's, else the one that moved the most
const shownPoint = computed(() => names.value.has(props.point) ? props.point : compared.value.pairs[0]?.point ?? points.value[0] ?? '')
const shownPair = computed(() => compared.value.pairs.find(p => p.point === shownPoint.value))

// ---- the change on the Site layout: the rows, holding the change instead of the value
const deltaRows = computed((): AfmDetailRow[] => {
  const rows = new Map([base.value, target.value].flatMap(row =>
    blockRowsOf(row).map(r => [r.measurement_point, r] as const)))
  const delta = new Map(compared.value.pairs.map(p => [p.point, p.delta]))
  return [...rows].map(([point, row]) => delta.has(point)
    ? { ...row, State: 'COMPLETED', Valid: true, [props.column]: delta.get(point) }
    : { ...row, [props.column]: null })
})
const hasSites = computed(() => siteGrid(deltaRows.value, props.column).cells.length > 0)

// ---- each side's image of the point, and its profile: asked for only while there
// is a pair to show them for
const broken = shallowReactive(new Set<string>())
watch([base, target, imageType, shownPoint], ([a, b, type, point]) => {
  if (!a || !b || !point) return
  for (const { entry } of [a, b]) {
    void loadImages(entry.key, type as AfmImageType, entry.payload.available_points)
    if (!props.noProfile.has(entry.key)) void loadProfile(entry.key, point)
  }
}, { immediate: true })

const baseColor = computed(() => sk.value.series)
const sides = computed(() => [{ role: '기준', row: base.value, color: baseColor.value }, { role: '대상', row: target.value, color: sk.value.ink }].flatMap(({ role, row, color }) => {
  if (!row) return []
  const list = imagesOf(row.entry.key, imageType.value as AfmImageType)
  // Only an image that names the point: the measurement's common ones are not of it.
  const image = Array.isArray(list) ? list.find(i => i.point && i.point === shownPoint.value) : undefined
  const label = IMAGE_TYPES.find(t => t.value === imageType.value)!.label
  const empty = !shownPoint.value
    ? '이 블록에 포인트가 없습니다.'
    : !list
        ? `${label} 이미지 목록을 불러오는 중입니다.`
        : list === 'failed' ? `${label} 이미지 목록을 불러오지 못했습니다.` : `이 포인트의 ${label} 이미지가 없습니다.`
  return [{ role, color, image, empty, key: row.entry.key, name: titleOf(row) }]
}))

// ---- the two cross-sections
const loads = computed(() => [base.value, target.value].flatMap((row) => {
  const got = row && (props.noProfile.has(row.entry.key) ? { skip: 'none' as const } : profileOf(row.entry.key, shownPoint.value))
  return row && got ? [{ key: row.entry.key, load: got }] : []
}))
const sectioned = computed(() => !loads.value.some(({ load: got }) => 'line' in got))
const lines = computed(() => overlayProfiles(loads.value, props.target, sectioned.value))
const cutNote = computed(() => {
  if (!shownPoint.value) return '이 블록에 포인트가 없습니다.'
  if (loads.value.length < 2) return '프로파일을 불러오는 중입니다.'
  if (!lines.value.drawn.length) return '이 포인트에는 겹칠 프로파일이 없습니다.'
  const what = sectioned.value ? `가운데 ${sectionLines(lines.value.drawn.map(d => d.line))} 평균 단면` : '1D 프로파일'
  const left = lines.value.skipped[0]
  if (!left) return `${what} · 단위 변환과 X 맞춤은 하지 않습니다`
  return `${what} · ${left.key === props.base ? '기준' : '대상'}은 ${left.reason === 'unit' ? '단위가 달라' : '프로파일이 없거나 종류가 달라'} 그리지 않았습니다`
})

const conditions = computed(() => {
  const healthOf = new Map(props.health.map(h => [h.key, h]))
  const of = (row: TrendRow | undefined) => {
    const h = row && healthOf.get(row.entry.key)
    const [tip = '기록 없음', seat = '기록 없음'] = h?.tip?.split(' · ') ?? []
    return [
      ['측정 시각', row ? shortTime(row.entry.time) : '–'],
      ['Lot · Slot', row ? `${row.entry.lot}·${row.entry.slot}` : '–'],
      ['Tip ID', tip],
      ['카세트/포트/슬롯', seat],
      ['Tip Width', h?.tipWidth?.toFixed(1) ?? '기록 없음'],
      ['Mileage 평균', h?.mileage == null ? '–' : Math.round(h.mileage).toLocaleString()],
      ['Approach 평균', fmt2(h?.approach)],
      ['미완료 행', h ? String(h.notCompleted) : '–'],
      ['MEAN (nm)', fmt2(row?.stats?.MEAN)],
      ['STDEV (nm)', fmt2(row?.stats?.STDEV)]
    ] as const
  }
  const right = of(target.value)
  return of(base.value).map(([label, value], i) => ({ label, base: value, target: right[i]![1] }))
})

// ---- charts
const barOption = computed<EChartsOption>(() => {
  const list = bars.value
  return {
    grid: { left: 52, right: 8, top: 10, bottom: 40 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const p = list[(params as { dataIndex: number }[])[0]?.dataIndex ?? -1]
        return p ? `<b>${escapeHtml(nameOf(p.point))}</b> ${escapeHtml(names.value.get(p.point)?.site ?? '')}<br/>기준 ${fmt2(p.base)} → 대상 ${fmt2(p.target)}<br/>Δ ${formatSignedNm(p.delta, 2)} nm` : ''
      }
    },
    xAxis: {
      type: 'category',
      data: list.map(p => p.point),
      axisTick: { show: false },
      axisLabel: {
        ...CHART_AXIS_LABEL,
        fontSize: 12,
        interval: 0,
        hideOverlap: true,
        lineHeight: 15,
        formatter: (point: string, i: number) => `${nameOf(point)}\n${point === shownPoint.value ? '{on|' : '{off|'}${formatSignedNm(list[i]!.delta, 1)}}`,
        rich: { on: { ...CHART_AXIS_LABEL, fontSize: 12, fontWeight: 700, color: sk.value.ink }, off: { ...CHART_AXIS_LABEL, fontSize: 12 } }
      }
    },
    yAxis: { type: 'value', scale: true, splitNumber: 4, axisLabel: CHART_AXIS_LABEL },
    series: [
      {
        type: 'custom',
        silent: true,
        z: 1,
        encode: { x: 0, y: [1, 2] },
        data: list.map((p, i) => [i, p.base, p.target]),
        renderItem: (_: unknown, api: { value: (d: number) => number, coord: (v: number[]) => number[] }) => {
          const [x, y1] = api.coord([api.value(0), api.value(1)]) as [number, number]
          const y2 = api.coord([api.value(0), api.value(2)])[1]!
          return { type: 'line', shape: { x1: x, y1, x2: x, y2 }, style: { stroke: api.value(2) > api.value(1) ? SK_SCALE[3] : SK_SCALE[1], lineWidth: 5 } }
        }
      } as unknown as SeriesOption,
      { type: 'scatter', silent: true, symbolSize: 10, itemStyle: { color: surface.value.surface, borderColor: baseColor.value, borderWidth: 2 }, data: list.map(p => p.base) },
      { type: 'scatter', silent: true, symbolSize: 10, itemStyle: { color: sk.value.ink }, data: list.map(p => p.target) }
    ]
  }
})
const barEl = ref<HTMLDivElement | null>(null)
useEchart(barEl, barOption, {
  exportName: `${props.exportName}-points`,
  onGridClick: ({ x }) => {
    const point = bars.value[Math.round(x)]?.point
    if (point) emit('selectPoint', point)
  }
})

const lineOption = computed<EChartsOption>(() => {
  const { unit, drawn } = lines.value
  const xName = axisTitle('X', unit?.x)
  const zName = axisTitle('Z', unit?.z)
  return {
    grid: { left: 60, right: 12, top: 8, bottom: 38 },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (params: unknown) => (params as { seriesName: string, value: [number, number] }[])
        .map(p => `${p.seriesName} · X ${p.value[0].toFixed(2)} · Z ${formatZ(p.value[1], unit?.z)}`).join('<br/>')
    },
    xAxis: { type: 'value', min: 'dataMin', max: 'dataMax', axisLabel: { ...CHART_AXIS_LABEL, hideOverlap: true, showMaxLabel: false }, name: xName, nameLocation: 'middle', nameGap: 22, nameTextStyle: CHART_LEGEND_LABEL },
    yAxis: { type: 'value', scale: true, splitNumber: 3, axisLabel: CHART_AXIS_LABEL, name: zName, nameLocation: 'middle', nameGap: 44, nameTextStyle: CHART_LEGEND_LABEL },
    series: drawn.map(({ key, line }) => {
      const color = key === props.base ? baseColor.value : sk.value.ink
      return {
        name: key === props.base ? '기준' : '대상',
        type: 'line' as const,
        showSymbol: line.data.length === 1,
        sampling: 'lttb' as const,
        lineStyle: { color, width: 1.8 },
        itemStyle: { color },
        data: levelled.value ? levelLine(line.data) : line.data
      }
    })
  }
})
const lineEl = ref<HTMLDivElement | null>(null)
useEchart(lineEl, lineOption, { exportName: `${props.exportName}-section` })
</script>
