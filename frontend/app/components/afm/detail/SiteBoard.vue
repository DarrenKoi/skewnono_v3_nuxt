<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div
      class="grid min-h-0 flex-1 gap-x-2 gap-y-1.5 overflow-auto p-3 pb-1"
      :style="gridStyle"
    >
      <template v-if="positioned">
        <span
          v-for="(y, i) in ys"
          :key="`y${y}`"
          class="self-center text-right sk-value-num"
          :style="{ gridColumn: 1, gridRow: i + 1 }"
        >{{ y }}</span>
        <span
          v-for="(x, i) in grid.xs"
          :key="`x${x}`"
          class="text-center sk-value-num"
          :style="{ gridColumn: i + 2, gridRow: ys.length + 1 }"
        >{{ x }}</span>
      </template>
      <button
        v-for="cell in cells"
        :key="cell.key"
        type="button"
        class="flex min-h-0 min-w-0 flex-col gap-0.5 text-left"
        :style="cell.style"
        :aria-pressed="cell.on"
        :title="cell.title"
        @click="emit('select', cell.next)"
      >
        <span
          class="relative min-h-0 w-full flex-1 overflow-hidden rounded-(--sk-r-sidebar) bg-(--sk-muted-surface)"
          :class="cell.on ? 'outline-2 outline-offset-1 outline-(--sk-ink)' : 'hover:outline-1 hover:outline-(--sk-ink-muted)'"
        >
          <img
            v-if="cell.image"
            :key="cell.image.url"
            :src="cell.image.url"
            :alt="cell.image.name"
            class="absolute inset-0 size-full object-contain"
            loading="lazy"
          >
          <span
            v-else
            class="absolute inset-0 flex items-center justify-center sk-meta"
          >{{ pending ? '불러오는 중' : `${typeLabel} 없음` }}</span>
        </span>
        <span class="flex h-[18px] w-full shrink-0 items-center gap-1.5 overflow-hidden whitespace-nowrap sk-value-num">
          <span :class="cell.on ? 'font-bold' : ''">{{ cell.no }}</span>
          <span
            v-if="cell.count > 1"
            class="sk-meta"
          >{{ cell.at }}/{{ cell.count }}</span>
          <b
            v-if="cell.reading?.issue"
            class="truncate font-semibold"
            :class="STATE_BADGE[cell.reading.issue] === 'error' ? 'text-(--sk-bad-ink)' : 'text-(--sk-warn-ink)'"
          >{{ cell.reading.issue }}</b>
          <b class="ml-auto font-semibold">{{ cell.reading?.value == null ? '' : fmt2(cell.reading.value) }}</b>
        </span>
      </button>
    </div>
    <p class="shrink-0 px-4 pb-2.5 pt-1 sk-meta">
      <template v-if="positioned">
        가로 Site X · 세로 Site Y 인덱스의 배열입니다. 웨이퍼 형상이 아니며 Site Y 가 큰 쪽이 위입니다.
        <template v-if="shared">
          한 Site 에 포인트가 여럿이면 누를 때마다 다음 포인트로 넘어갑니다.
        </template>
        <template v-if="loose.length">
          Site 좌표가 없는 포인트 {{ loose.length }}개는 맨 아래에 번호순으로 놓았습니다.
        </template>
      </template>
      <template v-else>
        Site 좌표가 기록되지 않아 번호순으로 놓았습니다.
      </template>
    </p>
  </div>
</template>

<script setup lang="ts">
import type { AfmDetailRow } from '~/composables/useAfmDetailApi'
import type { AfmPointImage, PointName, PointReading } from '~/utils/afmDetail'

// Every point's image at its Site X / Site Y, so a shape that repeats across
// positions shows. The image is what is looked at: its number, state and value
// sit under it, never over it.
const props = defineProps<{
  // All rows, not one block's: a position is known from any block that has it.
  data: AfmDetailRow[]
  points: string[]
  names: Map<string, PointName>
  readings: PointReading[]
  images: AfmPointImage[]
  pending: boolean
  typeLabel: string
  selected: string
}>()
const emit = defineEmits<{ select: [point: string] }>()

const grid = computed(() => siteGrid(props.data, ''))
const positioned = computed(() => grid.value.cells.length > 0)
const ys = computed(() => [...grid.value.ys].reverse())
const shared = computed(() => grid.value.cells.some(cell => cell.points.length > 1))
const loose = computed(() => {
  const placed = new Set(grid.value.cells.flatMap(cell => cell.points))
  return props.points.filter(point => !placed.has(point))
})

const gridStyle = computed(() => positioned.value
  ? {
      gridTemplateColumns: `24px repeat(${grid.value.xs.length}, minmax(84px, 1fr))`,
      gridTemplateRows: `repeat(${ys.value.length}, minmax(84px, 1fr)) 18px`,
      gridAutoRows: '110px'
    }
  : { gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gridAutoRows: '130px' })

const cells = computed(() => {
  const readingOf = new Map(props.readings.map(reading => [reading.point, reading]))
  const cell = (points: string[], style: Record<string, number>) => {
    const at = points.indexOf(props.selected)
    const point = points[Math.max(at, 0)]!
    const reading = readingOf.get(point)
    return {
      key: points.join(),
      style,
      on: at >= 0,
      no: props.names.get(point)?.no ?? point,
      at: Math.max(at, 0) + 1,
      count: points.length,
      // What a click opens: this Site's next point once one of them is open.
      next: points[(at + 1) % points.length]!,
      title: point,
      reading,
      image: props.images.find(image => image.point === point)
    }
  }
  const { xs } = grid.value
  return [
    ...grid.value.cells.map(({ x, y, points }) =>
      cell(points, { gridColumn: x - xs[0]! + 2, gridRow: ys.value.indexOf(y) + 1 })),
    ...loose.value.map((point, i) => cell([point], positioned.value
      ? { gridColumn: i % xs.length + 2, gridRow: ys.value.length + 2 + Math.floor(i / xs.length) }
      : {}))
  ]
})
</script>
