<template>
  <EbeamSkewvoirPanelFrame
    class="h-full min-h-0"
    body-class="flex min-h-0 flex-col overflow-hidden"
    title="SEM Gallery"
    :meta="frameMeta"
    icon="i-lucide-images"
    :toggles="LAYOUT_TOGGLES"
    :model-value="LAYOUT_LABEL[layout]"
    @update:model-value="layout = $event === LAYOUT_LABEL.list ? 'list' : 'lattice'"
  >
    <template #actions>
      <!-- Thumbnail size — native range; the original-size view is the viewer.
           The grid follows the drag live; the persisted value is written on
           `change` only, so a drag is not one localStorage write per pixel. -->
      <label
        class="flex items-center gap-1.5 sk-meta"
        title="썸네일 크기"
      >
        <UIcon
          name="i-lucide-image"
          class="h-3.5 w-3.5"
        />
        <input
          v-model.number="cellDraft"
          type="range"
          :min="GALLERY_CELL_MIN"
          :max="GALLERY_CELL_MAX"
          step="8"
          class="w-24 accent-(--sk-ink)"
          aria-label="썸네일 크기"
          @change="cell = cellDraft"
        >
      </label>
    </template>

    <!-- Loading -->
    <AppLoadingState
      v-if="analysis.focusPending.value"
      variant="inline"
      class="h-96"
      title="불러오는 중입니다."
    />

    <!-- ── SINGLE scope: priority visual-evidence review queue. An image-only
         run uses it in either scope: its images have no CD to be captioned by. ── -->
    <div
      v-else-if="usesQueue"
      class="flex min-h-0 flex-1 flex-col gap-3"
    >
      <p
        v-if="imageOnlyRun"
        class="rounded-(--sk-r-sidebar) border border-(--sk-border-soft) bg-(--sk-chip-bg)/40 px-3 py-2 sk-meta"
      >
        이미지 전용 실행입니다. CD 통계와 차트에서 제외하고, 이미지를 좌표와 파일명으로 표시합니다.
        <span v-if="holdForWarm">{{ warmProgressLabel(imageWarm.done, imageWarm.total) }}</span>
      </p>
      <EbeamSkewvoirGalleryReviewFilters
        :model-value="filter"
        :counts="filterCounts"
        :search-only="imageOnlyRun"
        @update:model-value="onFilterUpdate"
      />

      <p
        v-if="queue.readiness.reason"
        class="rounded-(--sk-r-nav) border border-(--sk-border-soft) bg-(--sk-chip-bg)/40 px-3 py-2 sk-meta"
      >
        {{ queue.readiness.reason }}
      </p>

      <EbeamSkewvoirGalleryImageGrid
        v-if="filteredEntries.length"
        :items="filteredEntries"
        :lattice="queueLattice"
        :layout="layout"
        :cell="cellDraft"
      >
        <template #cell="{ items: cellEntries }">
          <EbeamSkewvoirGalleryEvidenceCard
            v-for="entry in cellEntries"
            :key="`${entry.chip}#${entry.sequence}`"
            :entry="entry"
            :src="holdForWarm ? null : entryImageUrl(entry, { preview: true })"
            :original-src="entryImageUrl(entry)"
            :focused="entry.chip === analysis.focusedSite.value"
            :image-only-run="imageOnlyRun"
            @open="openViewer(entry)"
            @focus="focusSite(entry)"
          />
        </template>
      </EbeamSkewvoirGalleryImageGrid>
      <div
        v-else
        class="flex h-72 items-center justify-center sk-body"
      >
        {{ queue.entries.length ? '필터에 해당하는 항목이 없습니다.' : imageOnlyRun ? '이 실행에 기록된 이미지가 없습니다.' : `${shownParamLabel} 근거 항목이 없습니다.` }}
      </div>
    </div>

    <!-- ── SET scope: existing focus-only filename grid (Task 12 replaces) ──── -->
    <EbeamSkewvoirGalleryImageGrid
      v-else-if="images.length"
      :items="images"
      :lattice="imagesLattice"
      :layout="layout"
      :cell="cellDraft"
    >
      <template #cell="{ items: cellImages }">
        <figure
          v-for="img in cellImages"
          :key="img.name"
          class="overflow-hidden rounded-(--sk-r-chip) border border-(--sk-border)"
        >
          <!-- TIFFs render through the server-side WebP preview; clicking the
             tile downloads the untouched original (the TIFF corner tag is the
             cue that a click means download). -->
          <a
            v-if="isTiffName(img.name)"
            :href="focusCtx.eqp_ip ? imageUrl(focusCtx.eqp_ip, focusCtx.class_name, focusCtx.msr, img.name) : undefined"
            :download="img.name"
            class="relative block"
            :title="`${img.name} — TIFF 원본 다운로드`"
          >
            <img
              :src="focusCtx.eqp_ip ? imageUrl(focusCtx.eqp_ip, focusCtx.class_name, focusCtx.msr, img.name, { preview: true }) : undefined"
              :alt="img.name"
              class="aspect-square w-full object-cover"
              loading="lazy"
            >
            <span class="absolute top-1 right-1 rounded-(--sk-r-sidebar) bg-(--sk-surface)/85 px-1 py-0.5 font-mono text-xs text-(--sk-ink-muted) shadow-sm backdrop-blur-sm">TIFF</span>
          </a>
          <img
            v-else
            :src="focusCtx.eqp_ip ? imageUrl(focusCtx.eqp_ip, focusCtx.class_name, focusCtx.msr, img.name, { preview: true }) : undefined"
            :alt="img.name"
            class="aspect-square w-full object-cover"
            loading="lazy"
          >
          <figcaption class="truncate px-1.5 py-1 sk-meta">
            {{ img.chip }} · {{ img.cd.toFixed(2) }}
          </figcaption>
        </figure>
      </template>
    </EbeamSkewvoirGalleryImageGrid>
    <div
      v-else
      class="flex h-96 items-center justify-center sk-body"
    >
      {{ inSiteFolders
        ? '이 실행의 이미지는 측정점마다 폴더에 있습니다. 측정 1개만 볼 때 측정점을 열면 TIFF 목록이 나옵니다.'
        : `${analysis.activeParamLabel.value} 이미지가 없습니다.` }}
    </div>

    <!-- Enlarged viewer (single scope). -->
    <EbeamSkewvoirGalleryImageViewer
      :open="viewerOpen"
      :entries="filteredEntries"
      :index="viewerIndex"
      :geo="analysis.waferGeo.value"
      :eqp_ip="focusCtx.eqp_ip"
      :class_name="focusCtx.class_name"
      :msr="focusCtx.msr"
      :run_path="focusCtx.run_path"
      :variant-key="variantKey"
      :image-only-run="imageOnlyRun"
      @update:index="viewerIndex = $event"
      @close="viewerOpen = false"
      @move-to-site="onMoveToSite"
    />
  </EbeamSkewvoirPanelFrame>
</template>

<script setup lang="ts">
import type { SkewvoirAnalysis } from '~/composables/useSkewvoirAnalysis'
import type { ReviewFilter } from '~/components/ebeam/skewvoir/gallery/ReviewFilters.vue'
import { isTiffName } from '~/utils/imageKind'
import { warmProgressLabel } from '~/utils/imageWarm'
import { paramImageRows, rowImageNames } from '~/utils/msrRows'
import { buildReviewQueue, resolveEvidenceOnly, reviewImage, type ReviewEntry } from '~/utils/skewvoirAnalysis/gallery'
import type { ImagePreviewOptions } from '~/utils/imageKind'
import { GALLERY_CELL_MIN, GALLERY_CELL_MAX, type GalleryLayout } from '~/composables/useSkewvoirGalleryLayout'
import { isNamedParam, paramLabel } from '~/utils/skewvoirAnalysis/paramOrder'
import { buildChipLattice } from '~/utils/skewvoirAnalysis/chipLattice'

const props = defineProps<{ analysis: SkewvoirAnalysis }>()

const { imageUrl } = useMsrImageApi()

// Every image in this single-scope gallery belongs to the FOCUS MSR, so its
// image-API context is the focus row's eqp_ip/class_name + the focus msr id.
// Empty strings (never undefined) when the focus row hasn't resolved yet —
// callers gate on `focusCtx.eqp_ip` before building a URL/job.
const focusCtx = useFocusImageCtx(props.analysis)

// 격자/목록 + thumbnail size, shared by both scopes and remembered across views.
// PanelFrame's segmented toggle speaks labels, so map both ways.
const layout = useSkewvoirGalleryLayout()
const LAYOUT_LABEL: Record<GalleryLayout, string> = { lattice: '격자', list: '목록' }
const LAYOUT_TOGGLES = [LAYOUT_LABEL.lattice, LAYOUT_LABEL.list]
const cell = useSkewvoirGalleryCell()
const cellDraft = ref(cell.value)

// Scope for the viewer's remembered sub-image pick. Resolved here because the
// viewer takes review entries, which carry a parameter but not the recipe.
const variantKey = useSkewvoirVariantKey(props.analysis)

// A card's image URL, or null when there is nothing to point at (no file on
// the row, or the focus row has not resolved a tool yet). One function so the
// display URL and the original-download URL cannot drift apart in the
// template — they differ by the preview flag and nothing else.
const entryImageUrl = (entry: ReviewEntry, opts?: ImagePreviewOptions): string | null => {
  const name = reviewImage(entry)
  if (!name || !focusCtx.value.eqp_ip) return null
  return imageUrl(focusCtx.value.eqp_ip, focusCtx.value.class_name, focusCtx.value.msr, name, opts)
}

const imageOnlyRun = computed(() => props.analysis.imageOnlyRun.value)
const usesQueue = computed(() => props.analysis.scope.value === 'single' || imageOnlyRun.value)

// A Provision run can hold no CD at all (no Dimension column, or -999 throughout). It
// then has no parameter to choose, but its images are still there to be looked at.
const shownParam = computed(() => {
  if (props.analysis.availableParams.value.some(isNamedParam)) return props.analysis.activeParam.value
  return props.analysis.siteRows.value.find(r => isNamedParam(r.parameter))?.parameter ?? props.analysis.activeParam.value
})
const shownLabel = computed(() => props.analysis.paramLabels.value[shownParam.value])
const notCd = computed(() => shownLabel.value?.is_cd === false)
const shownParamLabel = computed(() => shownParam.value === props.analysis.activeParam.value
  ? props.analysis.activeParamLabel.value
  : paramLabel(shownParam.value, shownLabel.value))

// ── SINGLE scope: the review queue ───────────────────────────────────────────
const queue = computed(() =>
  buildReviewQueue(
    props.analysis.siteRows.value,
    shownParam.value,
    props.analysis.waferGeo.value,
    { unit: props.analysis.activeUnit.value, imageOnlyRun: imageOnlyRun.value, notCd: notCd.value }
  )
)

// The dashboard warms an ordinary run's images before anyone reaches this grid. An
// image-only run never shows the dashboard, so its images are warmed from here, and
// the cards wait for them: a cold request is what the cloud ingress 502s. Positions
// and file names are on screen meanwhile.
const imageWarm = useMsrImageWarmer(focusCtx, computed(() => ({
  id: 'image-only',
  names: imageOnlyRun.value ? queue.value.entries.flatMap(e => e.images) : []
})))
const holdForWarm = computed(() => imageOnlyRun.value && imageWarm.value.status === 'warming')

// The reviewer's EXPLICIT 이상·실패 우선 choice, seeded from the URL `filter`
// key; null = untouched, which hands the decision to resolveEvidenceOnly's
// pre-armed default. Both values round-trip, so an absent key means "default"
// rather than "off" — that distinction is what lets the default arm the toggle
// while a link shared with it deliberately off still reopens off.
const evidenceOnlyChoice = ref<boolean | null>(
  props.analysis.filterParam.value === 'priority'
    ? true
    : props.analysis.filterParam.value === 'all' ? false : null
)

// PRE-ARMED unless the reviewer says otherwise — see resolveEvidenceOnly. This
// reads the live queue rather than a setup-time snapshot because siteRows arrive
// async: a seed taken during setup would always see 0 evidence and never arm.
const evidenceOnly = computed(() =>
  // An image-only run has no such evidence, so a link that asks for it hides nothing.
  !imageOnlyRun.value && resolveEvidenceOnly(evidenceOnlyChoice.value, queue.value.counts.evidenceBacked)
)
const imageOnly = ref(false)
const searchQuery = ref('')

const filter = computed<ReviewFilter>(() => ({
  evidenceOnly: evidenceOnly.value,
  imageOnly: imageOnly.value,
  query: searchQuery.value
}))

// ReviewFilters emits the whole filter object; split it back into the pieces
// that own their state. Touching 이상·실패 우선 records an explicit choice, so
// the pre-armed default stops applying from then on.
const onFilterUpdate = (next: ReviewFilter) => {
  if (next.evidenceOnly !== evidenceOnly.value) evidenceOnlyChoice.value = next.evidenceOnly
  imageOnly.value = next.imageOnly
  searchQuery.value = next.query
}

// Write the reviewer's choice back to the URL so a filtered queue is shareable.
// Only this toggle round-trips through `filter`; image-only/text search stay
// local-only, unchanged.
watch(evidenceOnlyChoice, (choice) => {
  props.analysis.setFilter(choice == null ? null : choice ? 'priority' : 'all')
})

const filteredEntries = computed<ReviewEntry[]>(() => {
  const q = filter.value.query.trim().toLowerCase()
  return queue.value.entries.filter((e) => {
    if (filter.value.evidenceOnly && !e.evidenceBacked) return false
    if (filter.value.imageOnly && !e.hasImage) return false
    const file = imageOnlyRun.value ? e.images.join(' ') : ''
    if (q && !(`${e.chip} ${e.sequence} ${e.mp} ${file}`.toLowerCase().includes(q))) return false
    return true
  })
})

// Lattice axes from the UNFILTERED queue — see ImageGrid `lattice`.
const queueLattice = computed(() => buildChipLattice(queue.value.entries.map(e => e.chip)))

const filterCounts = computed(() => ({
  total: queue.value.counts.total,
  shown: filteredEntries.value.length,
  failure: queue.value.counts.failure,
  residual: queue.value.counts.residual,
  monitor: queue.value.counts.monitor
}))

const frameMeta = computed(() => {
  if (imageOnlyRun.value) {
    const files = queue.value.entries.reduce((n, e) => n + e.images.length, 0)
    return `${queue.value.counts.total} sites · 이미지 ${files}장 · 이미지 전용`
  }
  if (props.analysis.scope.value === 'single') {
    const c = queue.value.counts
    return `${c.total} sites · 근거 ${c.evidenceBacked} · MP: ${shownParamLabel.value}${notCd.value ? ' · CD 아님' : ''}`
  }
  return `${images.value.length} sites · MP: ${props.analysis.activeParamLabel.value}`
})

// ── Viewer state ────────────────────────────────────────────────────
const viewerOpen = ref(false)
const viewerIndex = ref(0)

const openViewer = (entry: ReviewEntry) => {
  const idx = filteredEntries.value.findIndex(e => e.chip === entry.chip && e.sequence === entry.sequence)
  viewerIndex.value = idx >= 0 ? idx : 0
  viewerOpen.value = true
}

// Clicking a card/site links map/table/gallery via the shared focused site.
const focusSite = (entry: ReviewEntry) => {
  props.analysis.setFocusedSite(entry.chip)
  props.analysis.setFocusedSequence(entry.sequence)
}

// 「wafer 위치 이동」 — focusedSite is drawn by the 위치 비교 wafer map, which is
// a DIFFERENT view, and the viewer covers the whole screen. Setting the state
// alone therefore looked like a button that did nothing: hand the reader over
// to the view that renders it, and get the modal out of the way first.
const onMoveToSite = (entry: ReviewEntry) => {
  props.analysis.setFocusedSequence(entry.sequence)
  viewerOpen.value = false
  props.analysis.openSiteInView(entry.chip, 'position-stack')
}

// ── SET scope: existing filename grid ────────────────────────────────────────
// One tile per FILE: an HV-SEM point contributes each of its stem-suffixed
// images (2026-08-08), all under the same chip/cd caption.
const images = computed(() =>
  paramImageRows(props.analysis.siteRows.value, props.analysis.activeParam.value)
    .flatMap(r => rowImageNames(r).map(name => ({ name, chip: r.chip_number, cd: r.cd_value })))
)
const inSiteFolders = computed(() => props.analysis.siteRows.value.some(r => r.image_site_path))
const imagesLattice = computed(() => buildChipLattice(images.value.map(i => i.chip)))
</script>
