// The API reference page's content, lifted out of `pages/endpoints.vue`.
//
// This is documentation prose that happens to be typed, not page logic: ~650
// lines of it had made the page file 1052 lines and buried the ~50 lines that
// actually drive it. Editing an endpoint's description should not mean opening
// a Vue component.

export const BASE_URL = 'http://skewnono.skhynix.com/api'

// Every endpoint here is callable with an API token. What is left out, and why, is
// the `_NOT_DOCUMENTED` table of tests/test_api_catalog.py, which also fails when a new
// route is in neither place. After editing an endpoint or its example, run
// `python -m scripts.verify.capture_api_samples`.
//
// No DELETE: the one deletable resource is an API token, and revoking one is
// browser-only by policy (`api_tokens/routes.py` rejects token-authenticated
// callers). Users come to Settings → API Tokens for it.
export type ApiMethod = 'GET' | 'POST'

export type ApiArg = {
  name: string
  kind: 'path' | 'query' | 'body'
  required: boolean
  note: string
}

export type ApiExample = {
  path: string
  query?: Record<string, string>
  body?: unknown
  // Python lines after raise_for_status(). Omitted = `resp.json()`, which is
  // wrong for any endpoint answering with bytes (files, images, zips).
  read?: string
  // Seconds; the snippet default is 10, too short for a batch of originals.
  timeout?: number
}

export type ApiEndpoint = {
  method: ApiMethod
  path: string
  summary: string
  args: ApiArg[]
  response: string
  // Facts a reader cannot see in the field names and gets wrong without: units,
  // what a null means, which count is capped.
  notes?: string[]
  // Every example runs against the home mock (tests/test_api_catalog.py) and its
  // answer is the sample shown on the page, so use values the mock knows.
  example: ApiExample
}

export type ApiGuideStep = {
  title: string
  detail: string
}

export type ApiGroup = {
  name: string
  description: string
  icon: string
  // A walkthrough shown above the endpoint cards, for a group whose endpoints
  // only make sense chained (find the ids first, then fetch by them).
  guide?: {
    steps: ApiGuideStep[]
    code: string
  }
  endpoints: ApiEndpoint[]
}

export const tokenSteps = [
  {
    title: '세팅에서 API Tokens 열기',
    detail: 'App 정보 메뉴의 세팅으로 이동한 뒤 API Tokens에서 New token을 누릅니다.'
  },
  {
    title: '토큰 이름 입력',
    detail: 'nightly-script, jupyter-analysis처럼 나중에 용도를 구분할 수 있는 label을 입력합니다.'
  },
  {
    title: '토큰 원문 저장',
    detail: '발급된 plaintext token은 한 번만 보입니다. 닫기 전에 안전한 곳에 저장해야 합니다.'
  },
  {
    title: 'Bearer 헤더로 호출',
    detail: '외부 개발 환경에서는 Authorization: Bearer skn_... 헤더를 붙여 /api/* 읽기 endpoint를 호출합니다.'
  }
]

export const authNotes = [
  '토큰은 계정과 같은 읽기 권한을 가집니다. 단, 관리자 화면의 데이터와 장비 파일(FTP)은 토큰으로 열리지 않습니다. 유출되면 세팅의 API Tokens에서 즉시 Revoke 하십시오.',
  '토큰을 코드나 LLM 대화창에 직접 적지 마십시오. 환경 변수 SKEWNONO_TOKEN에 넣고 코드에서는 os.environ["SKEWNONO_TOKEN"]으로 읽습니다.',
  'API는 사용자당 5초에 50회로 rate limit이 걸려 있습니다. 배치 스크립트에서 반복 호출할 때는 호출 사이에 간격을 두십시오. 한도를 넘으면 429가 오고, Retry-After 헤더에 적힌 초만큼 기다린 뒤 다시 보내면 됩니다. 이미지와 AFM처럼 한 화면이 많은 요청을 보내는 일부 경로는 이 한도에서 빠져 있습니다.',
  '토큰 인증 요청은 사용자 활동 점수에는 반영되지 않지만, 운영 로그에는 api_token_id와 함께 남습니다.',
  '토큰으로는 토큰을 발급하거나 폐기할 수 없습니다. 새 토큰을 만들거나 쓰던 토큰을 없앨 때는 세팅의 API Tokens를 직접 여십시오.'
]

export const SETUP_CODE = `import os

import requests

BASE_URL = "${BASE_URL}"
HEADERS = {"Authorization": f"Bearer {os.environ['SKEWNONO_TOKEN']}"}`

export const examples = [
  {
    title: 'Windows — 토큰을 환경 변수에 저장 (한 번만, 저장한 뒤 창을 새로 여십시오)',
    code: 'setx SKEWNONO_TOKEN "skn_your_token"'
  },
  {
    title: 'Mac, Linux — 토큰을 환경 변수에 저장 (지금 연 창에만 적용됩니다)',
    code: 'export SKEWNONO_TOKEN="skn_your_token"'
  },
  {
    title: 'Python — 공통 준비 코드',
    code: SETUP_CODE
  },
  {
    title: 'Python — 데이터 조회',
    code: `resp = requests.get(
    f"{BASE_URL}/cdsem/storage",
    headers=HEADERS,
    params={"fab_name": "M16A,R3"},
    timeout=10,
)
resp.raise_for_status()
rows = resp.json()`
  },
  {
    title: 'Python — pandas DataFrame으로 변환',
    code: `import pandas as pd

df = pd.DataFrame(rows)
print(df.head())`
  },
  {
    title: 'curl',
    code: `BASE_URL="${BASE_URL}"

curl -H "Authorization: Bearer $SKEWNONO_TOKEN" \\
  "$BASE_URL/sem-list"`
  }
]

const TOOL_SLUG_ARG: ApiArg = {
  name: 'tool_slug',
  kind: 'path',
  required: true,
  note: 'cdsem 또는 hvsem'
}

const AFM_TOOL_ARG: ApiArg = {
  name: 'tool',
  kind: 'query',
  required: false,
  note: '/api/afm/tools의 name (MAP608, MAPC01, 5EAP1501). 대소문자 무관. 생략하면 MAP608이므로 다른 장비는 항상 지정하십시오'
}

// Percent-encoded: a raw `#` would be cut off as a URL fragment.
const AFM_EXAMPLE_FILE = '%23261007%23073000%23BSOXCMP_CORRELATION_36PT%23TT032NC.03%23TT032NC%23NA%23.csv'

const AFM_FILENAME_ARG: ApiArg = {
  name: 'filename',
  kind: 'path',
  required: true,
  note: '/api/afm/files 응답 row의 filename. #가 들어 있으므로 반드시 퍼센트 인코딩 (urllib.parse.quote(filename, safe=""))'
}

const AFM_IMAGE_TYPE_NOTE = 'align, tip, capture, tiff 중 하나. 그 외 값은 404'

const FAB_NAME_ARG: ApiArg = {
  name: 'fab_name',
  kind: 'query',
  required: false,
  note: '쉼표로 여러 fab 지정 (예: M16A,R3). 생략하면 전체 fab'
}

const ONE_FAB_NOTE = 'fab 하나 (예: R3). 쉼표로 여러 개를 주면 400'

const ONE_FAB_ARG: ApiArg = { name: 'fab_name', kind: 'query', required: false, note: ONE_FAB_NOTE }

// The same recipe name is a different recipe in each fab, and the name without its
// class half finds nothing.
const RECIPE_NAME_ARG: ApiArg = {
  name: 'recipe_name',
  kind: 'query',
  required: true,
  note: 'class까지 붙은 전체 이름 (예: ADI/ADI_CD_BIAS_001). recipes 응답의 recipe_name, 측정 이력의 full_name과 같은 값'
}

const RECIPE_FAB_ARG: ApiArg = {
  name: 'fab_name',
  kind: 'query',
  required: false,
  note: `${ONE_FAB_NOTE}. 같은 이름이라도 fab마다 내용이 다른 recipe이므로 지정하십시오`
}

const AMAT_SLUG_ARG: ApiArg = {
  name: 'tool_slug',
  kind: 'path',
  required: true,
  note: 'veritysem 또는 provision'
}

const FAMILY_SLUG_ARG: ApiArg = {
  name: 'tool_slug',
  kind: 'path',
  required: true,
  note: 'hvsem, veritysem, provision 중 하나. CD-SEM은 /api/cdsem/device-statistics/* 를 사용'
}

const WINDOW_WEEKS_ARG: ApiArg = {
  name: 'window_weeks',
  kind: 'query',
  required: false,
  note: '몇 주치 측정을 모을지. 1, 2, 3, 4 중 하나이고 기본은 2. 그 외 값은 400'
}

const FAB_REQUIRED_ARG: ApiArg = { name: 'fab_name', kind: 'query', required: true, note: ONE_FAB_NOTE }

const PERIOD_ARGS: ApiArg[] = [
  { name: 'start_date', kind: 'query', required: false, note: 'YYYY-MM-DD. 생략 시 수집 기준일의 14일 전' },
  { name: 'end_date', kind: 'query', required: false, note: 'YYYY-MM-DD, 그날 포함. 생략 시 수집 기준일(데이터가 있는 마지막 날)' }
]

const LOT_CD_ARG: ApiArg = {
  name: 'lot_cd',
  kind: 'query',
  required: false,
  note: '제품을 뜻하는 lot 코드(lot_cd) 하나. 개별 Lot 번호인 lot_id가 아닙니다. 값은 같은 그룹의 devices 응답에서 얻습니다'
}

const LIMIT_ARG: ApiArg = {
  name: 'limit',
  kind: 'query',
  required: false,
  note: '반환 row 수 제한. 생략하거나 0이면 제한 없이 전부'
}

const MSR_PAYLOAD_NOTES = [
  '측정값은 rows[].cd_value이고 parameters에는 count, mean, std(표본 표준편차, n-1), min, max가 미리 계산되어 있습니다. 요약만 필요하면 parameters만 쓰십시오.',
  'cd_value가 null인 row는 측정값이 없는 점입니다. 0으로 바꾸지 말고 빼십시오.',
  'image_only가 true인 MSR은 이미지만 찍은 VeritySEM 실행입니다. cd_value가 모두 null이고 parameters가 비어 있으며, 좌표와 이미지 파일명은 rows에 있습니다. null은 아직 판정되지 않은 것이며 CD 값을 그대로 담습니다.',
  'Provision의 parameter는 CSV 열 이름(DM000)입니다. 무엇을 잰 것인지는 parameter_labels에 있습니다. is_cd가 true인 것만 CD(Dimension)입니다. false이면 cd_value가 모두 null이고 parameters에 없으며, null이면 측정 파일에 Legend가 없어 CD인지 알 수 없는 것입니다. 다른 장비군은 parameter_labels가 비어 있습니다.',
  'parameter 이름이 빈 문자열인 것은 본 측정 전의 준비 측정입니다. 통계에서 빼십시오. count가 1일 때의 std 0은 "안정적"이라는 뜻이 아닙니다.',
  'MSR 한 건이 수백 KB입니다. 응답을 통째로 화면에 출력하거나 LLM 대화에 붙여 넣지 마십시오.'
]

const LOT_CDS_NOTE = '쉼표로 lot_cd 여러 개 (예: R001,R002). 생략하면 전체 제품이라 응답이 매우 큽니다'

const EQP_ID_ARG: ApiArg = {
  name: 'eqp_id',
  kind: 'query',
  required: false,
  note: '쉼표로 여러 장비 지정 (예: ECDX172,ECDX350). 최대 5개이고 넘는 것은 오류 없이 잘리므로 응답의 eqp_ids를 확인하십시오'
}

export const apiGroups: ApiGroup[] = [
  {
    name: '공통',
    description: '토큰 확인, 장비 기준 목록, 서비스 상태입니다. 다른 endpoint에 넣을 장비 ID(eqp_id)와 fab 이름(fab_name)은 여기 sem-list에서 얻습니다.',
    icon: 'i-lucide-server',
    endpoints: [
      {
        method: 'GET',
        path: '/api/me',
        summary: '토큰의 주인이 누구인지 반환합니다. 토큰이 제대로 동작하는지 처음 확인할 때 쓰십시오.',
        args: [],
        response: '{ user_id, identity_source, is_admin, member, verified }',
        notes: ['identity_source가 token이면 토큰으로 인증된 것입니다. 토큰이 틀리면 401 invalid_token이 옵니다.'],
        example: { path: '/me' }
      },
      {
        method: 'GET',
        path: '/api/health/services',
        summary: 'OpenSearch, Redis, MinIO 같은 백엔드 의존 서비스 상태를 반환합니다.',
        args: [],
        response: 'ServicesHealthResponse',
        example: { path: '/health/services' }
      },
      {
        method: 'GET',
        path: '/api/health/data-mode',
        summary: '기능 하나가 지금 실제 사내 데이터를 주는지, 개발용 mock 데이터를 주는지 알려 줍니다. 보고서를 만들기 전에 확인하면 좋습니다.',
        args: [
          { name: 'feature', kind: 'query', required: true, note: '기능 이름 (예: sem_list, meas_hist, msr_file, storage, recipe_tat, fail_issue, afm). 없는 이름은 404' }
        ],
        response: '{ feature, provider } — mock이면 지어낸 데이터, office이면 사내 데이터에 연결된 기능',
        notes: ['기능 단위의 답입니다. hardware는 office여도 연결되지 않은 service만 mock으로 답할 수 있으니, 보고서에 쓰기 전에 화면의 값과 비교하십시오.'],
        example: { path: '/health/data-mode', query: { feature: 'meas_hist' } }
      },
      {
        method: 'GET',
        path: '/api/sem-list',
        summary: '스큐노노가 데이터를 받는 E-Beam 장비 목록입니다. CD-SEM, HV-SEM, VeritySEM, Provision이 모두 들어 있고 장비마다 fab, model, vendor, IP, 접속 상태를 담습니다.',
        args: [],
        response: 'SemListRow[]',
        notes: [
          'fab_name(M16A, R3)이 세부 fab이고 fac_id(M16, R3)는 그 상위 묶음입니다. 다른 endpoint의 fab_name에는 fab_name 값을 넣으십시오.',
          '장비군은 eqp_model_cd 앞부분으로 구분합니다. CG·GT는 CD-SEM, TP는 HV-SEM, VERITY는 VeritySEM, PROVISION은 Provision입니다. eqp_id로는 구분할 수 없습니다.',
          '아직 연결되지 않은 장비는 여기에 없고 /api/sem-list/pending에 있습니다. fab의 전체 장비 수가 필요하면 둘을 더하되 나눠서 적으십시오.',
          'available은 스큐노노가 장비 데이터에 접속할 수 있는지(On, Off)입니다. 장비의 가동 여부가 아닙니다. updt_dt는 갱신 시각이 아니라 장비가 fab에 처음 들어온 시각입니다.'
        ],
        example: { path: '/sem-list' }
      },
      {
        method: 'GET',
        path: '/api/sem-list/pending',
        summary: '장비 대장에는 있지만 스큐노노와 아직 연결되지 않은 장비 목록입니다. 방화벽이 열리지 않았거나 데이터 경로가 확인되지 않은 경우입니다.',
        args: [],
        response: 'PendingToolRow[]',
        notes: ['장비 고장이라는 뜻이 아닙니다. 새로 설치된 장비는 처음에 여기에 있습니다. 여기 있는 장비는 sem-list에 나오지 않습니다.'],
        example: { path: '/sem-list/pending' }
      },
      {
        method: 'GET',
        path: '/api/announcements',
        summary: '홈 화면 공지 목록을 반환합니다.',
        args: [],
        response: 'Announcement[]',
        example: { path: '/announcements' }
      }
    ]
  },
  {
    name: 'E-Beam Storage / Hardware',
    description: '장비의 저장 공간, 실시간 알람, hardware 점검 데이터입니다.',
    icon: 'i-lucide-hard-drive',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/storage',
        summary: '장비별 저장 공간 사용량과 recipe 개수를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG],
        response: 'StorageRow[]',
        notes: ['total, used, avail, percent는 단위가 붙은 문자열입니다. 수집에 실패한 장비는 빈 문자열이므로 숫자로 바꾸기 전에 걸러 내십시오.'],
        example: { path: '/cdsem/storage', query: { fab_name: 'M16A,R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/ppid-unavailable',
        summary: 'PPID(recipe) 목록을 읽지 못한 장비와 며칠째인지를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG],
        response: 'PpidUnavailableSnapshot',
        example: { path: '/hvsem/ppid-unavailable' }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/live-alarm',
        summary: '최근 20분 동안 발생한 align fail과 measurement fail 알람을 반환합니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'fab_name', kind: 'query', required: true, note: '쉼표로 여러 fab 지정 (예: M16A,R3). 생략하면 400' }
        ],
        response: 'LiveAlarmPayload — 알람은 events 배열. 알람마다 id, occurred_at(+09:00), eqp_id, kind, alid, alarm_name, recipe_id, lot_id. 없는 값은 빈 문자열',
        notes: [
          '지난 알람을 조회하는 endpoint가 아닙니다. 20분이 지난 알람은 사라지므로 기록이 필요하면 주기적으로 호출해 직접 저장하십시오. id가 같으면 같은 알람입니다.',
          '서버가 결과를 20초 동안 재사용하므로 그보다 자주 호출해도 새 알람은 오지 않습니다. 30초에서 60초 간격이면 충분합니다.',
          'feed_status가 live가 아니면 알람이 0건이어도 "알람 없음"이 아닙니다. stale은 갱신이 멈춘 상태, not_configured는 연결되지 않은 fab입니다.',
          'kind는 align(정렬 실패) 또는 meas(측정 실패)이고, 정확한 원인은 alid와 alarm_name에 있습니다.'
        ],
        example: { path: '/cdsem/live-alarm', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/hardware/{eqp_id}/{service}',
        summary: 'CD-SEM/HV-SEM 장비 하나의 BSM, FDC, BM/PM 같은 hardware 점검 데이터를 반환합니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'eqp_id', kind: 'path', required: true, note: '장비 ID (sem-list의 eqp_id)' },
          { name: 'service', kind: 'path', required: true, note: 'bsm, reso-center, fdc, fdc-fleet(fab 전체 장비의 FDC 요약), mdc, sce, bm-pm, sharpness 중 하나. HV-SEM은 fdc, mdc, bm-pm만 됩니다' },
          ONE_FAB_ARG,
          { name: 'start', kind: 'query', required: false, note: 'ISO-8601 시각 (KST). 생략 시 end의 30일 전' },
          { name: 'end', kind: 'query', required: false, note: 'ISO-8601 시각 (KST). 생략 시 현재 시각' }
        ],
        response: 'HardwarePayload — 시계열 원본은 docs 배열, mdc와 sce의 설정값은 settings, bm-pm 이력은 tables',
        notes: [
          '제공하지 않는 service도 200으로 답합니다. available이 false이면 데이터가 없는 것이 아니라 제공하지 않는 것이고, 이유는 summary에 있습니다.',
          'docs에 담기는 필드는 service마다 다릅니다. 처음 한 번은 기간을 짧게 잡아 실제 필드를 확인하십시오.',
          'fdc는 30일이면 만 건이 넘습니다. start와 end로 기간을 나눠 받으십시오.'
        ],
        example: { path: '/cdsem/hardware/ECDX172/bsm', query: { fab_name: 'R3' }, timeout: 30 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/hardware/{eqp_id}/hw-monitor',
        summary: 'VeritySEM과 Provision 장비 하나의 H/W 모니터 추세를 반환합니다. 10분 간격이고 한 번에 항목 하나씩 받습니다.',
        args: [
          AMAT_SLUG_ARG,
          { name: 'eqp_id', kind: 'path', required: true, note: '장비 ID (sem-list의 eqp_id)' },
          { name: 'family', kind: 'query', required: false, note: '항목 묶음. 응답 families의 family 값. 생략하면 첫 번째 묶음' },
          { name: 'param', kind: 'query', required: false, note: '항목 이름. 응답 families[].params[].name 값. 생략하면 첫 번째 항목' },
          { name: 'start', kind: 'query', required: false, note: 'ISO-8601 시각 (KST). 생략 시 end의 7일 전. 기간이 31일을 넘으면 400' },
          { name: 'end', kind: 'query', required: false, note: 'ISO-8601 시각 (KST). 생략 시 현재 시각' }
        ],
        response: 'HwMonitorPayload — families에 볼 수 있는 항목, points에 고른 항목의 시계열',
        notes: [
          '먼저 family와 param 없이 호출해 families를 확인한 뒤 원하는 항목을 지정하십시오.',
          '없는 family나 param을 주면 오류 없이 첫 번째 항목이 옵니다. 응답의 family와 param이 요청과 같은지 확인하십시오.',
          'kind가 numeric인 항목은 avg, min, max를, state인 항목은 last와 changes를 봅니다.'
        ],
        example: { path: '/veritysem/hardware/MCD158/hw-monitor' }
      }
    ]
  },
  {
    name: 'Recipe Search',
    description: 'CD-SEM/HV-SEM recipe의 목록, 내용, 장비별 보유 현황입니다. recipe 이름은 ADI/ADI_CD_BIAS_001처럼 class까지 붙은 전체 이름을 쓰고, 같은 이름이라도 fab마다 내용이 다르므로 fab_name을 함께 넣으십시오.',
    icon: 'i-lucide-search-code',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/recipes',
        summary: 'CD-SEM/HV-SEM recipe 목록을 fab 기준으로 조회합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG],
        response: '{ tool_type, fab_names, total, rows: { recipe_name, fab_name }[] }',
        notes: ['fab 하나에 수만 건이라 응답이 몇 MB입니다. 서버에 이름 검색 기능은 없으니 한 번 받아 저장해 두고 그 안에서 찾으십시오.'],
        example: { path: '/cdsem/recipe-search/recipes', query: { fab_name: 'R3' }, timeout: 60 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/recipe-detail',
        summary: 'recipe 하나의 내용을 통째로 반환합니다. parameter 목록이나 측정 위치만 필요하면 아래의 더 가벼운 endpoint를 쓰십시오.',
        args: [
          TOOL_SLUG_ARG,
          RECIPE_NAME_ARG,
          RECIPE_FAB_ARG
        ],
        response: 'RecipeDetailResponse — wafer_mp_info(측정 위치), wafer_align_info(align point), idp_image_info(parameter), locator(장비 안의 위치)',
        notes: [
          '장비에서 recipe 파일을 직접 받아 옵니다. 여러 recipe를 살펴볼 때는 장비에 접속하지 않는 measurement-locations를 쓰십시오.',
          '실패하면 404가 아니라 502로 답하며 메시지로 구분합니다. "No .idp location"은 recipe를 찾지 못한 것이니 이름과 fab을 확인하고, "none served the .idp"는 장비에서 파일을 받지 못한 것이니 나중에 다시 하십시오. parameters, measurement-points, param-info도 같습니다.'
        ],
        example: { path: '/cdsem/recipe-search/recipe-detail', query: { recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/parameters',
        summary: 'recipe의 parameter(idp_image_info) row 목록과 row·parameter 개수를 반환합니다. 호출할 때마다 장비에서 recipe 파일을 받으므로 반복 호출하지 마십시오. 여러 recipe는 measurement-locations로 받으십시오.',
        args: [
          TOOL_SLUG_ARG,
          RECIPE_NAME_ARG,
          RECIPE_FAB_ARG
        ],
        response: 'ParameterListResponse',
        example: { path: '/cdsem/recipe-search/parameters', query: { recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/measurement-points',
        summary: '해당 parameter의 측정 위치(wafer_mp_info) row만 필터링해 반환합니다. 호출할 때마다 장비에서 recipe 파일을 받습니다. parameter마다 부르지 말고 recipe-detail이나 measurement-locations를 한 번 불러 직접 거르십시오.',
        args: [
          TOOL_SLUG_ARG,
          RECIPE_NAME_ARG,
          { name: 'parameter', kind: 'query', required: true, note: 'parameters 응답의 Parameter 값' },
          RECIPE_FAB_ARG
        ],
        response: 'MeasurementPointsResponse',
        example: {
          path: '/cdsem/recipe-search/measurement-points',
          query: { recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3', parameter: 'Para_18' }
        }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/measurement-locations',
        summary: 'recipe의 parameter row 전체와 측정 위치(wafer_mp_info) 전체를 한 번에 반환합니다. 장비가 아니라 IDP 버전 index(cdsem_idp_ver / hvsem_idp_ver)의 최신 버전을 읽으므로 장비 접속 없이 recipe 단위로 반복 호출할 수 있습니다. version과 modified가 어느 버전인지 알려 줍니다.',
        args: [
          TOOL_SLUG_ARG,
          RECIPE_NAME_ARG,
          { name: 'fab_name', kind: 'query', required: false, note: 'fab 이름 하나 (예: R3). 생략하면 fab에 관계없이 가장 높은 버전' }
        ],
        response: 'RecipeLocationsResponse',
        example: { path: '/cdsem/recipe-search/measurement-locations', query: { recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/param-info',
        summary: 'parameter의 AMP, AF/PR, 이미지별 빔 조건을 반환합니다. 같은 parameter가 여러 row에 걸쳐 있으면 occurrences 배열로 모두 내려갑니다(200건 상한, 초과 시 truncated=true와 total_occurrences로 알려 줍니다). 장비 FTP를 읽으므로 occurrence당 최대 5개 파일을 조회합니다.',
        args: [
          TOOL_SLUG_ARG,
          RECIPE_NAME_ARG,
          { name: 'parameter', kind: 'query', required: true, note: 'parameters 응답의 Parameter 값' },
          {
            name: 'include',
            kind: 'query',
            required: false,
            note: 'amp, af_pr, images 중 쉼표로 지정. 생략하면 전체입니다. 제외한 항목은 장비 파일을 읽지 않으므로 호출이 가벼워집니다'
          },
          RECIPE_FAB_ARG
        ],
        response: 'ParamInfoResponse',
        example: {
          path: '/cdsem/recipe-search/param-info',
          query: { recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3', parameter: 'Para_18', include: 'amp' }
        }
      },
      {
        method: 'POST',
        path: '/api/{tool_slug}/recipe-search/param-detail',
        summary: '여러 (recipe, parameter) 조합의 원본 폴더 설정을 한 번에 조회합니다. locator와 img_* slot 값을 직접 넘겨야 하므로, 단건 조회는 param-info가 더 간단합니다.',
        args: [
          TOOL_SLUG_ARG,
          {
            name: 'items',
            kind: 'body',
            required: true,
            note: '[{ locator, parameter, slots }] — 최대 200건. locator와 slots는 parameters 응답에서 얻습니다'
          }
        ],
        response: 'ParamDetailResponse[]',
        example: {
          path: '/cdsem/recipe-search/param-detail',
          body: {
            items: [{
              locator: { eqp_ip: '10.1.2.3', class_name: 'CLS', idw: 'IDW_A', idp: 'IDP_B' },
              parameter: 'Para_18',
              slots: { img_meas2: 'PRMS0000' }
            }]
          }
        }
      },
      {
        method: 'POST',
        path: '/api/{tool_slug}/recipe-search/registry-check',
        summary: 'Redis 레시피 레지스트리가 각 recipe의 .idp 위치를 아는지 확인합니다. 일간 갱신되는 /recipes 목록에 없다는 이유로 열어 보기를 막지 않기 위한 확인용입니다.',
        args: [
          TOOL_SLUG_ARG,
          {
            name: 'recipes',
            kind: 'body',
            required: true,
            note: '[{ recipe_name, fab_name }] — 최대 200건. 응답 results는 요청과 같은 순서입니다'
          }
        ],
        response: 'RegistryCheckResponse',
        example: {
          path: '/cdsem/recipe-search/registry-check',
          body: { recipes: [{ recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3' }] }
        }
      },
      {
        method: 'POST',
        path: '/api/{tool_slug}/recipe-search/compare',
        summary: '여러 recipe의 parameter 설정을 한 번에 받아 비교합니다. 같은 이름의 recipe를 fab끼리 비교할 때도 씁니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'recipes', kind: 'body', required: true, note: '[{ recipe_name, fab_name }] — 최대 200건. 이름은 class까지 붙은 전체 이름' }
        ],
        response: 'RecipeCompareResponse — recipes[].parameters에 설정값',
        notes: ['열지 못한 recipe는 요청을 실패시키지 않고 missing에 이유와 함께 담깁니다. 비교하기 전에 missing이 비었는지 확인하십시오.'],
        example: {
          path: '/cdsem/recipe-search/compare',
          body: { recipes: [{ recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3' }, { recipe_name: 'DEF/DEF_REVIEW_001', fab_name: 'R3' }] },
          timeout: 60
        }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/align-images',
        summary: 'recipe의 align 기준 이미지(OM, SEM) 목록과 촬영 조건을 반환합니다. 이미지 파일은 응답의 locator와 name을 recipe-image에 넣어 받습니다.',
        args: [
          TOOL_SLUG_ARG,
          RECIPE_NAME_ARG,
          RECIPE_FAB_ARG,
          { name: 'eqp_id', kind: 'query', required: false, note: '이 장비가 가진 이미지를 우선 찾습니다' }
        ],
        response: 'AlignImagesResponse',
        notes: ['eqp_id를 지정했는데 from_requested_tool이 false이면 다른 장비의 이미지입니다. 장비마다 recipe 버전이 다를 수 있습니다.'],
        example: { path: '/cdsem/recipe-search/align-images', query: { recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3' }, timeout: 60 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/align-detail',
        summary: 'wafer align point별 이미지, 빔 조건, AF/PR 설정을 한 번에 반환합니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'eqp_ip', kind: 'query', required: true, note: 'recipe-detail 응답 locator의 eqp_ip' },
          { name: 'class_name', kind: 'query', required: true, note: 'locator의 class_name' },
          { name: 'idw', kind: 'query', required: true, note: 'locator의 idw' },
          { name: 'idp', kind: 'query', required: true, note: 'locator의 idp' },
          { name: 'p_numbers', kind: 'query', required: true, note: '쉼표로 구분한 P.No 정수 목록 (최대 200개)' }
        ],
        response: 'AlignDetailResponse',
        notes: ['P.No는 recipe-detail 응답의 wafer_align_info에 있습니다.'],
        example: {
          path: '/cdsem/recipe-search/align-detail',
          query: {
            eqp_ip: '10.1.2.3', class_name: 'CLS', idw: 'IDW_A', idp: 'IDP_B', p_numbers: '1,2'
          }
        }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/recipe-image',
        summary: '원본 recipe 이미지 1장을 바이트로 반환합니다. JSON이 아니라 이미지 응답이며, 파일명은 param-info나 param-detail의 images에서 얻습니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'eqp_ip', kind: 'query', required: true, note: 'locator의 eqp_ip' },
          { name: 'class_name', kind: 'query', required: true, note: 'locator의 class_name' },
          { name: 'idw', kind: 'query', required: true, note: 'locator의 idw' },
          { name: 'idp', kind: 'query', required: true, note: 'locator의 idp' },
          { name: 'name', kind: 'query', required: true, note: '이미지 파일명 (최대 256자)' }
        ],
        response: 'image/jpeg | image/tiff — 응답의 Content-Type을 보고 확장자를 정하십시오',
        example: {
          path: '/cdsem/recipe-search/recipe-image',
          query: {
            eqp_ip: '10.1.2.3', class_name: 'CLS', idw: 'IDW_A', idp: 'IDP_B', name: 'IMMP0004.jpeg'
          },
          read: `from pathlib import Path

Path("IMMP0004.jpeg").write_bytes(resp.content)`
        }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/lateral',
        summary: 'fab 안의 장비마다 이 recipe를 갖고 있는지, 어느 버전인지 반환합니다. 버전이 뒤처진 장비를 찾을 때 씁니다.',
        args: [
          TOOL_SLUG_ARG,
          RECIPE_NAME_ARG,
          RECIPE_FAB_ARG
        ],
        response: 'LateralRecipeResponse — rows가 장비 한 대씩',
        notes: [
          'recipe_ready가 false이고 recipe_unverified가 true이면 "없다"가 아니라 마지막 점검에서 장비에 접속하지 못해 "확인하지 못했다"는 뜻입니다.',
          'recipe_version은 추정값일 수 있습니다. 버전 기록이 없어도 최근에 이 recipe로 측정한 장비는 최신 버전으로 채워지고, 그 표시는 응답에 없습니다. 최신 버전인지 확정해야 하면 장비에서 직접 확인하십시오.',
          'recipe_ready가 true인데 recipe_version이 null이면 갖고 있지만 버전을 모르는 장비입니다.'
        ],
        example: { path: '/cdsem/recipe-search/lateral', query: { recipe_name: 'ADI/ADI_CD_BIAS_001', fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/meas-hist',
        summary: 'tool_type, fab_name, recipe_name 기준 measurement history를 조회합니다.',
        args: [
          { name: 'tool_type', kind: 'query', required: false, note: 'cd-sem, hv-sem, provision, veritysem 중 하나' },
          ONE_FAB_ARG,
          { name: 'recipe_name', kind: 'query', required: false, note: 'recipe 이름으로 필터' }
        ],
        response: 'MeasHistResponse',
        notes: ['페이지를 나누지 않고 최대 10,000건을 한 번에 보냅니다. 스크립트에서는 기간, lot, 장비로 좁히고 나눠 받을 수 있는 /api/meas-hist/search를 쓰십시오.'],
        example: { path: '/meas-hist', query: { tool_type: 'cd-sem', fab_name: 'R3', recipe_name: 'ADI/ADI_CD_BIAS_001' }, timeout: 30 }
      }
    ]
  },
  {
    name: 'Skewvoir',
    description: '스큐보아가 쓰는 MSR 측정 데이터입니다. 측정 이력(meas_hist)을 검색해 MSR 파일 이름(msr)을 얻고, 그 이름으로 파싱된 JSON, MinIO에 저장된 원본(raw .MSR / pickle), 장비 이미지를 가져갈 수 있습니다.',
    icon: 'i-lucide-eye',
    guide: {
      steps: [
        {
          title: '측정 이력에서 MSR 찾기',
          detail: '/api/meas-hist/search에 fab, 장비(eq), recipe, lot, 기간(from/to)을 넣어 측정 이력을 검색합니다. 응답 rows의 각 row가 측정 1건이고, row의 msr 값이 MSR 파일 이름입니다. 스큐보아 화면의 검색창과 같은 조건입니다.'
        },
        {
          title: '페이지를 넘기며 MSR 목록 모으기',
          detail: '한 번에 최대 500 row(limit)까지 옵니다. offset을 늘려 total만큼 모으십시오. 한 검색에서 꺼낼 수 있는 row는 최대 10,000건이며, 넘으면 capped가 true이므로 기간이나 조건을 좁혀 나눠 받으십시오. 측정 이력은 최근 60일만 보관됩니다.'
        },
        {
          title: '필요한 형태로 받기',
          detail: 'Lot 하나의 CD 통계만 필요하면 이 순서 대신 /api/meas-hist/lot-parameter 하나로 됩니다. 측정점 전체나 FDC까지 필요하면 /api/msr-files(파싱된 JSON, 최대 200건), 장비가 쓴 원본 파일이 필요하면 /api/msr-files/download(zip, 최대 100건)를 씁니다. 목록이 더 길면 그 크기로 나눠 호출합니다. row의 class_name, total_images를 함께 넘기면 조회가 정확해지지만 생략해도 됩니다.'
        },
        {
          title: '받지 못한 MSR 확인하기',
          detail: '원본은 보존 기간이 지나면 지워집니다. 측정 이력에 있어도 원본이 없을 수 있으므로, zip 안 _skipped.json에서 404(기록 없음)·410(보존 기간 만료)으로 빠진 MSR을 확인하십시오.'
        }
      ],
      code: `import io
import json
import zipfile
from datetime import date, timedelta

# 1) 측정 이력 검색 — 조건은 반복해서 여러 값을 줄 수 있습니다 (예: "fab": ["M16A", "R3"])
today = date.today()
params = {
    "tool_type": "cd-sem",
    "fab": "R3",
    "recipe": "ADI/ADI_CD_BIAS_001",
    "from": (today - timedelta(days=7)).isoformat(),
    "to": today.isoformat(),
    "limit": 500,
}
rows, offset = [], 0
while True:
    resp = requests.get(
        f"{BASE_URL}/meas-hist/search",
        headers=HEADERS,
        params={**params, "offset": offset},
        timeout=30,
    )
    resp.raise_for_status()
    page = resp.json()
    rows += page["rows"]
    offset += len(page["rows"])
    if not page["rows"] or offset >= min(page["total"], 10000):
        break
if page["capped"]:
    print(f"{page['total']}건 중 10,000건만 받았습니다 — 기간을 나눠 다시 검색하십시오")

# 2) MSR 파일 이름 모으기 (msr 이 빈 row 는 원본이 없는 측정입니다)
msrs = sorted({row["msr"] for row in rows if row["msr"]})
print(f"측정 {len(rows)}건, MSR {len(msrs)}개")

# 3) 원본을 100건씩 zip 으로 받아 풀기 (kind="pkl" 이면 후처리 pickle)
skipped = []
for i in range(0, len(msrs), 100):
    resp = requests.post(
        f"{BASE_URL}/msr-files/download",
        headers=HEADERS,
        json={"msrs": msrs[i:i + 100], "kind": "raw"},
        timeout=120,
    )
    resp.raise_for_status()
    with zipfile.ZipFile(io.BytesIO(resp.content)) as archive:
        skipped += json.loads(archive.read("_skipped.json"))
        archive.extractall("msr_raw")

print(f"받지 못한 MSR {len(skipped)}개:", skipped[:5])`
    },
    endpoints: [
      {
        method: 'GET',
        path: '/api/meas-hist/lot-parameter',
        summary: 'Lot 하나를 측정한 CD 값을 측정마다 한 줄로 반환합니다. 측정 이력 검색과 MSR 파일 읽기를 서버가 대신하므로, 숫자만 필요하면 search와 msr-files 대신 이것 하나로 됩니다. 장비군 네 가지를 모두 찾습니다.',
        args: [
          { name: 'lot', kind: 'query', required: true, note: 'Lot 번호(lot_id) 전체 하나 (예: RJKT259738). 제품 코드(lot_cd)는 안 됩니다' },
          { name: 'from', kind: 'query', required: false, note: 'YYYY-MM-DD (KST). 생략하면 to까지 7일. from만 주면 그날부터 7일(오늘까지)' },
          { name: 'to', kind: 'query', required: false, note: 'YYYY-MM-DD (KST), 그날 포함. 생략하면 오늘. 한 번에 최대 7일이고 넘으면 400' },
          { name: 'recipe', kind: 'query', required: false, note: 'class까지 적은 전체 이름, 정확히 일치. 생략했는데 여러 개면 choose_recipe로 목록이 옵니다' },
          { name: 'parameter', kind: 'query', required: false, note: 'parameter 이름, 정확히 일치. 생략했는데 여러 개면 choose_parameter로 목록이 옵니다' },
          { name: 'fab', kind: 'query', required: false, note: ONE_FAB_NOTE },
          { name: 'tool_type', kind: 'query', required: false, note: 'cd-sem, hv-sem, provision, veritysem 중 하나. 생략하면 네 가지 모두 (search와 다릅니다)' },
          { name: 'eq', kind: 'query', required: false, note: '장비 ID 하나' },
          { name: 'view', kind: 'query', required: false, note: 'summary(기본, 측정마다 통계 한 줄) 또는 rows(측정 하나의 측정점). rows에는 msr이 필요하고 기간은 생략해도 됩니다' },
          { name: 'msr', kind: 'query', required: false, note: 'view=rows일 때만. summary 응답 items의 msr' },
          { name: 'offset', kind: 'query', required: false, note: '건너뛸 수. 앞 응답의 next_offset을 그대로 넣습니다' },
          { name: 'limit', kind: 'query', required: false, note: 'summary는 기본 25, 최대 200건. rows는 기본이자 최대가 500점' }
        ],
        response: '{ status, recipe, parameter, items, rows, recipes, parameters, ranges, coverage, next_offset, warnings, … } — items는 측정마다 한 줄(measured_at, eqp_id, count, mean, std, min, max), rows는 view=rows일 때의 측정점({ sequence, chip_number, cd_value }), recipes는 { fab_name, tool_type, recipe, measurements, eqp_ids }[], parameters는 { parameter, msr_count, valid_count }[]',
        notes: [
          'status를 먼저 보십시오. ok는 이번 페이지의 측정마다 값을 하나씩 받았다는 뜻입니다. 그 밖에는 숫자가 없거나 빠진 것이 있고, 이유는 warnings에 한국어로 있습니다.',
          'choose_recipe, choose_parameter는 오류가 아니라 되묻는 답입니다. recipes나 parameters에서 골라 다시 호출하십시오. 이름이 비슷한 것을 대신 쓰지 않습니다. 후보가 하나뿐이면 묻지 않고 진행하며, 고른 이름은 응답의 recipe와 parameter에 있습니다.',
          'no_measurement는 찾아본 기간에 측정이 없다는 뜻, retention_expired는 보관 기간(data_until부터 거꾸로 60일)이 지났다는 뜻, not_yet_available은 아직 수집되지 않았다는 뜻입니다. data_until은 장비군마다 다르며 ranges에 있습니다. too_many는 10,000건이 넘어 답할 수 없으니 조건을 좁히라는 뜻입니다.',
          'partial은 이번 페이지에 값을 받지 못한 측정이 있다는 뜻입니다. coverage의 file_missing, unreadable, parameter_missing, no_valid_value를 보고서에 함께 적으십시오. coverage의 history와 msr은 전체 건수이고 나머지는 이번 페이지의 건수입니다.',
          'next_offset이 null이 아니면 남은 것이 있습니다. summary에서는 측정, rows에서는 측정점입니다. null이 될 때까지 반복하십시오.',
          'std는 표본 표준편차(n-1)이고 측정점이 하나면 null입니다. unit은 parameter 이름으로 정한 값이며 모르는 이름은 nm로 나옵니다.',
          '측정마다 파일을 하나씩 읽으므로 limit이 크면 오래 걸립니다. timeout을 넉넉히 두십시오.'
        ],
        example: {
          path: '/meas-hist/lot-parameter',
          query: { lot: 'RJKT259738', from: '2026-05-04', to: '2026-05-10', recipe: 'ADI/ADI_CD_BIAS_001', parameter: 'CD_BOTTOM' },
          timeout: 120
        }
      },
      {
        method: 'GET',
        path: '/api/meas-hist/search',
        summary: '측정 이력을 검색해 MSR 목록을 찾습니다. 스큐보아 검색창이 쓰는 endpoint입니다. tool_type, fab, model, eq, recipe, lot, msr, q는 여러 번 주면 OR, 서로 다른 조건끼리는 AND로 묶입니다. from, to, offset, limit은 한 번만 줄 수 있고 두 번 주면 400입니다. 최신 측정이 먼저 옵니다. 아래 목록에 없는 인자도 400으로 거절합니다 — 인자 이름(lot, eq, fab, recipe)은 응답 row의 필드 이름(lot_id, eqp_id, fab_name, recipe_name)과 다릅니다.',
        args: [
          { name: 'tool_type', kind: 'query', required: false, note: 'cd-sem, hv-sem, provision, veritysem. 반복하면 그 계열들을 함께 검색합니다. 생략하면 cd-sem과 hv-sem만 검색합니다 — Provision과 VeritySEM 측정은 tool_type을 지정해야 나옵니다' },
          { name: 'fab', kind: 'query', required: false, note: 'fab 이름 (예: M16A, R3). 반복 가능' },
          { name: 'eq', kind: 'query', required: false, note: '장비 ID (sem-list의 eqp_id). 반복 가능' },
          { name: 'model', kind: 'query', required: false, note: '장비 모델 (eqp_model_cd). 반복 가능' },
          { name: 'recipe', kind: 'query', required: false, note: 'recipe 이름의 일부. 이름이 정확히 같은 측정이 먼저 옵니다. 반복 가능' },
          { name: 'lot', kind: 'query', required: false, note: 'lot_id. 반복 가능' },
          { name: 'msr', kind: 'query', required: false, note: 'MSR 파일 이름으로 정확히 찾기. 반복 가능' },
          { name: 'q', kind: 'query', required: false, note: '어느 필드인지 모를 때 쓰는 자유 검색어 (부분 일치)' },
          { name: 'from', kind: 'query', required: false, note: 'YYYY-MM-DD. 생략 시 보관 기간(60일)의 시작. 날짜로 읽을 수 없거나 from이 to보다 늦으면 400' },
          { name: 'to', kind: 'query', required: false, note: 'YYYY-MM-DD, 그날 하루 전체 포함. 생략 시 수집 기준일(응답의 range.anchor)이며 오늘과 다를 수 있습니다' },
          { name: 'offset', kind: 'query', required: false, note: '건너뛸 row 수. 기본 0' },
          { name: 'limit', kind: 'query', required: false, note: '페이지 크기. 기본 50, 최대 500' }
        ],
        response: '{ total, capped, offset, limit, range, out_of_retention, recipe_names, rows: MeasHistRow[] } — row에 msr, class_name, total_images, eqp_ip, eqp_id, lot_id, recipe_name, timestamp, msr_check 등이 담깁니다. recipe_names는 recipe를 넣어 검색했을 때만 채워지는, 조건에 맞은 recipe 이름 목록입니다',
        notes: [
          'timestamp, start_time, end_time은 끝에 Z가 붙어 있어도 한국 시각(KST)입니다. 9시간을 더하지 마십시오. 측정 시각 하나만 필요하면 대표 시각인 timestamp를 쓰십시오(보통 end_time과 같습니다).',
          'fail_ratio는 퍼센트입니다. 4.57은 4.57%이고 457%가 아닙니다.',
          '측정 실패는 msr_check가 아니라 fail_ratio로 판단합니다. fail_ratio가 15를 넘으면 measurement fail이고, align_fail이 Fail이면 align fail입니다. msr이 빈 row가 있으면 파일을 받을 때 빼십시오.',
          'capped가 true이면 10,000건까지만 꺼낼 수 있고 그 뒤 offset은 total이 남아 있어도 빈 페이지입니다. 기간이나 장비를 나눠 다시 검색하고, 그래도 넘으면 "일부만 받았다"고 적으십시오.',
          '기간을 나눠 받은 결과를 합칠 때는 msr이 같은 row를 하나로 줄이십시오. 자정 정각의 측정은 앞뒤 기간에 모두 나옵니다.',
          'recipe는 부분 일치라 ADI_CD_BIAS_00을 넣으면 ..._001과 ..._009가 함께 옵니다. recipe 하나만 필요하면 받은 row의 full_name을 정확히 비교하십시오.',
          'total이 0이면 "측정이 없었다"고 쓰기 전에 range와 out_of_retention을 확인하십시오. out_of_retention이 true이면 보관 기간을 벗어난 조회입니다.'
        ],
        example: {
          path: '/meas-hist/search',
          query: { tool_type: 'cd-sem', fab: 'R3', recipe: 'ADI/ADI_CD_BIAS_001', limit: '500' },
          timeout: 30,
          read: `page = resp.json()
msrs = [row["msr"] for row in page["rows"] if row["msr"]]
print(page["total"], msrs[:5])`
        }
      },
      {
        method: 'GET',
        path: '/api/meas-hist/facets',
        summary: '측정 이력에 실제로 있는 fab, 장비 모델, 장비 ID와 각각의 측정 건수를 반환합니다. search에 넣을 값을 모를 때 먼저 호출하십시오.',
        args: [
          { name: 'tool_type', kind: 'query', required: false, note: 'cd-sem, hv-sem, provision, veritysem. 반복 가능. 생략하면 cd-sem과 hv-sem' }
        ],
        response: 'MeasHistFacetsResponse — anchor는 데이터가 있는 마지막 날, retention_days는 보관 일수',
        example: { path: '/meas-hist/facets', query: { tool_type: 'cd-sem' }, timeout: 30 }
      },
      {
        method: 'GET',
        path: '/api/meas-hist/window',
        summary: '장비 하나가 어떤 시각의 앞뒤 30분 동안 무엇을 측정했는지 반환합니다. 알람이나 hardware 이상이 난 시각의 측정을 찾을 때 씁니다.',
        args: [
          { name: 'eqp_id', kind: 'query', required: true, note: '장비 ID (sem-list의 eqp_id)' },
          { name: 'at', kind: 'query', required: true, note: 'ISO-8601 시각. 오프셋이 없으면 KST로 읽습니다 (예: 2026-05-09T13:13:00)' }
        ],
        response: 'MeasHistWindowResponse',
        example: { path: '/meas-hist/window', query: { eqp_id: 'ECDX729', at: '2026-05-09T13:13:00' }, timeout: 30 }
      },
      {
        method: 'GET',
        path: '/api/msr-file',
        summary: 'MSR 하나의 pickle을 파싱한 JSON을 반환합니다 — 측정 row, parameter 요약, FDC, exe_detail_info, 응답의 eqp_ip(이미지 조회에 필요)까지 담깁니다.',
        args: [
          { name: 'msr', kind: 'query', required: true, note: 'MSR 파일 이름 — /api/meas-hist/search 응답 row의 msr' },
          { name: 'class_name', kind: 'query', required: false, note: '같은 row의 class_name' },
          { name: 'total_images', kind: 'query', required: false, note: '같은 row의 total_images (정수)' }
        ],
        response: 'MsrFileResponse — rows가 측정점 하나씩, parameters가 parameter별 통계',
        notes: MSR_PAYLOAD_NOTES,
        example: { path: '/msr-file', query: { msr: '20260509_ADI_CD_BIAS_001_RJKT259738_ECDX729' }, timeout: 30 }
      },
      {
        method: 'POST',
        path: '/api/msr-files',
        summary: '여러 MSR의 파싱된 JSON을 한 번에 조회합니다. 요청 1회로 처리되므로 MSR마다 /api/msr-file을 부르는 것보다 rate limit에 여유가 있습니다. 없는 MSR은 results에서 빠집니다.',
        args: [
          { name: 'items', kind: 'body', required: true, note: '[{ msr, class_name?, total_images? }] — /api/meas-hist/search row의 값을 그대로 담습니다. 최대 200건' }
        ],
        response: '{ results: MsrFileResponse[] } — MSR 하나가 배열의 항목 하나. rows가 측정점 하나씩, parameters가 parameter별 통계',
        notes: ['없는 MSR은 오류 없이 빠집니다. 요청한 개수와 results 개수를 비교해 빠진 것을 함께 보고하십시오.', ...MSR_PAYLOAD_NOTES],
        example: {
          path: '/msr-files',
          body: { items: [{ msr: '20260509_ADI_CD_BIAS_001_RJKT259738_ECDX729' }, { msr: '20260507_ADI_CD_BIAS_001_RRGX248547_ECDX614' }] },
          timeout: 120
        }
      },
      {
        method: 'GET',
        path: '/api/msr-file/download',
        summary: 'MinIO에 저장된 원본 파일을 그대로 내려받습니다 — raw .MSR 텍스트 또는 후처리 pickle. 보존 기간이 지난 파일은 410 으로 답하므로 404(측정을 찾지 못했거나 이 종류의 파일이 기록되지 않음)와 구분해 처리하십시오. 파싱된 값이 필요하면 /api/msr-file 을 쓰십시오.',
        args: [
          { name: 'msr', kind: 'query', required: true, note: 'MSR identifier' },
          {
            name: 'kind',
            kind: 'query',
            required: true,
            note: 'raw = 장비가 쓴 .MSR 원본 텍스트, pkl = 후처리 pickle. pickle 은 여는 쪽 pandas/numpy 버전이 맞아야 열립니다'
          }
        ],
        response: '파일 바이트 (Content-Disposition: attachment)',
        example: {
          path: '/msr-file/download',
          query: { msr: '20260509_ADI_CD_BIAS_001_RJKT259738_ECDX729', kind: 'pkl' },
          read: `import pickle
from pathlib import Path

# 메모리에서 바로 열기
document = pickle.loads(resp.content)
df = document["df_result_data"]

# 또는 파일로 저장 (kind=raw 도 같은 방식 — 텍스트 인코딩은 확인 전이므로 bytes 그대로 저장)
Path("measurement.pkl").write_bytes(resp.content)`
        }
      },
      {
        method: 'POST',
        path: '/api/msr-files/download',
        summary: '여러 MSR의 원본을 zip 하나로 내려받습니다. 요청 1회만 쓰므로 MSR마다 받는 것보다 rate limit에 여유가 있습니다 (같은 5초 안에 다른 호출로 한도를 채웠다면 429가 올 수 있습니다). 404/410으로 받지 못한 MSR은 요청을 실패시키지 않고 zip 안의 _skipped.json에 { msr, status, error }로 남습니다.',
        args: [
          { name: 'msrs', kind: 'body', required: true, note: '/api/meas-hist/search row의 msr 목록 — 최대 100건, 중복은 한 번만 담습니다' },
          { name: 'kind', kind: 'body', required: true, note: 'raw 또는 pkl — 목록 전체에 같은 kind가 적용됩니다' }
        ],
        response: 'application/zip (원본 파일들 + _skipped.json)',
        example: {
          path: '/msr-files/download',
          body: { msrs: ['20260509_ADI_CD_BIAS_001_RJKT259738_ECDX729', '20260507_ADI_CD_BIAS_001_RRGX248547_ECDX614'], kind: 'pkl' },
          timeout: 120,
          read: `import io
import json
import pickle
import zipfile

with zipfile.ZipFile(io.BytesIO(resp.content)) as archive:
    skipped = json.loads(archive.read("_skipped.json"))  # 받지 못한 MSR
    documents = {
        name: pickle.loads(archive.read(name))
        for name in archive.namelist()
        if name != "_skipped.json"
    }
    # 또는 디스크에 풀기: archive.extractall("msr_pkl")`
        }
      },
      {
        method: 'GET',
        path: '/api/msr-images',
        summary: 'MSR의 측정 이미지 파일명 목록을 반환합니다. 사내에서는 장비 FTP 디렉터리를 조회하므로 몇 초 걸릴 수 있습니다.',
        args: [
          { name: 'eqp_ip', kind: 'query', required: true, note: '측정 이력 row 또는 /api/msr-file 응답의 eqp_ip' },
          { name: 'class_name', kind: 'query', required: true, note: '측정 이력 row 또는 /api/msr-file 응답의 class_name' },
          { name: 'msr', kind: 'query', required: true, note: 'MSR identifier' },
          { name: 'ext', kind: 'query', required: false, note: 'jpg(.jpg/.jpeg) 또는 tif(.tif/.tiff)로 필터. 대소문자 무관. Provision 이미지는 이름이 .webp로 끝나므로 넣지 마십시오(넣으면 0장)' },
          { name: 'sequence', kind: 'query', required: false, note: 'Provision 전용. /api/msr-file의 row에 image_site_path가 있으면 그 row의 sequence를 넣으십시오. 그 측정점 폴더의 TIFF 목록을 반환합니다. 이런 MSR은 sequence 없이 부르면 0장입니다' },
          { name: 'run_path', kind: 'query', required: false, note: 'Provision 전용. site_path와 함께 쓰며 생략해도 됩니다. /api/msr-file의 exe_detail_info.provision_results_image_path. 서버가 아는 폴더와 다르면 측정 파일을 다시 읽어 확인합니다' },
          { name: 'site_path', kind: 'query', required: false, note: 'Provision 전용. row의 image_site_path' }
        ],
        response: '{ msr, class_name, images: string[], total }',
        example: {
          path: '/msr-images',
          query: { eqp_ip: '197.203.243.15', class_name: 'ADI', msr: '20260509_ADI_CD_BIAS_001_RJKT259738_ECDX729', ext: 'jpg' },
          timeout: 60
        }
      },
      {
        method: 'GET',
        path: '/api/msr-image',
        summary: '측정 이미지 1장을 원본 바이트로 반환합니다. HV-SEM은 한 측정 point에 -U/-T/-M/-L 여러 파일이 있으므로 파일명은 /api/msr-images 목록에서 얻습니다. 측정 조건이 있으면 X-Msr-Cond 헤더(URL 인코딩)로 함께 내려갑니다.',
        args: [
          { name: 'eqp_ip', kind: 'query', required: true, note: '측정 이력 row 또는 /api/msr-file 응답의 eqp_ip' },
          { name: 'class_name', kind: 'query', required: true, note: '측정 이력 row 또는 /api/msr-file 응답의 class_name' },
          { name: 'msr', kind: 'query', required: true, note: 'MSR identifier' },
          { name: 'name', kind: 'query', required: true, note: '이미지 이름 (최대 256자). Provision은 "wafer.tif#12.webp"(TIFF 파일명#이미지 ID)이며 #은 %23으로 인코딩. sequence로 얻은 목록의 이름은 "top.tif@12-3f9a1c2b.webp" 모양이며 12는 sequence, 뒤는 폴더를 구분하는 값입니다. 목록에서 받은 이름을 그대로 쓰십시오' },
          { name: 'preview', kind: 'query', required: false, note: '1이면 TIFF를 브라우저용 WebP로 변환해 반환. 분석용이면 생략해 원본을 받으십시오' }
        ],
        response: 'image/jpeg | image/tiff | image/webp(Provision)',
        example: {
          path: '/msr-image',
          query: { eqp_ip: '197.203.243.15', class_name: 'ADI', msr: '20260509_ADI_CD_BIAS_001_RJKT259738_ECDX729', name: '20260509_ADI_CD_BIAS_001_RJKT259738_ECDX729_shot01.jpeg' },
          timeout: 60,
          read: `from pathlib import Path

Path("shot01.jpeg").write_bytes(resp.content)`
        }
      }
    ]
  },
  {
    name: 'AFM',
    description: 'AFM 측정 결과 파일, point별 profile, 이미지와 원본입니다. 파일명(filename)에 #가 들어 있어 URL 경로에 그대로 쓰면 HTTP 클라이언트가 # 뒤를 fragment로 잘라 버립니다. 경로에 넣기 전에 항상 퍼센트 인코딩하십시오 (Python: urllib.parse.quote(filename, safe="")). 호출 예시의 경로는 인코딩된 형태입니다. 팁 모니터링, 가동 현황, Recipe 현황 화면은 /api/afm/files의 row만으로 브라우저에서 계산하므로 스크립트도 이 호출 하나로 같은 입력을 얻습니다. afm endpoint는 rate limit 대상에서 제외되어 있습니다. 응답은 대부분 { success, data, tool, message } 형태이고, 없는 파일은 404와 { success: false, error, message, tool }로 답합니다.',
    icon: 'i-lucide-ruler',
    endpoints: [
      {
        method: 'GET',
        path: '/api/afm/tools',
        summary: 'AFM 장비 목록을 반환합니다. 다른 endpoint의 tool 값에는 name을 씁니다.',
        args: [],
        response: 'AfmToolRow[] — { id, name, label, fab }. 응답 자체가 배열이며 success 봉투가 없습니다',
        example: { path: '/afm/tools' }
      },
      {
        method: 'GET',
        path: '/api/afm/files',
        summary: '장비 하나의 AFM 측정 목록을 반환합니다. filename, recipe, lot, 측정 시각, 이미지 종류별 파일 목록, 팁 정보가 row 하나에 담깁니다.',
        args: [
          AFM_TOOL_ARG,
          { name: 'compact', kind: 'query', required: false, note: '1이면 row에서 파일 이름 목록 7개(profile, data, tiff, align, tip, capture, raw에 _dir_list가 붙은 필드)를 뺍니다. 응답이 80~91% 작아지므로 파일 목록이 필요 없으면 지정하십시오' }
        ],
        response: '{ success, data: AfmMeasurementRow[], total, tool, message }',
        notes: [
          '기간으로 거르는 인자가 없습니다. 받은 뒤 formatted_date로 거르십시오.',
          'last_pick_up_time은 팁의 값입니다. 같은 팁이면 측정마다 같고, 값이 바뀌면 팁을 새로 집은 것입니다.',
          '측정 시작 시각은 measured_time입니다. time은 파일 이름에 적힌 시각이라 여러 측정이 같은 값을 가질 수 있습니다.'
        ],
        example: { path: '/afm/files', query: { tool: 'MAP608', compact: '1' }, timeout: 30 }
      },
      {
        method: 'GET',
        path: '/api/afm/files/{filename}',
        summary: '측정 파일 하나의 상세를 반환합니다 — Info, summary, 측정 row, 그리고 profile 조회에 쓰는 available_points.',
        args: [AFM_FILENAME_ARG, AFM_TOOL_ARG],
        response: '{ success, data: AfmFileDetail, message } — data는 filename, tool, pickle_filename, information, summary, available_points, data. 없으면 404',
        example: { path: `/afm/files/${AFM_EXAMPLE_FILE}`, query: { tool: 'MAP608' } }
      },
      {
        method: 'GET',
        path: '/api/afm/files/{filename}/profile/{point}',
        summary: 'point 하나의 profile을 반환합니다. full=1이 없으면 촘촘한 scan은 화면용으로 솎아내어 count가 total보다 작아지므로, 분석 스크립트는 full=1을 붙여 파일의 전체 샘플을 받으십시오.',
        args: [
          AFM_FILENAME_ARG,
          { name: 'point', kind: 'path', required: true, note: '상세 응답 available_points 중 하나 (예: 0001_X000_Y000_0001)' },
          AFM_TOOL_ARG,
          { name: 'full', kind: 'query', required: false, note: '1이면 솎아내지 않은 전체 샘플. 그 외 값은 솎아낸 결과' }
        ],
        response: '{ success, data: AfmProfilePoint[] ({ x, y, z }, z는 값이 없는 곳에서 null), meta: AfmProfileMeta ({ x_unit, y_unit, z_unit, data_size, surface_size }), count, total, tool, message }. 단위는 파일마다 다릅니다. 없으면 404',
        example: {
          path: `/afm/files/${AFM_EXAMPLE_FILE}/profile/0001_X000_Y000_0001`,
          query: { tool: 'MAP608', full: '1' },
          read: `body = resp.json()
profile = body["data"]  # [{"x": ..., "y": ..., "z": ...}]
units = body["meta"]    # x_unit, y_unit, z_unit — 파일마다 다름
assert body["count"] == body["total"]  # full=1이면 같습니다`
        }
      },
      {
        method: 'GET',
        path: '/api/afm/files/{filename}/images/{image_type}',
        summary: '이미지 종류 하나의 목록을 반환합니다. 각 항목의 url은 변환본, original_url은 원본(있을 때만)을 가리키는 /api/... 경로이므로 그대로 이어 붙여 호출하십시오.',
        args: [
          AFM_FILENAME_ARG,
          { name: 'image_type', kind: 'path', required: true, note: AFM_IMAGE_TYPE_NOTE },
          AFM_TOOL_ARG
        ],
        response: '{ success, data: { name, url, original_url? }[], count, tool, message }. 이미지가 없으면 404가 아니라 빈 목록',
        example: { path: `/afm/files/${AFM_EXAMPLE_FILE}/images/tiff`, query: { tool: 'MAP608' } }
      },
      {
        method: 'GET',
        path: '/api/afm/files/{filename}/images/{image_type}/{name}',
        summary: '화면에 표시하는 이미지 1장(변환본)을 바이트로 반환합니다. 분석에는 원본이 필요하므로 /tiff/{name}을 쓰십시오.',
        args: [
          AFM_FILENAME_ARG,
          { name: 'image_type', kind: 'path', required: true, note: AFM_IMAGE_TYPE_NOTE },
          { name: 'name', kind: 'path', required: true, note: '목록 응답 항목의 name. 퍼센트 인코딩 필요' },
          AFM_TOOL_ARG
        ],
        response: '이미지 바이트 (image/webp 또는 image/svg+xml). 없으면 404',
        example: {
          path: `/afm/files/${AFM_EXAMPLE_FILE}/images/tiff/${AFM_EXAMPLE_FILE.replace('.csv', '')}_0001_X000_Y000_0001_Height.webp`,
          query: { tool: 'MAP608' },
          timeout: 60,
          read: `from pathlib import Path

Path("point_0001_Height.webp").write_bytes(resp.content)`
        }
      },
      {
        method: 'GET',
        path: '/api/afm/files/{filename}/tiff/{name}',
        summary: '표시 이미지 하나에 대응하는 손대지 않은 원본을 내려받습니다. 경로는 tiff지만 align 원본은 .bmp, tip과 capture 원본은 .png일 수 있습니다. 목록 항목에 original_url이 있는 이미지만 받을 수 있습니다.',
        args: [
          AFM_FILENAME_ARG,
          { name: 'name', kind: 'path', required: true, note: '이미지 목록 항목의 name (표시 이미지 이름이며 원본 파일명이 아님). 퍼센트 인코딩 필요' },
          AFM_TOOL_ARG
        ],
        response: '원본 파일 바이트 (Content-Disposition: attachment, 파일명은 저장소의 원본 이름). 없으면 404',
        example: {
          path: `/afm/files/${AFM_EXAMPLE_FILE}/tiff/${AFM_EXAMPLE_FILE.replace('.csv', '')}_0001_X000_Y000_0001_Height.webp`,
          query: { tool: 'MAP608' },
          timeout: 60,
          read: `import re
from pathlib import Path

# 저장할 이름은 서버가 정해 줍니다
name = re.search(r'filename="([^"]+)"', resp.headers["Content-Disposition"]).group(1)
Path(name.replace("#", "_")).write_bytes(resp.content)`
        }
      },
      {
        method: 'GET',
        path: '/api/afm/files/{filename}/tiff.zip',
        summary: '이미지 종류 하나의 원본 전부를 zip 하나로 내려받습니다. 보존 기간이 지나 사라진 원본은 빼고 담고, 하나도 없으면 404입니다.',
        args: [
          AFM_FILENAME_ARG,
          { name: 'type', kind: 'query', required: false, note: `${AFM_IMAGE_TYPE_NOTE}. 생략하면 tiff` },
          AFM_TOOL_ARG
        ],
        response: 'application/zip (원본 파일들, 이름은 저장소의 원본 이름)',
        example: {
          path: `/afm/files/${AFM_EXAMPLE_FILE}/tiff.zip`,
          query: { tool: 'MAP608', type: 'tiff' },
          timeout: 120,
          read: `import io
import zipfile

with zipfile.ZipFile(io.BytesIO(resp.content)) as archive:
    names = archive.namelist()
    archive.extractall("afm_originals")`
        }
      },
      {
        method: 'GET',
        path: '/api/afm/files/{filename}/images.zip',
        summary: '이미지 종류 하나의 표시 이미지(변환본) 전부를 zip 하나로 내려받습니다. 사라진 이미지는 빼고 담고, 하나도 없으면 404입니다.',
        args: [
          AFM_FILENAME_ARG,
          { name: 'type', kind: 'query', required: true, note: `${AFM_IMAGE_TYPE_NOTE}. 생략하면 404` },
          AFM_TOOL_ARG
        ],
        response: 'application/zip (표시 이미지들)',
        example: {
          path: `/afm/files/${AFM_EXAMPLE_FILE}/images.zip`,
          query: { tool: 'MAP608', type: 'tip' },
          timeout: 120,
          read: `import io
import zipfile

with zipfile.ZipFile(io.BytesIO(resp.content)) as archive:
    names = archive.namelist()
    archive.extractall("afm_images")`
        }
      }
    ]
  },
  {
    name: 'Recipe TAT',
    description: 'CD-SEM/HV-SEM이 recipe마다, 장비마다 측정에 얼마나 시간을 썼는지입니다. 시간(meastime)은 모두 초 단위입니다. 응답에 돌아오는 fab_names, start_date, end_date로 실제 적용된 조건을 확인하십시오.',
    icon: 'i-lucide-timer',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/ranking',
        summary: '측정 시간을 많이 쓴 recipe 순위를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG, LIMIT_ARG],
        response: '{ tool_type, fab_names, start_date, end_date, limit, lot_cd, rows: RankingRow[] }',
        example: { path: '/cdsem/recipe-tat/ranking', query: { fab_name: 'R3', limit: '100' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/summary',
        summary: '기간 전체의 측정 시간 합계, 측정 횟수, recipe 수를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG],
        response: 'SummaryPayload',
        example: { path: '/cdsem/recipe-tat/summary', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/daily-trend',
        summary: '날짜별 측정 시간과 측정 횟수를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG],
        response: '{ tool_type, fab_names, start_date, end_date, lot_cd, points: DailyTrendPoint[] }',
        example: { path: '/hvsem/recipe-tat/daily-trend', query: { fab_name: 'M14A' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/devices',
        summary: '기간 안에 측정된 제품(lot_cd) 목록과 각각의 측정 횟수, 시간을 반환합니다. lot_cd 필터에 넣을 값을 여기서 얻습니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS],
        response: '{ tool_type, fab_names, start_date, end_date, devices: DeviceRow[] }',
        example: { path: '/cdsem/recipe-tat/devices', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/equipments',
        summary: '장비별 측정 시간과, 같은 일을 다른 장비보다 오래 하는지 보여 주는 지수를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS],
        response: 'EquipmentsPayload — equipments가 장비 한 대씩, fleet은 비교 기준이 되는 장비 그룹 전체 값',
        notes: [
          'tat_index 1.25는 같은 recipe 구성을 25% 더 오래 측정했다는 뜻입니다. 측정 횟수(exec_count)가 fleet.min_sample보다 적은 장비는 null이며 0으로 바꾸면 안 됩니다. 신뢰구간이 없으므로 "후보"로만 쓰십시오.',
          'fleet은 조건에 맞는 측정 기록이 한 건이라도 있는 장비 전체입니다. 기간 안에 측정하지 않은 장비는 목록에 없으니 fab의 전체 장비 수와 다릅니다. usage_ratio는 총 측정 시간을 fleet 중앙값으로 나눈 값입니다.',
          'occupancy는 측정 시간의 합을 기간으로 나눈 값이라 로딩과 대기가 빠져 있습니다. MES 가동률로 쓰지 마십시오.'
        ],
        example: { path: '/cdsem/recipe-tat/equipments', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/equipment-compare',
        summary: '선택한 장비(최대 5대)의 trend와 recipe 매트릭스를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, EQP_ID_ARG],
        response: 'EquipmentComparePayload',
        example: { path: '/cdsem/recipe-tat/equipment-compare', query: { fab_name: 'R3', eqp_id: 'ECDX172,ECDX350' } }
      }
    ]
  },
  {
    name: 'Fail Issue',
    description: 'CD-SEM/HV-SEM의 align fail과 measurement fail 집계입니다. measurement fail은 측정 한 건에서 실패한 이미지의 비율(fail_ratio)이 meas_fail_threshold(15%)를 넘은 경우입니다. *_fail_rate는 전체 측정 횟수 가운데 fail인 비율로 0~1 사이 값이고, avg_fail_ratio와 meas_fail_threshold는 0~100 퍼센트이니 섞지 마십시오.',
    icon: 'i-lucide-triangle-alert',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/summary',
        summary: '기간 전체의 align fail, measurement fail 건수와 비율을 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG],
        response: 'SummaryPayload',
        example: { path: '/cdsem/fail-issue/summary', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/daily-trend',
        summary: '날짜별 fail 건수를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG],
        response: '{ tool_type, fab_names, start_date, end_date, lot_cd, points: DailyTrendPoint[] }',
        example: { path: '/cdsem/fail-issue/daily-trend', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/align-ranking',
        summary: 'align fail이 많은 recipe 순위를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG, LIMIT_ARG],
        response: '{ tool_type, fab_names, start_date, end_date, limit, lot_cd, rows: AlignRankingRow[] }',
        example: { path: '/hvsem/fail-issue/align-ranking', query: { limit: '50' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/meas-ranking',
        summary: 'measurement fail이 많은 recipe 순위를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG, LIMIT_ARG],
        response: '{ tool_type, fab_names, start_date, end_date, limit, lot_cd, rows: MeasRankingRow[] }',
        example: { path: '/cdsem/fail-issue/meas-ranking', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/devices',
        summary: '기간 안에 측정된 제품(lot_cd) 목록과 fail 건수를 반환합니다. lot_cd 필터에 넣을 값을 여기서 얻습니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS],
        response: '{ tool_type, fab_names, start_date, end_date, devices: DeviceRow[] }',
        example: { path: '/cdsem/fail-issue/devices', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/equipments',
        summary: '장비별 fail 건수와, 그 장비의 recipe 구성을 감안했을 때 fail이 많은 편인지 보여 주는 지수를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS],
        response: 'EquipmentsPayload — equipments가 장비 한 대씩, fleet은 비교 기준이 되는 장비 그룹 전체 값',
        notes: [
          'align_index와 meas_index는 실제 fail 건수를 예상 건수(align_expected, meas_expected)로 나눈 값입니다. 1보다 크면 예상보다 많습니다.',
          '지수가 1보다 커도 *_index_low(95% 하한)가 1 이하이면 우연일 수 있습니다. 하한이 1을 넘는 장비만 "fail이 많다"고 쓰십시오. 예상 건수가 1건보다 적으면 판단할 수 없어 null입니다.'
        ],
        example: { path: '/cdsem/fail-issue/equipments', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/equipment-compare',
        summary: '선택한 장비(최대 5대)의 날짜별 fail 추이와 recipe별 fail 건수를 나란히 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, EQP_ID_ARG],
        response: 'EquipmentComparePayload',
        example: { path: '/cdsem/fail-issue/equipment-compare', query: { fab_name: 'R3', eqp_id: 'ECDX172,ECDX350' } }
      }
    ]
  },
  {
    name: 'VeritySEM / Provision Recipe',
    description: 'AMAT 장비(VeritySEM, Provision)의 recipe 목록과 가동 현황입니다. CD-SEM/HV-SEM의 Recipe Search, Recipe TAT에 해당하는 데이터이고 tool_slug는 veritysem 또는 provision입니다. 시각은 모두 KST입니다.',
    icon: 'i-lucide-layers',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-usage/recipes',
        summary: '장비군의 recipe 전체 목록과 누적 사용 횟수, 처음과 마지막 사용 시각을 반환합니다.',
        args: [AMAT_SLUG_ARG, FAB_NAME_ARG],
        response: 'CatalogResponse',
        notes: ['source가 mes이면 사용 이력만 있고 지금 장비에는 파일이 없는 recipe, tool이면 장비에 있지만 사용 이력이 없는 recipe, both이면 둘 다 있는 recipe입니다.'],
        example: { path: '/veritysem/recipe-usage/recipes', query: { fab_name: 'R3' }, timeout: 30 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-usage/recipe',
        summary: 'recipe 하나를 어느 장비가 갖고 있고 얼마나 썼는지, 날짜별로 몇 번 측정했는지 반환합니다.',
        args: [
          AMAT_SLUG_ARG,
          { name: 'recipe_id', kind: 'query', required: true, note: 'recipes 응답의 recipe_id 전체 (예: ADI/D9/ACT/D9_ACT_HR)' },
          FAB_NAME_ARG
        ],
        response: 'RecipeDetailResponse',
        notes: ['없는 recipe_id를 주면 404가 아니라 tools가 빈 배열로 옵니다.'],
        example: { path: '/veritysem/recipe-usage/recipe', query: { recipe_id: 'FI/D9/VIA/D9_VIA' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-usage/status',
        summary: '기간 안의 가동 현황입니다. 전체 요약, 날짜별 추이, recipe 순위, 장비별 집계가 한 번에 옵니다.',
        args: [
          AMAT_SLUG_ARG,
          FAB_NAME_ARG,
          { name: 'start_date', kind: 'query', required: false, note: 'YYYY-MM-DD. 생략 시 end_date까지 14일. 형식이 틀리면 400' },
          { name: 'end_date', kind: 'query', required: false, note: 'YYYY-MM-DD, 그날 포함. 생략 시 데이터가 있는 마지막 날. 오늘 데이터는 아직 없습니다' }
        ],
        response: 'StatusResponse — summary, daily, recipes, equipments',
        notes: [
          '시간(meas_min)은 분 단위입니다. Recipe TAT의 meastime(초)과 단위가 다릅니다.',
          'fail_rate는 0~1 사이 비율입니다.',
          '한 번도 돌지 않은 장비도 0으로 들어 있습니다. 조회할 수 있는 기간의 시작은 data_start입니다.'
        ],
        example: { path: '/veritysem/recipe-usage/status', timeout: 30 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-usage/lots',
        summary: 'VeritySEM이 측정한 Lot 하나하나의 시작, 종료 시각과 걸린 시간을 반환합니다. Provision은 이 데이터가 없어 400입니다.',
        args: [
          { ...AMAT_SLUG_ARG, note: 'veritysem만 가능' },
          FAB_NAME_ARG,
          { name: 'eqp_id', kind: 'query', required: false, note: '장비 ID. eqp_id와 recipe_id 중 하나는 꼭 필요합니다' },
          { name: 'recipe_id', kind: 'query', required: false, note: 'recipe_id 전체' },
          { name: 'start_date', kind: 'query', required: false, note: 'YYYY-MM-DD. 생략 시 end_date까지 14일' },
          { name: 'end_date', kind: 'query', required: false, note: 'YYYY-MM-DD, 그날 포함' }
        ],
        response: 'LotsResponse',
        notes: ['total이 rows 개수보다 크면 잘린 것이니 기간을 나눠 다시 받으십시오. end_tm이 비어 있으면 종료 기록이 없는 Lot이고 dur_min 0은 실제 시간이 아닙니다.'],
        example: { path: '/veritysem/recipe-usage/lots', query: { eqp_id: 'MCD158' } }
      }
    ]
  },
  {
    name: '장비간 스큐 / PM',
    description: '같은 recipe를 측정한 장비끼리 CD가 얼마나 다른지, PM 뒤에 장비가 정상 범위로 돌아왔는지 보는 데이터입니다. 실험실 화면이 쓰는 endpoint라 응답 형태가 바뀔 수 있습니다.',
    icon: 'i-lucide-scale',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/tttm/recipes',
        summary: 'fab에서 최근에 측정된 recipe와 측정 횟수, 측정한 장비 수를 반환합니다. tttm/check에 넣을 recipe를 고를 때 씁니다.',
        args: [TOOL_SLUG_ARG, FAB_REQUIRED_ARG, WINDOW_WEEKS_ARG],
        response: '{ fab_name, window_weeks, fetched_at, rows: TttmRecipeRow[] }',
        notes: ['장비 사이의 차이를 보려면 tools가 2 이상인 recipe를 고르십시오.'],
        example: { path: '/cdsem/tttm/recipes', query: { fab_name: 'R3' }, timeout: 60 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/tttm/check',
        summary: '장비 쌍마다의 CD 차이(skew) 행렬, 장비별 편차, 날짜별 추이를 반환합니다.',
        args: [
          TOOL_SLUG_ARG,
          FAB_REQUIRED_ARG,
          { name: 'recipe_id', kind: 'query', required: false, note: 'tttm/recipes 응답의 recipe_id. 생략하면 모든 recipe를 합칩니다' },
          { name: 'parameter', kind: 'query', required: false, note: '반복 가능. recipe_id 없이 주면 400' },
          { name: 'eqp_id', kind: 'query', required: false, note: '비교할 장비. 반복 가능. 생략하면 fab의 모든 장비' },
          WINDOW_WEEKS_ARG
        ],
        response: 'TttmCheckPayload',
        notes: [
          'skew와 deviation의 단위는 nm이고 부호가 있습니다. 행렬에서 null은 차이가 0이라는 뜻이 아니라 두 장비를 비교할 데이터가 없다는 뜻입니다.',
          'available이 false이면 비교할 데이터가 없는 것이고 이유는 summary에 있습니다.',
          '허용 범위는 CD에 비례합니다. median_cd_nm이 다른 항목끼리 nm 값을 그대로 비교하지 마십시오.'
        ],
        example: { path: '/cdsem/tttm/check', query: { fab_name: 'R3', recipe_id: 'ADI/ADI_CD_BIAS_001' }, timeout: 60 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/pm-planning/fleet',
        summary: 'CD-SEM 장비마다 monitor wafer CD, beam 상태, 마지막 PM 전후 변화를 반환합니다.',
        args: [
          { name: 'tool_slug', kind: 'path', required: true, note: 'cdsem만 가능' },
          FAB_REQUIRED_ARG,
          WINDOW_WEEKS_ARG
        ],
        response: 'FleetPayload — tools가 장비 한 대씩',
        example: { path: '/cdsem/pm-planning/fleet', query: { fab_name: 'R3' }, timeout: 60 }
      }
    ]
  },
  {
    name: 'Device Statistics',
    description: '제품(device, lot_cd)마다 어떤 step에서 어떤 recipe로 몇 point를 측정하는지입니다. CD-SEM은 /api/cdsem/device-statistics/*, HV-SEM·VeritySEM·Provision은 /api/{tool_slug}/device-statistics/* 를 씁니다. 다른 그룹과 달리 CD-SEM 쪽은 fab_name(M16A)이 아니라 상위 묶음인 fac_id(M16)를 받습니다.',
    icon: 'i-lucide-table-properties',
    endpoints: [
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/r3-device-grp',
        summary: 'R3 연구소 제품 목록입니다. lot_cd마다 제품군과 세대 정보가 있습니다.',
        args: [],
        response: 'R3DeviceGroupRow[]',
        example: { path: '/cdsem/device-statistics/r3-device-grp' }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/device-desc',
        summary: '양산 fab(M fab) 제품 목록입니다. lot_cd마다 제품 설명과 tech 이름이 있습니다.',
        args: [
          { name: 'fac_id', kind: 'query', required: false, note: '쉼표로 여러 fac 지정 (예: M11,M14). 생략하면 전체' }
        ],
        response: 'DeviceDescRow[]',
        example: { path: '/cdsem/device-statistics/device-desc', query: { fac_id: 'M11,M14' } }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/recipe-statistics',
        summary: '제품별 최신 주차의 recipe 수와 측정 point 통계를 반환합니다.',
        args: [
          { name: 'lot_cds', kind: 'query', required: false, note: LOT_CDS_NOTE }
        ],
        response: 'RecipeStatisticsResponse',
        example: { path: '/cdsem/device-statistics/recipe-statistics', query: { lot_cds: 'R001,R002' } }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/recipe-trend',
        summary: '제품별 recipe 수와 측정 point 통계의 주차별 추이를 반환합니다.',
        args: [
          { name: 'lot_cds', kind: 'query', required: false, note: LOT_CDS_NOTE },
          { name: 'start_date', kind: 'query', required: false, note: 'YYYY-MM-DD. 생략하면 있는 주차 전부' },
          { name: 'end_date', kind: 'query', required: false, note: 'YYYY-MM-DD, 그날 포함' }
        ],
        response: '{ dates, trend } — trend는 날짜를 key로 하는 객체',
        example: { path: '/cdsem/device-statistics/recipe-trend', query: { lot_cds: 'R001' }, timeout: 60 }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/recipe-params',
        summary: '제품의 recipe마다 어떤 parameter를 몇 point 측정하는지 반환합니다.',
        args: [{ name: 'lot_cds', kind: 'query', required: false, note: LOT_CDS_NOTE }],
        response: 'RecipeParamsRow[]',
        example: { path: '/cdsem/device-statistics/recipe-params', query: { lot_cds: 'R001' }, timeout: 60 }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/rules',
        summary: '측정 point 수 상한 규칙을 반환합니다. recipe-params의 point_count와 비교하면 규칙을 넘은 parameter를 찾을 수 있습니다.',
        args: [{ name: 'fac_id', kind: 'query', required: true, note: 'fac 하나 (예: R3). 규칙이 없으면 404' }],
        response: 'RuleVersion',
        notes: ['caps는 parameter 종류별 상한입니다. name_overrides에서 cap이 null이면 상한이 없는 예외입니다.'],
        example: { path: '/cdsem/device-statistics/rules', query: { fac_id: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/meas-activity',
        summary: '제품별 최근 90일 측정 건수를 많은 순서로 반환합니다.',
        args: [{ name: 'fac_id', kind: 'query', required: true, note: 'fac 하나 (예: R3)' }],
        response: '{ lot_cd, meas_count }[]',
        example: { path: '/cdsem/device-statistics/meas-activity', query: { fac_id: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/device-statistics/steps',
        summary: '제품마다 어느 step에서 어느 recipe를 쓰는지 반환합니다. (HV-SEM, VeritySEM, Provision)',
        args: [FAMILY_SLUG_ARG],
        response: 'FamilyStepRow[] + in_catalog, normal, sample',
        notes: ['필터가 없어 장비군 전체(수천 건, 1MB 이상)가 옵니다. 받은 뒤 lot_cd로 걸러 쓰십시오.', 'params와는 recipe_id와 fab_name을 함께 써서 연결합니다.'],
        example: { path: '/hvsem/device-statistics/steps', timeout: 60 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/device-statistics/params',
        summary: 'recipe 하나가 측정하는 parameter 목록을 fab별로 반환합니다. (HV-SEM, VeritySEM, Provision)',
        args: [
          FAMILY_SLUG_ARG,
          { name: 'recipe_id', kind: 'query', required: true, note: 'steps 응답의 recipe_id' }
        ],
        response: 'FamilyParamRow[]',
        notes: ['point_count가 null이면 0이 아니라 확인하지 못했다는 뜻입니다.'],
        example: { path: '/hvsem/device-statistics/params', query: { recipe_id: 'CNT/PITCH_MON_000M_000' }, timeout: 30 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/device-statistics/recipe-status',
        summary: 'recipe마다 parameter 정보를 읽을 수 있었는지 반환합니다. params가 비어 있을 때 이유를 찾는 데 씁니다.',
        args: [FAMILY_SLUG_ARG],
        response: 'FamilyRecipeStatusRow[] — status는 ok, empty(문서가 비어 있음), not_found(문서 없음), failed(읽기 실패)',
        example: { path: '/hvsem/device-statistics/recipe-status', timeout: 60 }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/device-statistics/activity',
        summary: '제품별 최근 측정 건수를 반환합니다. (HV-SEM, VeritySEM, Provision)',
        args: [FAMILY_SLUG_ARG],
        response: 'FamilyActivityRow[] — window_days가 집계 기간',
        notes: ['이 응답은 fac_id 단위라 steps의 fab_name과 단위가 다릅니다. lot_cd로만 연결하십시오.'],
        example: { path: '/hvsem/device-statistics/activity' }
      }
    ]
  },
  {
    name: '계정, 사용 현황',
    description: '내 API token 목록과 스큐노노 사용 현황입니다. 관리자 화면의 데이터와 장비 파일(FTP)은 토큰으로 받을 수 없고 브라우저에서만 볼 수 있습니다.',
    icon: 'i-lucide-shield-check',
    endpoints: [
      {
        method: 'GET',
        path: '/api/account/api-tokens',
        summary: '내 API token 목록을 반환합니다. 발급과 폐기는 세팅 화면에서만 가능합니다.',
        args: [],
        response: '{ tokens: ApiTokenView[] }',
        example: { path: '/account/api-tokens' }
      },
      {
        method: 'GET',
        path: '/api/activity/summary',
        summary: '스큐노노의 일간, 주간, 월간 사용자 수와 많이 쓰는 기능을 반환합니다.',
        args: [],
        response: 'ActivitySummaryResponse',
        example: { path: '/activity/summary' }
      }
    ]
  }
]
