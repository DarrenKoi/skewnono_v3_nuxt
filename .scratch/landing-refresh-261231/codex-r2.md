1. **상태 페이지가 장애 원인을 단정합니다.** `screens.js:89-90`의 ‘전에 연결됨 → 장비 확인’, ‘신규 → 방화벽 신청’은 Provision에 맞지 않습니다. 데이터 IP 미확정도 연결 전으로 분류하고, 데이터 호스트의 확인값이 비어도 Off로 집계합니다. ‘현재 조회 불가’와 ‘연결 준비 중’으로 쓰고 데이터 IP 확인을 안내하세요(`backend/sem_list/providers/office_example.py:27-35,354-360`).

2. **API 없는 통합형은 그대로 따라 하면 실패합니다.** `template-structure.md:18,95,102-105`에서 API를 생략하면 starter가 호출하는 `/api/<slug>/items`, 담당자를 적을 MIGRATION.md, 검사할 Python 경로가 모두 없습니다. 화면 전용은 예제 호출을 제거하고 앱 폴더에 담당자를 기록하며 Python 검사를 건너뛰도록 분기하세요(`docs/contributing/starter/apps/my_tool/src/App.vue:15-27`, `starter/README.md:152-154`, `office-workflow.md:47`).

3. **저장소별 영향 범위가 과장됩니다.** `data.js:29`, `screens.js:54,87`의 OpenSearch 장애 시 ‘검색 불가’는 Redis 기반 Recipe 검색까지 포함해 보입니다. AMAT Recipe 현황도 Redis를 쓰며 디바이스 통계에서 MinIO는 주간 추세에만 해당합니다. 계열과 영향받는 기능을 적으세요(`frontend/app/utils/features.ts:65-68`, `backend/ebeam/recipe_usage/providers/office_example.py:4`, `backend/ebeam/device_statistics/providers/office_example.py:8-13`).

4. **C·D의 TTTM 주소가 복수 FAB를 그대로 받습니다.** `screens.js:13-14,62,72`에서 R3·M16A 선택 시 `/ebeam/cd-sem/r3,m16a/tttm`을 만듭니다. 실제 메뉴처럼 첫 FAB만 주소와 검색 결과에 표시하세요(`frontend/app/components/nav/LabMenu.vue:53`). C는 FAB 선택기도 없어 다른 시안에서 고른 값이 고정 링크에 보이지 않게 적용됩니다(`screens.js:67`).

5. **진입 주소와 북마크 보장이 부정확합니다.** `app.js:46`, `template-structure.md:21-22`의 `/<slug>`는 `foup_manager`일 때 `/foup-manager`입니다. 이동 후 주소는 실제 목적지로 교체되므로 전환 시 유지되는 것은 같은 진입 경로를 보존한 북마크뿐입니다(`frontend/app/utils/office/workspace.ts:2`, `frontend/app/WorkspaceRedirect.vue:2-3`).

6. **‘바꿀 것’ 5번의 충돌 검사를 1번 직후로 당기세요.** 2·3번은 시안 선택까지 보류되지만 등록 누락은 이미 발생합니다. 빌드가 성공해도 대상 slug가 경고와 함께 빠질 수 있어 실제 등록까지 확인해야 합니다(`frontend/nuxt.config.ts:117-135`). 4번은 기존 `style.css`의 중복 토큰 제거도 포함해야 합니다(`docs/contributing/starter/apps/my_tool/src/main.js:3`).

7. **A의 크기와 현재 카드 증가 설명이 틀립니다.** 5개일 때 Thickness는 192px, 12개일 때는 88px입니다(`screens.js:44-46`, `app.css:223`). 현재도 같은 category면 기존 카드에 링크만 늘어납니다(`frontend/app/utils/office/workspace.ts:20-29`). `app.js:19,51`과 `notes.js:5`의 고정 높이·위치 설명을 고치세요.

8. **E의 분모가 너무 작습니다.** `e12.webp`에서 0대인 칸의 전체 대수가 11px입니다. 12px 이상으로 올리고 히트맵의 직접 지정 색도 토큰으로 바꾸세요(`app.css:289-291`, `DESIGN.md:275,388`).
