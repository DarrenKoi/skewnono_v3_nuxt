import { classifyToolType } from './toolType.ts'
import type { ServiceHealth } from '~/composables/useBackendHealthApi'

// What the landing's status card and /status both say, from the same three reads.
//
// A store gets a verdict, tools only a count: a few tools being off is not an
// outage, and nothing here knows how many off tools would be one.

/** What each store is to a user, by the id /api/health/services gives it. A
 *  store missing here still shows, under the label the backend sent. */
export const STORE_INFO: Record<string, { label: string, pages: string }> = {
  opensearch: { label: '측정 이력', pages: '측정 이력, 스큐보아 검색, CD-SEM · HV-SEM 의 Recipe 현황' },
  minio: { label: '파일', pages: '측정 원본과 이미지, 디바이스 통계의 주간 추세, AFM 상세' },
  redis: { label: '목록', pages: '장비 목록, Recipe 검색, VeritySEM · Provision 의 Recipe 현황, 스토리지, 라이브 알람, AFM 목록, 공지' }
}

export interface StoreSummary {
  state: 'ok' | 'bad' | 'unknown'
  text: string
}

/** `failed` wins over the rows: a refresh that failed leaves the old ones behind. */
export const storeSummary = (stores: readonly ServiceHealth[], failed: boolean): StoreSummary => {
  if (failed) return { state: 'unknown', text: '상태를 확인하지 못했습니다' }
  if (stores.length === 0) return { state: 'unknown', text: '상태 확인 중입니다' }
  const down = stores.filter(store => store.status === 'down')
  if (down.length === 0) return { state: 'ok', text: `저장소 ${stores.length}개 정상` }
  // 점검 필요, not 끊김: `down` also covers a store that answers with old data.
  return {
    state: 'bad',
    text: down.length > 1
      ? `저장소 ${down.length}개 점검 필요`
      : `${STORE_INFO[down[0]!.id]?.label ?? down[0]!.label} 저장소 점검 필요`
  }
}

interface ToolRow {
  eqp_model_cd: string
  available: 'On' | 'Off'
}

export interface FamilyCount<Id extends string = string> {
  id: Id
  label: string
  online: number
  total: number
}

const inFamily = (row: ToolRow, id: string) => classifyToolType(row.eqp_model_cd) === id

export const countTools = <Id extends string>(
  rows: readonly ToolRow[],
  families: readonly { id: Id, label: string }[]
): FamilyCount<Id>[] => families.map(({ id, label }) => {
  const tools = rows.filter(row => inFamily(row, id))
  return { id, label, online: tools.filter(row => row.available === 'On').length, total: tools.length }
})

/** The tools `countTools` leaves out of `online`. */
export const offlineTools = <T extends ToolRow>(
  rows: readonly T[],
  families: readonly { id: string }[]
): T[] => rows.filter(row => row.available !== 'On' && families.some(({ id }) => inFamily(row, id)))

/** Families with tools of which none is connected: the one count that is a problem whatever is usual. */
export const emptyFamilies = (counts: readonly FamilyCount[]): FamilyCount[] =>
  counts.filter(({ online, total }) => total > 0 && online === 0)
