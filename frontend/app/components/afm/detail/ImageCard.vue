<template>
  <section
    class="dashboard-surface flex min-h-0 min-w-0 flex-col overflow-hidden rounded-(--sk-r-card)"
    aria-label="측정 이미지와 포인트 값"
  >
    <div class="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-(--sk-border) px-4">
      <SkNavPillGroup
        :model-value="type"
        :items="tabItems"
        label="이미지 종류 (1 – 4)"
        class="gap-x-4!"
        @update:model-value="emit('update:type', $event)"
      />
      <div class="ml-auto flex flex-wrap items-center gap-2 py-1.5">
        <SkSegmentedToggle
          class="shrink-0 whitespace-nowrap"
          :model-value="view"
          :items="VIEWS"
          label="보기"
          @update:model-value="emit('update:view', $event as AfmDetailView)"
        />
        <template v-if="list.images.length">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-maximize-2"
            :label="`팝업에서 보기 · ${list.images.length}장`"
            @click="emit('open', '')"
          />
          <UButton
            v-if="originalCount"
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-file-archive"
            :to="originalsZipUrl(tool, filename, type)"
            external
            :label="`원본 전체 · ${originalCount}장`"
          />
        </template>
      </div>
    </div>

    <slot
      v-if="view === 'table'"
      name="table"
    />
    <slot
      v-else-if="view === 'board' && !list.failed"
      name="board"
    />
    <template v-else>
      <slot
        v-if="view === 'one'"
        name="header"
      />
      <div class="flex min-h-0 flex-1 flex-col gap-3 p-4">
        <AppLoadingState
          v-if="list.pending"
          variant="inline"
          class="min-h-0 flex-1"
          title="이미지 목록을 불러오는 중입니다."
        />
        <div
          v-else-if="list.failed"
          class="flex min-h-0 flex-1 flex-col items-center justify-center gap-3"
        >
          <p class="text-sm text-rose-600 dark:text-rose-400">
            {{ typeLabel }} 이미지 목록을 불러오지 못했습니다.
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
        <AfmDetailImageStage
          v-else
          class="flex-1"
          :image="image"
          :empty="emptyText"
          :hint="emptyHint"
          @open="emit('open', image?.name ?? '')"
        />
        <!-- `relative` makes the strip the thumbnails' offset parent, which is
             what the scroll-to-selected below measures against. -->
        <div
          v-if="view === 'one' && list.images.length > 1"
          ref="stripEl"
          class="relative flex shrink-0 gap-2 overflow-x-auto p-[3px] pb-1.5"
        >
          <button
            v-for="item in list.images"
            :key="item.name"
            type="button"
            class="w-[104px] shrink-0"
            :aria-pressed="item.name === image?.name"
            :title="item.name"
            @click="emit('pick', item)"
          >
            <span
              class="block h-16 overflow-hidden rounded-(--sk-r-sidebar) bg-(--sk-muted-surface)"
              :class="item.name === image?.name ? 'outline-2 outline-offset-1 outline-(--sk-ink)' : 'hover:outline-1 hover:outline-(--sk-ink-muted)'"
            >
              <img
                :src="item.url"
                :alt="item.name"
                class="size-full object-contain"
                loading="lazy"
              >
            </span>
            <span
              class="mt-1 flex h-[18px] items-center justify-center gap-1 overflow-hidden whitespace-nowrap sk-value-num"
              :class="item.name === image?.name ? 'font-bold' : ''"
            >
              {{ item.point ? names.get(item.point)?.no : '측정 공통' }}
              <span
                v-if="severalPerPoint && item.point"
                class="truncate sk-meta"
              >{{ item.kind }}</span>
              <span
                v-if="issues.get(item.point)"
                :class="STATE_BADGE[issues.get(item.point)!] === 'error' ? 'text-(--sk-bad-ink)' : 'text-(--sk-warn-ink)'"
                :title="issues.get(item.point)"
              >▲<span class="sr-only">{{ issues.get(item.point) }}</span></span>
            </span>
          </button>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import type { AfmImageType } from '~/composables/useAfmDetailApi'
import type { AfmDetailView, AfmImageLists } from '~/composables/useAfmImages'
import { AFM_IMAGE_TYPES, afmImageLabel } from '~/composables/useAfmImages'
import type { AfmPointImage, PointName, PointReading } from '~/utils/afmDetail'

// The middle of 측정 상세: the image people came to look at, as large as the
// screen allows, over a strip of every image of the type. 보기 swaps it for the
// Site board or the points table, which keep the same open point.
const props = defineProps<{
  tool: string
  filename: string
  lists: AfmImageLists
  type: AfmImageType
  view: AfmDetailView
  image?: AfmPointImage
  selected: string
  names: Map<string, PointName>
  readings: PointReading[]
}>()
const emit = defineEmits<{
  'update:type': [type: AfmImageType]
  'update:view': [view: AfmDetailView]
  'pick': [image: AfmPointImage]
  'open': [name: string]
  'retry': []
}>()

const { originalsZipUrl } = useAfmDetailApi()

const VIEWS: { value: AfmDetailView, label: string }[] = [
  { value: 'one', label: '한 장' },
  { value: 'board', label: 'Site 배열' },
  { value: 'table', label: '포인트 표' }
]

const list = computed(() => props.lists[props.type])
const typeLabel = computed(() => afmImageLabel(props.type))
const tabItems = computed(() => AFM_IMAGE_TYPES.map(t => ({
  ...t,
  count: props.lists[t.value].loaded ? props.lists[t.value].images.length : undefined
})))
// How many originals the type's zip will hold (.tiff, .bmp or .png by type).
const originalCount = computed(() => list.value.images.filter(image => image.original_url).length)
const severalPerPoint = computed(() => {
  const points = list.value.images.map(image => image.point).filter(Boolean)
  return new Set(points).size < points.length
})
const issues = computed(() => new Map(props.readings.map(({ point, issue }) => [point, issue ?? ''])))

// An empty place names what is missing and what the point does have, so it is
// not read as "this point has no image".
const emptyText = computed(() => list.value.images.length
  ? `${props.names.get(props.selected)?.no ?? '선택한 포인트'} 의 ${typeLabel.value} 이미지가 없습니다.`
  : `이 측정에는 ${typeLabel.value} 이미지가 없습니다.`)
const emptyHint = computed(() => {
  const others = AFM_IMAGE_TYPES.filter(t => t.value !== props.type
    && props.lists[t.value].images.some(image => !image.point || image.point === props.selected))
  return others.length ? `${others.map(t => t.label).join(' · ')} 이미지는 있습니다.` : ''
})

// Keep the open image's thumbnail centred without scrollIntoView, which would
// also scroll the page.
const stripEl = ref<HTMLDivElement | null>(null)
watch([() => props.image?.name, stripEl], async () => {
  await nextTick()
  const strip = stripEl.value
  const thumb = strip?.querySelector<HTMLElement>('[aria-pressed=true]')
  if (strip && thumb) strip.scrollTo({ left: thumb.offsetLeft - (strip.clientWidth - thumb.clientWidth) / 2 })
})
</script>
