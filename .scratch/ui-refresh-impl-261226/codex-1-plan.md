# 1단계 장비 리스트 구현 계획 검토

**AMAT는 Data 또는 Tool 중 하나라도 명시적으로 Off이면 한 번만 집계하는 안을 권합니다.** 칩에는 `점검 실패만 n` 또는 `Data·Tool 중 하나라도 Off`라는 설명을 붙입니다. 이 집계는 화면에서 점검이 필요한 행을 찾는 용도입니다. API의 장비 가용성 판정과 내보내기의 Available 값은 그대로 유지합니다.

경로는 별도 표기가 없으면 `frontend/app/` 기준입니다.

## 항목별 판정

|항목|판정|우선순위|결론|
|---|---|---|---|
|1. MetaBar flat|고쳐서|should|기본 카드 유지, flat만 최소 52px·제목 20px·하단선으로 만듭니다. 갱신 주기와 실제 점검 시각을 구별하고 긴 FAB와 actions의 줄바꿈을 허용합니다.|
|2. 장비 상태 세 화면|그대로|should|장비 리스트·스토리지·FTP를 같이 바꿉니다. CD/HV는 3탭, VeritySEM/Provision은 2탭입니다.|
|3. 장비 리스트|고쳐서|blocker|모델 칩, Offline 우선, 링크 이동, interactiveStats 삭제에 찬성합니다. AMAT의 실제 점검 필드와 기본 정렬을 먼저 분리합니다. Available만 보는 기능이 없어지는 점도 명시합니다.|
|4. 표 여백|고쳐서|should|세 표의 td/th만 공통화하고 tr은 각 표에 남깁니다. 디바이스 통계는 별도 ui를 씁니다. tool-roster는 변경 대상에서 뺍니다.|
|5. 스토리지|그대로|nit|도구 줄은 유지합니다. 기존 Total Tools와 네 구간, 매일 04:30을 인라인으로 보존합니다.|

## blocker — AMAT의 빈 점검값과 Off를 분리해야 합니다

`components/ebeam/ToolInventoryView.vue:258–267,407–415`는 Data 열에 `available`을 씁니다. 이대로 OR 조건을 추가하면 **점검하지 않은 장비도 실패로 표시**할 수 있습니다. `backend/sem_list/providers/office_example.py:354–364`는 Data 원본이 NaN이면 장비 가용성은 Off로 보수적으로 채우고 원본 점검 필드는 비웁니다. `backend/sem_list/tests/test_office_template.py:276–284`에 실제로 `available='Off', data_available=''`인 PV001 사례가 있습니다. `composables/useSemListApi.ts:19–29`의 available은 On/Off만 허용하고, 빈 문자열은 `utils/pendingToolMatrix.ts:7–23`의 개별 점검 필드에 존재합니다.

- **Hitachi**는 `available` 하나로 판단합니다. `docs/datatables/hitachi/sem_list.txt:98–100`은 정규화할 수 없는 값을 오류로 처리합니다.
- **Provision**은 Data가 P-drive 목록, Tool이 장비 IP의 version.ini 다운로드입니다. Data가 On이고 Tool만 Off여도 데이터 조회는 가능할 수 있습니다. `docs/datatables/provision/provision_hosts.txt:46,73,90–104`, `backend/sem_list/MIGRATION.md:124–142`가 근거입니다.
- **VeritySEM**은 같은 IP에서 Output 목록과 version.ini 다운로드를 따로 점검합니다. Veridity 리포트 폴더는 별개이고 폴더 자체가 없을 수도 있습니다. `docs/datatables/veritysem/verity_hosts.txt:36–47,58–62,69–76`, `backend/sem_list/MIGRATION.md:148–172`에 따라 Veridity와 pending 여부는 OR 조건에서 제외합니다. 문서 75행은 Veridity도 표시한다고 쓰지만 `ToolInventoryView.vue:260–261`은 의도적으로 표시·내보내기에서 제외합니다. 기존 문서 불일치로 기록하고 이번에 열을 추가하지 않습니다.

**권장 판정표**입니다. AMAT는 `data_available`과 `tool_available`을 그대로 읽습니다. 빈 값과 누락은 —로 표시하고 `|| row.available`로 대체하지 않습니다.

|Data|Tool|Offline 만·행 강조|기본 순서|
|---|---|---|---|
|Off|On / Off / —|포함, 양쪽 Off여도 1건|1|
|On / —|Off|포함|1|
|On|On|제외|2|
|On|—|제외, Tool 미점검|3|
|—|On / —|제외, Data 미점검|3|

부분 미점검은 실패가 확인되지 않았을 때만 뒤로 보내는 제안입니다. 셀·검색·건수·행 배경·기본 순서가 같은 판정값을 사용해야 합니다. API의 `available`은 변경하지 않습니다. UI가 기존처럼 **Data 가용성만** 세려는 경우에만 현행 조건과 `Data Offline` 명칭을 함께 유지하는 것이 맞습니다.

## should — 필터·정렬·내보내기와 이동

1. **기본 정렬과 사용자가 누른 열을 구분합니다.** `ToolInventoryView.vue:106–126,273–278,319–345,379–387,427–432`는 manualSorting이며 현재 available 내림차순입니다. 단순 오름차순은 빈 값이 먼저 오고 Tool만 Off인 행도 놓칩니다. 정렬 상태가 비어 있을 때만 위 순위 → 장비 ID → FAB 순으로 정렬하고, 열을 누르면 해당 열의 실제 값이 우선하도록 합니다. Data와 Tool 헤더도 각각 자기 값으로 정렬합니다. 기본 상태에 Data 단독 정렬 화살표를 표시하지 않습니다. 초기화와 버튼 활성 판정도 같은 기본 상태로 맞춥니다. 시안 `docs/design/ui-refresh-261224/app.js:210,333`은 사용자가 정렬해도 Off 우선이 남으므로 이 부분은 계획을 따릅니다.
2. **모델과 Offline은 서로의 조건만 반영해 셉니다.** 시안 `app.js:211–215`처럼 모델별·전체 건수는 검색 + Offline 조건, Offline 건수는 검색 + 모델 조건, 표시 행은 세 조건을 적용합니다. `ToolInventoryView.vue:289–317,347–372`의 검색은 Tool 상태를 읽지 않아 Data On·Tool Off가 `off` 검색에서 빠집니다. 표시하는 두 점검값을 검색에 포함하고 기존 두 IP·버전·FAB 검색을 유지합니다. 0건인 활성 칩도 해제할 수 있어야 합니다. `components/sk/Chip.vue:8–13,22–25`는 disabled이면 클릭할 수 없습니다.
3. **필터 축소는 기능 변경입니다.** `ToolInventoryView.vue:364–372`의 Available만 보기와 AMAT의 Data만 Off 보기가 사라집니다. 시안대로 단일 칩을 채택하되 검색으로 동일한 필터가 된다고 안내하지 않습니다. interactiveStats의 유일한 호출은 같은 파일 9–11행입니다. `components/ebeam/MetaBar.vue:11–17,27–40,51–57,117–144`의 active·statsLabel·emit·활성 배경 분기를 함께 제거해도 다른 호출부에는 영향이 없습니다. 읽기 전용 stats와 tone은 유지합니다.
4. **Excel과 클립보드는 같은 행 순서를 유지할 수 있습니다.** `ToolInventoryView.vue:374–377,436–469`의 tableData가 filteredRows를 양쪽에 공급합니다. 화면에서만 재정렬하면 복사 순서와 #가 어긋납니다. 필터·정렬까지 끝낸 배열을 표와 두 출력에 같이 넘기고 #와 링크는 내보내지 않습니다. 기존 Fac, Available, Tool Available, Data IP, UTC 점검 시각과 파일명은 유지합니다. AMAT에서 화면 Data가 —인데 Excel Available이 Off인 경우는 위 계약상 가능합니다. 이를 숨기려고 원본 값을 덮어쓰지 않습니다. `ToolInventoryView.vue:79–91,134–135,200–216`의 0건 비활성화와 IP 복사도 보존합니다.
5. **마지막 열은 정렬·검색·내보내기에서 제외합니다.** `ToolInventoryView.vue:159–182,284–287,399–425`의 columns 끝에 별도 표시 열을 두고 row.original을 전달합니다. H/W는 setSelectedTool 후 buildFabSegment(props.fabs)로 전체 FAB를 유지합니다. `stores/navigation.ts:63–64`, `components/ebeam/HardwareView.vue:54–60,95–101,147–149`, `HwMonitorView.vue:22–40`에서 eqp_id 쿼리가 우선하고 저장된 ID는 읽은 뒤 지웁니다. 단순 경로 링크로 바꾸면 첫 장비가 열릴 수 있습니다. 스큐보아는 `utils/skewvoirLinks.ts:30–37`과 `components/ebeam/skewvoir/SearchLanding.vue:139–140`대로 q=eq:장비ID와 **클릭한 행의 단일 FAB**를 넘깁니다.
6. **유입 쿼리와 FAB 전환은 기존 경계를 유지합니다.** 네 계열의 `pages/ebeam/<계열>/[fab]/index.vue:1–15`는 FAB를 받고 목록 필터 쿼리를 소비하지 않습니다. 목록 링크 이동으로 깨지는 외부 필터 계약은 발견하지 못했습니다. `components/ebeam/ToolFilesView.vue:686–693,715–738,772`의 eqp·host·path는 FTP 전용입니다. `EquipmentStatusSubTabs.vue:47–63`의 경로 전환에 이전 화면 query 전체를 붙이지 않습니다. 같은 기능에서 FAB를 바꾸는 `composables/useNavigation.ts:61–67,91–99`와 구분합니다.
7. **복수 FAB에서 행을 임의로 합치지 않습니다.** `composables/useSemListApi.ts:44–53`의 대소문자 정규화와 `composables/useFabRoute.ts:23–25,43–47`의 배열을 유지합니다. 모델 목록은 현재 FAB들의 합집합입니다. FAB 변경 후 선택 모델이 사라지면 전체로 복귀합니다. `HardwareView.vue:178–202`는 mock R3의 ECDX729 중복을 ID 기준으로 합칩니다. 이 처리를 목록에 옮기면 서로 다른 IP·버전 행이 내보내기에서 사라집니다. 건수는 표시 행 기준으로 통일하고 같은 ID의 두 행이 H/W에서 같은 대상으로 열리는 기존 한계는 구분합니다.

## should — 제목 줄과 표 높이

- **제목 줄** — `layouts/default.vue:20–26`과 `ToolInventoryView.vue:2–26`의 h-full·min-h-0 구조를 보존합니다. flat 루트와 도구 줄은 shrink-0, 표만 flex-1 min-h-0으로 두고 lg:-mt-4는 첫 제목 줄에 한 번만 적용합니다. `MetaBar.vue:61–115`의 왼쪽 shrink-0 묶음과 세로 중앙 정렬을 그대로 쓰면 긴 FAB에서 탭이 밀리고 밑줄이 뜹니다. 탭은 하단 정렬하고 좁을 때 오른쪽 묶음을 다음 줄로 보냅니다. `ToolFilesView.vue:10–35`의 target 선택 전후 장비 정보·연결 배지와 `StorageView.vue:3–14`의 부제도 확인합니다. 탭 이동 시 제목 위치는 고정하되 긴 내용을 52px에 강제로 자르지 않습니다.
- **카드 머리글 삭제** — `ToolInventoryView.vue:34–46,267`의 Data 점검 KST와 표시/전체 건수를 각각 제목 오른쪽과 도구 줄로 옮깁니다. CD/HV의 1시간 주기와 AMAT의 실측 시각은 다릅니다. `components/ebeam/DataFreshness.vue:12–27`처럼 asOf만, cadence만, 둘 다, 둘 다 없음에 대응합니다. 7–16개 모델은 두 줄을 상한으로 두지 않습니다. 복수 FAB·긴 모델명·검색·초기화·복사·다운로드가 동시에 보여야 합니다.
- **표 공통화** — `frontend/node_modules/@nuxt/ui/dist/runtime/components/Table.vue:344–367,408–411`은 표 meta에서 tr만 읽고 td/th는 ui 또는 열 meta에서 읽습니다. `utils/tableUi.ts:26–30`의 기존 analyticsTableUi를 바꾸면 다른 네 표까지 변합니다. 새 공통값은 td/th만 둡니다. `ToolInventoryView.vue:391–397`, `StorageView.vue:580–585`, `storage/PpidUnavailablePanel.vue:228–233`의 tr은 PPID의 hover 농도가 다릅니다. 목록만 meta.class.tr(row)에서 row.original에 따라 tint를 주고 hover에서도 실패 행 구분을 유지합니다. ui.tr은 헤더 행에도 적용됩니다.
- **패딩과 글자 크기는 별개입니다.** `frontend/.nuxt/ui/table.ts:26–28`의 text-sm·text-muted·text-highlighted는 `assets/css/main.css:449–479`의 components 레이어보다 우선합니다. ui에 sk-value·sk-label을 추가해도 기본 utility가 남을 수 있습니다. 목표가 12px 값·11px 라벨이면 실제 병합된 클래스와 계산 스타일을 확인합니다. 링크·IP 복사 버튼이 있는 셀은 overflow-hidden으로 포커스나 버튼이 잘리지 않게 합니다.
- **스토리지·PPID** — `StorageView.vue:146–170,602`의 6px 막대와 N/A는 최소 너비 10rem입니다. 세로 여백 축소로 막대 높이나 계산식은 바뀌지 않습니다. 좁은 표는 가로 스크롤을 유지하고 100%와 N/A 문구를 확인합니다. `storage/PpidUnavailablePanel.vue:99–115,132–154,236–241`의 22rem 스크롤·sticky 헤더·IP 복사·7일 이상 배지는 유지합니다. 음수 여백 정렬 버튼의 포커스도 봅니다.
- **디바이스 통계** — `pages/ebeam/cd-sem/device-statistics/index.vue:274–300,824–829,1161–1170`의 tr, @select, 체크박스의 checked·click.stop·change와 14px 지정은 유지합니다. 선택 표시는 lot_cd 기반 체크박스입니다. `frontend/node_modules/@nuxt/ui/dist/runtime/components/Table.vue:257–271`도 input 이벤트를 제외하므로 여백 이동만으로 이중 토글되지는 않습니다. 행 클릭·체크 클릭·페이지 전체 선택을 각각 한 번씩 확인합니다. `pages/tool-roster.vue:222–227`은 이미 ui를 사용합니다.

## nit — 상태별 확인과 문서

|입력|기대 결과|
|---|---|
|첫 요청 지연·실패·정상 0대·필터 결과 0건|`components/AppAsyncBoundary.vue:2–10`은 대기만 처리합니다. `composables/useSemListApi.ts:63–69`의 기본값이 []인데 `ToolInventoryView.vue:255–256`은 data만 읽습니다. error·재시도를 먼저 분기하고 원본 0대와 검색 0건을 구별합니다. 후자에서는 초기화를 계속 제공합니다.|
|AMAT hosts 키 없음·version 키 없음|`backend/sem_list/MIGRATION.md:164–172`대로 전자는 해당 계열이 pending으로 이동할 수 있고 후자는 Tool이 —입니다. 빈 명부를 전 장비 Offline으로 표시하지 않습니다.|
|하위 탭이 없거나 일부만 지원|`utils/features.ts:62–81`상 현재 네 계열 모두 FTP가 있습니다. 탭이 전혀 없는 경우는 향후 방어 조건입니다. `ToolInventoryView.vue:13–21`의 조건부 슬롯을 유지해 빈 간격이 남지 않게 합니다.|
|스토리지 필터 변경·실패|`StorageView.vue:76–95,515–552`의 Total Tools와 네 구간은 원본 rows 기준입니다. 필터 결과로 바꾸지 않고 실패 화면의 0을 실제 정상 집계로 오해하지 않게 합니다.|
|복수 FAB·두 테마·긴 공지·1920×1080|검색 후 모델 변경, Offline 0건 해제, 사용자 정렬과 초기화, 두 출력의 행 순서, 탭 전환 및 표 마지막 행 접근을 확인합니다.|

`DESIGN.md:308,515–519,603`에서 flat 적용 범위와 기존 카드 차이, interactiveStats 설명, 표 여백 관련 Known Gaps를 맞춥니다. 모델별 교차 집계와 위 판정표·정렬 순서는 작은 순수 함수 테스트로 고정하는 것을 권합니다.

**검증 한계** 소스·문서·시안과 설치된 Nuxt UI 구현을 정적으로 대조했습니다. 서버와 브라우저는 실행하지 않았습니다. 실제 행 높이·줄바꿈·포커스, Excel 파일·클립보드 결과, 사내 점검 데이터 및 변경 후 테스트는 미검증입니다.
