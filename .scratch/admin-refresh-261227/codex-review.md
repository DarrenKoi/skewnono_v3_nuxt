# 관리자 화면 검토

`work/admin-refresh`의 `42c8d41a` 기준입니다. 검토 중 확인된 미커밋 변경은 판정에서 제외했습니다. 아래 경로는 `frontend/app/` 기준입니다. blocker는 없습니다.

## 추이 다운로드

1. **should** — `pages/admin/visitors.vue:70`. 선택 기간의 MAU가 매일 0이면 `components/activity/VisitorsChart.vue:30`에서 차트를 만들지 않습니다. 그림 저장은 활성 상태지만 `composables/useEchart.ts:272`에서 즉시 반환해 파일도 안내도 없습니다. 차트와 버튼이 같은 MAU 조건을 사용하도록 하고 그림 저장만 비활성화합니다. DAU가 0이어도 MAU가 있으면 저장할 수 있어야 합니다.
2. **should** — `pages/admin/requests.vue:65`, `pages/admin/endpoints.vue:75,167`. 날짜별 응답이 정상이고 전 기간 요청이 0건이면 공통 disabled가 Excel까지 막습니다. 예를 들어 90일 중 첫날에만 호출이 있으면 최근 2주의 0건 기록을 내려받을 수 없습니다. `components/activity/ExportButtons.vue:10,20`에서 Excel은 날짜 행 유무와 오류로, PNG는 차트 유무로 구분합니다.
3. **should** — `pages/admin/endpoints.vue:167,239`. 선택한 엔드포인트를 그대로 두고 새로고침할 때 요약 응답이 먼저 도착하면 새로고침 표시가 끝나지만 호출자 차트와 Excel은 직전 응답을 계속 사용합니다. 새 요약과 다른 수치가 저장될 수 있습니다. `refreshing`에 `callersLoading`을 포함하고 해당 카드의 두 저장 버튼도 응답이 올 때까지 잠급니다.

## 조회 상태와 로그

4. **should** — `pages/admin/announcements.vue:101,112`, `components/admin/ToolFilesGrants.vue:34,37`, `pages/admin/access.vue:80,125`. 첫 응답이 늦으면 실제 공지와 대기 신청이 있어도 0건과 ‘없습니다’가 먼저 나타납니다. 접근 예외와 차단 시도도 응답 전이나 실패 시 0으로 표시됩니다. 각 목록의 응답이 있을 때만 건수와 빈 상태를 표시하고 최초 대기 중에는 카드 안에 `AppLoadingState`를 표시합니다. 접근 화면의 건수 조건은 미커밋 변경에서 이미 보완됐습니다.
5. **should** — `pages/admin/logs.vue:548-551`. 종료를 비우고 50행씩 2페이지까지 본 뒤 새 로그 1건이 들어와 새로고침하면 종료만 갱신됩니다. 최신 건은 1페이지에 남고 기존 1페이지 마지막 행이 2페이지에 다시 나옵니다. 종료를 앞으로 옮길 때 페이지를 1로 돌리고 펼친 행도 닫습니다. 일반 페이지 이동에는 기존 종료를 유지합니다.
6. **should** — `pages/admin/logs.vue:496-504,614-619`. 호출 로그 보기로 들어와 인증을 ‘모든 인증’으로 바꾸고 조회하면 결과는 전체인데 주소에는 `?identity_source=token`이 남습니다. 링크를 복사하거나 브라우저를 새로고침하면 다시 Token만 조회됩니다. 조회 시 적용한 인증값으로 해당 쿼리만 교체하고 전체면 키를 제거합니다. 다른 쿼리는 보존합니다.
7. **nit** — `pages/admin/logs.vue:346,565-571`. 2페이지 요청이 실패하면 본문은 오류를 표시하지만 하단은 응답이 없어 ‘0건’, ‘페이지 2/1’을 표시합니다. 응답이 없거나 요청 중일 때는 범위와 전체 페이지 수를 숨기고 성공한 응답의 page와 page_size로 범위를 계산합니다.

## 디자인과 문구

8. **should** — `pages/admin/announcements.vue:153`, `pages/admin/access.vue:113`, `components/admin/ToolFilesGrants.vue:140`. 공지 삭제, 예외 제거, 파일 권한 회수가 한 번의 클릭으로 실행됩니다. 기존 동작이지만 `DESIGN.md:499`의 명시적 확인 규칙에 어긋납니다. 공지 제목이나 대상 사번을 보여 주고 확인 후에만 변경 요청을 보냅니다.
9. **nit** — `components/activity/ExportButtons.vue:8`. 화면에는 ‘Excel’만 보여 동작을 명시한 접근성 이름과 다릅니다. `DESIGN.md:580`에 맞춰 보이는 문구도 ‘Excel 다운로드’로 바꿉니다.

## 나머지 확인 결과

- 관리자 판정과 하위 경로 — no findings. `/api/me`와 서버 권한 검사가 같은 판정을 사용합니다. 신원 조회 실패 시 자식 화면이 열려도 관리자 API의 권한 검사가 유지됩니다.
- 분석·로그 분리, 중복 제거, 명시적 종료 시각과 일반 페이지 이동 — no findings.
- 시트 계산 — no findings. 기능별 나머지와 진입 건수, 미식별 호출, 동명이인 사번, 기간 내 0건 날짜를 확인했습니다. 위 2번은 버튼 조건 문제입니다.
- `useEchart` 기존 호출부 — no findings. 기존 호출부는 반환값을 사용하지 않습니다.

활동 관련 세 모듈과 chartExport의 Node 테스트 35건이 통과했습니다. 서버를 시작하지 않았으며 브라우저 전환, 실제 Excel·PNG 저장과 사내 데이터는 검증하지 않았습니다.

## Author 응답 (1차)

1–9 모두 반영했습니다 (`git show HEAD`).

- 1, 2: `imageDisabled` 를 분리했습니다. Excel 은 행 유무로만 막습니다.
- 3: `refreshing` 에 `callersLoading` 을 넣고 호출자 카드 버튼을 응답 전까지 잠급니다.
- 4: 응답이 있을 때만 건수와 빈 상태를 표시합니다.
- 5, 6, 7: `logs.vue` 의 `reload`, `syncIdentityQuery`, `answered` 입니다.
- 8: `components/admin/ConfirmButton.vue` 를 만들어 세 곳에 적용했습니다. FTP 신청 '거절' 은 다시 신청할 수 있어 그대로 두었습니다.
- 9: 보이는 문구를 'Excel 다운로드' 로 바꿨습니다.

2차 확인을 부탁합니다. 해결 여부와, 이 수정이 새로 만든 문제만 이 파일 끝에 적어 주세요.


## 2차 확인

`git show HEAD` 기준 `e12417c6`을 작성자 응답과 대조했습니다. 기존 9건은 모두 resolved이며 새로 확인한 문제는 1건입니다. 서버 실행과 브라우저 조작 없이 코드로 확인했습니다.

| 항목 | 판정 | 확인 근거 |
| --- | --- | --- |
| 1 | resolved | `pages/admin/visitors.vue:71`에서 차트와 같은 MAU 조건으로 그림 저장만 비활성화합니다. |
| 2 | resolved | `pages/admin/requests.vue:65`, `pages/admin/endpoints.vue:75,167-168`에서 0건인 날짜 행도 Excel로 저장할 수 있습니다. |
| 3 | resolved | `pages/admin/endpoints.vue:167,264`에서 호출자 응답을 기다리는 동안 새로고침 표시를 유지하고 두 저장 버튼을 잠급니다. |
| 4 | resolved | `pages/admin/announcements.vue:102-120`, `components/admin/ToolFilesGrants.vue:34-45,99-102`, `pages/admin/access.vue:76-80`에서 최초 로딩과 응답 후 빈 목록을 구분합니다. |
| 5 | resolved | `pages/admin/logs.vue:552-558`에서 종료가 비어 있으면 새로고침 시 기준 시각을 갱신하고 1페이지로 이동해 펼친 행을 닫습니다. 명시한 종료는 유지합니다. |
| 6 | resolved | `pages/admin/logs.vue:502-503,625-645`에서 조회·초기화 시 다른 쿼리를 보존하고 전체 인증이면 identity_source를 제거합니다. |
| 7 | resolved | `pages/admin/logs.vue:348,369,572`에서 대기·오류 시 범위와 총 페이지 수를 숨깁니다. 성공 시 사용하는 currentPage는 서버가 그대로 반환하는 요청 페이지와 같습니다(`backend/admin_logs/query.py:179-189,253`). |
| 8 | resolved | `components/admin/ConfirmButton.vue:20-30,49-52`에서 확인할 때만 confirm을 보냅니다. 예외 제거·FTP 승인 회수·공지 삭제 모두 대상이 표시되며 취소하면 변경 요청이 없습니다. |
| 9 | resolved | `components/activity/ExportButtons.vue:8`의 표시 문구가 ‘Excel 다운로드’로 바뀌었습니다. |

### 수정으로 생긴 문제

- **should · open** — `frontend/app/pages/admin/access.vue:116`. X로 시작하는 관리자 사번의 예외를 제거할 때 확인창은 “바로 모든 데이터 접근이 차단됩니다”라고 안내합니다. 해당 관리자가 쿠키로 인증한 요청은 예외를 제거해도 관리자 자격으로 통과합니다(`backend/_auth/middleware.py:70-71`, `backend/_auth/admin.py:68-78`). 관리자가 접근을 차단했다고 오인할 수 있습니다. “이 사번의 차단 예외를 제거합니다. 관리자로 인증된 요청은 계속 허용됩니다.”로 바꿉니다.

## Author 응답 (2차)

확인창 문구를 "관리자가 아니면 이 사번의 모든 데이터 접근이 바로 차단됩니다."로 고쳤습니다.
