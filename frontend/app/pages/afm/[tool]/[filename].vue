<template>
  <div class="space-y-6">
    <EbeamMetaBar
      :eyebrow="`AFM · ${toolName}`"
      title="AFM 측정 상세"
      :subtitle="filename"
    >
      <template #leading>
        <AppBackButton
          :to="`/afm/${toolId}`"
          label="검색으로"
        />
      </template>
      <template #actions>
        <UTooltip text="이 측정으로 바로 오는 링크 복사">
          <UButton
            size="sm"
            color="neutral"
            variant="outline"
            icon="i-lucide-link"
            aria-label="링크 복사"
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
    <!-- Point rail: the left column says which point, the right column is about
         that point. The rail's cells stretch to the row so 측정 포인트 can stay in
         view (sticky) while the right column scrolls. -->
    <div
      v-else
      class="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)]"
    >
      <div class="space-y-6">
        <AfmDetailInfoPanel
          :information="payload.information"
          :slot-number="slotNumber"
        />
        <AfmDetailPointRail
          v-model:selected-point="selectedPoint"
          class="lg:sticky lg:top-0"
          :data="payload.data"
          :available-points="payload.available_points"
        />
      </div>
      <!-- grid-cols-1, not a bare grid: an implicit auto track grows to the 분석 이미지
           strip's full width and pushes the page sideways. -->
      <div class="grid grid-cols-1 content-start gap-6">
        <AfmDetailLotHistory
          :tool-id="toolId"
          :filename="filename"
        />
        <AfmDetailPointSummary
          v-model:selected-point="selectedPoint"
          :data="payload.data"
          :summary="payload.summary"
          :points="payload.available_points"
          :export-name="`${filename}-summary-scatter`"
        />
        <AfmDetailSiteGrid
          v-model:selected-point="selectedPoint"
          :data="payload.data"
          :summary="payload.summary"
          :export-name="`${filename}-site-grid`"
        />
        <UAlert
          v-if="profileError || imageError"
          color="error"
          variant="soft"
          icon="i-lucide-triangle-alert"
          :title="`포인트 ${selectedPoint}의 프로파일을 불러오지 못했습니다.`"
        />
        <AfmDetailAnalysisImages
          v-model:selected-point="selectedPoint"
          :tool="toolName"
          :filename="filename"
          :points="payload.available_points"
        />
        <AfmDetailMeasurementPointsTable
          v-model:selected-point="selectedPoint"
          :data="tableRows"
        />
        <div class="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <AfmDetailHeatmapChart
            class="xl:col-span-7"
            :profile="profile"
            :meta="profileMeta"
            :total="pointProfile.total"
            :loading="profilePending"
            :export-name="`${filename}-heatmap`"
          />
          <AfmDetailProfileImage
            class="xl:col-span-5"
            :url="imageUrl"
            :point="selectedPoint"
            :filename="filename"
            :loading="imagePending"
          />
        </div>
        <AfmDetailHistogramChart
          :profile="profile"
          :meta="profileMeta"
          :loading="profilePending"
          :export-name="`${filename}-histogram`"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AfmProfileMeta, AfmProfilePoint } from '~/composables/useAfmDetailApi'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { ExportTable } from '~/utils/tableExport'

// `key` remounts the page per measurement, so the route params are read once.
definePageMeta({
  key: route => route.path
})

const route = useRoute()
const toolId = String(route.params.tool ?? '')
const filename = String(route.params.filename ?? '')
const toolName = toolId.toUpperCase()

const { useAfmDetail, fetchProfile, fetchImage } = useAfmDetailApi()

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

const selectedPoint = ref('')

watch(payload, (next) => {
  if (!selectedPoint.value) selectedPoint.value = next?.available_points?.[0] ?? ''
}, { immediate: true })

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

const { data: pointProfile, pending: profilePending, error: profileError } = usePointData<PointProfile>(
  'profile',
  async (point) => {
    const res = await fetchProfile(toolName, filename, point)
    return { points: res.data ?? [], meta: res.meta ?? null, total: res.total ?? 0 }
  },
  { points: [], meta: null, total: 0 }
)
const profile = computed(() => pointProfile.value.points)
const profileMeta = computed(() => pointProfile.value.meta)
const { data: imageUrl, pending: imagePending, error: imageError } = usePointData(
  'image',
  async point => (await fetchImage(toolName, filename, point)).data?.url ?? null,
  null as string | null
)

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
const profileForExport = async (): Promise<AfmProfilePoint[]> => {
  const { points, total } = pointProfile.value
  if (total <= points.length) return points
  // ponytail: a scan past one sheet's rows keeps the thinned samples and says
  // so; split it across sheets if such scans turn out to be exported.
  if (total > EXCEL_MAX_DATA_ROWS) {
    toast.add({
      title: '프로파일이 Excel 한 시트 한도를 넘습니다',
      description: `${total.toLocaleString()}개 중 화면에 그린 ${points.length.toLocaleString()}개만 담았습니다.`,
      icon: 'i-lucide-triangle-alert',
      color: 'warning'
    })
    return points
  }
  exportingProfile.value = true
  try {
    return (await fetchProfile(toolName, filename, selectedPoint.value, true)).data ?? points
  } finally {
    exportingProfile.value = false
  }
}
const downloadProfile = async () => {
  try {
    await downloadSection(`profile-point${safeFilePart(selectedPoint.value)}`, buildProfileTable(await profileForExport(), profileMeta.value))
  } catch {
    toast.add({ ...EXCEL_DOWNLOAD_FAILED })
  }
}

// 섹션 넷을 시트 넷으로. CSV 시절에는 한 파일에 붙여 쌓았습니다.
// 여러 장짜리라 useTableDownload 를 못 타므로 실패 처리는 여기서 하되,
// 문구는 같은 상수를 씁니다.
const downloadCombined = async () => {
  try {
    await downloadWorkbook(`${filename}-all.xlsx`, buildCombinedSheets([
      { label: '측정 정보', table: buildInfoTable(information.value) },
      { label: '사이트별 요약', table: buildSummaryTable(summaryRows.value) },
      { label: '측정 포인트', table: buildDetailedTable(tableRows.value) },
      { label: `프로파일 (포인트 ${selectedPoint.value || '없음'})`, table: buildProfileTable(await profileForExport(), profileMeta.value) }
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
