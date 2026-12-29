import type { MeasHistRow } from '~/composables/useMeasHistApi'
import {
  addMeasHistSelection,
  removeMeasHistSelection,
  setMeasHistSelections,
  toggleMeasHistSelection
} from '~/utils/measHistSelection'
import { TOOL_TYPES } from '~/utils/toolType'

// Mirrors recipe-search's persistent working set. Search results may be
// replaced repeatedly; selected measurements remain available.
const STORAGE_KEY = 'skewnono:skewvoir.selection'

const normalizeRows = (parsed: unknown): MeasHistRow[] => {
  if (!Array.isArray(parsed)) return []
  // Only rows the selection could legitimately hold survive the storage
  // boundary: a blank msr could never be deselected (toggle keys on msr) and
  // would duplicate the workbench's v-for keys. msr_check is not a criterion
  // here either -- see utils/measHistSelection.ts hasMsrIdentity.
  return parsed.filter((item): item is MeasHistRow =>
    typeof item === 'object'
    && item !== null
    && typeof (item as { msr?: unknown }).msr === 'string'
    && (item as { msr: string }).msr.trim() !== ''
  )
}

const readRows = (key: string): MeasHistRow[] => {
  try {
    return normalizeRows(JSON.parse(window.localStorage.getItem(key) ?? '[]'))
  } catch {
    return [] // one damaged key must not cost the others
  }
}

// Until 2026-12-30 each family's landing kept its own set. Fold those into the
// shared one, once: the old keys are removed so a cleared set stays cleared.
const adoptPerFamilySets = () => {
  if (!import.meta.client) return
  try {
    const keys = TOOL_TYPES.map(toolType => `${STORAGE_KEY}.${toolType}`)
    const old = keys.flatMap(readRows)
    if (old.length) {
      const current = readRows(STORAGE_KEY)
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(setMeasHistSelections(current, old, true)))
    }
    keys.forEach(key => window.localStorage.removeItem(key))
  } catch { /* storage can be unavailable: the old keys stay for the next visit */ }
}

export const useSkewvoirSearchSelection = () => {
  adoptPerFamilySets()
  const selected = usePersistedState<MeasHistRow[]>(
    'skewvoir:search-selection',
    STORAGE_KEY,
    { default: () => [], normalize: normalizeRows }
  )

  const has = (msr: string) => selected.value.some(row => row.msr === msr)

  const add = (row: MeasHistRow) => {
    selected.value = addMeasHistSelection(selected.value, row)
  }

  const remove = (msr: string) => {
    selected.value = removeMeasHistSelection(selected.value, msr)
  }

  const toggle = (row: MeasHistRow) => {
    selected.value = toggleMeasHistSelection(selected.value, row)
  }

  const setMany = (rows: MeasHistRow[], enabled: boolean) => {
    selected.value = setMeasHistSelections(selected.value, rows, enabled)
  }

  const clear = () => {
    selected.value = []
  }

  const count = computed(() => selected.value.length)

  return { selected, count, has, add, remove, toggle, setMany, clear }
}
