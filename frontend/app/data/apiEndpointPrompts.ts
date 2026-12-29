// The request behind each catalog card's "LLM에게 시키기": one task that endpoint is good
// for, ready to paste. Tasks that chain several endpoints into a finished report are in
// apiPrompts.ts. A new endpoint needs an entry here (apiLlmDoc.test.ts).

export type EndpointPrompt = {
  // 〈 〉 marks what the reader fills in after pasting.
  ask: string
  // Other endpoints the task needs, whose documentation is copied along.
  with?: string[]
}

const SEM_LIST = 'GET /api/sem-list'
const SEARCH = 'GET /api/meas-hist/search'
const AFM_FILES = 'GET /api/afm/files'
const AFM_DETAIL = 'GET /api/afm/files/{filename}'
const AFM_IMAGES = 'GET /api/afm/files/{filename}/images/{image_type}'
const RECIPE_DETAIL = 'GET /api/{tool_slug}/recipe-search/recipe-detail'
const PARAMETERS = 'GET /api/{tool_slug}/recipe-search/parameters'

export const ENDPOINT_PROMPTS: Record<string, EndpointPrompt> = {
  // 공통
  'GET /api/me': {
    ask: '제 SKEWNONO 토큰이 동작하는지 확인하고, 안 되면 토큰이 없는지, 틀렸는지, 접속이 안 되는지 구분해서 알려 주세요.'
  },
  'GET /api/health/services': {
    ask: 'SKEWNONO의 서비스별 상태와 응답 시간을 표로 보여 주고, up이 아닌 것이 있으면 맨 위에 적어 주세요.'
  },
  'GET /api/health/data-mode': {
    ask: '기능 〈meas_hist, msr_file, recipe_tat〉이 실제 사내 데이터를 주는지 확인해 주세요. mock인 기능이 하나라도 있으면 보고서에 쓰면 안 된다고 크게 알려 주세요.'
  },
  'GET /api/sem-list': {
    ask: '〈R3, M16A〉 fab의 장비 목록을 Excel로 저장해 주세요. fab별, 모델별 대수를 요약 시트로 넣고, available이 Off인 장비는 "스큐노노가 접속하지 못하는 장비"로 따로 표시해 주세요.'
  },
  'GET /api/sem-list/pending': {
    ask: '아직 스큐노노에 연결되지 않은 장비를 fab별로 정리해 주세요. 장비 ID, 모델, 장비가 fab에 처음 들어온 날짜를 넣고, 오래된 순서로 보여 주세요.'
  },
  'GET /api/announcements': {
    ask: '지금 올라와 있는 스큐노노 공지의 제목, 내용, 종료 시각을 정리하고, 제 스크립트를 고쳐야 하는 내용이 있으면 알려 주세요.'
  },

  // E-Beam Storage / Hardware
  'GET /api/{tool_slug}/storage': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 저장 공간 사용률을 높은 순서로 정리해 주세요. 〈85〉% 이상인 장비는 따로 표시하고, 값이 빈 장비는 빼지 말고 "수집 실패"로 적어 주세요.'
  },
  'GET /api/{tool_slug}/ppid-unavailable': {
    ask: '〈CD-SEM〉에서 recipe 목록을 읽지 못한 장비를 며칠째인지와 함께 긴 순서로 정리해 주세요. 〈7〉일 이상인 장비는 따로 표시해 주세요.'
  },
  'GET /api/{tool_slug}/live-alarm': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 최근 20분 동안 난 알람을 장비별, recipe별로 세어 표로 보여 주세요. feed_status가 live가 아니면 "알람 없음"이 아니라 "수집 상태 확인 필요"라고 적어 주세요.'
  },
  'GET /api/{tool_slug}/hardware/{eqp_id}/{service}': {
    ask: '〈CD-SEM〉 장비 〈eqp_id〉의 〈bsm〉 데이터를 최근 〈30〉일 동안 받아 주세요. 먼저 하루치만 받아 어떤 필드가 있는지 보여 주고, 제가 고른 필드의 시간순 그래프를 PNG로 저장해 주세요.',
    with: [SEM_LIST]
  },
  'GET /api/{tool_slug}/hardware/{eqp_id}/hw-monitor': {
    ask: '〈VeritySEM〉 장비 〈eqp_id〉의 H/W 모니터 항목 목록을 먼저 보여 주고, 제가 고른 항목의 최근 〈7〉일 추세를 그래프로 그려 주세요. 평균은 선으로, 최솟값과 최댓값은 띠로 표시해 주세요.',
    with: [SEM_LIST]
  },

  // Recipe Search
  'GET /api/{tool_slug}/recipe-search/recipes': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 목록을 한 번 받아 CSV로 저장하고, 이름에 〈CD_BIAS〉가 들어간 recipe를 찾아 주세요. 다음부터는 다시 받지 말고 저장한 파일에서 찾아 주세요.'
  },
  'GET /api/{tool_slug}/recipe-search/recipe-detail': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001〉 내용을 Excel로 정리해 주세요. parameter, 측정 위치, align point를 시트로 나눠 주세요.'
  },
  'GET /api/{tool_slug}/recipe-search/parameters': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001〉에 있는 parameter를 표로 정리하고, Mother_Para와 Addressing을 쓰는 것이 각각 몇 개인지 알려 주세요.'
  },
  'GET /api/{tool_slug}/recipe-search/measurement-points': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001〉에서 parameter 〈Para_18〉을 측정하는 chip과 좌표를 표로 정리하고, chip 위치를 격자 그림으로 그려 주세요.'
  },
  'GET /api/{tool_slug}/recipe-search/measurement-locations': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001, DEF/DEF_REVIEW_001〉마다 parameter별 측정 위치 개수를 세어 비교표로 만들어 주세요. 각 recipe의 version과 수정 시각도 적어 주세요.'
  },
  'GET /api/{tool_slug}/recipe-search/param-info': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001〉에서 parameter 〈Para_18〉의 AMP 설정을 표로 정리해 주세요. 같은 parameter가 여러 번 나오면 서로 다른 설정만 표시해 주세요.'
  },
  'POST /api/{tool_slug}/recipe-search/param-detail': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001〉에서 parameter 〈Para_18, Para_19〉의 AMP와 AF/PR 설정을 한 번에 받아, 행은 설정 항목, 열은 parameter인 표로 만들어 주세요. locator와 slots는 parameters 응답에서 얻어 주세요.',
    with: [PARAMETERS]
  },
  'POST /api/{tool_slug}/recipe-search/registry-check': {
    ask: '제가 가진 〈CD-SEM〉 recipe 목록 파일 〈recipes.xlsx, 열 이름은 recipe_name과 fab_name〉이 실제로 있는 recipe인지 확인해 주세요. 200개씩 나눠 보내고, 찾지 못한 recipe와 이유를 표로 정리해 주세요.'
  },
  'POST /api/{tool_slug}/recipe-search/compare': {
    ask: '〈CD-SEM〉 recipe 〈ADI/ADI_CD_BIAS_001〉이 〈R3와 M16A〉 fab에서 어떻게 다른지 비교해 주세요. 한쪽에만 있는 parameter와 값이 다른 설정만 Excel로 정리하고, 열지 못한 recipe가 있으면 이유를 먼저 알려 주세요.'
  },
  'GET /api/{tool_slug}/recipe-search/align-images': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001〉의 align 기준 이미지를 폴더에 저장하고, 이미지마다 P.No, OM인지 SEM인지, 배율을 표로 정리해 주세요.',
    with: ['GET /api/{tool_slug}/recipe-search/recipe-image']
  },
  'GET /api/{tool_slug}/recipe-search/align-detail': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001〉에 있는 align point마다 촬영 조건과 AF/PR 설정을 표로 정리해 주세요. locator와 P.No는 recipe-detail 응답에서 얻어 주세요.',
    with: [RECIPE_DETAIL]
  },
  'GET /api/{tool_slug}/recipe-search/recipe-image': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 recipe 〈ADI/ADI_CD_BIAS_001〉에서 parameter 〈Para_18〉의 기준 이미지를 내려받아 주세요. 파일명은 param-info의 images에서 얻고, 장비에서 직접 읽으므로 한 장씩 받아 주세요.',
    with: ['GET /api/{tool_slug}/recipe-search/param-info']
  },
  'GET /api/{tool_slug}/recipe-search/lateral': {
    ask: '〈R3〉 fab 〈CD-SEM〉 장비들이 recipe 〈ADI/ADI_CD_BIAS_001〉의 어느 버전을 갖고 있는지 정리해 주세요. 최신, 구버전, 없음, 버전 모름, 확인 못 함으로 나누고, 구버전과 없음은 "장비에서 확인할 후보"라고 적어 주세요.'
  },
  'GET /api/meas-hist': {
    ask: '〈R3〉 fab 〈cd-sem〉의 recipe 〈ADI/ADI_CD_BIAS_001〉 측정 이력을 장비별로 정리해 주세요. 측정 횟수, 평균 측정 시간, 평균 fail_ratio(퍼센트)를 표로 만들고, 10,000건에 닿으면 일부만 받은 것이라고 알려 주세요.'
  },

  // Skewvoir
  'GET /api/meas-hist/lot-parameter': {
    ask: 'Lot 〈lot_id, 예: RJKT259738〉을 최근 〈7〉일 동안 측정한 CD의 평균, 표준편차, 최솟값, 최댓값을 측정마다 한 줄로 정리해 주세요. recipe나 parameter가 여러 개면 목록을 보여 주고 물어봐 주세요. 값을 받지 못한 측정이 있으면 건수와 이유도 적어 주세요.'
  },
  'GET /api/meas-hist/search': {
    ask: '〈R3〉 fab 〈cd-sem〉에서 〈최근 7일〉 동안 측정한 이력 가운데 align fail이거나 fail_ratio가 15를 넘는 것만 Excel로 정리해 주세요. 측정 시각, 장비, recipe, Lot, fail_ratio를 넣고, 전체 측정 건수도 함께 적어 주세요.'
  },
  'GET /api/meas-hist/facets': {
    ask: '〈cd-sem〉 측정 이력에 어떤 fab, 장비 모델, 장비가 있는지 건수가 많은 순서로 보여 주세요. 데이터가 있는 마지막 날과 보관 기간도 알려 주세요.'
  },
  'GET /api/meas-hist/window': {
    ask: '장비 〈eqp_id〉가 〈2026-05-09 13:13〉(KST) 앞뒤 30분 동안 측정한 것을 시간순으로 정리하고, align fail이나 fail_ratio가 15를 넘는 측정을 표시해 주세요.'
  },
  'GET /api/msr-file': {
    ask: 'MSR 〈msr 이름〉의 측정값을 정리해 주세요. parameter별 통계표와 측정점 목록을 Excel 시트로 나누고, 값이 없는 점이 몇 개인지 적어 주세요. 이름이 빈 parameter는 준비 측정이니 빼 주세요.'
  },
  'POST /api/msr-files': {
    ask: '〈cd-sem〉으로 측정한 Lot 〈lot_id〉의 MSR을 모두 찾아 한 번에 받아 주세요. 측정점의 cd_value를 parameter, 장비, 측정 시각과 함께 표 하나로 합쳐 CSV로 저장하고, 받지 못한 MSR은 따로 적어 주세요.',
    with: [SEARCH]
  },
  'GET /api/msr-file/download': {
    ask: 'MSR 〈msr 이름〉의 원본 〈raw〉 파일을 내려받아 주세요. 404면 파일이 기록되지 않은 것이고 410이면 보존 기간이 지난 것이니 구분해서 알려 주세요.'
  },
  'POST /api/msr-files/download': {
    ask: '〈cd-sem〉으로 〈최근 3일〉 동안 측정한 recipe 〈ADI/ADI_CD_BIAS_001〉의 원본 〈raw〉 파일을 내려받아 압축을 풀어 주세요. 받기 전에 몇 건인지 보여 주고, 100건씩 나눠 받고, _skipped.json에 있는 실패 목록을 정리해 주세요.',
    with: [SEARCH]
  },
  'GET /api/msr-images': {
    ask: '〈cd-sem〉으로 측정한 Lot 〈lot_id〉의 측정마다 이미지가 몇 장 있는지 표로 정리해 주세요. 이미지는 아직 내려받지 말고 목록만 확인하고, 장비에서 읽으므로 한 번에 하나씩 조회해 주세요.',
    with: [SEARCH]
  },
  'GET /api/msr-image': {
    ask: '〈cd-sem〉 MSR 〈msr 이름〉의 이미지를 〈5〉장만 폴더에 저장해 주세요. eqp_ip와 class_name은 측정 이력에서, 파일명은 이미지 목록에서 얻고, 한 장씩 받아 주세요. 촬영 조건 헤더가 있으면 표로 정리해 주세요.',
    with: [SEARCH, 'GET /api/msr-images']
  },

  // AFM
  'GET /api/afm/tools': {
    ask: 'AFM 장비 목록을 보여 주고, 다른 AFM API의 tool에 넣을 이름이 무엇인지 표시해 주세요.'
  },
  'GET /api/afm/files': {
    ask: 'AFM 장비 〈MAP608〉의 최근 〈30〉일 측정을 recipe별로 세어 주세요. 완료되지 않은 point와 유효하지 않은 point가 있는 측정은 따로 표로 만들어 주세요. 파일 이름 목록은 필요 없으니 compact=1로 받아 주세요.',
    with: ['GET /api/afm/tools']
  },
  'GET /api/afm/files/{filename}': {
    ask: 'AFM 장비 〈MAP608〉에서 Lot 〈lot_id〉를 측정한 가장 최근 파일의 상세를 Excel로 정리해 주세요. State가 COMPLETED가 아니거나 Valid가 false인 row는 다른 시트로 나눠 주세요.',
    with: [AFM_FILES]
  },
  'GET /api/afm/files/{filename}/profile/{point}': {
    ask: 'AFM 장비 〈MAP608〉의 측정 파일 〈filename〉에서 point 〈첫 번째〉의 profile을 전체 샘플(full=1)로 받아 CSV로 저장하고, 높이 지도를 PNG로 그려 주세요. 축 단위는 응답의 meta를 쓰고, z가 null인 곳은 비워 두세요.',
    with: [AFM_DETAIL]
  },
  'GET /api/afm/files/{filename}/images/{image_type}': {
    ask: 'AFM 장비 〈MAP608〉의 측정 파일 〈filename〉에 align, tip, capture, tiff 이미지가 각각 몇 장 있는지, 그중 원본을 받을 수 있는 것은 몇 장인지 정리해 주세요.'
  },
  'GET /api/afm/files/{filename}/images/{image_type}/{name}': {
    ask: 'AFM 장비 〈MAP608〉의 측정 파일 〈filename〉에서 〈tiff〉 종류의 표시용 이미지를 〈5〉장만 저장해 주세요. 이름은 이미지 목록에서 얻고, 확장자는 응답의 Content-Type을 보고 정해 주세요.',
    with: [AFM_IMAGES]
  },
  'GET /api/afm/files/{filename}/tiff/{name}': {
    ask: 'AFM 장비 〈MAP608〉의 측정 파일 〈filename〉에서 〈tiff〉 이미지 1장의 원본을 내려받아 주세요. original_url이 있는 항목만 고르고, 파일명은 응답 헤더에 적힌 원본 이름을 써 주세요.',
    with: [AFM_IMAGES]
  },
  'GET /api/afm/files/{filename}/tiff.zip': {
    ask: 'AFM 장비 〈MAP608〉에서 recipe 〈recipe 이름〉으로 최근 〈7〉일 동안 측정한 파일마다 〈tiff〉 원본을 zip으로 받아 측정별 폴더에 풀어 주세요. 원본이 없는 측정(404)은 목록으로 남겨 주세요.',
    with: [AFM_FILES]
  },
  'GET /api/afm/files/{filename}/images.zip': {
    ask: 'AFM 장비 〈MAP608〉의 측정 파일 〈filename〉에서 〈capture〉 종류의 표시용 이미지를 zip으로 받아 압축을 풀고, 한눈에 볼 수 있는 HTML 파일을 만들어 주세요.'
  },

  // Recipe TAT
  'GET /api/{tool_slug}/recipe-tat/ranking': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 〈최근 7일〉 동안 측정 시간을 가장 많이 쓴 recipe 〈20〉개를 표와 막대그래프로 정리해 주세요. 시간은 초를 시간으로 바꾸고, 측정 횟수가 많아서인지 한 번이 길어서인지 구분해 주세요.'
  },
  'GET /api/{tool_slug}/recipe-tat/summary': {
    ask: '〈CD-SEM〉의 〈최근 7일〉 총 측정 시간, 측정 횟수, 평균 측정 시간을 fab 〈R3, M16A〉별로 한 번씩 조회해 비교표로 만들어 주세요.'
  },
  'GET /api/{tool_slug}/recipe-tat/daily-trend': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 〈최근 30일〉 날짜별 측정 횟수와 총 측정 시간을 그래프로 그리고, 평소보다 크게 늘거나 준 날을 표시해 주세요.'
  },
  'GET /api/{tool_slug}/recipe-tat/devices': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 〈최근 7일〉 동안 측정 시간을 많이 쓴 제품(lot_cd) 〈20〉개를 정리하고, 전체에서 차지하는 비율도 적어 주세요.'
  },
  'GET /api/{tool_slug}/recipe-tat/equipments': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 〈최근 14일〉 동안 같은 일을 다른 장비보다 오래 한 장비를 tat_index 순서로 정리해 주세요. 표본이 적어 판단할 수 없는 장비는 따로 적고, 원인은 단정하지 말고 "확인할 후보"라고 써 주세요.'
  },
  'GET /api/{tool_slug}/recipe-tat/equipment-compare': {
    ask: '〈R3〉 fab 〈CD-SEM〉 장비 〈ECDX172, ECDX350〉의 〈최근 14일〉 측정 시간을 비교해 주세요. 날짜별 추이 그래프와, 두 장비가 모두 측정한 recipe의 평균 측정 시간 비교표를 만들어 주세요.'
  },

  // Fail Issue
  'GET /api/{tool_slug}/fail-issue/summary': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 최근 7일(어제까지)과 그 앞 7일의 align fail, measurement fail 건수와 비율을 비교해 주세요. 비율은 퍼센트로 바꿔 적어 주세요.'
  },
  'GET /api/{tool_slug}/fail-issue/daily-trend': {
    ask: '〈R3〉 fab 〈CD-SEM〉의 〈최근 30일〉 날짜별 align fail과 measurement fail 비율을 그래프로 그려 주세요. 측정 횟수도 함께 표시하고, 비율이 크게 오른 날을 짚어 주세요.'
  },
  'GET /api/{tool_slug}/fail-issue/align-ranking': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 〈최근 7일〉 동안 align fail이 많은 recipe 〈20〉개를 정리해 주세요. 건수와 비율을 함께 적고, 측정 횟수가 〈5〉회보다 적은 recipe는 따로 표시해 주세요.'
  },
  'GET /api/{tool_slug}/fail-issue/meas-ranking': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 〈최근 7일〉 동안 measurement fail이 많은 recipe 〈20〉개를 정리해 주세요. meas_fail_rate(0~1)와 avg_fail_ratio(퍼센트)는 단위가 다르니 둘 다 퍼센트로 맞춰 적어 주세요.'
  },
  'GET /api/{tool_slug}/fail-issue/devices': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 〈최근 7일〉 동안 fail이 많은 제품(lot_cd)을 align fail과 measurement fail로 나눠 정리하고, 측정 횟수 대비 비율도 계산해 주세요.'
  },
  'GET /api/{tool_slug}/fail-issue/equipments': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 〈최근 14일〉 동안 fail이 예상보다 많은 장비를 찾아 주세요. 95% 하한(align_index_low, meas_index_low)이 1을 넘는 장비만 "많다"고 쓰고, 지수가 null인 장비는 판단할 수 없다고 적어 주세요.'
  },
  'GET /api/{tool_slug}/fail-issue/equipment-compare': {
    ask: '〈R3〉 fab 〈CD-SEM〉 장비 〈ECDX172, ECDX350〉의 〈최근 14일〉 fail을 비교해 주세요. 날짜별 추이와, 두 장비가 모두 측정한 recipe의 fail 비율 비교표를 만들어 주세요.'
  },

  // VeritySEM / Provision Recipe
  'GET /api/{tool_slug}/recipe-usage/recipes': {
    ask: '〈R3〉 fab 〈VeritySEM〉의 recipe 목록을 Excel로 정리하고, 〈90〉일 넘게 쓰지 않은 recipe와 사용 이력이 없는 recipe를 각각 다른 시트에 넣어 주세요.'
  },
  'GET /api/{tool_slug}/recipe-usage/recipe': {
    ask: '〈VeritySEM〉 recipe 〈recipe_id, 예: ADI/D9/ACT/D9_ACT_HR〉을 어느 장비가 얼마나 썼는지 표로 정리하고, 날짜별 측정 횟수 그래프를 그려 주세요. tools가 비어 있으면 recipe_id가 맞는지 먼저 확인해 달라고 해 주세요.'
  },
  'GET /api/{tool_slug}/recipe-usage/status': {
    ask: '〈VeritySEM〉의 〈최근 14일〉 장비별 측정 횟수, 측정 시간, 실패율을 정리해 주세요. 한 번도 돌지 않은 장비를 따로 표시하고, 시간은 분 단위라고 적어 주세요.'
  },
  'GET /api/{tool_slug}/recipe-usage/lots': {
    ask: 'VeritySEM 장비 〈eqp_id〉가 〈최근 7일〉 동안 측정한 Lot을 시간순으로 정리하고, 같은 recipe의 다른 Lot보다 유난히 오래 걸린 것을 표시해 주세요. 종료 기록이 없는 Lot은 시간 계산에서 빼고 건수만 적어 주세요.'
  },

  // 장비간 스큐 / PM
  'GET /api/{tool_slug}/tttm/recipes': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 최근 〈2〉주 동안 장비 2대 이상이 측정한 recipe를 장비 수가 많은 순서로 정리해 주세요. 장비간 스큐를 볼 recipe를 고르려고 합니다.'
  },
  'GET /api/{tool_slug}/tttm/check': {
    ask: '〈R3〉 fab 〈CD-SEM〉에서 recipe 〈ADI/ADI_CD_BIAS_001〉의 장비간 CD 차이를 heatmap으로 그리고, 차이가 가장 큰 장비 쌍 〈10〉개를 표로 만들어 주세요. 비교할 데이터가 없는 칸은 0이 아니라 빈칸으로 두고, 단위(nm)를 적어 주세요.'
  },
  'GET /api/{tool_slug}/pm-planning/fleet': {
    ask: '〈R3〉 fab CD-SEM 장비마다 monitor wafer CD가 기준값(consensus)과 얼마나 다른지 표로 정리하고, 차이가 큰 순서로 보여 주세요. axis와 beam 조건이 다른 값은 섞지 말아 주세요.'
  },

  // Device Statistics
  'GET /api/cdsem/device-statistics/r3-device-grp': {
    ask: 'R3 제품 목록에서 〈DRAM〉 제품만 골라 lot_cd, 제품군, 세대, tech를 Excel로 정리해 주세요.'
  },
  'GET /api/cdsem/device-statistics/device-desc': {
    ask: '〈M16〉의 제품 목록을 tech별로 묶어 Excel로 정리하고, 설명에 〈Vega〉가 들어간 제품을 따로 뽑아 주세요.'
  },
  'GET /api/cdsem/device-statistics/recipe-statistics': {
    ask: '제품 〈R001, R002〉의 recipe 수와 측정 point 통계를 비교표로 만들고, parameter당 16 point를 넘게 측정하는 비율이 높은 제품을 알려 주세요.'
  },
  'GET /api/cdsem/device-statistics/recipe-trend': {
    ask: '제품 〈R001, R002〉의 recipe 수와 parameter 수가 주차별로 어떻게 변했는지 제품마다 그래프로 그리고, 처음과 마지막 주의 차이를 표로 적어 주세요.'
  },
  'GET /api/cdsem/device-statistics/recipe-params': {
    ask: 'R3 제품 〈R001〉의 recipe마다 parameter와 측정 point 수를 정리하고, 규칙의 상한(caps)을 넘는 후보를 표시해 주세요. 규칙의 selector가 맞는 것만 비교하고, 어느 규칙인지 정할 수 없으면 "판단 못 함"으로 남겨 주세요.',
    with: ['GET /api/cdsem/device-statistics/rules']
  },
  'GET /api/cdsem/device-statistics/rules': {
    ask: '〈R3〉의 측정 point 수 상한 규칙을 사람이 읽기 쉬운 표로 정리해 주세요. 규칙마다 적용 대상, parameter 종류별 상한, 이름으로 정한 예외를 적고, 상한이 null인 예외는 "제한 없음"으로 써 주세요.'
  },
  'GET /api/cdsem/device-statistics/meas-activity': {
    ask: '〈R3〉에서 최근 90일 동안 측정이 많은 제품(lot_cd) 〈30〉개를 막대그래프로 그리고, 전체 측정에서 차지하는 비율을 적어 주세요.'
  },
  'GET /api/{tool_slug}/device-statistics/steps': {
    ask: '〈HV-SEM〉에서 제품 〈lot_cd〉가 어느 step에서 어느 recipe를 쓰는지 fab별로 정리해 주세요. 응답이 크니 파일로 저장한 뒤 그 안에서 걸러 주세요.'
  },
  'GET /api/{tool_slug}/device-statistics/params': {
    ask: '〈HV-SEM〉 recipe 〈recipe_id〉가 측정하는 parameter와 point 수를 fab별로 비교해 주세요. point_count가 null이면 0이 아니라 "확인 못 함"으로 적어 주세요.'
  },
  'GET /api/{tool_slug}/device-statistics/recipe-status': {
    ask: '〈HV-SEM〉 recipe 가운데 parameter 정보를 읽지 못한 것을 이유(empty, not_found, failed)별로 세고, 이유마다 recipe 목록을 Excel 시트로 나눠 주세요.'
  },
  'GET /api/{tool_slug}/device-statistics/activity': {
    ask: '〈HV-SEM〉에서 최근 측정이 많은 제품(lot_cd) 〈20〉개를 정리하고, 집계 기간이 며칠인지와 언제 기준인지 함께 적어 주세요.'
  },

  // 계정, 사용 현황
  'GET /api/account/api-tokens': {
    ask: '제 API 토큰 목록에서 〈30〉일 넘게 쓰지 않은 토큰을 찾아 주세요. 폐기는 제가 세팅 화면에서 직접 하겠습니다.'
  },
  'GET /api/activity/summary': {
    ask: '스큐노노의 일간, 주간, 월간 사용자 수와 많이 쓰는 기능 10개를 정리하고, 최근 7일 순위가 30일 순위와 어떻게 다른지 알려 주세요.'
  }
}
