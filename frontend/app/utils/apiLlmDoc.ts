// The API reference as Markdown an LLM can read — the text behind every LLM
// button on /endpoints. Same catalog as the page, so the two cannot disagree.

import { BASE_URL, SETUP_CODE } from '../data/apiCatalog.ts'
import type { ApiArg, ApiEndpoint, ApiGroup } from '../data/apiCatalog.ts'
import { LLM_API_RULES, LLM_GUIDE_RULES, LLM_GUIDE_STEPS, LLM_WORKING_RULES } from '../data/apiPrompts.ts'
import type { ApiPrompt } from '../data/apiPrompts.ts'
import { pythonExample } from './apiSnippets.ts'

/** `data/apiSamples.json`: one shortened mock answer per endpoint, null for a file. */
export type ApiSamples = Record<string, { sample: unknown }>

export const endpointKey = (endpoint: ApiEndpoint): string => `${endpoint.method} ${endpoint.path}`

const list = (items: string[]): string => items.map(item => `- ${item}`).join('\n')

const fence = (language: string, code: string): string => `\`\`\`${language}\n${code}\n\`\`\``

const argLine = (arg: ApiArg): string =>
  `\`${arg.name}\` (${arg.kind}, ${arg.required ? '필수' : '선택'}): ${arg.note}`

/** What the page shows as 응답 예시; null when the endpoint answers with a file. */
export const sampleText = (endpoint: ApiEndpoint, samples: ApiSamples, indent?: number): string | null => {
  const sample = samples[endpointKey(endpoint)]?.sample
  return sample === null || sample === undefined ? null : JSON.stringify(sample, null, indent)
}

export const endpointDoc = (endpoint: ApiEndpoint, samples: ApiSamples): string => {
  const sample = sampleText(endpoint, samples)
  return [
    `### ${endpointKey(endpoint)}`,
    endpoint.summary,
    endpoint.args.length ? `인자:\n${list(endpoint.args.map(argLine))}` : '인자: 없음',
    `응답: ${endpoint.response}`,
    endpoint.notes?.length ? `주의:\n${list(endpoint.notes)}` : '',
    `호출 예시:\n${fence('python', pythonExample(endpoint))}`,
    sample ? `응답 예시 (줄인 것이며 값은 지어낸 값):\n${fence('json', sample)}` : ''
  ].filter(Boolean).join('\n\n')
}

const groupDoc = (group: ApiGroup, samples: ApiSamples): string => [
  `## ${group.name}`,
  group.description,
  group.guide ? `이어서 쓰는 예시:\n${fence('python', group.guide.code)}` : '',
  ...group.endpoints.map(endpoint => endpointDoc(endpoint, samples))
].filter(Boolean).join('\n\n')

/** The rules and the endpoints of `groups`: what an LLM needs to call them correctly. */
export const apiDoc = (groups: ApiGroup[], samples: ApiSamples): string => [
  '# SKEWNONO API 문서',
  'SKEWNONO(스큐노노)는 반도체 계측 장비(CD-SEM, HV-SEM, VeritySEM, Provision, AFM)의 상태와 측정 데이터를 제공하는 사내 서비스입니다.',
  `## 꼭 지킬 것\n\n${list(LLM_API_RULES)}`,
  `## 공통 준비 코드\n\n${fence('python', SETUP_CODE)}`,
  ...groups.map(group => groupDoc(group, samples))
].join('\n\n') + '\n'

// The first sentence only: a summary's later ones are detail to look up.
const guideLine = (endpoint: ApiEndpoint): string => {
  const args = endpoint.args.map(arg =>
    `${arg.name}${arg.required ? '*' : ''}${arg.name === 'tool_slug' ? `(${arg.note.split('. ')[0]})` : ''}`)
  return `\`${endpointKey(endpoint)}\`: ${endpoint.summary.split(/(?<=다\.) /)[0]}${args.length ? ` 인자: ${args.join(', ')}` : ''}`
}

/** The map: a short overview and every path on one line, for an LLM that calls the API itself. */
export const guideDoc = (groups: ApiGroup[]): string => [
  '# SKEWNONO API 안내',
  'SKEWNONO(스큐노노)는 반도체 계측 장비(CD-SEM, HV-SEM, VeritySEM, Provision, AFM)의 상태와 측정 데이터를 제공하는 사내 서비스입니다. 제가 데이터를 요청하면 아래 순서로 필요한 API를 직접 찾아 호출해 주세요.',
  `주소: ${BASE_URL.replace(/\/api$/, '')} 뒤에 카탈로그의 경로를 붙입니다. 사내망 전용이고 http입니다.\n인증: \`Authorization: Bearer $SKEWNONO_TOKEN\` 헤더`,
  `## 찾아가는 순서\n\n${LLM_GUIDE_STEPS.map((step, index) => `${index + 1}. ${step}`).join('\n')}`,
  `## 꼭 지킬 것\n\n${list(LLM_GUIDE_RULES)}`,
  '## API 카탈로그',
  ...groups.map(group => `### ${group.name}\n\n${group.description}\n\n${list(group.endpoints.map(guideLine))}`)
].join('\n\n') + '\n'

/** One request, ready to paste: the task, how to work, and only the endpoints it needs. */
export const promptDoc = (prompt: Pick<ApiPrompt, 'ask' | 'endpoints'>, groups: ApiGroup[], samples: ApiSamples): string => {
  const needed = groups
    .map(group => ({
      ...group,
      // The walkthrough covers the whole group; the request says what to do instead.
      guide: undefined,
      endpoints: group.endpoints.filter(endpoint => prompt.endpoints.includes(endpointKey(endpoint)))
    }))
    .filter(group => group.endpoints.length > 0)
  return [
    `# 부탁할 일\n\n${prompt.ask}`,
    `# 작업 방식\n\n${list(LLM_WORKING_RULES)}`,
    apiDoc(needed, samples)
  ].join('\n\n')
}

/** `약 4,200자` — how much a copy puts into the conversation. */
export const lengthLabel = (text: string): string =>
  `약 ${(Math.ceil(text.length / 100) * 100).toLocaleString('ko-KR')}자`
