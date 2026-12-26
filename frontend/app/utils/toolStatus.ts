import type { HostProbeFields } from './pendingToolMatrix.ts'

export type ProbedRow = HostProbeFields & { available: 'On' | 'Off' }
type Probe = 'On' | 'Off' | ''

/**
 * The connection checks a tool is judged by.
 *
 * Hitachi has one. Provision / VeritySEM have two, and both are read as stored:
 * for a data host nobody has probed yet the backend sends `available: 'Off'`
 * with `data_available: ''`, and '' means "not checked", not "down".
 */
export const toolProbes = (row: ProbedRow): Probe[] =>
  row.data_available === undefined && row.tool_available === undefined
    ? [row.available]
    : [row.data_available ?? '', row.tool_available ?? '']

export const isToolDown = (row: ProbedRow) => toolProbes(row).includes('Off')

/** List order: a failed check first, then all good, then not (fully) checked. */
export const toolStatusRank = (row: ProbedRow): 0 | 1 | 2 => {
  if (isToolDown(row)) return 0
  return toolProbes(row).includes('') ? 2 : 1
}
