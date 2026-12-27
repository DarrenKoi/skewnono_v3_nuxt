// Per-tool AFM working set: viewed measurements, the current grouping cart, the
// measurements of it pinned as the 고정 기준선, saved group snapshots, and recent
// search terms. Keyed by toolId so each AFM tool keeps its own state.
// Each slice is a usePersistedState ref: shared across client-side navigation, persisted
// to localStorage across full reloads (one watcher per tool×slice for the SPA lifetime).

export interface AfmMeasurement {
  filename: string
  recipeName: string
  lotId: string
  slotNumber: number | string
  measuredInfo: string
  formattedDate: string
  hasProfile?: boolean
  hasData?: boolean
  hasImage?: boolean
  hasAlign?: boolean
  hasTip?: boolean
  // What the list says of the measurement's rows and tip; null where it says
  // nothing. Absent on what a browser stored before 2026-12-27.
  notCompleted?: number | null
  invalid?: number | null
  points?: number | null
  tip?: string
}

export interface AfmHistoryEntry extends AfmMeasurement {
  toolId: string
  viewedAt: string
}

export interface AfmGroupedEntry extends AfmMeasurement {
  toolId: string
  addedAt: string
}

export interface AfmSavedGroup {
  id: string
  name: string
  description: string
  items: AfmGroupedEntry[]
  createdAt: string
}

// 함께 보기 sends one detail request per grouped measurement, and /api/* allows
// 50 per 5 s per user: past that the page charts a partial group as if whole.
export const AFM_GROUP_MAX = 20
const MAX_HISTORY = 10
export const AFM_SAVED_GROUPS_MAX = 10
const MAX_RECENT_SEARCHES = 5

type StorageKind = 'viewHistory' | 'groupedData' | 'savedGroups' | 'recentSearches' | 'baseline'

const persistedSlice = <T>(kind: StorageKind, toolId: string) =>
  usePersistedState<T[]>(
    `afm-cart:${kind}:${toolId}`,
    `skewnono:afm.${kind}.${toolId}`,
    { default: () => [], normalize: parsed => Array.isArray(parsed) ? parsed as T[] : [] }
  )

export const useAfmCart = (toolId: string) => {
  const viewHistory = persistedSlice<AfmHistoryEntry>('viewHistory', toolId)
  const groupedData = persistedSlice<AfmGroupedEntry>('groupedData', toolId)
  const savedGroups = persistedSlice<AfmSavedGroup>('savedGroups', toolId)
  const recentSearches = persistedSlice<string>('recentSearches', toolId)
  // Filenames of the group's measurements that form 시계열 비교's fixed baseline.
  const baseline = persistedSlice<string>('baseline', toolId)

  // A group stored before the cap existed can be longer.
  if (groupedData.value.length > AFM_GROUP_MAX) groupedData.value = groupedData.value.slice(0, AFM_GROUP_MAX)
  const groupRoom = computed(() => AFM_GROUP_MAX - groupedData.value.length)

  const groupedFilenames = computed(() => new Set(groupedData.value.map(item => item.filename)))
  const isInGroup = (filename: string) => groupedFilenames.value.has(filename)

  // A measurement that leaves the group leaves the baseline with it, so it does
  // not come back pinned when it is added again. The read side intersects too:
  // another tab, or a stored baseline older than the group, can name a stranger.
  const baselineKeys = computed(() => new Set(baseline.value.filter(isInGroup)))
  const setGroup = (next: AfmGroupedEntry[]) => {
    groupedData.value = next
    if (baselineKeys.value.size !== baseline.value.length) baseline.value = [...baselineKeys.value]
  }
  const toggleBaseline = (filename: string) => {
    const kept = [...baselineKeys.value].filter(name => name !== filename)
    baseline.value = baselineKeys.value.has(filename) || !isInGroup(filename) ? kept : [...kept, filename]
  }

  const addToHistory = (measurement: AfmMeasurement) => {
    const next = viewHistory.value.filter(item => item.filename !== measurement.filename)
    next.unshift({ ...measurement, toolId, viewedAt: new Date().toISOString() })
    viewHistory.value = next.slice(0, MAX_HISTORY)
  }

  const clearHistory = () => {
    viewHistory.value = []
  }

  // Both take any number of rows and assign once: every assignment rewrites the
  // whole group to localStorage, so "모두 담기" row by row is quadratic.
  // Rows past the room left in the group are dropped, first come first kept.
  const addToGroup = (...measurements: AfmMeasurement[]) => {
    const fresh = measurements
      .filter(measurement => !isInGroup(measurement.filename))
      .slice(0, groupRoom.value)
    if (!fresh.length) return
    const addedAt = new Date().toISOString()
    groupedData.value = [
      ...groupedData.value,
      ...fresh.map(measurement => ({ ...measurement, toolId, addedAt }))
    ]
  }

  const removeFromGroup = (...filenames: string[]) => {
    const dropped = new Set(filenames)
    setGroup(groupedData.value.filter(item => !dropped.has(item.filename)))
  }

  const toggleGroup = (measurement: AfmMeasurement) =>
    isInGroup(measurement.filename) ? removeFromGroup(measurement.filename) : addToGroup(measurement)

  const clearGroup = () => setGroup([])

  // The save form is the only caller: it trims both fields and refuses an empty name.
  const saveCurrentGroup = (name: string, description: string) => {
    if (groupedData.value.length === 0) return
    const snapshot: AfmSavedGroup = {
      id: generateUuid(),
      name,
      description,
      items: [...groupedData.value],
      createdAt: new Date().toISOString()
    }
    const deduped = savedGroups.value.filter(group => group.name !== snapshot.name)
    savedGroups.value = [snapshot, ...deduped].slice(0, AFM_SAVED_GROUPS_MAX)
  }

  // `merge` keeps what is already in the group and appends only the new files.
  // Returns how many files the cap left out.
  const loadSavedGroup = (groupId: string, merge = false) => {
    const found = savedGroups.value.find(group => group.id === groupId)
    if (!found) return 0
    const next = merge
      ? [...groupedData.value, ...found.items.filter(item => !isInGroup(item.filename))]
      : [...found.items]
    setGroup(next.slice(0, AFM_GROUP_MAX))
    return next.length - groupedData.value.length
  }

  const removeSavedGroup = (groupId: string) => {
    savedGroups.value = savedGroups.value.filter(group => group.id !== groupId)
  }

  const recordRecentSearch = (term: string) => {
    const trimmed = term.trim()
    if (trimmed.length < 2) return
    const next = [trimmed, ...recentSearches.value.filter(existing => existing !== trimmed)]
    recentSearches.value = next.slice(0, MAX_RECENT_SEARCHES)
  }

  const clearRecentSearches = () => {
    recentSearches.value = []
  }

  return {
    viewHistory,
    groupedData,
    savedGroups,
    recentSearches,
    groupRoom,
    baselineKeys,
    toggleBaseline,
    isInGroup,
    addToHistory,
    clearHistory,
    addToGroup,
    removeFromGroup,
    toggleGroup,
    clearGroup,
    saveCurrentGroup,
    loadSavedGroup,
    removeSavedGroup,
    recordRecentSearch,
    clearRecentSearches
  }
}
