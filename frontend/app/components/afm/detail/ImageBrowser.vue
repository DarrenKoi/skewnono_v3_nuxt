<template>
  <UModal
    v-model:open="browserOpen"
    title="분석 이미지"
    description="포인트별로 묶은 분석 이미지 목록입니다."
    :content="{ onOpenAutoFocus: focusPopup }"
    :ui="{ content: 'h-[90vh] max-h-[1000px] w-[94vw] sm:max-w-[1720px]' }"
  >
    <template #content>
      <div class="flex h-full min-h-0 flex-col">
        <div class="flex flex-wrap items-center gap-3 border-b border-(--sk-border) px-4 py-3">
          <UIcon
            name="i-lucide-images"
            class="size-4 text-(--sk-ink-muted)"
          />
          <h3 class="sk-panel-title">
            분석 이미지
          </h3>
          <span class="whitespace-nowrap sk-value-num">{{ shown.length }} / {{ images.length }}장</span>
          <SkNavPillGroup
            :model-value="type"
            :items="tabItems"
            label="분석 이미지 종류"
            @update:model-value="switchType"
          />
          <UInput
            v-model="imageQuery"
            type="search"
            size="xs"
            icon="i-lucide-search"
            placeholder="포인트 · 파일명 검색"
            aria-label="포인트 · 파일명 검색"
            class="ml-auto w-60"
          />
          <SkNavPillGroup
            v-model="size"
            :items="sizeItems"
            label="이미지 크기"
          />
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            aria-label="닫기"
            @click="browserOpen = false"
          />
        </div>

        <!-- Side by side from lg; stacked below it, where 380px would not fit. -->
        <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-1">
          <!-- A picked image takes the whole pane at its own pixel size; the
               pane scrolls when the image is larger. -->
          <div
            v-if="picked"
            class="relative flex min-h-0 flex-col bg-(--sk-muted-surface)"
          >
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-(--sk-border) px-4 py-2.5">
              <UButton
                color="neutral"
                variant="outline"
                icon="i-lucide-layout-grid"
                label="목록으로 돌아가기"
                @click="pick('')"
              />
              <p class="sk-meta">
                <b class="font-semibold text-(--sk-ink)">← →</b> 이전 · 다음 이미지
                <span class="mx-1.5">·</span>
                <template
                  v-for="(item, index) in AFM_IMAGE_TYPES"
                  :key="item.value"
                >
                  <b class="font-semibold text-(--sk-ink)">{{ index + 1 }}</b> {{ item.label }}
                  <span
                    v-if="index < AFM_IMAGE_TYPES.length - 1"
                    class="mx-1"
                  >·</span>
                </template>
              </p>
              <span class="ml-auto whitespace-nowrap sk-value-num">{{ pickedIndex + 1 }} / {{ shown.length }}</span>
              <span class="whitespace-nowrap sk-meta">원본 크기 {{ pickedSize || '–' }} · {{ fit ? '화면 맞춤' : `${ZOOM[density] * 100}%` }}</span>
            </div>
            <div class="flex min-h-0 flex-1 overflow-auto px-20 py-4">
              <img
                :key="picked.url"
                :src="picked.url"
                :alt="picked.name"
                data-viewer-image
                :class="fit ? 'h-full min-h-0 w-full min-w-0 object-contain' : 'm-auto max-w-none shrink-0'"
                :style="fit ? undefined : { zoom: ZOOM[density] }"
                @load="onPickedLoad"
              >
            </div>
            <!-- Over the pane, not inside the scroller, so they stay put
                 while a large image scrolls. -->
            <UButton
              v-for="arrow in ARROWS"
              :key="arrow.by"
              size="xl"
              color="neutral"
              variant="outline"
              :icon="arrow.icon"
              :aria-label="arrow.label"
              class="absolute top-1/2 -translate-y-1/2 rounded-full"
              :class="arrow.side"
              @click="stepPicked(arrow.by)"
            />
          </div>
          <div
            v-else
            class="overflow-y-auto bg-(--sk-muted-surface) p-4"
          >
            <p
              v-if="!shown.length"
              class="py-16 text-center sk-body"
            >
              일치하는 이미지가 없습니다.
            </p>
            <template
              v-for="group in groups"
              :key="group.point"
            >
              <p
                v-if="groups.length > 1"
                class="mb-2 flex items-baseline gap-2"
              >
                <span class="sk-value-num font-semibold">{{ group.point || '기타' }}</span>
                <span class="sk-meta">{{ group.images.length }}장</span>
                <span
                  v-if="isSelected(group.point)"
                  class="sk-label"
                >선택 포인트</span>
              </p>
              <div
                class="mb-4 grid gap-2.5"
                :style="{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${TILE_PX[density]}px, 100%), 1fr))` }"
              >
                <button
                  v-for="image in group.images"
                  :key="image.name"
                  type="button"
                  class="overflow-hidden rounded-(--sk-r-chip) border bg-(--sk-surface) text-left transition-colors duration-200"
                  :class="image.name === pickedName
                    ? 'border-(--sk-ink) outline-2 outline-(--sk-ink)'
                    : isSelected(image.point)
                      ? 'border-(--sk-ink-muted)'
                      : 'border-(--sk-border) hover:border-(--sk-ink-muted)'"
                  :aria-pressed="image.name === pickedName"
                  :title="image.name"
                  @click="pick(image.name)"
                >
                  <img
                    :src="image.url"
                    :alt="image.name"
                    class="aspect-video w-full object-cover"
                    loading="lazy"
                  >
                  <p class="truncate px-2 py-1 sk-value-num">
                    {{ groups.length > 1 ? image.kind : image.point || image.kind }}
                  </p>
                </button>
              </div>
            </template>
          </div>

          <div class="flex min-h-0 flex-col overflow-y-auto border-(--sk-border) max-lg:max-h-[45vh] max-lg:border-t lg:border-l">
            <div
              v-if="picked"
              class="space-y-3 p-4"
            >
              <div>
                <p class="sk-label">
                  포인트
                </p>
                <p class="font-mono text-sm font-bold text-(--sk-ink)">
                  {{ picked.point || '–' }}
                </p>
              </div>
              <div>
                <p class="sk-label">
                  파일명
                </p>
                <p class="break-all sk-value-num">
                  {{ picked.name }}
                </p>
              </div>
              <div class="flex gap-2">
                <UButton
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-chevron-left"
                  aria-label="이전 이미지"
                  @click="stepPicked(-1)"
                />
                <UButton
                  color="neutral"
                  variant="outline"
                  icon="i-lucide-chevron-right"
                  aria-label="다음 이미지"
                  @click="stepPicked(1)"
                />
                <UButton
                  block
                  color="primary"
                  icon="i-lucide-target"
                  label="이 포인트로 보기"
                  class="flex-1"
                  :disabled="!picked.point"
                  @click="usePickedPoint"
                />
              </div>
              <UButton
                block
                :to="picked.url"
                external
                :download="`${filename}-${type}-${picked.name}`"
                color="neutral"
                variant="outline"
                icon="i-lucide-download"
                label="이미지 다운로드"
              />
              <UButton
                block
                :to="imagesZipUrl(tool, filename, type)"
                external
                color="neutral"
                variant="outline"
                icon="i-lucide-file-archive"
                :label="`전체 다운로드 · ${images.length}장`"
              />
              <UButton
                v-if="picked.original_url"
                block
                :to="picked.original_url"
                external
                color="neutral"
                variant="outline"
                icon="i-lucide-file-down"
                label="원본 다운로드"
              />
            </div>
            <div
              v-else
              class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-(--sk-ink-muted)"
            >
              <UIcon
                name="i-lucide-mouse-pointer-click"
                class="size-5"
              />
              <p class="text-[13px] leading-relaxed">
                이미지를 누르면 원본 크기로 봅니다.<br>선택 포인트의 이미지는 테두리가 진하게 표시됩니다.
              </p>
            </div>
          </div>
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { AfmImageType } from '~/composables/useAfmDetailApi'
import type { AfmImageLists } from '~/composables/useAfmImages'
import { AFM_IMAGE_TYPES } from '~/composables/useAfmImages'

// The popup: every image of the open type in a grid, grouped by point, and any
// one of them at its own pixel size. The type is the page's, so closing the
// popup leaves the page on what was last looked at; the point moves only by
// 이 포인트로 보기.
const props = defineProps<{
  tool: string
  filename: string
  lists: AfmImageLists
  type: AfmImageType
  selectedPoint: string
}>()
const emit = defineEmits<{ 'update:type': [type: AfmImageType], 'select': [point: string] }>()

const { imagesZipUrl } = useAfmDetailApi()

const images = computed(() => props.lists[props.type].images)
const tabItems = computed(() =>
  AFM_IMAGE_TYPES.map(t => ({ ...t, count: props.lists[t.value].images.length || undefined }))
)

// '' is "no point", on an image and before the payload lands alike, so it never
// counts as the selected one.
const isSelected = (point: string) => !!point && point === props.selectedPoint

const browserOpen = ref(false)
const imageQuery = ref('')
const pickedName = ref('')
const carriedPoint = ref<string>()
const pick = (name: string) => {
  carriedPoint.value = undefined
  pickedName.value = name
}

const DENSITIES = [
  { value: 's', label: '작게' },
  { value: 'm', label: '보통' },
  { value: 'l', label: '크게' }
] as const
const TILE_PX = { s: 130, m: 190, l: 280 }
// The same control sizes an open image: 보통 is its own pixel size.
const ZOOM = { s: 0.5, m: 1, l: 2 }
const density = ref<'s' | 'm' | 'l'>('m')
// 맞춤 fills the pane with the open image, up or down; it means nothing for a
// thumbnail grid, so it is offered only while an image is open and the grid
// keeps the tile size it had.
const fit = ref(false)
const sizeItems = computed(() => picked.value ? [{ value: 'fit', label: '맞춤' } as const, ...DENSITIES] : DENSITIES)
const size = computed({
  get: () => picked.value && fit.value ? 'fit' : density.value,
  set: (value) => {
    fit.value = value === 'fit'
    if (value !== 'fit') density.value = value
  }
})

// The dialog itself takes the focus, not its first control: that is the type
// tabs, which would keep ← → from stepping through the images.
const focusPopup = (event: Event) => {
  event.preventDefault()
  ;(event.target as HTMLElement).focus()
}

const openBrowser = (name = '') => {
  imageQuery.value = ''
  pick(name)
  browserOpen.value = true
}

const shown = computed(() => {
  const q = imageQuery.value.trim().toLowerCase()
  return q ? images.value.filter(image => image.name.toLowerCase().includes(q)) : images.value
})

// Grouped by point only where a point has several images. With one image per
// point a heading over every tile would turn the grid into a single column, so
// the tiles run together and each is labelled with its point instead.
const groups = computed(() => {
  const byPoint = new Map<string, typeof shown.value>()
  for (const image of shown.value) {
    const list = byPoint.get(image.point)
    if (list) list.push(image)
    else byPoint.set(image.point, [image])
  }
  return byPoint.size < shown.value.length
    ? [...byPoint].map(([point, list]) => ({ point, images: list }))
    : [{ point: '', images: shown.value }]
})

// A pick that the search or a tab change filtered away is no longer picked. A
// carried point resolves here rather than at the click, so a list that arrives
// later still opens on it.
const picked = computed(() => shown.value.find(image => image.name === pickedName.value)
  ?? (carriedPoint.value === undefined ? undefined : shownImage(shown.value, carriedPoint.value, '')))

const pickedSize = ref('')
watch(() => picked.value?.url, () => {
  pickedSize.value = ''
})
const onPickedLoad = (event: Event) => {
  const { naturalWidth, naturalHeight } = event.target as HTMLImageElement
  pickedSize.value = `${naturalWidth} × ${naturalHeight}px`
}

const ARROWS = [
  { by: -1, icon: 'i-lucide-chevron-left', label: '이전 이미지', side: 'left-4' },
  { by: 1, icon: 'i-lucide-chevron-right', label: '다음 이미지', side: 'right-4' }
]

const pickedIndex = computed(() => shown.value.findIndex(image => image.name === picked.value?.name))

// Wraps around; with nothing picked, → opens the first image and ← the last.
const stepPicked = (by: number) => {
  const list = shown.value
  const from = pickedIndex.value < 0 && by < 0 ? 0 : pickedIndex.value
  pick(list[(from + by + list.length) % list.length]?.name ?? '')
}

// Switching type while an image is open stays on its point. Where the new type has
// no image of it the grid shows, not a neighbour's image; the point is carried on
// until an image is chosen by hand (`pick`), so cycling back lands on it again.
const switchType = (type: AfmImageType) => {
  carriedPoint.value ??= picked.value?.point
  pickedName.value = ''
  emit('update:type', type)
}

// While the popup is open: ← → step through the images, 1–4 pick the type in
// tab order. Not while typing in the search box, where both are text input. A
// focused tab group keeps its own ← →.
const onPopupKey = (event: KeyboardEvent) => {
  if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return
  const type = AFM_IMAGE_TYPES[Number(event.key) - 1]
  if (type) {
    event.preventDefault()
    switchType(type.value)
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    if ((event.target as Element).closest?.('[role=tablist]')) return
    event.preventDefault()
    stepPicked(event.key === 'ArrowLeft' ? -1 : 1)
  }
}
watch(browserOpen, (open) => {
  if (open) window.addEventListener('keydown', onPopupKey, true)
  else window.removeEventListener('keydown', onPopupKey, true)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onPopupKey, true))

const usePickedPoint = () => {
  if (!picked.value?.point) return
  emit('select', picked.value.point)
  browserOpen.value = false
}

defineExpose({ open: openBrowser })
</script>
