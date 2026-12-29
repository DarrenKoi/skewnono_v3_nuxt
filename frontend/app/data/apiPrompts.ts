// "LLM에게 이렇게 시켜보세요" — the requests a colleague copies from /endpoints into the LLM
// that writes their script. Most people here do not write the code themselves, so the unit
// of help is a request that works when pasted, not a reference page to read.
//
// A copied request carries four things (utils/apiLlmDoc.ts builds it): the task, how to
// work, the rules below, and the documentation of only the endpoints it names.
//
// ponytail: the text is copied by hand and never served at a URL such as /llms.txt. An open
// catalog file would offer every path, original files included, to any agent that finds it
// (docs/next_gen/2026-12-21-agent-platform-directions.md, 9절). Add one if a harness needs
// to fetch it.

export type ApiPrompt = {
  title: string
  // What the reader ends up with, in one line.
  result: string
  // 〈 〉 marks what the reader fills in after pasting.
  ask: string
  // `${method} ${path}` as in the catalog. apiLlmDoc.test.ts checks that each one exists.
  endpoints: string[]
}

// The short guide (utils/apiLlmDoc.ts `guideDoc`): a map of the API for an LLM that can run
// commands. It finds an endpoint here, looks its details up, then calls it.
export const LLM_GUIDE_STEPS = [
  '하려는 일에 맞는 endpoint를 아래 카탈로그에서 고릅니다.',
  '작업 폴더에 skewnono-api.md가 있으면 고른 endpoint를 제목(예: ### GET /api/sem-list)으로 검색해 그 부분과 "꼭 지킬 것"만 읽습니다. 파일이 크니 통째로 읽지 않습니다. 파일이 없으면 저에게 API 리스트 화면(http://skewnono.skhynix.com/endpoints)에서 받아 달라고 하거나, 범위를 좁혀 한 번 호출해 실제 응답을 확인합니다.',
  '터미널이나 Python 실행 도구로 직접 호출합니다. 직접 실행할 수 없으면 제가 실행할 짧은 코드를 주고 결과를 기다립니다.',
  '받은 건수와 적용된 조건을 확인한 뒤 답합니다. 카탈로그에 없는 endpoint나 인자는 지어내지 않습니다.'
]

// The few of LLM_API_RULES that break a call or an answer when unknown.
export const LLM_GUIDE_RULES = [
  '토큰은 환경 변수 SKEWNONO_TOKEN에서 읽고 화면, 코드, 파일에 적지 않습니다.',
  '경로의 { }는 값으로 바꿉니다. 경로에 넣는 값에 #이나 /가 있으면 퍼센트 인코딩합니다.',
  '인자 뒤의 *는 필수라는 뜻입니다. 경로에 없는 인자는 GET이면 query, POST이면 JSON 본문에 넣습니다. 대부분의 endpoint는 모르는 인자를 오류 없이 무시하므로 이름을 그대로 씁니다.',
  'fab_name은 M16A, R3처럼 적습니다. 어떤 fab과 장비가 있는지는 GET /api/sem-list로 확인합니다.',
  '측정 이력의 시각은 끝에 Z가 붙어 있어도 한국 시각(KST)입니다.',
  '호출은 5초에 50회까지입니다. 큰 응답은 파일로 저장하고 건수와 첫 row만 출력합니다.',
  '0건은 "없었다"는 증거가 아니고 null은 0이 아닙니다.'
]

export const LLM_WORKING_RULES = [
  '〈 〉 안의 값이 비어 있거나 예시 그대로이면 코드를 쓰기 전에 저에게 물어봐 주세요.',
  'Python 3와 requests, pandas, openpyxl, matplotlib만 써 주세요. 시작할 때 설치되어 있는지 확인하고, 없으면 설치 명령을 알려 주세요. 사내 PC라 다른 패키지는 설치가 안 될 수 있으니 필요하면 먼저 물어봐 주세요.',
  '처음부터 전부 받지 말고, 범위를 좁혀 한 번만 호출해 실제 응답의 필드 이름과 건수를 확인한 뒤 나머지를 작성해 주세요. 직접 실행할 수 없는 환경이면 확인용 짧은 코드를 먼저 주세요. 제가 실행해서 결과를 알려 드리겠습니다.',
  '아래 문서에 없는 endpoint, 인자, 필드 이름을 지어내지 마세요. 필요한 데이터가 문서에 없으면 없다고 말해 주세요.',
  '결과 맨 앞에 조회 조건, 조회한 시각, 받은 건수, 빠지거나 실패한 건수를 적어 주세요.',
  '숫자로 확인된 사실과 원인에 대한 추측을 구분해서 써 주세요.'
]

// Each rule is here because a script or an LLM got it wrong against the real API
// (docs/next_gen/2026-12-22-endpoint-skill-readiness-review.md) or cannot know it.
export const LLM_API_RULES = [
  'BASE_URL에 이미 /api가 들어 있습니다. 문서의 경로 /api/sem-list는 f"{BASE_URL}/sem-list"로 부릅니다. /api를 두 번 붙이지 마세요. 사내망에서만 접속되고 https가 아니라 http입니다.',
  '토큰은 환경 변수 SKEWNONO_TOKEN에서 읽습니다. 코드, 로그, 결과 파일에 토큰을 적거나 출력하지 마세요.',
  '대부분의 endpoint는 모르는 인자를 오류 없이 무시합니다. 인자 이름은 문서에 적힌 그대로 쓰세요. 응답의 필드 이름과 다를 수 있습니다. 적용된 조건(fab_names, start_date, end_date, range 등)이 응답에 들어 있으면 요청과 같은지 확인하고, 없으면 받은 row의 값으로 확인하세요.',
  '선택 인자를 생략하면 그 조건으로 거르지 않습니다. 예외는 인자 설명에 적혀 있습니다. 날짜 기본값은 오늘이 아니라 데이터가 있는 마지막 날을 기준으로 하므로, "최근 7일"처럼 기간이 정해진 일에는 시작일과 종료일을 직접 넣으세요.',
  'fab은 fab_name(M16A, R3)으로 지정합니다. fac_id(M16)는 상위 묶음이라 다른 값입니다. 어떤 fab과 장비가 있는지 모르면 GET /api/sem-list(인자 없음, 장비마다 eqp_id, fab_name, eqp_model_cd)로 확인하세요.',
  'lot_id(RJKT259738)는 Lot 하나의 번호이고 lot_cd(RJKT)는 제품 코드입니다. 서로 바꿔 쓰지 마세요.',
  '측정과 장비의 시각은 한국 시각(KST)입니다. 오프셋이 없는 시각은 KST로 읽고, 측정 이력의 timestamp, start_time, end_time은 끝에 Z가 붙어 있어도 KST이니 9시간을 더하지 마세요. +09:00이나 +00:00이 적힌 시각은 적힌 대로 읽습니다. checked_at과 generated_at의 Z는 실제 UTC입니다.',
  '호출은 사용자당 5초에 50회까지입니다. 반복 호출 사이에 0.2초를 쉬고, 여러 건을 한 번에 받는 endpoint가 있으면 그것을 쓰세요. 429가 오면 Retry-After 헤더의 초만큼 기다린 뒤 다시 보냅니다.',
  '400, 401, 403, 404, 410은 다시 보내도 같은 답이 옵니다. 재시도하지 말고 본문을 읽어 원인을 고치세요. 403은 토큰으로 열 수 없는 데이터이거나 계정이 차단된 경우입니다. 502와 503은 두 번까지만 간격을 두고 다시 시도하고, 그래도 같으면 메시지를 보여 주고 멈추세요. 접속 장애일 수도 있고 서버 설정 문제일 수도 있습니다. recipe-search는 recipe 이름이나 fab이 틀렸을 때도 502입니다.',
  '오류 본문은 세 가지입니다. JSON의 error가 문자열이거나, {"code", "message"} 객체이거나, JSON이 아닌 글입니다. JSON으로 읽지 못하면 상태 코드와 본문 앞부분을 그대로 보여 주세요.',
  '0건은 "없었다"는 증거가 아닙니다. 조건이 틀렸는지, 보관 기간을 벗어났는지 먼저 확인하세요. null은 0이 아니라 "값이 없거나 판단할 수 없음"입니다.',
  '응답이 수백 KB에서 몇 MB인 endpoint가 있습니다. 응답을 통째로 출력하지 말고 파일로 저장한 뒤 건수와 첫 row만 출력하세요.',
  '문서의 응답 예시는 필드 이름을 보여 주려고 줄인 것이고 값은 지어낸 값입니다. "... 외 N개"는 생략 표시이며 실제 응답에는 없습니다. 예시의 장비 ID, recipe, MSR 이름을 실제 값으로 쓰지 마세요.'
]

export const API_PROMPTS: ApiPrompt[] = [
  {
    title: '연결 확인하고 장비 목록 받기',
    result: '토큰이 되는지 확인하고 장비 목록을 Excel로 저장합니다. 처음이라면 이것부터 해 보십시오.',
    ask: `SKEWNONO API에 연결되는지 확인하는 스크립트를 만들어 주세요.

1. 제 토큰이 유효한지 확인하고, 안 되면 무엇이 문제인지 한국어로 알려 주세요.
2. 장비 목록을 받아 fab별, 장비군별(CD-SEM, HV-SEM, VeritySEM, Provision) 대수를 표로 출력해 주세요. 아직 연결되지 않은 장비는 옆에 따로 세어 주세요.
3. 두 목록을 시트로 나눠 Excel 파일 하나로 저장해 주세요.`,
    endpoints: ['GET /api/me', 'GET /api/sem-list', 'GET /api/sem-list/pending']
  },
  {
    title: 'Lot 하나의 CD 값 모아 보기',
    result: 'parameter별 통계표(Excel)와 시간순 그래프(PNG)를 만듭니다.',
    ask: `Lot 〈lot_id, 예: RJKT259738〉을 최근 〈7〉일 동안 측정한 결과를 모아 주세요. 7일이 넘으면 7일씩 나눠 받아 합쳐 주세요.

1. 측정마다, parameter마다 측정 시각, 장비, recipe, 측정점 수, 평균, 표준편차, 최솟값, 최댓값을 표로 만들어 Excel로 저장해 주세요.
2. parameter마다 가로축은 시각, 세로축은 CD 평균인 그래프를 장비별로 색을 나눠 PNG로 저장해 주세요.
3. recipe와 parameter가 여러 개면 목록을 먼저 보여 주고 무엇을 받을지 물어봐 주세요. 서로 다른 recipe의 값은 합치지 말고 나눠 주세요.
4. 값을 받지 못한 측정이 몇 건이고 왜 못 받았는지, 아직 수집되지 않은 날짜가 있는지 따로 알려 주세요.`,
    endpoints: ['GET /api/meas-hist/lot-parameter']
  },
  {
    title: 'MSR 원본 파일 한꺼번에 받기',
    result: '조건에 맞는 측정의 원본(.MSR 또는 pickle)을 폴더에 내려받습니다.',
    ask: `아래 조건에 맞는 측정의 원본 파일을 모두 내려받는 스크립트를 만들어 주세요.

- 장비군: 〈cd-sem〉
- fab: 〈R3〉
- recipe: 〈ADI/ADI_CD_BIAS_001〉
- 기간: 〈최근 7일〉
- 파일 종류: 〈raw(장비가 쓴 .MSR 원본) 또는 pkl(후처리 pickle)〉

1. 받기 전에 대상이 몇 건인지 먼저 보여 주고 계속할지 물어봐 주세요.
2. 100건씩 나눠 받고 진행 상황을 출력해 주세요.
3. 중간에 멈췄다가 다시 실행하면 이미 받은 파일은 건너뛰어 주세요.
4. 받지 못한 MSR과 그 이유를 Excel로 저장해 주세요.`,
    endpoints: ['GET /api/meas-hist/search', 'POST /api/msr-files/download']
  },
  {
    title: '측정 이미지 저장하기',
    result: 'Lot의 측정 이미지를 측정별 폴더로 정리해 저장합니다.',
    ask: `〈CD-SEM〉으로 측정한 Lot 〈lot_id, 예: RJKT259738〉의 측정 이미지를 내려받는 스크립트를 만들어 주세요.

1. 측정(MSR)마다 폴더를 만들고 그 안에 이미지를 저장해 주세요. 형식은 〈jpg〉만 받아 주세요. Provision은 형식을 고르지 말고 있는 그대로 받아 주세요.
2. 이미지는 장비에서 직접 읽어 오므로 동시에 여러 장을 받지 말고 한 장씩 받아 주세요.
3. 받기 전에 전체 이미지가 몇 장인지 먼저 보여 주고 계속할지 물어봐 주세요.
4. 이미 받은 이미지는 건너뛰고, 실패한 이미지는 목록으로 남겨 주세요.`,
    endpoints: ['GET /api/meas-hist/search', 'GET /api/msr-images', 'GET /api/msr-image']
  },
  {
    title: '주간 TAT · Fail 보고서 만들기',
    result: '이번 주와 지난주를 비교한 보고서를 HTML 한 장으로 만듭니다.',
    ask: `〈R3〉 fab 〈CD-SEM〉의 최근 7일(어제까지) 현황을 그 앞 7일과 비교하는 보고서를 만들어 주세요.

1. 측정 횟수, 총 측정 시간, align fail, measurement fail이 얼마나 늘고 줄었는지 요약표를 만들어 주세요.
2. 날짜별 추이 그래프를 넣어 주세요.
3. 총 측정 시간이 많은 recipe 10개와 fail이 많은 recipe 10개를 표로 넣어 주세요.
4. 같은 일을 다른 장비보다 오래 하는 장비와 fail이 예상보다 많은 장비를 뽑아 주세요. 표본이 적어 판단할 수 없는 장비는 따로 적어 주세요.
5. 인터넷 연결 없이 열리는 HTML 파일 하나로 저장해 주세요.`,
    endpoints: [
      'GET /api/{tool_slug}/recipe-tat/summary',
      'GET /api/{tool_slug}/recipe-tat/daily-trend',
      'GET /api/{tool_slug}/recipe-tat/ranking',
      'GET /api/{tool_slug}/recipe-tat/equipments',
      'GET /api/{tool_slug}/fail-issue/summary',
      'GET /api/{tool_slug}/fail-issue/daily-trend',
      'GET /api/{tool_slug}/fail-issue/align-ranking',
      'GET /api/{tool_slug}/fail-issue/meas-ranking',
      'GET /api/{tool_slug}/fail-issue/equipments'
    ]
  },
  {
    title: '저장 공간이 부족한 장비 찾기',
    result: '사용률이 높은 장비를 Excel로 정리합니다. 매일 아침 자동으로 돌릴 수 있습니다.',
    ask: `〈R3, M16A〉 fab의 CD-SEM과 HV-SEM 가운데 저장 공간을 〈85〉% 이상 쓴 장비를 찾아 주세요.

1. 사용률이 높은 순서로 장비 ID, fab, 모델, 사용률, 남은 용량, recipe 개수, 수집 날짜를 Excel로 저장해 주세요.
2. 장비 목록에는 있는데 저장 공간 정보가 없거나 비어 있는 장비는 빼지 말고 따로 표로 만들어 주세요.
3. 기준보다 적게 쓴 장비까지 전부 날짜별 CSV로 따로 쌓아 두고, 이전 기록이 있으면 그때보다 얼마나 늘었는지도 적어 주세요.
4. Windows 작업 스케줄러로 매일 아침 8시에 실행하는 방법도 알려 주세요.`,
    endpoints: ['GET /api/{tool_slug}/storage', 'GET /api/sem-list']
  },
  {
    title: '실시간 알람 기록하기',
    result: '20분이 지나면 사라지는 알람을 계속 모아 파일로 남깁니다.',
    ask: `〈R3〉 fab 〈CD-SEM〉의 align fail, measurement fail 알람을 계속 모으는 프로그램을 만들어 주세요.

1. 1분마다 확인해서 새 알람만 SQLite 파일에 저장해 주세요. 같은 알람을 두 번 저장하지 마세요.
2. 새 알람이 오면 시각, 장비, 종류, recipe, Lot을 한 줄로 출력해 주세요.
3. 알람 공급이 멈춘 상태(feed_status가 live가 아님)이면 "알람 없음"이 아니라 "수집 멈춤"으로 표시하고 그 시간도 기록해 주세요.
4. 네트워크가 끊겨도 종료되지 말고 다시 시도해 주세요.
5. 모은 알람을 장비별, recipe별로 집계해 Excel로 내보내는 명령도 만들어 주세요.`,
    endpoints: ['GET /api/{tool_slug}/live-alarm']
  },
  {
    title: 'recipe 내용과 장비별 버전 점검하기',
    result: 'parameter와 측정 위치, 버전이 뒤처져 보이는 장비를 Excel로 정리합니다.',
    ask: `〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001, DEF/DEF_REVIEW_001〉을 점검해 주세요.

1. recipe마다 parameter 목록과 parameter별 측정 위치 개수를 정리해 주세요.
2. 측정 위치 좌표는 별도 시트에 넣어 주세요.
3. fab의 장비를 최신 버전, 구버전, 없음, 버전 모름, 확인 못 함으로 나눠 주세요. 구버전과 없음은 확정이 아니라 "장비에서 확인할 후보"라고 적어 주세요.
4. recipe마다 시트를 나눠 Excel 파일 하나로 저장해 주세요.`,
    endpoints: [
      'GET /api/{tool_slug}/recipe-search/measurement-locations',
      'GET /api/{tool_slug}/recipe-search/lateral'
    ]
  },
  {
    title: 'AFM 측정 결과 모으기',
    result: 'recipe 하나의 AFM 측정값을 기간별로 모아 Excel과 그래프로 만듭니다.',
    ask: `AFM 장비 〈MAP608〉에서 recipe 〈BSOXCMP_CORRELATION_36PT〉로 최근 〈30〉일 동안 측정한 결과를 모아 주세요.

1. 측정마다 측정 시각, Lot, slot, 팁 ID와 측정값 통계를 표로 정리해 주세요. 측정값 열은 recipe마다 다르니 먼저 측정 하나의 상세를 열어 어떤 열이 있는지 저에게 보여 주고, 무엇을 쓸지 물어봐 주세요.
2. 완료되지 않았거나(State가 COMPLETED가 아님) 유효하지 않은(Valid가 false) row는 통계에서 빼고 몇 건인지 적어 주세요.
3. 시간순 그래프를 그리고 팁이 바뀐 시점을 세로선으로 표시해 주세요.
4. 표는 Excel, 그래프는 PNG로 저장해 주세요.`,
    endpoints: ['GET /api/afm/tools', 'GET /api/afm/files', 'GET /api/afm/files/{filename}']
  },
  {
    title: 'VeritySEM · Provision 가동 현황 보기',
    result: '장비별 가동 시간과 많이 쓴 recipe를 정리합니다.',
    ask: `〈VeritySEM〉의 최근 〈30〉일 가동 현황을 정리해 주세요. fab은 〈전체〉입니다.

1. 장비별 측정 횟수, wafer 수, 측정 시간, 실패율을 표로 만들고 한 번도 돌지 않은 장비도 표시해 주세요.
2. 날짜별 측정 횟수와 측정 시간 그래프를 그려 주세요.
3. 측정 시간이 많은 recipe 20개를 표로 만들어 주세요.
4. 표는 Excel, 그래프는 PNG로 저장해 주세요.`,
    endpoints: ['GET /api/{tool_slug}/recipe-usage/status']
  }
]
