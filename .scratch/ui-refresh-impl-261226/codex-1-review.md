# 1단계 장비 리스트 코드 리뷰

검토 대상은 `main...work/ui-refresh`의 `365e0e6e → 6b04e86a`와 0단계 후속 커밋 `365e0e6e`입니다. 별도 표기 없는 경로는 `frontend/app/` 기준입니다.

**blocker 없음 · should 4건 · nit 2건**입니다. 장비 판정과 필터·정렬·내보내기 배열은 계획대로 동작합니다. 수정 우선순위는 AFM 방향키 충돌과 0대 안내입니다.

## should

### 1. AFM 이미지 팝업에서 방향키 한 번으로 이미지와 탭이 모두 바뀝니다

- **위치** — `components/sk/NavPillGroup.vue:9–10,41–45`와 `components/afm/detail/AnalysisImages.vue:105–109,120–124,497–514,519–532`입니다. 0단계 후속 커밋에서 생긴 충돌입니다.
- **입력** — 이미지가 여러 장인 AFM 분석 팝업에서 한 장을 선택하고 ‘이미지 크기’ 탭에 포커스를 둔 뒤 →를 누릅니다. 창의 캡처 리스너가 먼저 stepPicked를 실행하고 그룹의 핸들러가 이어서 크기도 변경합니다. ‘분석 이미지 종류’ 탭에서도 먼저 옆 이미지로 이동하므로 유형 변경 시 보존할 포인트가 달라질 수 있습니다. preventDefault는 이벤트 전파를 중단하지 않습니다.
- **최소 수정** — onPopupKey의 좌우 키 분기에서 대상이 tablist 내부이면 이미지 이동을 건너뜁니다. 캡처 단계라 그룹에 stop만 붙여서는 늦습니다. 숫자 1–4 단축키와 탭 밖 이미지 이동은 유지합니다.

### 2. 목록에 없다는 사실만으로 미등록이라고 안내합니다

- **위치** — `components/ebeam/ToolInventoryView.vue:107–115,267–268`, `composables/useSemListApi.ts:44–53`, `backend/sem_list/MIGRATION.md:134–142,158–172`입니다.
- **입력** — 등록된 Provision 장비가 모두 data-ip 미확정이거나 VeritySEM hosts 키가 빠진 FAB를 엽니다. API는 정상 응답하면서 해당 계열을 pending으로 보낼 수 있습니다. 이때 “이 fab 에 등록된 장비가 없습니다.”라고 표시됩니다. 복수 FAB에서도 같은 단수 문구입니다.
- **최소 수정** — “선택한 FAB의 장비 리스트에 표시할 장비가 없습니다.”로 바꿉니다. 등록 여부를 단정하지 않아도 됩니다. 요청 실패와 검색·필터 0건은 이미 분리돼 있습니다.

### 3. 좁은 폭에서 모델 칩과 검색·내보내기 영역이 겹칠 수 있습니다

- **위치** — `components/ebeam/ToolInventoryView.vue:36–66,69–101`, `components/sk/Chip.vue:50–65`입니다.
- **입력** — FAB 사이드바를 열고 본문 폭을 검색·버튼 묶음보다 50~80px 정도만 넓게 줄입니다. 왼쪽은 flex-1 min-w-0이라 줄 배치 때 기준 폭이 0이고 오른쪽은 줄바꿈 없는 flex입니다. 두 묶음이 같은 줄에 남아 왼쪽 폭이 가장 긴 nowrap 칩보다 작아집니다. 모델이 많으면 칩이 한 줄에 하나씩 쌓여 h-full 안에서 표 높이도 줄어듭니다.
- **최소 수정** — 칩 묶음에 실제 최소 폭을 주거나 좁은 구간에서 basis-full로 두고, 오른쪽 묶음도 flex-wrap과 가변 검색 폭을 허용합니다. 1920px 캡처에서는 겹침이 없습니다. 좁은 폭의 실제 발생 지점은 미검증입니다.

### 4. 정렬 아이콘은 바뀌지만 표 헤더에 aria-sort가 붙지 않습니다

- **위치** — `components/ebeam/ToolInventoryView.vue:119–130,387–395`, `StorageView.vue:105–109,606–613`, `storage/PpidUnavailablePanel.vue:115–118,243–247`, `pages/ebeam/cd-sem/device-statistics/index.vue:306–314,498–505,812–823`입니다.
- **입력** — 장비 ID나 Usage 헤더를 눌러 오름차순으로 바꿉니다. 설치된 `frontend/node_modules/@nuxt/ui/dist/runtime/components/Table.vue:305–321,406`은 columnDef.enableSorting이 명시적으로 true인 열만 aria-sort를 계산합니다. 앞의 세 표는 해당 설정 없이 수동 버튼을 씁니다. 디바이스 통계는 자체 tableSort로 정렬합니다. `DESIGN.md:531`의 규칙과 다른 기존 동작입니다.
- **최소 수정** — 앞의 세 표는 정렬 가능한 accessor 열에만 enableSorting을 켭니다. 디바이스 통계는 기존 정렬 상태를 UTable의 manualSorting에 동기화해 이중 정렬을 방지합니다. #·바로가기·선택 열은 제외합니다.

## nit

1. **현재 결과 수와 전체 수를 한눈에 비교할 수 없습니다.** 이전 `365e0e6e:frontend/app/components/ebeam/ToolInventoryView.vue:41–46`의 표시/전체가 없어졌습니다. 현재 `ToolInventoryView.vue:38–60,320–325,338–350`에서 off.png의 14행 중 Offline 4행만 남기면 ‘전체’도 4가 됩니다. 교차 집계는 맞지만 원래 14행이었다는 정보가 사라집니다. 필터 적용 중에만 검색 옆에 filteredRows.length / rows.length를 표시하면 됩니다. Available 전용 필터 제거는 계획된 변경입니다.
2. **문서에서 공통 규칙과 화면별 예외를 구분하면 좋습니다.** `DESIGN.md:506–510,531`의 20px·700은 flat에만 해당하고 기존 카드는 `MetaBar.vue:119`의 18px·800입니다. 디바이스 통계는 `index.vue:830–833`에서 별도 ui를 사용합니다. 네 표의 빈 문구는 empty prop으로 전달하므로 문서의 ‘:empty slot’은 ‘empty prop 또는 #empty 슬롯’으로 고칩니다. 실패 우선 정렬은 장비 리스트의 기본 정렬로 한정해야 사용자 지정 정렬과 혼동되지 않습니다.

## 추가 문제를 발견하지 못한 범위

### 장비 판정과 데이터 흐름

- `utils/toolStatus.ts:13–24`는 Hitachi의 available과 AMAT의 두 원본 점검을 구분합니다. 한쪽이라도 Off이면 0, 모두 On이면 1, 실패 없이 미점검이 있으면 2입니다. `backend/sem_list/providers/office_example.py:354–364`와 `backend/sem_list/tests/test_office_template.py:276–284`의 PV001처럼 available=Off, data_available='', tool_available=On인 행은 실패에 포함되지 않습니다. `docs/datatables/provision/provision_hosts.txt:90–104`와 `docs/datatables/veritysem/verity_hosts.txt:43–47,58–76`의 점검 의미와 맞습니다. Veridity를 표시한다는 문서 75행과 기존 미표시 방침의 차이는 남아 있습니다.
- `ToolInventoryView.vue:294–349,357–359,398–403`에서 교차 건수, 필터, 기본 순위와 사용자 정렬, 모델 소실 시 전체 복귀를 확인했습니다. 입력 순서 B(정상/실패), C(미점검/정상), A(정상/정상), D(실패/실패)로 실행해 기본 B·D·A·C, ID 오름차순 A·B·C·D를 확인했습니다. Tool만 Off여도 off 검색에 남습니다.
- `ToolInventoryView.vue:408–440`은 양쪽 내보내기에 같은 filteredRows와 열 목록을 전달합니다. 합성 입력으로 C의 화면 Data는 미점검이고 내보내기의 Available은 원본 Off인 점을 확인했습니다. #와 링크는 제외되며 Provision의 Data IP·UTC 시각도 유지됩니다. `ToolInventoryView.vue:174–193,289–292`의 H/W 선택 ID와 복수 FAB, 스큐보아의 행별 FAB 전달도 보존됐습니다.
- `ToolInventoryView.vue:27–35,267`은 error일 때 표 대신 AppStatusMessage를 표시합니다. `components/AppStatusMessage.vue:1–16,21–26`의 prop과 일치합니다. 최초 대기는 기존 AppAsyncBoundary가 담당합니다. 실제 실패 응답을 주입하지는 않았습니다.

### MetaBar와 네 표

브리프와 이전 계획 리뷰에서 호출 수를 한 곳 많게 셌습니다. `6b04e86a`의 직접 호출은 **26곳 중 flat 3곳, 기본 카드 23곳**입니다. `MetaBar.vue:33,91–170`의 기본 카드는 기존 슬롯·부제·통계·갱신을 유지합니다. 읽기 전용 통계의 text-left와 전환 클래스는 빠졌지만 확인한 호출부에서 정렬이 달라지는 사례는 찾지 못했습니다.

`MetaBar.vue:46–87`에서 긴 FAB 나열은 공백에서 줄바꿈할 수 있습니다. 우측 통계나 FTP 정보가 다음 줄로 내려가면 탭 밑줄은 윗줄에 남고 하단선은 마지막 줄에 생깁니다. `ToolFilesView.vue:11–36,821–827`의 로그인 폴더가 공백 없는 긴 경로라면 값에 min-w-0과 overflow-wrap:anywhere를 적용하는 편이 안전합니다. files-light.png는 장비 선택 전이어서 선택 후 줄 배치는 미검증입니다.

설치된 UTable 테마와 tailwind-variants로 병합한 결과입니다.

|대상|td|th|
|---|---|---|
|장비 리스트·스토리지·PPID, `utils/tableUi.ts:38–41`|px-3 py-1.5, 12px, ink|px-3 py-2, 11px, ink-muted, semibold|
|디바이스 통계, `pages/ebeam/cd-sem/device-statistics/index.vue:830–833`|px-3 py-2, text-sm, ink|px-3 py-2, 13px, ink-muted, medium|

td에는 기본 p-4도 남지만 각 축의 px·py가 적용됩니다. whitespace-nowrap와 sticky thead가 유지되고 기존 text-muted·text-highlighted는 교체됐습니다. tr은 각 표의 meta에서 적용됩니다. storage-light.png의 막대와 devtable.png의 선택 체크는 정상으로 보입니다. 장비 목록의 실패 행과 AMAT Tool 단독 실패는 off.png와 amat-light.png에서 확인했습니다.

### 0단계 후속 커밋

`365e0e6e`에서 활성 숫자·선택 행의 투명도, 실패·이상 범례의 SK_STATE.bad 연결, starter 예제와 주석은 반영됐습니다. `assets/css/main.css:168–172,241–242`의 bad-ink와 bad-soft-hover를 다시 계산한 대비는 라이트 약 4.61:1, 다크 약 4.57:1입니다. 방향키 이동은 추가됐고 AFM 팝업 충돌은 위 1번에 남겼습니다. 현재 DESIGN.md·main.css·starter의 토큰 선언 81개는 값과 순서가 일치합니다.

## 검증 한계

제공된 a1 PNG 8장, 두 커밋의 소스, 설치된 테마를 대조했습니다. `node --test utils/toolStatus.test.ts utils/skewvoirLinks.test.ts` 14개와 `git diff --check main...work/ui-refresh`가 통과했습니다. 목록의 계산 부분은 메모리에서 Vue 반응형 값과 합성 행으로 실행했습니다. 서버와 브라우저는 띄우지 않았습니다. 실제 Excel 파일·시스템 클립보드, 요청 실패 화면, FTP 선택 후 제목, 좁은 폭·다크·키보드 동작과 전체 테스트는 미검증입니다.
