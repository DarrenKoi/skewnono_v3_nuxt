# 3단계 Recipe 현황 구현 계획 검토

**제목은 부모에 하나만 두고, 순위 표와 가로 막대 차트는 같은 검색·정렬 결과를 공유하는 안을 권합니다.** 차트에서 지표를 바꾸려고 매번 표로 돌아가야 하는 문제는 차트 머리글에 ‘정렬 기준’과 ‘상위/하위’를 넣으면 해결됩니다. 상태는 공용 표가 계속 소유합니다.

현재 캡처 `a0/recipe-light.png`와 `docs/design/ui-refresh-261224/app.js:172–190,257–262`를 대조했습니다. 시안이 채운 범위는 TAT 전체 보기입니다. 아래 경로는 별도 표기가 없으면 `frontend/app/components/ebeam/` 기준이고, utils·composables·pages는 `frontend/app/` 기준입니다.

## 항목별 판정

|항목|판정|우선순위|권고|
|---|---|---|---|
|1. 부모 제목·기준일|고쳐서|blocker|부모만 flat을 그립니다. 이벤트를 보낸 소스에 날짜를 저장하고, 조회 조건 변경·실패 때 이전 날짜를 지웁니다.|
|2. 자식 도구 줄|그대로|should|세 보기·기간·선택 lot·오늘 데이터를 유지합니다. 오늘 데이터가 일별 차트에만 적용된다는 설명을 붙입니다.|
|3. KPI와 일별 차트|고쳐서|should|TAT 막대와 Fail 전환은 적합합니다. 190px은 카드 전체와 차트 실측 높이를 구분하고 좁은 폭에서 위아래로 배치합니다.|
|4. 순위 표·차트·누적|고쳐서|blocker|공용 표에는 숫자 막대와 선택적 chart 슬롯만 둡니다. TAT 누적과 단위 변환은 호출부에서 처리합니다. 기존 셀 슬롯과 표본 부족 규칙을 보존합니다.|
|5. 높이|고쳐서|should|26rem은 카드 최소 높이로 두고 본문만 스크롤합니다. 디바이스별·장비별·AMAT 설명은 페이지 스크롤로 접근 가능하게 합니다.|
|6. 한국어|그대로|nit|화면 문구와 테스트를 맞춥니다. 정렬 ID·URL 값·내보내기 헤더·단위는 유지합니다.|
|7. AMAT|고쳐서|should|같은 배치 원칙을 적용하되 KPI 8개와 전날까지의 집계, 별도 탭·기간·상세 경로를 유지합니다.|

## blocker

### 1. 기준일은 응답을 보낸 자식에 귀속해야 합니다

`RecipeStatusView.vue:35–60,95–128`은 KeepAlive 바깥, Suspense 안쪽 구조이며 TAT와 Fail 두 인스턴스를 사용합니다. Align과 Meas는 `FailIssueView.vue:302–313,355–382`에서 section만 바뀌고 같은 요청으로 두 순위를 받습니다. **tat / fail 두 칸이면 충분합니다.** 다음 경우에만 주의하면 됩니다.

|실패 입력|문제|최소 조치|
|---|---|---|
|TAT 첫 조회 중 Align으로 이동한 뒤 TAT 응답이 늦게 도착|수신 시점의 activeTab에 대입하면 Fail 자리에 TAT 날짜가 들어갑니다.|부모의 각 자식 태그에서 각각 tat, fail에 직접 대입합니다. 제목에서만 activeTab으로 읽을 칸을 고릅니다.|
|처음부터 캐시가 있거나 첫 await가 끝난 뒤 날짜 감시 시작|변경만 감시하면 첫 날짜가 빠집니다. 반대로 탭 이탈 때 매번 지우면 캐시 복귀 시 같은 날짜가 다시 발행되지 않습니다.|자식에서 status와 summary.anchor_date를 immediate로 감시합니다. 탭 전환만으로 지우지 않습니다. 초기 Suspense fallback에는 해당 소스의 성공값이 없으면 날짜를 생략합니다.|
|FAB·기간·lot 변경 후 재조회 중이거나 실패, 이후 같은 날짜로 성공|이전 summary가 남거나 날짜 문자열이 동일하면 날짜만 감시하는 방식이 실패합니다.|조회 키가 바뀌면 이전 표시를 무효화하고 현재 조회가 성공한 경우에만 복구합니다. 이전 FAB의 비활성 자식이 뒤늦게 보낸 값은 받지 않도록 소스별 FAB 범위를 함께 확인합니다.|
|Align → Meas → Align|탭마다 별도 key를 주면 기존 한 인스턴스의 기간·장비 선택·차트 유형을 잃습니다.|기존 section 전환을 유지합니다. 재활성화 때만 날짜를 보내는 구현도 피합니다.|

근거는 `RecipeTatView.vue:274–302,312–325,332–347`, `FailIssueView.vue:355–404`, `pages/ebeam/cd-sem/[fab]/recipe-status.vue:1–11`입니다. 두 자식 모두 summary 외에 여러 요청을 기다립니다. 기준일은 서버의 anchor_date이고 사용자가 선택한 종료일이나 오늘 날짜로 대체하지 않습니다. 부모에는 기존 ‘1시간 주기’도 옮깁니다. 자식의 기간 선택기와 장비별 화면에는 기존 anchor_date 전달을 유지합니다.

### 4. 정렬 열에 공용 셀 슬롯을 덮어씌우면 단위와 표본 부족 표시가 사라집니다

`FailIssueRankingTable.vue:57–96,172–175`는 title-extra를 제외한 슬롯을 UTable에 전달합니다. 설치된 `frontend/node_modules/@nuxt/ui/dist/runtime/components/Table.vue:376–378`은 셀 슬롯이 있으면 기본 FlexRender를 생략합니다. 따라서 정렬 열에 원시값을 출력하는 슬롯을 일괄 추가하면 평균 시간이 초로 보이거나 0.05가 5% 대신 그대로 보입니다. AMAT의 fail_rate_ranked는 부모가 이미 같은 이름의 슬롯을 제공합니다.

- **최소 수정** — 기존 셀의 렌더링을 그대로 두고 숫자 열의 열별 meta.style.td에 배경 막대를 적용하는 방법이 가장 작습니다. 설치된 Table.vue:364–374가 열별 스타일을 읽습니다. 기존 meta를 보존하고 막대는 숫자와 겹쳐도 읽을 수 있는 옅은 토큰을 씁니다. 별도 막대 영역이 필요하면 기존 셀 슬롯을 우선 호출하고 없을 때 원래 columnDef.cell을 FlexRender로 렌더링합니다. chart와 title-extra는 tableSlots에서 제외합니다.
- **숫자 판정** — `FailIssueRankingTable.vue:193–215`의 getSortableNumber는 문자열·null을 0으로 바꾸는 정렬용 함수입니다. 막대에는 원시값이 유한한 number인 경우만 씁니다. 0은 길이 0, 최댓값이 0이거나 대상 행이 없으면 막대를 그리지 않습니다. 문자열·null은 기존 셀 문구를 유지합니다. 현재 정렬 가능 열은 숫자이며 AMAT의 nullable top_recipe·last_start는 정렬 대상이 아닙니다. `composables/useRecipeUsageApi.ts:95–108`가 근거입니다.
- **분모** — 건수·시간은 검색·페이지 적용 전 props.rows에서 현재 지표의 최댓값을 한 번 계산합니다. 검색 전 최대 100, 검색 후 최대 20이면 20의 막대는 계속 20%입니다. 유효 범위가 정해진 비율은 100% 고정축을 권합니다. 2%가 최댓값일 때 꽉 찬 막대가 100% 실패처럼 읽히는 것을 막습니다. 모든 열을 상대 막대로 통일한다면 ‘열 최댓값 기준’을 표시하고 표본 부족 행은 분모에서 제외합니다.

|호출부와 입력|유지할 의미|
|---|---|
|`RecipeTatView.vue:449–455,556–587`|meas_counts는 횟수, avg_meastime·total_meastime은 초입니다. 형식화 전 값으로 길이를 계산합니다. rank·이름·class·actions·비중·누적에는 자동 막대를 붙이지 않습니다.|
|`FailIssueView.vue:623–624,642–688,717–732`|align_fail_rate·meas_fail_rate는 0~1, avg_fail_ratio는 이미 0~100입니다. 0.15와 15가 각각 15%로 보여야 합니다. 실패 행 비율과 평균 이미지 실패율을 같은 이름으로 쓰지 않습니다.|
|`RecipeUsageStatusView.vue:93–110,390–398`|AMAT TAT는 분 단위입니다. 값 표시용 minutes()와 recipe_id 링크를 보존합니다. 실측정 시간을 총 측정 시간 대비 비율로 바꾸지 않습니다.|
|`RecipeUsageStatusView.vue:112–146,400–406`, `utils/recipeUsage.ts:61–86`|fail_runs가 1 이상인 행 중 5회 미만은 비율 정렬에서 양방향 모두 뒤로 갑니다. fail_rate_ranked는 원본 fail_rate의 복사본입니다. 1/1과 10/100 입력에서 1/1은 ‘100% 표본 부족’을 유지하고 비율 막대만 생략합니다. 실패 건수·작업 수 정렬에는 이 예외를 적용하지 않습니다.|
|`RecipeUsageStatusView.vue:150–194,373–375,408–422`|장비별 0회 행의 흐린 표시, ‘작업 없음’, 최다 Recipe 링크, VeritySEM 장비별 lot 버튼을 유지합니다. 이 표의 fail_rate에는 Recipe 표본 제한을 적용하지 않습니다.|

## should

### 4. 막대 차트에서 정렬을 바꿀 수 있어야 합니다

현재 `RecipeTatView.vue:240–247,449–499`의 Top 10/20/30/50 선택은 **개수만** 바꿉니다. 상위·하위는 표 정렬 방향에서 결정됩니다. 차트로 전환하면 표 머리가 없어져 ‘실행 수 하위 10개’를 보려면 표로 돌아가 두 번 조작해야 합니다.

1. 공용 표의 인스턴스는 유지하고 본문만 UTable과 chart 슬롯으로 교체합니다. 슬롯이 없으면 전환 UI도 숨깁니다. 차트에서 기존 sortableIds와 열 제목으로 지표 선택 하나, 상위/하위 전환 하나를 제공하고 동일한 sorting을 갱신합니다. N 선택은 ‘10개~50개’로 바꿔 하위와 Top 문구가 충돌하지 않게 합니다.
2. `FailIssueRankingTable.vue:179–183,204–245`의 search·sorting·page 상태를 유지합니다. 보기만 바꿀 때는 페이지를 보존하고 검색·정렬·resetKey 변경 때만 1페이지로 갑니다. 차트에서는 페이지 크기와 페이지 이동을 숨깁니다. 검색·검색 결과 수·복사·Excel은 남깁니다. 차트는 검색 후 정렬된 전체의 앞 N개, 복사·Excel은 같은 배열 전체입니다. 검색 0건에는 검색어 지우기를 제공합니다.
3. 이미 정렬한 sortedRows를 잘라 pagedRows를 만들므로 UTable은 manualSorting을 항상 켜는 편이 안전합니다. 현재 61행은 pinLast가 있을 때만 켭니다. 정렬 가능한 열에만 enableSorting을 명시해 aria-sort를 유지합니다. Align과 Meas의 두 표를 하나로 합치면 초기값으로만 읽는 defaultSortId가 이전 열을 가리킬 수 있으므로 기존 분기를 유지합니다.

### 4. 누적은 전체 순위에서 한 번만 계산합니다

`RecipeTatView.vue:552–587,599–615`, `backend/ebeam/recipe_tat/providers/office_example.py:246–266,290–295`에서 서버 rank는 총 TAT 기준이고 기존 비중의 분모는 반환된 순위 전체의 합입니다. 같은 분모를 쓰고 rank 순으로 원시 초를 누적해 rank별로 조회합니다. 25행씩 볼 때 26위의 누적에 1~25위가 포함돼야 합니다. 동률은 서버 순서를 보존하고 반올림은 마지막에만 합니다.

총 TAT 내림차순이면서 search.trim()이 비었을 때만 누적을 표시합니다. 그 외와 합계 0은 ‘—’로 둡니다. `RecipeTatView.vue:177–192`의 서버 제한 배지와 행별 작업 링크를 보존합니다. 제한이 실제로 걸렸다면 ‘반환된 순위 기준’임을 밝힙니다. 기존 #는 서버 rank입니다. 시안처럼 검색 결과의 행 번호로 바꾸면 기존 Excel rank와 달라집니다. 누적은 화면 전용으로 두고 기존 share_pct 등 출력 열은 유지합니다.

### 2·3. 오늘 데이터와 KPI의 범위를 구분합니다

- `RecipeStatusView.vue:100–102`, `RecipeTatView.vue:25–53,59–78,326–330`, `FailIssueView.vue:58–78,397–405`, `utils/recipeStatusTrend.ts:5–11`에서 스위치는 **일별 추이에서 기준일 점을 표시할지** 결정합니다. KPI·순위·이전 기간 비교를 다시 조회하면 안 됩니다. 기준일 하루만 선택하고 스위치를 끄면 추이만 비어야 합니다. 이때 ‘기준일을 제외해 표시할 날짜가 없습니다’라고 안내합니다. 기간·선택 lot·디바이스 미선택 안내·장비별 전달값도 유지합니다.
- `composables/usePreviousWindowSummary.ts:61–74`, `utils/recipeStatusSummary.ts:61–75`, `RecipeStatusInlineSummary.vue:22–40`의 비교 대기·비교 없음·기준일 포함 문구와 긴 변화량의 title을 보존합니다. 표 검색 시 KPI는 그대로 둡니다. `recipeOpen/IdpTable.vue:12`도 InlineSummary를 사용하므로 공용 컴포넌트 자체를 무조건 2×2로 바꾸지 않습니다. Fail의 남는 칸에는 비교 설명을 두면 됩니다.
- `RecipeTatView.vue:94–105,292–303`, `FailIssueView.vue:95–114,370–382`는 요청 실패가 데이터 없음으로 보일 수 있습니다. 개편 시 error를 먼저 구분하고, 실행 자체가 0인 경우와 실행은 있지만 실패가 0인 경우를 분리합니다. 후자는 실패 0·전체 측정 수와 정상 일별 추이를 남깁니다.

### 3·5. 차트 마운트와 높이

- `composables/useEchart.ts:287–346,353–385`는 최초 mount 외에 elRef를 감시합니다. **늦게 나타나는 v-if는 지원합니다.** 기존 setup의 useEchart 호출을 한 번만 유지하고 슬롯 안에서 barEl이 실제 DOM을 가리키게 합니다. display:none 상태에서 초기화하거나 전환마다 useEchart를 다시 호출하지 않습니다. ResizeObserver가 일반 크기 변경을 담당하지만 KeepAlive 재진입 시 폭 0에서 복구와 테마 변경 후 저장 버튼 중복은 실측이 필요합니다.
- `RecipeTatView.vue:396–439,504–550`의 일별 툴팁은 전체 날짜·총 TAT·실행 수를 유지하고 축 글자만 MM/DD로 줄입니다. 가로 막대는 긴 full_name을 축에서 줄이고 툴팁에는 전체 이름·총 시간·평균·횟수를 남깁니다. 50개를 26rem 안에 압축하지 말고 차트 자체 높이를 행 수에 맞춘 뒤 카드 안에서 스크롤합니다. 두 PNG exportName도 유지합니다.
- `FailIssueView.vue:485–557,590–619`는 하단 범례, 위쪽 축 이름과 양쪽 축을 씁니다. 190px에서 제목·전환·패딩을 뺀 뒤 기존 grid와 범례를 그대로 두면 플롯이 좁아집니다. 축 제목은 헤더나 범례로 옮기고 날짜 간격은 가용 폭에 맞춥니다. 기존 floor(n/8)-1은 15일이면 모든 날짜를 그립니다. Bar·Line은 전체 측정 장수 보조축, Ratio는 단일 %축을 유지합니다. 1일·15일·장기간, 한글 범례와 우상단 이미지 저장 버튼을 함께 확인합니다.
- `FailIssueRankingTable.vue:2–4,57–65,99–124`에서 카드·본문 사이의 flex 자식에 min-h-0을 주고 헤더와 페이지 이동은 고정합니다. `layouts/default.vue:20–27`의 페이지 스크롤은 열어 둡니다. 640px KPI 옆에 차트 최소 폭이 안 나오는 구간은 두 줄로 전환합니다. 평가는 시안처럼 카드 시작점이 아닌 **첫 데이터 행의 y좌표와 완전히 보이는 행 수**로 합니다.

### 7. AMAT에서 따로 유지할 동작

`RecipeUsageStatusView.vue:24–48,196–219,250–289,305–354`의 탭은 tat/fail/equipment이고 데이터는 전날까지입니다. Hitachi용 오늘 스위치나 Align/Meas 탭은 넣지 않습니다. 7·14·30·60·90일 프리셋의 양 끝 포함 계산, bounds.min/max, URL의 다른 쿼리와 상세 창 복귀 포커스를 보존합니다. anchor_date가 없어도 장비 목록이 있으면 0회 장비를 보여야 합니다.

KPI는 8개이므로 폭이 충분할 때 4열 2행으로 두고 작업당 평균·가동/전체 장비 수·Fail 비율을 남깁니다. `RecipeUsageDailyChart.vue:25–53,56–81`의 정상 종료/Fail 누적 막대, 측정 시간 보조축, 실측정 시간 툴팁, 상단 범례는 TAT 단일 막대와 의미가 다릅니다. 설명 네 줄도 본문 뒤에 유지합니다.

## nit — 한국어와 검증

`utils/recipeStatusSummary.ts:104–116`과 `utils/recipeStatusSummary.test.ts:13–49` 외에 `FailIssueView.vue:408,445–473,602–615`의 주입 라벨, `RecipeTatView.vue:320,483–499`의 장치 설명·차트 제목, `FailIssueRankingTable.vue:99–122`의 페이지 문구와 아이콘 버튼 접근성 이름도 맞춥니다. `RecipeTatView.vue:599–615`, `FailIssueView.vue:710–733`, `RecipeUsageStatusView.vue:424–451`의 출력 헤더와 초·분·% 변환은 바꾸지 않습니다.

기존 `node --test utils/recipeStatus*.test.ts utils/recipeUsage.test.ts` 37건이 통과했습니다. 구현 후에는 26위 누적, 검색 전후 같은 막대 길이, 0·null·문자열, 5회 경계 양방향 정렬, 차트에서 하위 N 선택 후 표 복귀를 추가 확인합니다. 서버와 브라우저는 실행하지 않았습니다. 전환 시점의 실제 화면, 190px 차트 겹침, PNG·Excel·클립보드 결과는 미검증입니다.
