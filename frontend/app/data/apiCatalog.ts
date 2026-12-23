// The API reference page's content, lifted out of `pages/endpoints.vue`.
//
// This is documentation prose that happens to be typed, not page logic: ~650
// lines of it had made the page file 1052 lines and buried the ~50 lines that
// actually drive it. Editing an endpoint's description should not mean opening
// a Vue component.

export const BASE_URL = 'http://skewnono.skhynix.com/api'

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
  // No session-only variant: the catalog documents what a script can call.
  // Browser-only surfaces (token 발급/폐기) are explained in `authNotes` and
  // `tokenSteps` instead, where the reader is being told to open Settings.
  auth: '토큰 가능' | '관리자'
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
    title: 'Settings에서 API Tokens 열기',
    detail: '우측 상단 설정 버튼으로 이동한 뒤 API Tokens 섹션에서 New token을 누릅니다.'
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
  '토큰은 계정과 같은 읽기 권한을 가집니다. 유출되면 Settings의 API Tokens에서 즉시 Revoke 하십시오.',
  'API는 사용자당 5초에 50회로 rate limit이 걸려 있습니다. 배치 스크립트에서 반복 호출할 때는 호출 사이에 간격을 두십시오. 한도를 넘으면 429가 오고, Retry-After 헤더에 적힌 초만큼 기다린 뒤 다시 보내면 됩니다. 이미지와 AFM처럼 한 화면이 많은 요청을 보내는 일부 경로는 이 한도에서 빠져 있습니다.',
  '토큰 인증 요청은 사용자 활동 점수에는 반영되지 않지만, 운영 로그에는 api_token_id와 함께 남습니다.',
  '토큰 발급과 폐기는 사람 세션 전용이라 API로는 할 수 없습니다. 새 토큰을 만들거나 쓰던 토큰을 없앨 때는 Settings의 API Tokens 화면으로 직접 오십시오.'
]

export const examples = [
  {
    title: 'Python — 공통 준비 코드',
    code: `import requests

BASE_URL = "${BASE_URL}"
HEADERS = {"Authorization": "Bearer skn_your_token"}`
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
SKEWNONO_TOKEN="skn_your_token"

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

const PERIOD_ARGS: ApiArg[] = [
  { name: 'start_date', kind: 'query', required: false, note: 'YYYY-MM-DD. 생략 시 기본 조회 기간' },
  { name: 'end_date', kind: 'query', required: false, note: 'YYYY-MM-DD. 생략 시 오늘' }
]

const LOT_CD_ARG: ApiArg = {
  name: 'lot_cd',
  kind: 'query',
  required: false,
  note: 'lot 코드로 필터'
}

const LIMIT_ARG: ApiArg = {
  name: 'limit',
  kind: 'query',
  required: false,
  note: '반환 row 수 제한'
}

const EQP_ID_ARG: ApiArg = {
  name: 'eqp_id',
  kind: 'query',
  required: false,
  note: '쉼표로 여러 장비 지정 (예: ECXDX123,ECDX456). 최대 5개, 초과분은 잘림'
}

export const apiGroups: ApiGroup[] = [
  {
    name: '공통',
    description: '서비스 상태, 공지, SEM 장비 기준 목록입니다.',
    icon: 'i-lucide-server',
    endpoints: [
      {
        method: 'GET',
        path: '/api/health/services',
        summary: 'OpenSearch, Redis, MinIO 같은 백엔드 의존 서비스 상태를 반환합니다.',
        args: [],
        response: 'ServicesHealthResponse',
        auth: '토큰 가능',
        example: { path: '/health/services' }
      },
      {
        method: 'GET',
        path: '/api/sem-list',
        summary: 'E-Beam 장비 목록과 fab, model, vendor, IP, online/offline 기준 필드를 반환합니다.',
        args: [],
        response: 'SemListRow[]',
        auth: '토큰 가능',
        example: { path: '/sem-list' }
      },
      {
        method: 'GET',
        path: '/api/announcements',
        summary: '홈 화면 공지 목록을 반환합니다.',
        args: [],
        response: 'Announcement[]',
        auth: '토큰 가능',
        example: { path: '/announcements' }
      }
    ]
  },
  {
    name: 'E-Beam Storage / Hardware',
    description: 'CD-SEM/HV-SEM 장비 상태, storage, hardware 보조 서비스 데이터입니다.',
    icon: 'i-lucide-hard-drive',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/storage',
        summary: 'tool_slug가 cdsem 또는 hvsem일 때 storage 현황 row를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG],
        response: 'StorageRow[]',
        auth: '토큰 가능',
        example: { path: '/cdsem/storage', query: { fab_name: 'M16A,R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/ppid-unavailable',
        summary: 'PPID(레시피) 접근 불가 장비 목록을 반환합니다. (sem_list와 IP 매칭)',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG],
        response: 'PpidUnavailableSnapshot',
        auth: '토큰 가능',
        example: { path: '/hvsem/ppid-unavailable' }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/hardware/{eqp_id}/{service}',
        summary: 'BSM, FDC, BM/PM 같은 hardware 보조 서비스 payload를 반환합니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'eqp_id', kind: 'path', required: true, note: '장비 ID (sem-list의 eqp_id)' },
          { name: 'service', kind: 'path', required: true, note: 'bsm, reso-center, fdc, mdc, sce, bm-pm, sharpness 중 하나' },
          FAB_NAME_ARG,
          { name: 'start', kind: 'query', required: false, note: 'ISO-8601 시각. 생략 시 기본 조회 기간' },
          { name: 'end', kind: 'query', required: false, note: 'ISO-8601 시각. 생략 시 현재 시각' }
        ],
        response: 'HardwareServicePayload',
        auth: '토큰 가능',
        example: { path: '/cdsem/hardware/EQP01/bsm', query: { fab_name: 'M11' } }
      }
    ]
  },
  {
    name: 'Recipe Search',
    description: 'recipe catalog, open recipe, lateral recipe, measurement history 데이터입니다.',
    icon: 'i-lucide-search-code',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/recipes',
        summary: 'CD-SEM/HV-SEM recipe 목록을 fab 기준으로 조회합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG],
        response: 'RecipeCatalogRow[]',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-search/recipes', query: { fab_name: 'M11' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/recipe-detail',
        summary: 'recipe_name에 해당하는 open recipe 상세 데이터를 반환합니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'recipe_name', kind: 'query', required: true, note: '조회할 recipe 이름' },
          FAB_NAME_ARG
        ],
        response: 'RecipeOpenPayload',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-search/recipe-detail', query: { recipe_name: 'RCP_001' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/parameters',
        summary: 'recipe의 parameter(idp_image_info) row 목록과 row·parameter 개수를 반환합니다. 장비에 접속하지 않으므로 가볍게 반복 호출할 수 있습니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'recipe_name', kind: 'query', required: true, note: '조회할 recipe 이름' },
          FAB_NAME_ARG
        ],
        response: 'ParameterListResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-search/parameters', query: { recipe_name: 'RCP_001' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/measurement-points',
        summary: '해당 parameter의 측정 위치(wafer_mp_info) row만 필터링해 반환합니다. 장비에 접속하지 않습니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'recipe_name', kind: 'query', required: true, note: '조회할 recipe 이름' },
          { name: 'parameter', kind: 'query', required: true, note: 'parameters 응답의 Parameter 값' },
          FAB_NAME_ARG
        ],
        response: 'MeasurementPointsResponse',
        auth: '토큰 가능',
        example: {
          path: '/cdsem/recipe-search/measurement-points',
          query: { recipe_name: 'RCP_001', parameter: 'Para_13' }
        }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/measurement-locations',
        summary: 'recipe의 parameter row 전체와 측정 위치(wafer_mp_info) 전체를 한 번에 반환합니다. 장비가 아니라 IDP 버전 index(cdsem_idp_ver / hvsem_idp_ver)의 최신 버전을 읽으므로 장비 접속 없이 recipe 단위로 반복 호출할 수 있습니다. version과 modified가 어느 버전인지 알려 줍니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'recipe_name', kind: 'query', required: true, note: '조회할 recipe 이름 (index에 없으면 404)' },
          { name: 'fab_name', kind: 'query', required: false, note: 'fab 이름 하나 (예: R3). 생략하면 fab에 관계없이 가장 높은 버전' }
        ],
        response: 'RecipeLocationsResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-search/measurement-locations', query: { recipe_name: 'RCP_001', fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-search/param-info',
        summary: 'parameter의 AMP, AF/PR, 이미지별 빔 조건을 반환합니다. 같은 parameter가 여러 row에 걸쳐 있으면 occurrences 배열로 모두 내려갑니다(200건 상한, 초과 시 truncated=true와 total_occurrences로 알려 줍니다). 장비 FTP를 읽으므로 occurrence당 최대 5개 파일을 조회합니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'recipe_name', kind: 'query', required: true, note: '조회할 recipe 이름' },
          { name: 'parameter', kind: 'query', required: true, note: 'parameters 응답의 Parameter 값' },
          {
            name: 'include',
            kind: 'query',
            required: false,
            note: 'amp, af_pr, images 중 쉼표로 지정. 생략하면 전체입니다. 제외한 항목은 장비 파일을 읽지 않으므로 호출이 가벼워집니다'
          },
          FAB_NAME_ARG
        ],
        response: 'ParamInfoResponse',
        auth: '토큰 가능',
        example: {
          path: '/cdsem/recipe-search/param-info',
          query: { recipe_name: 'RCP_001', parameter: 'Para_13', include: 'amp' }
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
        auth: '토큰 가능',
        example: {
          path: '/cdsem/recipe-search/param-detail',
          body: {
            items: [{
              locator: { eqp_ip: '10.1.2.3', class_name: 'CLS', idw: 'IDW_A', idp: 'IDP_B' },
              parameter: 'Para_13',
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
        auth: '토큰 가능',
        example: {
          path: '/cdsem/recipe-search/registry-check',
          body: { recipes: [{ recipe_name: 'ADI/RCP_001', fab_name: 'R3' }] }
        }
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
        auth: '토큰 가능',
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
          { name: 'name', kind: 'query', required: true, note: '이미지 이름 (최대 256자). Provision은 "wafer.tif#12.webp"(TIFF 파일명#이미지 ID)이며 #은 %23으로 인코딩' }
        ],
        response: 'image/jpeg',
        auth: '토큰 가능',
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
        summary: 'recipe_name에 해당하는 lateral recipe 데이터를 반환합니다.',
        args: [
          TOOL_SLUG_ARG,
          { name: 'recipe_name', kind: 'query', required: true, note: '조회할 recipe 이름' },
          FAB_NAME_ARG
        ],
        response: 'LateralRecipePayload',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-search/lateral', query: { recipe_name: 'RCP_001' } }
      },
      {
        method: 'GET',
        path: '/api/meas-hist',
        summary: 'tool_type, fab_name, recipe_name 기준 measurement history를 조회합니다.',
        args: [
          { name: 'tool_type', kind: 'query', required: false, note: 'cd-sem 또는 hv-sem' },
          { name: 'fab_name', kind: 'query', required: false, note: 'fab 이름 하나 (예: M11)' },
          { name: 'recipe_name', kind: 'query', required: false, note: 'recipe 이름으로 필터' }
        ],
        response: 'MeasHistPayload',
        auth: '토큰 가능',
        example: { path: '/meas-hist', query: { tool_type: 'cd-sem', fab_name: 'M11' } }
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
          detail: '숫자 값만 필요하면 /api/msr-files(파싱된 JSON, 최대 200건), 장비가 쓴 원본 파일이 필요하면 /api/msr-files/download(zip, 최대 100건)를 씁니다. 목록이 더 길면 그 크기로 나눠 호출합니다. row의 class_name, total_images를 함께 넘기면 조회가 정확해지지만 생략해도 됩니다.'
        },
        {
          title: '받지 못한 MSR 확인하기',
          detail: '원본은 보존 기간이 지나면 지워집니다. 측정 이력에 있어도 원본이 없을 수 있으므로, zip 안 _skipped.json에서 404(기록 없음)·410(보존 기간 만료)으로 빠진 MSR을 확인하십시오.'
        }
      ],
      code: `import io
import json
import zipfile

# 1) 측정 이력 검색 — 조건은 반복해서 여러 값을 줄 수 있습니다 (예: "fab": ["M11", "R3"])
params = {
    "tool_type": "cd-sem",
    "fab": "M11",
    "recipe": "RCP_001",
    "from": "2026-10-01",
    "to": "2026-10-22",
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
        path: '/api/meas-hist/search',
        summary: '측정 이력을 검색해 MSR 목록을 찾습니다. 스큐보아 검색창이 쓰는 endpoint입니다. fab, model, eq, recipe, lot, msr, q는 여러 번 주면 OR, 서로 다른 조건끼리는 AND로 묶입니다. tool_type, from, to, offset, limit은 한 번만 줄 수 있고 두 번 주면 400입니다. 최신 측정이 먼저 옵니다. 아래 목록에 없는 인자도 400으로 거절합니다 — 인자 이름(lot, eq, fab, recipe)은 응답 row의 필드 이름(lot_id, eqp_id, fab_name, recipe_name)과 다릅니다.',
        args: [
          { name: 'tool_type', kind: 'query', required: false, note: 'cd-sem, hv-sem, provision, veritysem 중 하나. 생략하면 cd-sem과 hv-sem만 검색합니다 — Provision과 VeritySEM 측정은 tool_type을 지정해야 나옵니다' },
          { name: 'fab', kind: 'query', required: false, note: 'fab 이름 (예: M11). 반복 가능' },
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
        response: '{ total, capped, offset, limit, range, out_of_retention, rows: MeasHistRow[] } — row에 msr, class_name, total_images, eqp_ip, eqp_id, lot_id, recipe_name, timestamp, msr_check 등이 담깁니다',
        auth: '토큰 가능',
        example: {
          path: '/meas-hist/search',
          query: { tool_type: 'cd-sem', fab: 'M11', recipe: 'RCP_001', from: '2026-10-01', to: '2026-10-22', limit: '500' },
          timeout: 30,
          read: `page = resp.json()
msrs = [row["msr"] for row in page["rows"] if row["msr"]]
print(page["total"], msrs[:5])`
        }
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
        response: 'MsrFilePayload',
        auth: '토큰 가능',
        example: { path: '/msr-file', query: { msr: 'MSR_001' } }
      },
      {
        method: 'POST',
        path: '/api/msr-files',
        summary: '여러 MSR의 파싱된 JSON을 한 번에 조회합니다. 요청 1회로 처리되므로 MSR마다 /api/msr-file을 부르는 것보다 rate limit에 여유가 있습니다. 없는 MSR은 results에서 빠집니다.',
        args: [
          { name: 'items', kind: 'body', required: true, note: '[{ msr, class_name?, total_images? }] — /api/meas-hist/search row의 값을 그대로 담습니다. 최대 200건' }
        ],
        response: '{ results: MsrFilePayload[] }',
        auth: '토큰 가능',
        example: { path: '/msr-files', body: { items: [{ msr: 'MSR_001' }, { msr: 'MSR_002' }] } }
      },
      {
        method: 'GET',
        path: '/api/msr-file/download',
        summary: 'MinIO에 저장된 원본 파일을 그대로 내려받습니다 — raw .MSR 텍스트 또는 후처리 pickle. 보존 기간이 지난 파일은 410 으로 답하므로 404(없는 측정)와 구분해 처리하십시오. 파싱된 값이 필요하면 /api/msr-file 을 쓰십시오.',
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
        auth: '토큰 가능',
        example: {
          path: '/msr-file/download',
          query: { msr: 'MSR_001', kind: 'pkl' },
          read: `import pickle
from pathlib import Path

# 메모리에서 바로 열기
document = pickle.loads(resp.content)
df = document["df_result_data"]

# 또는 파일로 저장 (kind=raw 도 같은 방식 — 텍스트 인코딩은 확인 전이므로 bytes 그대로 저장)
Path("MSR_001.pkl").write_bytes(resp.content)`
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
        auth: '토큰 가능',
        example: {
          path: '/msr-files/download',
          body: { msrs: ['MSR_001', 'MSR_002'], kind: 'pkl' },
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
          { name: 'eqp_ip', kind: 'query', required: true, note: '/api/msr-file 응답의 eqp_ip' },
          { name: 'class_name', kind: 'query', required: true, note: '/api/msr-file 응답의 class_name' },
          { name: 'msr', kind: 'query', required: true, note: 'MSR identifier' },
          { name: 'ext', kind: 'query', required: false, note: 'jpg(.jpg/.jpeg) 또는 tif(.tif/.tiff)로 필터. 대소문자 무관' }
        ],
        response: '{ msr, class_name, images: string[], total }',
        auth: '토큰 가능',
        example: {
          path: '/msr-images',
          query: { eqp_ip: '10.1.2.3', class_name: 'CLS', msr: 'MSR_001', ext: 'jpg' }
        }
      },
      {
        method: 'GET',
        path: '/api/msr-image',
        summary: '측정 이미지 1장을 원본 바이트로 반환합니다. HV-SEM은 한 측정 point에 -U/-T/-M/-L 여러 파일이 있으므로 파일명은 /api/msr-images 목록에서 얻습니다. 측정 조건이 있으면 X-Msr-Cond 헤더(URL 인코딩)로 함께 내려갑니다.',
        args: [
          { name: 'eqp_ip', kind: 'query', required: true, note: '/api/msr-file 응답의 eqp_ip' },
          { name: 'class_name', kind: 'query', required: true, note: '/api/msr-file 응답의 class_name' },
          { name: 'msr', kind: 'query', required: true, note: 'MSR identifier' },
          { name: 'name', kind: 'query', required: true, note: '이미지 파일명 (최대 256자)' },
          { name: 'preview', kind: 'query', required: false, note: '1이면 TIFF를 브라우저용 WebP로 변환해 반환. 분석용이면 생략해 원본을 받으십시오' }
        ],
        response: 'image/jpeg | image/tiff | image/webp(Provision)',
        auth: '토큰 가능',
        example: {
          path: '/msr-image',
          query: { eqp_ip: '10.1.2.3', class_name: 'CLS', msr: 'MSR_001', name: 'S04_M0004-01MP.jpeg' },
          timeout: 60,
          read: `from pathlib import Path

Path("S04_M0004-01MP.jpeg").write_bytes(resp.content)`
        }
      }
    ]
  },
  {
    name: 'AFM',
    description: 'AFM 측정 결과 파일, point별 profile, 이미지와 원본입니다. 파일명(filename)에 #가 들어 있어 URL 경로에 그대로 쓰면 HTTP 클라이언트가 # 뒤를 fragment로 잘라 버립니다. 경로에 넣기 전에 항상 퍼센트 인코딩하십시오 (Python: urllib.parse.quote(filename, safe="")). 아래 예시의 경로는 인코딩된 형태입니다. 팁 모니터링, 가동 현황, Recipe 현황 화면은 /api/afm/files의 row만으로 브라우저에서 계산하므로 스크립트도 이 호출 하나로 같은 입력을 얻습니다. afm endpoint는 rate limit 대상에서 제외되어 있습니다. 응답은 대부분 { success, data, tool, message } 형태이고, 없는 파일은 404와 { success: false, error, message, tool }로 답합니다.',
    icon: 'i-lucide-ruler',
    endpoints: [
      {
        method: 'GET',
        path: '/api/afm/tools',
        summary: 'AFM 장비 목록을 반환합니다. 다른 endpoint의 tool 값에는 name을 씁니다.',
        args: [],
        response: 'AfmToolRow[] — { id, name, label, fab }. 응답 자체가 배열이며 success 봉투가 없습니다',
        auth: '토큰 가능',
        example: { path: '/afm/tools' }
      },
      {
        method: 'GET',
        path: '/api/afm/files',
        summary: '장비 하나의 AFM 측정 목록을 반환합니다. filename, recipe, lot, 측정 시각, 이미지 종류별 파일 목록, 팁 정보가 row 하나에 담깁니다.',
        args: [
          AFM_TOOL_ARG,
          { name: 'compact', kind: 'query', required: false, note: '1이면 row에서 파일 목록(*_dir_list 7개)을 뺍니다. 응답이 80~91% 작아지므로 파일 목록이 필요 없으면 지정하십시오' }
        ],
        response: '{ success, data: AfmMeasurementRow[], total, tool, message }',
        auth: '토큰 가능',
        example: { path: '/afm/files', query: { tool: 'MAP608' } }
      },
      {
        method: 'GET',
        path: '/api/afm/files/{filename}',
        summary: '측정 파일 하나의 상세를 반환합니다 — Info, summary, 측정 row, 그리고 profile 조회에 쓰는 available_points.',
        args: [AFM_FILENAME_ARG, AFM_TOOL_ARG],
        response: '{ success, data: AfmFileDetail, message } — data는 filename, tool, pickle_filename, information, summary, available_points, data. 없으면 404',
        auth: '토큰 가능',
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
        auth: '토큰 가능',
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
        auth: '토큰 가능',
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
        auth: '토큰 가능',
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
        auth: '토큰 가능',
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
        auth: '토큰 가능',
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
        auth: '토큰 가능',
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
    description: '기간, fab, lot 기준 recipe TAT ranking, summary, trend, device 목록입니다.',
    icon: 'i-lucide-timer',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/ranking',
        summary: 'recipe TAT ranking row를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG, LIMIT_ARG],
        response: 'RecipeTatRankingResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-tat/ranking', query: { fab_name: 'M11', limit: '100' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/summary',
        summary: 'recipe TAT summary 지표를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG],
        response: 'RecipeTatSummaryResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-tat/summary', query: { lot_cd: 'LOT001' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/daily-trend',
        summary: 'recipe TAT 일자별 trend point를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG],
        response: 'RecipeTatTrendResponse',
        auth: '토큰 가능',
        example: { path: '/hvsem/recipe-tat/daily-trend', query: { fab_name: 'M14' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/devices',
        summary: 'recipe TAT 화면에서 선택할 device 목록을 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS],
        response: 'RecipeTatDeviceResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-tat/devices', query: { fab_name: 'M11' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/equipments',
        summary: '장비별 fleet table row와 배지 판정용 fleet 분위수를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS],
        response: 'RecipeTatEquipmentsResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-tat/equipments', query: { fab_name: 'R3' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/recipe-tat/equipment-compare',
        summary: '선택한 장비(최대 5대)의 trend와 recipe 매트릭스를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, EQP_ID_ARG],
        response: 'RecipeTatEquipmentCompareResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/recipe-tat/equipment-compare', query: { fab_name: 'R3', eqp_id: 'ECXDX123,ECDX456' } }
      }
    ]
  },
  {
    name: 'Fail Issue',
    description: '기간, fab, lot 기준 fail issue summary, trend, ranking, device 목록입니다.',
    icon: 'i-lucide-triangle-alert',
    endpoints: [
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/summary',
        summary: 'fail issue summary 지표를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG],
        response: 'FailIssueSummaryResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/fail-issue/summary', query: { fab_name: 'M11' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/daily-trend',
        summary: 'fail issue 일자별 trend point를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG],
        response: 'FailIssueTrendResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/fail-issue/daily-trend', query: { lot_cd: 'LOT001' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/align-ranking',
        summary: 'align fail ranking row를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG, LIMIT_ARG],
        response: 'FailIssueRankingResponse',
        auth: '토큰 가능',
        example: { path: '/hvsem/fail-issue/align-ranking', query: { limit: '50' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/meas-ranking',
        summary: 'measurement fail ranking row를 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS, LOT_CD_ARG, LIMIT_ARG],
        response: 'FailIssueRankingResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/fail-issue/meas-ranking', query: { fab_name: 'M11' } }
      },
      {
        method: 'GET',
        path: '/api/{tool_slug}/fail-issue/devices',
        summary: 'fail issue 화면에서 선택할 device 목록을 반환합니다.',
        args: [TOOL_SLUG_ARG, FAB_NAME_ARG, ...PERIOD_ARGS],
        response: 'FailIssueDeviceResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/fail-issue/devices' }
      }
    ]
  },
  {
    name: 'CD-SEM Device Statistics',
    description: 'CD-SEM device 통계와 lot별 recipe statistics/trend 데이터입니다.',
    icon: 'i-lucide-table-properties',
    endpoints: [
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/r3-device-grp',
        summary: 'R3 device group 기준 row를 반환합니다.',
        args: [],
        response: 'R3DeviceGroupRow[]',
        auth: '토큰 가능',
        example: { path: '/cdsem/device-statistics/r3-device-grp' }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/device-desc',
        summary: 'fac_id 기준 device description row를 반환합니다.',
        args: [
          { name: 'fac_id', kind: 'query', required: false, note: '쉼표로 여러 fac 지정 (예: M11,M14). 생략하면 전체' }
        ],
        response: 'DeviceDescRow[]',
        auth: '토큰 가능',
        example: { path: '/cdsem/device-statistics/device-desc', query: { fac_id: 'M11,M14' } }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/recipe-statistics',
        summary: 'lot_cds 기준 최신 주차 recipe statistics bucket을 반환합니다.',
        args: [
          { name: 'lot_cds', kind: 'query', required: false, note: '쉼표로 lot 코드 여러 개 (예: R001,R002)' }
        ],
        response: 'RecipeStatisticsResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/device-statistics/recipe-statistics', query: { lot_cds: 'R001,R002' } }
      },
      {
        method: 'GET',
        path: '/api/cdsem/device-statistics/recipe-trend',
        summary: 'lot_cds와 기간 기준 주차별 recipe statistics trend를 반환합니다.',
        args: [
          { name: 'lot_cds', kind: 'query', required: false, note: '쉼표로 lot 코드 여러 개' },
          ...PERIOD_ARGS
        ],
        response: 'RecipeTrendResponse',
        auth: '토큰 가능',
        example: { path: '/cdsem/device-statistics/recipe-trend', query: { lot_cds: 'R001' } }
      }
    ]
  },
  {
    name: '계정, 운영',
    description: '내 API token 조회와 관리자용 활동 통계, 운영 로그 조회 endpoint입니다.',
    icon: 'i-lucide-shield-check',
    endpoints: [
      {
        method: 'GET',
        path: '/api/account/api-tokens',
        summary: '내 API token 목록을 반환합니다. 발급과 폐기는 Settings 화면에서만 가능합니다.',
        args: [],
        response: '{ tokens: ApiTokenView[] }',
        auth: '토큰 가능',
        example: { path: '/account/api-tokens' }
      },
      {
        method: 'GET',
        path: '/api/activity/summary',
        summary: '전체 사용자 활동 summary를 반환합니다.',
        args: [],
        response: 'ActivitySummaryResponse',
        auth: '관리자',
        example: { path: '/activity/summary' }
      },
      {
        method: 'GET',
        path: '/api/admin/logs',
        summary: '운영 로그를 조건별로 조회합니다.',
        args: [
          { name: 'level', kind: 'query', required: false, note: '쉼표로 여러 level (예: ERROR,WARNING)' },
          { name: 'path', kind: 'query', required: false, note: '요청 경로 부분 일치' },
          { name: 'user_id', kind: 'query', required: false, note: '사용자 ID 정확히 일치' },
          { name: 'q', kind: 'query', required: false, note: '메시지, 경로, 예외 내용 전문 검색' },
          { name: 'from', kind: 'query', required: false, note: 'ISO-8601 시각 이후 로그만' },
          { name: 'to', kind: 'query', required: false, note: 'ISO-8601 시각 이전 로그만' },
          { name: 'limit', kind: 'query', required: false, note: '반환 건수 제한' }
        ],
        response: 'AdminLogQueryResponse',
        auth: '관리자',
        example: { path: '/admin/logs', query: { level: 'ERROR', limit: '50' } }
      }
    ]
  }
]
