# 3단계(Recipe 현황) 구현 계획 의견 요청

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-3-plan.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.
작업 트리: `/Users/daeyoung/Codes/skewnono-ui-refresh`. 시안: `docs/design/ui-refresh-261224/app.js` 172–196행, 257–262행. 지금 화면: `/private/tmp/claude-501/s/829404991989/scratchpad/a0/recipe-light.png`.

목표: 제목 줄 두 겹과 400px 차트 두 장에 밀려 857px 에서 시작하는 표를 위로 올립니다. 백엔드와 응답은 바꾸지 않습니다.

## 계획

1. **제목은 부모 하나**: `RecipeStatusView` 만 `EbeamMetaBar flat` 을 그립니다. 세 탭은 `SkNavPillGroup`(밑줄). `RecipeTatView` / `FailIssueView` 의 MetaBar 는 없앱니다.
   기준일(`anchor_date`)은 자식이 `@as-of` 로 올리고, 부모는 데이터 소스별(tat / fail)로 하나씩 기억해 KeepAlive 전환 때 섞이지 않게 합니다.
2. **도구 줄**(자식): `전체 요약 / 디바이스별 / 장비별`(SkNavPill 그대로) · 기간 · 선택한 lot 칩 · 오른쪽에 `오늘 데이터` 스위치. 부제 문장은 뺍니다.
3. **KPI + 일별 차트 한 줄**: 왼쪽 640px 에 KPI 2×2(TAT 4개, Fail 3개), 오른쪽에 일별 차트, 높이 약 190px.
   KPI 값과 이전 기간 대비는 지금의 `RecipeStatusSummaryItem` 을 그대로 씁니다. 비교 문구(기준일 포함 여부)도 남깁니다.
   TAT 일별 추이는 곡선에서 막대로 바꿉니다(하루 합계). 날짜는 `12/10` 형식. Fail 의 Bar/Line/Ratio 전환과 내용은 유지하고 높이만 줄입니다.
4. **순위 표**(`FailIssueRankingTable`): 정렬한 열의 셀 안에 막대를 그립니다. 최댓값은 검색과 관계없이 전체 행 기준입니다.
   `#chart` 슬롯을 받으면 머리글에 `표 / 막대 차트` 전환을 보입니다. TAT 의 기존 가로 막대(Top·Bottom N 선택, 이미지 저장)는 그 안으로 옮깁니다. 정렬 상태는 지금처럼 표가 가지고 `update:state` 로 내보냅니다.
   페이지 나누기, 검색, 복사, 엑셀(머리글 snake_case 포함)은 그대로입니다. `누적` 열은 총 TAT 순위 기준으로 계산하고, 총 TAT 내림차순·검색 없음일 때만 값을 보입니다(시안과 같음).
5. **높이**: 표 카드가 남은 높이를 채우고 안에서 스크롤합니다(최소 26rem). 디바이스별처럼 위가 길어지면 페이지가 스크롤됩니다. 장비별 화면의 내용은 건드리지 않습니다.
6. **한국어**: 표 머리와 차트 제목, KPI 이름을 한국어로 바꿉니다(`총 TAT`, `평균 측정 시간`, `실행`, `Recipe`, `비중` …). `recipeStatusSummary.ts` 와 그 테스트의 문구도 같이 바뀝니다.
7. **AMAT 의 Recipe 현황**(`RecipeUsageStatusView`): 같은 제목 줄(flat + 밑줄 탭)과 도구 줄, KPI + 일별 차트 한 줄, 셀 안 막대를 적용합니다. 설명 목록(Fail 의 뜻 등)은 남깁니다.

## 물을 것

- 1번의 기준일 전달과 KeepAlive + Suspense 에서 어긋날 수 있는 순간.
- 4번을 공용 표에 넣을 때 다른 호출부(AMAT 세 표)가 깨지는 곳. `pinLast`, `fail_rate_ranked`, 문자열/널 값, 비율 열에서 막대의 뜻이 맞는지.
- 차트 보기에서 정렬 열을 바꿀 수 없게 되는 점(표 머리가 안 보임)이 문제인지. 문제라면 가장 작은 해결.
- `useEchart` 를 전환으로 늦게 마운트할 때의 문제, 높이 190px 에서 범례·축이 겹치는 문제.
- 지금 있는 동작 중 이 계획에서 빠진 것.

항목별로 그대로 / 고쳐서 / 반대, blocker / should / nit 와 file:line 을 적어 주세요.
