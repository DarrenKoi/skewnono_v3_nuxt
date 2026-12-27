import type { AfmAnalysisImage, AfmImageType } from '~/composables/useAfmDetailApi'
import type { AfmPointImage } from '~/utils/afmDetail'

export const AFM_IMAGE_TYPES: { value: AfmImageType, label: string }[] = [
  { value: 'align', label: 'Align' },
  { value: 'tip', label: 'Tip' },
  { value: 'capture', label: 'Capture' },
  { value: 'tiff', label: 'Result' }
]
export const afmImageLabel = (type: AfmImageType) => AFM_IMAGE_TYPES.find(t => t.value === type)!.label

export interface AfmImageList {
  images: AfmPointImage[]
  pending: boolean
  loaded: boolean
  failed: boolean
}
export type AfmImageLists = Record<AfmImageType, AfmImageList>

// one: a single large image · board: every point's image on its Site X/Y ·
// table: every reading as a row.
export type AfmDetailView = 'one' | 'board' | 'table'

// What 측정 상세 is looking at: the point, the image type, the one image, the
// view. They are kept together because each limits the others — Align has no
// point in its names, so it has no board and a picked point leaves it.
export const useAfmImages = (tool: string, filename: string, points: Ref<string[]>, hasRows: Ref<boolean>) => {
  const { fetchAnalysisImages } = useAfmDetailApi()

  const newList = () => ({ images: [] as AfmAnalysisImage[], pending: false, loaded: false, failed: false })
  const raw = reactive({ align: newList(), tip: newList(), capture: newList(), tiff: newList() })
  const lists = computed(() => Object.fromEntries(AFM_IMAGE_TYPES.map(({ value }) =>
    [value, { ...raw[value], images: pointImages(raw[value].images, points.value) }]
  )) as AfmImageLists)

  // Kept while the page lives. A failed list is not marked loaded, so asking
  // for its type again retries it.
  const load = async (type: AfmImageType) => {
    const target = raw[type]
    if (target.loaded || target.pending) return
    target.pending = true
    target.failed = false
    try {
      target.images = (await fetchAnalysisImages(tool, filename, type)).data ?? []
      target.loaded = true
    } catch {
      target.failed = true
    } finally {
      target.pending = false
    }
  }
  // Result first, alone: it is what the page opens on. The other lists (names
  // only, no image bytes) say what a point has besides it.
  void load('tiff').then(() => Promise.all((['capture', 'tip', 'align'] as const).map(load)))

  const pickedName = ref('')
  const chosenType = ref<AfmImageType | null>(null)
  const chosenView = ref<AfmDetailView | null>(null)
  const opening = computed(() => openingType(lists.value))
  const type = computed(() => chosenType.value ?? opening.value ?? 'tiff')
  // A measurement that wrote no image at all opens on its numbers.
  const view = computed(() => chosenView.value ?? (opening.value === null && hasRows.value ? 'table' : 'one'))
  // The page opens on the first point that has an image to show: Capture is
  // written for some points only, and often not for the first (office 확인).
  const chosenPoint = ref('')
  const selectedPoint = computed(() => chosenPoint.value
    || lists.value[opening.value ?? 'tiff'].images.find(item => item.point)?.point
    || (points.value[0] ?? ''))
  const image = computed(() => shownImage(lists.value[type.value].images, selectedPoint.value, pickedName.value))

  // From the first thing the user does, a list that arrives late no longer moves
  // the opening point under them.
  const settle = () => {
    chosenPoint.value ||= selectedPoint.value
  }
  let lastPointType: AfmImageType = 'tiff'
  const setType = (next: AfmImageType) => {
    settle()
    chosenType.value = next
    pickedName.value = ''
    if (next === 'align') chosenView.value = 'one'
    else lastPointType = next
    void load(next)
  }
  // Off Align, to the type that was open before it, or one that has images.
  const leaveAlign = (otherwise: AfmImageType) => {
    if (type.value !== 'align') return
    setType(([lastPointType, 'tiff', 'capture', 'tip'] as const).find(t => lists.value[t].images.length) ?? otherwise)
  }
  // Off the single view the image stands under the point's own values, so an
  // image of the whole measurement does not go along.
  const setView = (next: AfmDetailView) => {
    settle()
    if (next !== 'one') {
      leaveAlign('tiff')
      if (!image.value?.point) pickedName.value = ''
    }
    chosenView.value = next
  }
  const selectPoint = (point: string) => {
    leaveAlign('align')
    chosenPoint.value = point
    pickedName.value = ''
  }
  const pickImage = (picked: AfmPointImage) => {
    if (picked.point) chosenPoint.value = picked.point
    pickedName.value = picked.name
  }
  // ← →: the next point, or on Align the next image. Wraps around.
  const step = (by: number) => {
    const next = <T>(list: T[], at: number): T | undefined => list[(at + by + list.length) % list.length]
    if (type.value === 'align') {
      const images = lists.value.align.images
      const to = next(images, images.findIndex(item => item.name === image.value?.name))
      if (to) pickImage(to)
      return
    }
    const to = next(points.value, points.value.indexOf(selectedPoint.value))
    if (to) selectPoint(to)
  }

  return { lists, load, type, view, image, selectedPoint, setType, setView, selectPoint, pickImage, step }
}
