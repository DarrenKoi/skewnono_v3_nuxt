# 0단계 공통 기반 구현 계획 검토

**공통 단계에서 색상과 탭 기반을 정리하고, 제목 줄은 공통 구현과 화면별 적용을 분리합니다.** 먼저 막아야 할 회귀는 상태 버튼의 밝은 테마 hover, 선택 칩 숫자의 낮은 대비, Recipe 현황의 중복 제목입니다. 경로는 별도 표기가 없으면 `frontend/app/` 기준입니다.

## 항목별 판정

|항목|판정|우선순위|권고|
|---|---|---|---|
|1. 상태 글자|고쳐서|blocker|세 가지 ink를 추가합니다. Nuxt UI 연결과 동시에 solid 상호작용과 설명 투명도를 수정하고, 점과 글자가 색을 공유하는 곳은 분리합니다.|
|2. 테라코타|고쳐서|blocker|제안한 양쪽 채움과 다크 ink를 채택합니다. 선택 칩 숫자 배경과 글자도 함께 바꾸고 데이터 범례는 따로 분류합니다.|
|3. 공지 띠|그대로|should|UAlert와 닫기 동작을 유지합니다. 짧은 공지만 한 줄로 보이고 긴 본문은 모두 표시합니다. 자세히 링크는 생략합니다.|
|4. 밑줄 탭|고쳐서|should|공통 CSS를 만들고 링크는 유지합니다. 그룹 안의 버튼에서 기존 active 채움, 숫자색, aria-pressed를 제거합니다.|
|5. 헤더 폭|그대로|should|경로에 따라 UHeader의 container만 넓힙니다. 본문 폭과 전역 컨테이너는 유지합니다.|
|6. 스큐보아 결과|고쳐서|should|checkbox의 base 링을 조정합니다. 열기는 실제 열 수 있는 행에만 키보드로 접근 가능한 버튼으로 표시합니다.|
|7. 제목 줄|고쳐서|blocker|공통 컴포넌트에 카드 없는 표현을 추가합니다. 27곳 일괄 전환과 전역 상단 여백 축소는 0단계에서 뺍니다.|
|8. 문서와 starter|그대로|nit|DESIGN.md를 먼저 수정하고 같은 변경에서 starter의 선언과 사용처, Known Gaps의 잔여 범위를 맞춥니다.|

## blocker — 색상과 실제 배경

### 1. Nuxt UI의 solid 기본 상태는 두 테마 모두 통과합니다

`assets/css/main.css:194,256,293`의 text-inverted는 라이트 `#F8F4EC`, 다크 `#15110D`입니다. `frontend/.nuxt/ui/button.ts:135,145,150`, `badge.ts:105,115,120`에서 solid는 같은 전경을 씁니다. 버튼만 hover와 active에서 배경이 75%로 옅어집니다. `app.config.ts:31–45`는 현재 모서리만 조정합니다.

제안한 ink를 연결하고 surface 위에서 sRGB로 알파 합성한 추정 대비입니다. 일반 글자 기준은 4.5대 1입니다. 생성 테마를 읽어 계산했으며 브라우저 실측값은 아닙니다.

|상태|라이트 solid 버튼·배지|다크 solid 버튼·배지|라이트 버튼 hover·active|다크 버튼 hover·active|
|---|---:|---:|---:|---:|
|success|5.68|9.90|3.33|6.25|
|warning|5.59|9.88|3.29|6.25|
|error|5.71|7.04|3.62|4.63|

- 세 색의 solid 버튼에 한해 `app.config.ts`에서 hover·active도 불투명하게 유지하고 눌림은 inset 선 등으로 구분합니다. 다크 error도 여유가 작습니다. 생성 파일은 수정하지 않습니다. 의미색 변수는 배경·링·포커스에도 전파되므로 기존 색을 유지할 표식에는 명시적 토큰을 씁니다.
- `frontend/.nuxt/ui/alert.ts:23,58,207,221,228`의 subtle은 10% 배경에 본문 opacity-90입니다. 같은 가정에서 라이트 설명은 success 4.32, warning 4.26, error 4.47입니다. 설명을 opacity-100으로 바꾸면 각각 5.26, 5.18, 5.21입니다. 공지는 제목과 설명 모두 일반 ink로 지정합니다. info 공지도 별도로 봅니다.
- subtle 제안값은 surface에서 라이트 4.93, 다크 5.22이나 라이트 canvas에서는 4.51, chip-bg에서는 4.38입니다. `components/sk/NavPill.vue:125–126`의 숫자는 더 어두운 border-soft 위에 놓입니다. 이런 작은 숫자는 ink-muted를 씁니다. `components/cdsem/comparison/LotTable.vue:206`과 `components/ebeam/skewvoir/dashboard/ParamNav.vue:22`의 bad-soft-hover도 별도로 확인합니다.

### 2. 선택 칩 본문과 숫자를 따로 계산해야 합니다

`components/sk/Chip.vue:79–82`의 실제 전경은 `--sk-brand-fg`인 `#FFF7F1`입니다. 제안한 채움에서 라이트 4.80, 다크 4.76으로 통과합니다. 순백이면 5.08, 5.04입니다. **같은 칩의 12px 숫자는 3.07, 3.13에 그칩니다.** `Chip.vue:105–119`의 흰색 18% 배경과 95% 크림색 글자가 원인입니다. 활성 brand 숫자는 배경을 투명하게 하고 불투명한 brand-fg를 상속시키면 본문과 같아집니다. 다크에서 반전되는 sk-count-on-ink는 쓰지 않습니다.

- 채움과 그 가장자리는 brand, 일반 표면·brand-soft 위의 강조 글자는 brand-ink로 문서화합니다. `components/afm/trend/StatsTable.vue:56,62`와 `KpiStrip.vue:12`는 새 ink 대상입니다. 기준 밖 여부는 색 외에도 기호나 문구로 남깁니다.
- `utils/chartPalette.ts:22,30,123`의 SK_SCALE·SK_STATE와 테마의 palette[1]은 유지합니다. `composables/useEchartsTheme.ts:43,54` → `useChartPalette.ts:27–34`는 테마 값을 사용합니다. 앱에서 getComputedStyle/getPropertyValue로 해당 CSS 변수를 직접 읽어 차트로 넘기는 경로는 발견하지 못했습니다.
- `components/afm/trend/TrendChart.vue:56,94`의 ●와 설명은 분리해 점은 시리즈 색, 글자는 ink로 둡니다. `components/ebeam/skewvoir/position/SpatialLayerMap.vue:83,277`의 측정 순서 선은 실제 sk.value.brand와 범례를 맞춥니다. `components/afm/tips/Spark.vue:29`의 SVG 점은 CSS brand를 직접 쓰므로 SK_SCALE만 동결해도 점 색은 바뀝니다. 기존 데이터색을 유지하려면 해당 점에 SK_SCALE[4]를 지정합니다.

## should — 일괄 치환에서 제외하거나 함께 고칠 곳

|위치|위험과 최소 조치|
|---|---|
|`components/home/BackendHealthCard.vue:147–155,256–264,284,291,319`|부모 color를 바꾸면 currentColor를 쓰는 점·후광·배지가 함께 바뀝니다. 상태별 부모색은 두고 배지 글자에만 ink를 지정합니다.|
|`components/sk/AnomalyBadge.vue:10,15,54–55`|같은 colorVar가 점 배경과 라벨 글자에 쓰입니다. 라벨만 별도로 매핑하고 compact 점은 유지합니다.|
|`components/ebeam/tttm/FleetStatus.vue:34,43,149`, `PairMatrix.vue:126`, `RecommendationCard.vue:39,89–92`, `FleetMap.vue:23,30,234,248`|동적 스타일의 수치·신뢰도·경고 문구까지 바꿉니다. 경계선과 막대는 보존합니다. `MdcTimeline.vue:60`의 증감 글자도 포함합니다.|
|`components/ebeam/recipeOpen/ImageLightbox.vue:38–47,78–79`, `CondMarks.vue:30,48–49,83`|검은 반투명 이미지 오버레이의 채움·전경과 SVG 마크를 보존합니다. 79행은 옆 정보 패널 제목입니다. 반투명 패널의 합성 배경에서 새 ink를 확인합니다.|
|`components/ebeam/skewvoir/gallery/ImageViewer.vue:364–365`, `EvidenceCard.vue:185–186`|사진 위 90% 상태 배경에 흰색·검은색 글자가 올라갑니다. 채움을 ink로 일괄 치환하면 경고의 검은 글자가 흐려집니다. 원래 조합도 사진별 대비는 미검증입니다.|
|`pages/mag-pixel.vue:362`, `components/ebeam/HardwareView.vue:548,716–720`|●는 text 클래스여도 표식입니다. bg-current는 선택 상태와 부모색에 의존합니다. 특히 720행은 emerald/amber를 상속하므로 이번 토큰 치환 대상에서 제외합니다.|
|`utils/recipeStatusSummary.ts:44–45,79`, `utils/recipeStatusSummary.test.ts:55,110–111`|증감 두 곳 외에 danger 값도 정확한 클래스 문자열을 검사합니다. 세 기대값을 구현과 동시에 바꿉니다.|

## blocker — 7번의 공통 범위

`components/ebeam/MetaBar.vue:61–115,117–154`의 루트에 카드 없는 형태를 추가하고 기존 호출은 기본값으로 유지합니다. 시안 `docs/design/ui-refresh-261224/app.css:178–183`의 하단선과 탭 기준선을 공유합니다. 일반 stats는 라벨 다음 값 순으로 렌더링합니다. interactiveStats는 radio·aria-checked·select-stat과 활성 배경을 유지합니다. 제목과 조작부는 줄바꿈을 허용하고 부제만 먼저 줄입니다. 52px은 최소 높이로 둡니다.

**27개는 호출 지점 수입니다.** 카드 제거 자체로 슬롯이나 sticky가 무조건 깨지는 근거는 없습니다. 다만 아래 구조는 공통 CSS만으로 시안을 완성할 수 없습니다.

|호출부|판정과 처리|
|---|---|
|`components/ebeam/RecipeStatusView.vue:3–33,39–54`, `RecipeTatView.vue:3–10`, `FailIssueView.vue:3–10`|부모 탭과 자식 제목·기간·갱신이 동시에 렌더링됩니다. 일괄 변경하면 하단선과 h1도 두 벌입니다. Recipe 단계에서 제목 소유자를 하나로 정하고 KeepAlive 전환 시 필터와 갱신값을 검증합니다.|
|`LiveAlarmView.vue:131–136,154–174,187–198`|자체 탭, stats, 상태 배지, 피드 시각이 공존합니다. actions 안에 이미 갱신 시각이 있어 공통 시각을 추가하면 중복됩니다. 미수집 FAB에서 탭이 사라질 때 빈 구분선도 제거합니다.|
|`ToolInventoryView.vue:2–25,113`, `ToolFilesView.vue:7–27`, `StorageView.vue:3–13`|장비 리스트는 높이 제한과 내부 표 sticky가 있습니다. 제목 줄은 축소되지 않게 하고 표의 min-h-0을 보존합니다. 하위 탭이 없는 계열, 파일 화면의 긴 장비 정보와 연결 배지, 스토리지의 탭과 통계를 함께 확인합니다.|
|`pages/afm/[tool]/[filename].vue:3–26,56–68`, `see-together.vue:3–12`, `components/ebeam/MeasurementRulesView.vue:3–15`|leading 뒤로가기와 상세 actions를 유지합니다. 긴 파일명 때문에 복사·메뉴가 밀리지 않아야 합니다. 상세 sticky는 아래 왼쪽 열에 있으므로 제목 높이를 top에 더하지 않습니다.|
|`pages/mag-pixel.vue:175–185,200–215`|직접 감싼 div 안에 예시 해제 버튼과 별도 안내 문단이 있습니다. 제목 밑줄이 안내를 분리합니다. 1440px과 아래 sticky 레일을 그대로 두고 별도 검토합니다.|
|`pages/ebeam/cd-sem/[fab]/tttm.vue:2,18`, `components/ebeam/LabView.vue:3–9`, `RecipeCompareView.vue:2–8`|장비간 스큐와 Recipe 비교는 각각 1440px입니다. 헤더 확장과 독립적으로 유지하고 스큐 단계에서 긴 레시피·통계·갱신을 확인합니다.|

`layouts/default.vue:17–25`의 p-4/md:p-6/lg:p-8은 모든 기본 화면에 적용됩니다. 첫 적용은 대상 화면의 상단만 16px로 제한합니다. 좌우·하단은 보존합니다. 스큐보아는 `pages/ebeam/cd-sem/skewvoir/index.vue:11`처럼 데스크톱 페이지 스크롤을 잠그므로 공지 여러 개와 함께 내부 스크롤을 검사합니다.

## should — 나머지 구현 경계

- **공지** `components/announcement/Banner.vue:3–15,27–32`에서 wrapper의 flex-col과 두 w-full을 해제합니다. flex-row, flex-wrap, gap, min-w-0과 긴 문자열 줄바꿈을 적용하고 description의 mt-1과 opacity를 초기화합니다. 양끝 닫기 여백을 유지합니다.
- **탭** `components/sk/NavPillGroup.vue:5–19`는 role=tab에 `NavPill.vue:8–13,84–96`의 aria-pressed와 활성 숫자색도 붙입니다. 그룹 내부만 일반 button으로 렌더링해 기존 클릭·키보드 활성화와 count를 보존합니다. `EquipmentStatusSubTabs.vue:8–20`는 NuxtLink를 유지합니다. 선택자는 [aria-selected="true"]와 [aria-current="page"]로 한정합니다. false 속성, overflow-hidden에 잘리는 포커스, 비활성 숫자를 확인합니다. 라이브 알람 자체 탭도 해당 화면 단계에 명시합니다.
- **헤더** `components/nav/AppHeader.vue:7`, `composables/useEbeamRoute.ts:3`에서 기존 판정과 /afm 또는 /afm/ 하위 경로만 사용합니다. `frontend/node_modules/@nuxt/ui/dist/runtime/components/Header.vue:105`의 container 슬롯에만 max-w-none을 지정합니다. `frontend/.nuxt/ui/container.ts:2`의 기본 80rem과 패딩은 다른 경로에 남깁니다. 사이드바 표시 여부와 경로 판정을 분리합니다.
- **결과 표** `frontend/.nuxt/ui/checkbox.ts:34,86,235`의 기본 선은 ring-accented입니다. `app.config.ts`에서 checkbox.slots.base의 링 색만 교체합니다. focus-visible, disabled, 카드형 sr-only를 보존합니다. `components/ebeam/skewvoir/search/ResultTable.vue:141,178,194–207,232,248–253`의 마지막 셀은 현재 무조건 화살표를 그립니다. hasMsrIdentity가 참일 때만 열기 버튼을 표시하고 click.stop으로 open을 한 번만 보냅니다. 마지막 열의 접근 가능한 제목과 줄바꿈 방지를 추가하고 체크·복사 클릭은 행 이동과 분리합니다.

## nit — 문서 동기화

`DESIGN.md:18,46–76,95–116,423,504,582–589`의 색 역할, 두 테마 선언, 탭과 제목 줄의 적용 범위, 잔여 예외를 먼저 고칩니다. `docs/contributing/starter/apps/my_tool/src/style.css:27–43,62–89,147,189–191`은 변수 선언과 실제 상태 글자를 함께 바꿉니다. 미전환 탭, 원색 상태, 대비 미검증 조합은 Known Gaps에 남깁니다.

## 단계 종료 검사

1. 1920×1080 라이트·다크에서 장비 리스트 → 라이브 알람 → Recipe 현황 → H/W 관리 → 장비간 스큐 순으로 확인합니다. FAB 단일·복수·미수집, 통계 필터 선택·해제, 탭 전환, 갱신 시각, 1440px 스큐 행렬의 첫 화면 노출을 봅니다.
2. 장비 파일·스토리지, H/W FDC 패널, AFM 검색·상세·가동 현황·시계열 비교에서 링크 현재 상태, 숫자, 긴 파일명, 기준 밖 범례, 테마 전환 후 차트색을 확인합니다. 홈 상태 카드·Mag/Pixel·Recipe 비교·디바이스 통계 비교·공지 목록에서 비대상 폭과 슬롯을 대조합니다.
3. 공지 없음·다중·긴 무공백 본문·닫기 불가, 스큐보아 검색과 분석의 내부 스크롤, 전체·부분·미선택·비활성 체크박스, MSR 없는 행, 복사와 열기, 이미지 위 표식을 검사합니다. Tab·Enter·Space와 포커스 표시도 확인합니다.
4. 상태별 solid·subtle의 기본·hover·active·focus 및 실제 배경을 확인합니다. 좁은 폭과 확대에서 잘림을 확인하고 구현 후 frontend lint → typecheck → test와 루트 Markdown lint를 실행합니다.

**검증 범위** 현재 작업 트리의 소스·시안 CSS·로컬 생성 테마와 색상 계산을 검토했습니다. 서버와 브라우저는 실행하지 않았습니다. 실제 렌더링, CSS 병합 결과, 키보드 동작, 차트·이미지 합성, 구현 후 테스트와 lint는 미검증입니다.
