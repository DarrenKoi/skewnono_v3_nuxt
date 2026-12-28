import { computed, ref, watch } from 'vue'
import type { FocusImageCtx } from '~/composables/useFocusImageCtx'

export interface ImageSite {
  sequence: number
  /** MsrFileRow.image_site_path; '' or absent when the row names its own images. */
  path?: string
}

/** What listSiteImages takes; as JSON, the key of one listing. */
type Asked = [eqpIp: string, className: string, msr: string, sequence: number, runPath: string, sitePath: string]

// The last few listings: the SEM panel, the viewer and the drawer all ask about the
// same point, and each answer is a trip to the data host. A failed or empty one is
// forgotten, so looking again asks again.
const KEPT = 20
const listed = new Map<string, Promise<string[]>>()

/**
 * The TIFFs of one Provision row whose measurement file names a folder instead
 * of images. The names are ordinary image names for the msr_image API. `site`
 * returns null while nothing should be listed.
 */
export const useSiteTiffs = (ctx: () => FocusImageCtx, site: () => ImageSite | null) => {
  const { listSiteImages } = useMsrImageApi()

  const key = computed(() => {
    const where = site()
    const { eqp_ip, class_name, msr, run_path } = ctx()
    return where?.path && eqp_ip
      ? JSON.stringify([eqp_ip, class_name, msr, where.sequence, run_path, where.path] satisfies Asked)
      : ''
  })

  // Held with the key it answers, so one point's TIFFs never show under another.
  const answer = ref<{ key: string, names: string[] | null } | null>(null)
  const current = computed(() => (answer.value?.key === key.value ? answer.value : null))
  const names = computed(() => current.value?.names ?? [])
  const state = computed(() =>
    !key.value ? 'idle' : !current.value ? 'loading' : current.value.names ? 'done' : 'failed')

  // Only the last question may answer: the same point can be asked about twice, and
  // the first answer can arrive second.
  let turn = 0
  const load = async (wanted: string) => {
    const mine = ++turn
    if (!wanted) return
    const request = listed.get(wanted) ?? listSiteImages(...JSON.parse(wanted) as Asked)
    listed.delete(wanted) // re-set below: the Map's order is the order of use
    listed.set(wanted, request)
    if (listed.size > KEPT) listed.delete(listed.keys().next().value!)
    const found = await request.catch(() => null)
    if (!found?.length && listed.get(wanted) === request) listed.delete(wanted)
    if (mine === turn) answer.value = { key: wanted, names: found }
  }
  watch(key, load, { immediate: true })

  const retry = () => {
    answer.value = null
    load(key.value)
  }

  /** Why there is no TIFF to show, or null when there is one or none is expected. */
  const note = computed(() => {
    if (state.value === 'loading') return 'TIFF 목록을 불러오는 중입니다'
    if (state.value === 'failed') return '이 사이트의 TIFF 목록을 불러오지 못했습니다'
    return state.value === 'done' && !names.value.length ? '이 사이트의 폴더에 TIFF가 없습니다' : null
  })

  return { names, state, note, retry }
}
