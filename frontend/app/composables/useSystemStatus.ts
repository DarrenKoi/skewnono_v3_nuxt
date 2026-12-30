import { countTools, emptyFamilies, offlineTools, storeSummary } from '~/utils/systemStatus'

/** The three reads behind the landing's status card and /status, and what they add up to.
 *
 *  A count is null when its list could not be read, never 0: "0/304" would say
 *  every tool is off. */
export const useSystemStatus = () => {
  const health = useBackendHealth()
  const semList = useSemList()
  const { data: afmTools, error: afmError, refresh: refreshAfm } = useAfmDetailApi().useAfmTools()
  const families = useToolData().toolTypes.filter(tool => tool.enabled)
  const afmCatalog = useAfmToolData().fabs.flatMap(fab => fab.tools)

  const stores = computed(() => health.data.value.services)
  const summary = computed(() => storeSummary(stores.value, !!health.error.value))

  const rows = computed(() => (semList.error.value ? [] : semList.data.value))
  const toolsPending = computed(() => semList.status.value === 'pending' || semList.status.value === 'idle')
  const counts = computed(() => (rows.value.length > 0 ? countTools(rows.value, families) : null))
  const ebeam = computed(() => counts.value && {
    online: counts.value.reduce((sum, family) => sum + family.online, 0),
    total: counts.value.reduce((sum, family) => sum + family.total, 0)
  })
  const emptied = computed(() => emptyFamilies(counts.value ?? []))
  const offline = computed(() => offlineTools(rows.value, families))

  // Not a connection count: AFM tools whose data can be read.
  const afm = computed(() => {
    // An empty list is no answer: the office adapter sends one when its key is missing.
    if (afmError.value || !afmTools.value?.length) return null
    const readable = new Set(afmTools.value.map(tool => tool.id.toLowerCase()))
    return { online: afmCatalog.filter(tool => readable.has(tool.id)).length, total: afmCatalog.length }
  })

  const refresh = async () => {
    resetSemListCache()
    await Promise.all([health.refresh(), semList.refresh(), refreshAfm()])
  }

  return {
    checkedAt: computed(() => health.data.value.checked_at),
    stores, summary, families, counts, toolsPending, ebeam, emptied, offline, afm, refresh
  }
}

/** `185/196`, or a dash for a count that could not be read. */
export const formatToolCount = (count: { online: number, total: number } | null | undefined): string =>
  count ? `${count.online}/${count.total}` : '–'
