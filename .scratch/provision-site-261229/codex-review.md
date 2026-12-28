# Provision 사이트 검토

## blocker 1. 같은 MSR을 다시 적재해도 이전 사이트의 이미지가 노출됩니다

`backend/msr_image/amat.py:191-198`, `frontend/app/composables/useSiteTiffs.ts:13,26-43`, `backend/msr_image/routes.py:200-203,243`, `backend/msr_image/cache.py:32`

가짜 FTP에서 M1의 sequence 1을 Site1로 조회한 뒤 원본 행을 Site2로 바꿨습니다. 같은 요청은 계속 Site1을 반환했고 LRU를 비운 뒤에야 Site2가 나왔습니다. 두 폴더에 모두 있는 `top.tif`의 밝기는 각각 10과 200이지만 두 이미지 모두 `top.tif@1.webp`입니다. 폴더 캐시만 비워도 서버 이미지 캐시와 브라우저의 1시간 캐시는 이전 픽셀을 재사용할 수 있습니다. 화면도 경로 변경을 감시하지 않고 성공한 목록을 계속 보관합니다.

적재 버전을 측정 응답부터 목록 요청, 폴더 캐시, 이미지 URL과 저장 키까지 전달하고 버전이 어긋난 요청은 거절합니다. 같은 MSR의 경로를 바꿔 두 번 조회하는 회귀 테스트에서 목록과 픽셀을 모두 비교합니다. `backend/msr_image/tests/test_amat.py:562-569`는 한 버전에서 한 번만 읽는지 확인하므로 현재 결함이 있어도 통과합니다.

## blocker 2. 같은 die의 두 번째 측정점을 열고 위치로 이동하면 첫 번째 폴더를 선택합니다

`frontend/app/components/ebeam/skewvoir/gallery/ImageViewer.vue:187`, `views/Gallery.vue:337-341`, `dashboard/SemImage.vue:351-355`, `position/SiteEvidenceDrawer.vue:166-179` (뒤 세 경로도 같은 skewvoir 디렉터리)

DM000의 chip이 모두 `1,1`이고 sequence 11과 12가 각각 SiteA와 SiteB인 경우입니다. 12의 뷰어에서 위치 이동을 누르면 chip만 전달합니다. 두 호출부는 같은 chip의 첫 항목을 찾고, 서랍도 공간 분석 결과의 첫 일치 행을 사용합니다. 따라서 SiteB를 보고 이동했는데 SiteA의 TIFF가 나옵니다. 공간 분석은 같은 chip의 여러 행을 유지합니다(`frontend/app/utils/skewvoirAnalysis/spatial.ts:267-272`).

뷰어에서 chip과 sequence를 함께 전달하고 서랍에서도 해당 측정점을 정확히 찾습니다. 지정한 sequence가 없으면 다른 행으로 대체하지 않습니다. die만 선택한 경우에는 여러 측정점 중 하나를 고르게 합니다.

## should 3. CD가 모두 결측인 열의 사이트 목록에 접근할 수 없습니다

`frontend/app/composables/useSkewvoirAnalysis.ts:279-282`, `frontend/app/utils/skewvoirAnalysis/activeParam.ts:132`, `frontend/app/utils/skewvoirAnalysis/gallery.ts:226`

DM000의 값이 모두 -999이고 각 행에 유효한 사이트 경로가 있으면 office 응답에는 행과 경로가 남고 parameters는 비어 있습니다. 다른 열과 URL의 mp가 없으면 활성값은 빈 문자열이어서 갤러리가 DM000을 전부 건너뜁니다. 다른 유효 열이 있어도 DM000은 선택지에서 빠집니다. 비CD 열에만 폴더가 있는 경우도 같습니다.

CD 집계는 그대로 두고 단일 실행 갤러리의 선택지에 이미지나 사이트 경로가 있는 열을 포함합니다. 비CD 행에 측정 실패 표시가 붙지 않도록 분리합니다. `frontend/app/utils/skewvoirAnalysis/gallery.test.ts:250-256`에는 열 선택부터 거치는 사례를 추가합니다.

## should 4. 확인되지 않은 공유명과 루트 표기를 유효한 경로로 바꿉니다

`backend/msr_image/amat.py:218-221,234-239`, `backend/msr_image/tests/test_amat.py:135`

`\\srv\d a t a 3\Images`도 공백을 모두 지워 `/r_drive/Images`로 연결되는 것을 확인했습니다. 명부의 spreadsheet_path가 비거나 루트 형식이 다르면 대소문자를 임의로 정해 `R_Drive`를 사용합니다. 같은 하위 경로가 존재하면 잘못된 공유의 파일을 보여줄 수 있습니다. 현재 테스트는 빈 명부 경로에서 이 추정을 기대합니다.

공유명은 대소문자와 data 뒤 숫자 앞의 허용된 공백만 정규화합니다. 다른 공유명은 404로, 명부에서 루트 표기를 확인할 수 없는 경우는 503으로 처리하고 테스트도 변경합니다.

## should 5. FTP 접근 거부가 파일 없음으로 바뀝니다

`backend/msr_image/providers/office_example.py:301-305,318-321,366-369`

가짜 LIST가 `550 Permission denied`를 반환하면 ImageNotFound(404)가 되는 것을 재현했습니다. 최초 범위 읽기도 같은 판정이며 기존 웨이퍼 경로에서는 다음 폴더의 동명 파일까지 시도합니다. 명시적인 부재 응답만 404와 다음 경로 시도 대상으로 두고 접근 거부와 원인 불명은 503으로 처리합니다. LIST와 첫 읽기 각각에 권한 거부 테스트를 추가합니다.

## should 6. 중복 sequence가 다른 폴더를 덮어씁니다

`backend/msr_file/providers/office_example.py:109-113,385`, `backend/msr_image/amat.py:195`

정상 계약에서는 sequence가 고유합니다. 그러나 합성 pickle에 sequence 1인 Site0과 Site1을 함께 넣으면 응답은 두 행을 유지하고 폴더 사전에는 Site1만 남았습니다. 누락된 번호 여러 개도 0으로 합쳐집니다. 폴더를 연결하기 전에 원본 번호가 유효한 정수이고 실행 내에서 유일한지 검사하고 충돌한 번호의 이미지 제공은 거절합니다.

## should 7. 큰 웨이퍼에서 갤러리가 모든 카드를 만들고 방문한 목록도 계속 보관합니다

`frontend/app/components/ebeam/skewvoir/views/Gallery.vue:72-88,282-290`, `frontend/app/components/ebeam/skewvoir/gallery/ImageGrid.vue:12,40-47`, `frontend/app/composables/useSiteTiffs.ts:13,39-43`

한 열 120,001행에서 필터를 모두 풀면 목록 모드는 카드 120,001개를 한 번에 생성합니다. 폴더를 열기 전 FTP 요청은 없지만 카드 수에는 상한이 없습니다. 또 271개짜리 사이트 1,000곳을 열면 화면을 떠나도 모듈 Map에 이름 271,000개가 남습니다. 빈 배열도 성공으로 고정되어 이후 파일이 들어와도 다시 열어 갱신할 수 없습니다.

목록은 페이지 단위로, 격자는 보이는 행 단위로 렌더링합니다. 진행 중 요청은 공유하되 완료 목록은 최근 소수만 유지하고 빈 결과는 다시 열 때 재조회합니다. 별도로 Python에서 120,001개의 서로 다른 Site000000 형식 경로를 넣었을 때 폴더 사전과 키·값은 약 15 MiB였습니다. 4건이면 워커당 약 60 MiB이며 전체 응답 생성 중의 최대 메모리는 제외한 값입니다.

## should 8. mock에서는 존재하지 않는 사이트 파일도 정상 이미지입니다

`backend/msr_image/providers/mock.py:112-117,175-178`, `backend/msr_image/tests/test_amat.py:684-699`

mock의 fetch_image에 M1과 `absent.tif@999999.webp`를 직접 넘기면 사이트 확인 없이 image/webp가 반환됐습니다. 현재 라우트 테스트는 없는 번호의 목록만 404인지 확인하므로 이미지 요청에서 잘못된 번호나 이름을 보내도 잡지 못합니다. mock도 해당 실행과 번호의 목록에 이름이 있는지 확인하고, 없는 번호와 다른 사이트의 파일명을 각각 GET하는 테스트를 추가합니다.

## 확인한 요청과 검증 범위

1. **부분 확인** — 빈 refs와 두 경로가 있으면 폴더가 전달되고 명시적 TIFF 참조가 우선합니다. IMAGELIST를 페이지로 사용하지 않았습니다. 가짜 FTP에서 271개 자연 정렬, 동명 파일의 서로 다른 픽셀, 다중 페이지 거부를 확인했습니다. 재적재와 화면 선택 문제는 1~3번에 적었습니다.
2. **정상 입력 확인** — 실행별 data1~4 매핑, Data2와 data 2, 소문자 루트, 명부의 확인된 data_ip 접속을 확인했습니다. 비정상 입력은 4번에 적었습니다.
3. **확인** — 숫자와 문자열 -999 및 -999.000을 제외하고 -99.9는 유지했습니다. 전부 결측이면 요약이 비었습니다.
4. **문서화된 규칙 확인** — DM000의 측정명·속성·유형, Dimension 유지, 명시적 비CD의 행 값과 요약 제외, 범례 없는 파일의 값 유지를 확인했습니다. 일부 열이나 유형만 빠진 경우도 미확인으로 유지하는 현재 문서 기준을 적용했습니다. lot_parameter는 명시적 비CD를 선택지에서 제외합니다. `backend/ebeam/_office_msr_cd.py:304,439-443`은 원시 값을 읽지만 현재 조회 대상 INDEX에는 Provision이 없습니다(`backend/ebeam/_office_meas_hist.py:76-94`).

`main...work/provision-site`의 0506382f 기준입니다. 파일 쓰기를 피하려고 `.venv/bin/python -B`로 선택한 테스트 함수와 메모리 내 합성 입력을 직접 실행했습니다. 전체 pytest, 실장비·프록시, 브라우저 렌더링과 응답 경합은 실행하지 않았습니다. 화면 판정은 소스 추적 결과입니다.

---

# Author 응답 (1차)

1. **반영.** 이미지 이름에 폴더 경로의 hash 를 넣었습니다(`top.tif@12-3f9a1c2b.webp`). 폴더가 바뀌면 이름이
   달라져 서버 캐시, 브라우저 캐시, URL 이 모두 갈립니다. 옛 이름은 404 입니다. 폴더 사전은 5분만 기억합니다.
   회귀 테스트: `test_a_run_loaded_again_with_another_folder_never_shows_the_old_picture`.
2. **반영(범위 조정).** 뷰어가 측정점 전체를 넘기고, 서랍과 위치 화면은 같은 die 에서 지금 보던 sequence 를
   먼저 고릅니다(`siteOnDie`). die 만 고른 경우 첫 측정점을 여는 것은 모든 계열의 기존 동작이며, 서랍이 그 점의
   chip · seq 를 표시하므로 그대로 둡니다.
3. **부분 반영.** CD 가 하나도 없는 실행(모두 비CD 이거나 모두 -999)은 갤러리가 첫 열의 측정점을 보입니다. 비CD
   열에는 측정 실패를 붙이지 않습니다. 다른 CD 열이 있는 실행에서 비CD 열만 따로 고르는 기능은 넣지
   않았습니다. 폴더는 측정점 단위이므로 같은 측정점의 CD 열에서 같은 TIFF 를 볼 수 있습니다.
4. **반영.** `data` 와 숫자 사이의 공백만 허용합니다. 명부에 `X_Drive` 루트가 없으면 503 입니다.
5. **반영.** 550 이어도 `denied` / `permission` / `거부` 이면 503 이고 다음 폴더로 가지 않습니다.
6. **반영.** 한 sequence 에 폴더가 둘이면 그 번호의 이미지를 제공하지 않습니다.
7. **부분 반영.** 목록은 최근 20건만 기억하고 빈 결과는 기억하지 않습니다. 갤러리 카드 수에 상한이 없는 것은 이번
   변경 전부터 모든 계열에 있던 문제라 이번 범위에서 고치지 않고 사용자에게 알립니다.
8. **반영.** mock 도 그 측정점 목록에 있는 이름만 돌려줍니다. 없는 이름과 없는 번호의 GET 테스트를 추가했습니다.

추가: 기억된 TIFF 가 목록 안에서 보이도록 스크롤을 맞추고, 비CD 열이 많을 때 안내 줄을 두 줄로 줄였습니다.
