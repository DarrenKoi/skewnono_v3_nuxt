<template>
  <div class="flex min-h-[760px] flex-col gap-3 lg:h-full">
    <EbeamMetaBar
      flat
      :eyebrow="`AFM · ${toolName}`"
      title="AFM 측정 상세"
    >
      <template #leading>
        <AppBackButton
          :to="`/afm/${toolId}`"
          label="검색으로"
        />
      </template>
      <template #actions>
        <template v-if="payload">
          <AfmDetailInfoPanel
            :information="payload.information"
            :slot-number="slotNumber"
          />
          <AfmDetailLotHistory
            :tool-id="toolId"
            :filename="filename"
          />
        </template>
        <UTooltip text="이 측정으로 바로 오는 링크 복사">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-link"
            label="링크 복사"
            :loading="copyingLink"
            @click="copyLink"
          />
        </UTooltip>
        <UDropdownMenu
          :items="exportItems"
          :content="{ align: 'end' }"
          :ui="{ content: 'w-64' }"
        >
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-download"
            trailing-icon="i-lucide-chevron-down"
            label="Excel 다운로드"
            :loading="exportingProfile"
          />
        </UDropdownMenu>
      </template>
    </EbeamMetaBar>

    <AppLoadingState
      v-if="pending"
      title="측정 상세 정보를 불러오는 중입니다."
    />
    <p
      v-else-if="!payload"
      class="dashboard-surface rounded-(--sk-r-card) px-4 py-12 text-center text-sm text-(--sk-bad-ink)"
    >
      측정 상세 정보를 불러오지 못했습니다.
    </p>
    <template v-else>
      <AfmDetailFactsBar
        v-model:block="block"
        v-model:lap="lap"
        v-model:column="column"
        :information="payload.information"
        :slot-number="slotNumber"
        :readings="readings"
        :blocks="blocks"
        :laps="laps"
        :columns="columns"
        :stats="stats"
      />
      <!-- Which point · its image · what else is known of it. The board and the
           table show every point themselves, so they take the left column too. -->
      <div
        class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-3"
        :class="view === 'one' ? 'lg:grid-cols-[minmax(270px,340fr)_minmax(0,970fr)_minmax(340px,490fr)]' : 'lg:grid-cols-[minmax(0,1310fr)_minmax(340px,490fr)]'"
      >
        <div
          v-if="view === 'one'"
          class="flex min-h-0 flex-col gap-3"
        >
          <AfmCard
            v-if="hasSites"
            icon="i-lucide-layout-grid"
            title="어느 포인트인가"
            class="shrink-0"
            fill
            flush
          >
            <AfmDetailSiteGrid
              :rows="lapped"
              :column="column"
              :names="names"
              :selected="selectedPoint"
              :export-name="`${filename}-site-grid`"
              @select="selectPoint"
            />
          </AfmCard>
          <AfmDetailPointList
            class="flex-1"
            :readings="readings"
            :names="names"
            :missing="missing"
            :type-label="afmImageLabel(type)"
            :selected="selectedPoint"
            @select="selectPoint"
          />
        </div>

        <AfmDetailImageCard
          :tool="toolName"
          :filename="filename"
          :lists="lists"
          :type="type"
          :view="view"
          :image="image"
          :selected="selectedPoint"
          :names="names"
          :readings="readings"
          @update:type="setType"
          @update:view="setView"
          @pick="pickImage"
          @open="browser?.open($event)"
          @retry="load(type)"
        >
          <template #header>
            <!-- An image whose name carries no point says so instead of standing
                 under a point's values. -->
            <div
              v-if="image && !image.point"
              class="flex min-h-[46px] shrink-0 items-center gap-3 border-b border-(--sk-border-soft) px-4 py-1.5"
            >
              <b class="shrink-0 sk-value text-sm font-semibold">측정 공통 이미지</b>
              <span class="min-w-0 flex-1 truncate sk-meta">파일 이름에 포인트가 없어 어느 포인트의 것인지 알 수 없습니다.</span>
              <UButton
                v-if="type !== 'align'"
                size="sm"
                color="neutral"
                variant="outline"
                icon="i-lucide-undo-2"
                :label="`${names.get(selectedPoint)?.no ?? '포인트'} 로 돌아가기`"
                @click="selectPoint(selectedPoint)"
              />
              <AfmDetailImageSave
                :image="image"
                :prefix="`${filename}-${type}`"
              />
            </div>
            <AfmDetailPointHeader
              v-else
              :name="names.get(selectedPoint)"
              :reading="reading"
              :single="points.length < 2"
              @step="step"
            >
              <AfmDetailPointValues
                v-bind="valueProps"
              />
              <template #actions>
                <UButton
                  v-if="commonImage"
                  size="sm"
                  color="neutral"
                  variant="ghost"
                  label="측정 공통"
                  class="shrink-0"
                  title="포인트가 적히지 않은 이미지를 엽니다"
                  @click="pickImage(commonImage)"
                />
                <AfmDetailImageSave
                  v-if="image"
                  :image="image"
                  :prefix="`${filename}-${type}`"
                />
              </template>
            </AfmDetailPointHeader>
          </template>
          <template #board>
            <AfmDetailSiteBoard
              :data="payload.data"
              :points="points"
              :names="names"
              :readings="readings"
              :images="lists[type].images"
              :pending="lists[type].pending"
              :type-label="afmImageLabel(type)"
              :selected="selectedPoint"
              @select="selectPoint"
            />
          </template>
          <template #table>
            <AfmDetailMeasurementPointsTable
              :data="tableRows"
              :summary="payload.summary"
              :column="column"
              :names="names"
              :selected="selectedPoint"
              :block="block"
              :lap="lap"
              @select="openRow"
            />
          </template>
        </AfmDetailImageCard>

        <div class="flex min-h-0 flex-col gap-3">
          <!-- Off the single view the open point's image moves here. -->
          <section
            v-if="view !== 'one'"
            class="dashboard-surface flex shrink-0 flex-col overflow-hidden rounded-(--sk-r-card)"
            aria-label="선택 포인트"
          >
            <AfmDetailPointHeader
              :name="names.get(selectedPoint)"
              :reading="reading"
              :single="points.length < 2"
              @step="step"
            >
              <template #actions>
                <AfmDetailImageSave
                  v-if="pointImage"
                  :image="pointImage"
                  :prefix="`${filename}-${type}`"
                />
              </template>
            </AfmDetailPointHeader>
            <div class="space-y-2.5 p-3">
              <AfmDetailImageStage
                class="h-[clamp(140px,18vh,290px)]"
                :image="pointImage"
                :empty="pointImageEmpty"
                @open="browser?.open(pointImage?.name ?? '')"
              />
              <AfmDetailPointValues v-bind="valueProps" />
            </div>
          </section>
          <AfmDetailProfileCard
            class="flex-[1.9]"
            :profile="profile"
            :meta="profileMeta"
            :total="pointProfile.total"
            :loading="profilePending"
            :failed="!!profileError"
            :others="view === 'one' ? otherImages : []"
            :export-name="filename"
            @type="setType"
            @retry="refreshProfile()"
          />
          <AfmDetailPointsCard
            v-if="view === 'one'"
            class="flex-1"
            :readings="readings"
            :names="names"
            :column="column"
            :stats="stats"
            :data="payload.data"
            :summary="payload.summary"
            :lap="lap"
            :selected="selectedPoint"
            :export-name="filename"
            @select="selectPoint"
            @table="setView('table')"
          />
        </div>
      </div>
      <AfmDetailImageBrowser
        ref="browser"
        :type="type"
        :tool="toolName"
        :filename="filename"
        :lists="lists"
        :selected-point="selectedPoint"
        @update:type="setType"
        @select="selectPoint"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import type { AfmDetailRow, AfmProfileMeta, AfmProfilePoint, AfmSummaryItem } from '~/composables/useAfmDetailApi'
import { AFM_SUMMARY_ITEMS } from '~/composables/useAfmDetailApi'
import { AFM_IMAGE_TYPES, afmImageLabel, useAfmImages } from '~/composables/useAfmImages'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { ExportTable } from '~/utils/tableExport'

// One screen: the page takes the window's height and each card scrolls inside
// itself. Under 760px it stops shrinking and the shell scrolls instead.

// `key` remounts the page per measurement, so the route params are read once.
definePageMeta({
  key: route => route.path
})

const route = useRoute()
const toolId = String(route.params.tool ?? '')
const filename = String(route.params.filename ?? '')
const toolName = toolId.toUpperCase()

const { useAfmDetail, fetchProfile } = useAfmDetailApi()

const { data: detailResponse, pending } = useAfmDetail(toolName, filename)

// Everything below reads the payload top-down as point order, so it is sorted
// here once. The sort is stable: a repeat recipe's laps keep their order.
const payload = computed(() => {
  const detail = detailResponse.value?.data
  return detail && {
    ...detail,
    available_points: [...detail.available_points].sort(comparePoints),
    data: [...detail.data].sort((a, b) => comparePoints(a.measurement_point, b.measurement_point))
  }
})
const information = computed(() => payload.value?.information ?? {})
const summaryRows = computed(() => payload.value?.summary ?? [])
const detailRows = computed(() => payload.value?.data ?? [])

// The table's rows, with a Block column where the file has more than one block
// and a 회차 column where a repeat recipe measured its points more than once.
const tableRows = computed(() => tagLaps(tagBlocks(detailRows.value, summaryRows.value), summaryRows.value))

// A measurement opened from the list is in this tool's 조회 기록, which has the
// slot. One opened by a copied link is not, so the slot is read from Info.
const listedSlot = useAfmCart(toolId).viewHistory.value.find(item => item.filename === filename)?.slotNumber
// The list stores a missing slot as '' (a 13-key measurement has none there).
const slotNumber = computed(() => listedSlot === undefined || listedSlot === '' ? infoSlot(information.value) : listedSlot)

const points = computed(() => payload.value?.available_points ?? [])
const names = computed(() => pointNames(points.value))
const { lists, load, type, view, image, selectedPoint, setType, setView, selectPoint, pickImage, step } = useAfmImages(
  toolName, filename, points, computed(() => detailRows.value.length > 0)
)

// The one block · lap · column every card reads. Each falls back to the first
// when the file does not have what was picked.
const rowsByBlock = computed(() => blockRows(detailRows.value, summaryRows.value))
const blocks = computed(() => [...rowsByBlock.value.keys()])
const block = ref('')
watch(blocks, (list) => {
  if (!list.includes(block.value)) block.value = list[0] ?? ''
}, { immediate: true })
const scoped = computed(() => rowsByBlock.value.get(block.value) ?? [])
const laps = computed(() => lapCount(scoped.value))
// 0 is each point's last lap.
const chosenLap = ref(0)
const lap = computed({
  get: () => chosenLap.value <= laps.value ? chosenLap.value : 0,
  set: (value) => {
    chosenLap.value = value
  }
})
const lapped = computed(() => lapRows(scoped.value, lap.value))
const columns = computed(() => relationColumns([{ rowsByBlock: rowsByBlock.value }], block.value).measured)
const column = ref('')
watch(columns, (list) => {
  if (!list.includes(column.value)) column.value = list[0] ?? ''
}, { immediate: true })
const stats = computed(() => Object.fromEntries(AFM_SUMMARY_ITEMS.map(item => [
  item,
  summaryNumber(summaryRows.value.find(row => row.Site === block.value && row.ITEM === item)?.[column.value])
])) as Record<AfmSummaryItem, number | null>)

const readings = computed(() => pointReadings(points.value, lapped.value, column.value, stats.value.MEAN))
const reading = computed(() => readings.value.find(item => item.point === selectedPoint.value))
const hasSites = computed(() => siteGrid(lapped.value, column.value).cells.length > 0)
const valueProps = computed(() => ({
  row: reading.value?.row ?? null,
  data: tableRows.value,
  summary: summaryRows.value,
  point: selectedPoint.value,
  block: block.value,
  column: column.value
}))

// Points the open type has no image for. Align names none, so it lacks none.
const missing = computed(() => {
  const { loaded, images } = lists.value[type.value]
  const having = new Set(images.map(item => item.point))
  return new Set(loaded && type.value !== 'align' ? points.value.filter(point => !having.has(point)) : [])
})
// Beside a point's values only an image that names the point may stand.
const pointImage = computed(() => image.value?.point ? image.value : undefined)
const pointImageEmpty = computed(() => {
  const { pending, failed } = lists.value[type.value]
  const label = afmImageLabel(type.value)
  return pending
    ? `${label} 이미지 목록을 불러오는 중입니다.`
    : failed
      ? `${label} 이미지 목록을 불러오지 못했습니다.`
      : `${names.value.get(selectedPoint.value)?.no ?? '선택한 포인트'} 의 ${label} 이미지가 없습니다.`
})
const commonImage = computed(() => lists.value[type.value].images.find(item => !item.point))
const otherImages = computed(() => AFM_IMAGE_TYPES.flatMap(({ value }) => {
  const found = value === type.value ? undefined : lists.value[value].images.find(item => item.point && item.point === selectedPoint.value)
  return found ? [{ type: value, image: found }] : []
}))

// A table row is one block and lap of its point; opening it moves all three. The
// 마지막 회차 setting stays when the row is the point's last.
const openRow = (row: AfmDetailRow) => {
  const name = blockOf(row, fallbackBlock(summaryRows.value))
  const own = tableRows.value.filter(other =>
    other.measurement_point === row.measurement_point && blockOf(other, fallbackBlock(summaryRows.value)) === name)
  block.value = name
  if (lap.value || row !== own.at(-1)) lap.value = own.indexOf(row) + 1
  selectPoint(row.measurement_point)
}

const browser = useTemplateRef('browser')

// ← → move the point and 1 – 4 pick the image type, as in the popup. Not while
// something else owns the keys: a field, a tab group, an open menu or dialog.
const onKey = (event: KeyboardEvent) => {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || !payload.value) return
  const target = event.target as Element
  if (target.closest?.('input, textarea, [role=combobox], [role=listbox], [role=menu], [role=dialog]')) return
  const next = AFM_IMAGE_TYPES[Number(event.key) - 1]
  if (next) setType(next.value)
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    if (target.closest?.('[role=tablist]')) return
    event.preventDefault()
    step(event.key === 'ArrowLeft' ? -1 : 1)
  }
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

// Per-point data: refetched when the point changes, and the latest request wins.
// A 404 means the point has no such file, which is an answer rather than a failure.
function usePointData<T>(kind: string, load: (point: string) => Promise<T>, empty: T) {
  return useAsyncData(
    `afm-${kind}:${toolName}:${filename}`,
    async () => {
      if (!selectedPoint.value) return empty
      try {
        return await load(selectedPoint.value)
      } catch (err) {
        if (httpStatus(err) === 404) return empty
        throw err
      }
    },
    { watch: [selectedPoint], default: () => empty }
  )
}

// The samples travel with what their file declares (units, grid size): the same
// numbers are um in one file and Pixel in the next.
interface PointProfile {
  points: AfmProfilePoint[]
  meta: AfmProfileMeta | null
  total: number
}

const { data: pointProfile, pending: profilePending, error: profileError, refresh: refreshProfile } = usePointData<PointProfile>(
  'profile',
  async (point) => {
    const res = await fetchProfile(toolName, filename, point)
    return { points: res.data ?? [], meta: res.meta ?? null, total: res.total ?? 0 }
  },
  { points: [], meta: null, total: 0 }
)
const profile = computed(() => pointProfile.value.points)
const profileMeta = computed(() => pointProfile.value.meta)
const infoCount = computed(() => Object.keys(information.value).length)
const siteCount = computed(() => blockNames(summaryRows.value).length)

const toast = useToast()
const downloadTable = useTableDownload()

// The page loads from its own URL, so a link skips the search. The filename
// makes that URL long (%23…), hence a /s/ link when the shortener answers and the
// full one when it does not. copyTextToClipboard carries the http:// fallback.
const { createShortLink } = useShortLink()
const copyingLink = ref(false)
const copyLink = async () => {
  copyingLink.value = true
  const link = (await createShortLink(route.fullPath)) ?? window.location.href
  copyingLink.value = false
  if (await copyTextToClipboard(link)) {
    toast.add({ title: '링크를 복사했습니다', icon: 'i-lucide-clipboard-check', color: 'success' })
  } else {
    toast.add({ title: '복사하지 못했습니다', description: link, icon: 'i-lucide-triangle-alert', color: 'warning', ui: { description: 'break-all' } })
  }
}

const downloadSection = (suffix: string, table: ExportTable) =>
  downloadTable(`${filename}-${suffix}.xlsx`, table.headers, table.rows)

// The page draws a thinned scan, but a sheet carries the file's every sample:
// nothing in a workbook would say it was decimated. Fetched only when the
// screen's copy is short, and only for the point being exported.
const exportingProfile = ref(false)
const profileForExport = async (): Promise<{ point: string, table: ExportTable }> => {
  // Held from here on: the page may move to another point while this one's full
  // scan is on its way, and its units are its own.
  const point = selectedPoint.value
  const { points, total, meta } = pointProfile.value
  const asDrawn = { point, table: buildProfileTable(points, meta) }
  if (total <= points.length) return asDrawn
  // ponytail: a scan past one sheet's rows keeps the thinned samples and says
  // so; split it across sheets if such scans turn out to be exported.
  if (total > EXCEL_MAX_DATA_ROWS) {
    toast.add({
      title: '프로파일이 Excel 한 시트 한도를 넘습니다',
      description: `${total.toLocaleString()}개 중 화면에 그린 ${points.length.toLocaleString()}개만 담았습니다.`,
      icon: 'i-lucide-triangle-alert',
      color: 'warning'
    })
    return asDrawn
  }
  exportingProfile.value = true
  try {
    const full = await fetchProfile(toolName, filename, point, true)
    return { point, table: buildProfileTable(full.data ?? points, full.meta ?? meta) }
  } finally {
    exportingProfile.value = false
  }
}
const downloadProfile = async () => {
  try {
    const { point, table } = await profileForExport()
    await downloadSection(`profile-point${safeFilePart(point)}`, table)
  } catch {
    toast.add({ ...EXCEL_DOWNLOAD_FAILED })
  }
}

// 섹션 넷을 시트 넷으로. CSV 시절에는 한 파일에 붙여 쌓았습니다.
// 여러 장짜리라 useTableDownload 를 못 타므로 실패 처리는 여기서 하되,
// 문구는 같은 상수를 씁니다.
const downloadCombined = async () => {
  try {
    const scan = await profileForExport()
    await downloadWorkbook(`${filename}-all.xlsx`, buildCombinedSheets([
      { label: '측정 정보', table: buildInfoTable(information.value) },
      { label: '사이트별 요약', table: buildSummaryTable(summaryRows.value) },
      { label: '측정 포인트', table: buildDetailedTable(tableRows.value) },
      { label: `프로파일 (포인트 ${scan.point || '없음'})`, table: scan.table }
    ]))
  } catch {
    toast.add({ ...EXCEL_DOWNLOAD_FAILED })
  }
}

// While a newly picked point is loading, `profile` still holds the previous
// point's rows, so the two exports that carry it wait for the request.
const exportItems = computed<DropdownMenuItem[][]>(() => [
  [{
    label: '전체 (Excel)',
    icon: 'i-lucide-download',
    disabled: profilePending.value
      || (!infoCount.value && !summaryRows.value.length && !detailRows.value.length && !profile.value.length),
    onSelect: () => downloadCombined()
  }],
  [
    {
      label: `측정 정보 (${infoCount.value})`,
      icon: 'i-lucide-info',
      disabled: infoCount.value === 0,
      onSelect: () => downloadSection('info', buildInfoTable(information.value))
    },
    {
      label: `사이트별 요약 (${siteCount.value}개 사이트)`,
      icon: 'i-lucide-table',
      disabled: summaryRows.value.length === 0,
      onSelect: () => downloadSection('summary', buildSummaryTable(summaryRows.value))
    },
    {
      label: `측정 포인트 (${detailRows.value.length})`,
      icon: 'i-lucide-list',
      disabled: detailRows.value.length === 0,
      onSelect: () => downloadSection('detailed', buildDetailedTable(tableRows.value))
    },
    {
      label: `프로파일 — 포인트 ${selectedPoint.value || '없음'} (${Math.max(pointProfile.value.total, profile.value.length).toLocaleString()})`,
      icon: 'i-lucide-line-chart',
      disabled: profilePending.value || profile.value.length === 0,
      onSelect: () => downloadProfile()
    }
  ]
])
</script>
