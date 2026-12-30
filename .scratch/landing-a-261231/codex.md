# 랜딩 시안 A와 시스템 상태 검토

`work/landing-a`의 미커밋 변경과 새 파일을 검토했습니다. 우선 수정할 문제는 **새로고침 실패 뒤 화면을 옮기면 이전 정상값이 다시 표시되는 경로**입니다.

## must

1. **실패한 새로고침이 이전 성공값으로 되돌아갑니다.** `frontend/app/utils/asyncDataCache.ts:19-32`, `frontend/app/composables/useBackendHealthApi.ts:35-37`, `useSemListApi.ts:66-69`, `usePendingToolsApi.ts:21-28`. 최초 조회 성공 → 상태 페이지에서 새로고침 실패 → 랜딩 복귀 순서에서 이전 저장소 정상 판정과 장비 수가 다시 나타날 수 있습니다. 준비 중 탭도 나갔다 돌아오면 이전 명부가 성공으로 표시될 수 있습니다. 설치된 Nuxt의 `dist/app/composables/asyncData.js:407-420`은 실패 시 현재 ref만 기본값으로 바꾸고 이전 payload를 남깁니다. 재진입 시 같은 파일 95-100, 353-359행에서 캐시를 채택하면서 오류를 지웁니다. SEM 요청 슬롯 초기화만으로는 이 경로를 막지 못합니다. 세 키 모두 직전 오류가 남아 있으면 초기 캐시를 건너뛰고 재조회하도록 하고, 실패 후 탭 재진입과 랜딩 복귀를 테스트하세요. 설치 소스 기준이며 브라우저 재현은 미확인입니다.

## should

1. **끝에 슬래시가 있는 주소에서 명부 조회가 누락됩니다.** `frontend/app/utils/pageIdentity.ts:168-169,221,302`, `backend/_logging/feature_map.py:230-232,272-275`. Vue Router로 `/status/?tab=pending`을 확인하면 페이지가 매칭되고 식별자는 `/tool-roster`입니다. 그러나 전송 경로는 정확히 `/status`일 때만 쿼리를 붙여 `/status/`가 됩니다. 실제 백엔드 함수도 이 값에 `None`을 반환합니다. 전송 전에도 끝 슬래시를 정리하고 이 입력의 전송 경로까지 테스트하세요.
2. **중복 쿼리에서 열지 않은 명부가 집계됩니다.** `frontend/app/pages/status.vue:25-27`, `frontend/app/utils/pageIdentity.ts:129-131,221,298-302`. `/status?tab=pending&tab=off`를 Vue Router로 파싱하면 배열입니다. 화면은 문자열 일치에 실패해 요약을 열고 기록은 첫 값으로 명부를 셉니다. 이어서 명부를 실제로 눌러도 같은 식별자라 기록이 생략됩니다. 화면과 기록에서 동일한 탭 해석 함수를 사용하세요.
3. **AFM 목록 키가 없어도 0/3으로 단정합니다.** `backend/afm/providers/office_example.py:136-141,309-321`, `frontend/app/composables/useSystemStatus.ts:27-30`, `frontend/app/pages/status.vue:215-216`. Office 예제에서 Redis의 `afm_d1_tools[all]`이 없으면 빈 배열로 성공 응답합니다. 화면은 AFM 0/3, 조회 불가 3대로 표시합니다. 도구 목록 키 누락을 조회 실패로 구분해 대시로 표시하세요. 다른 조회도 쓰는 공통 함수의 빈 결과 의미는 유지해야 합니다. 실제 사내 키 상태는 미확인입니다.
4. **SEM 빈 응답과 로딩 상태가 화면마다 다르게 보입니다.** `frontend/app/pages/index.vue:21-24,121`, `frontend/app/composables/useSystemStatus.ts:17-19`, `frontend/app/pages/status.vue:235-241`. HTTP 200으로 빈 배열을 받으면 랜딩 계열은 전부 0, 상태 요약은 대시, 조회 불가 탭은 실패로 나옵니다. 캐시 없이 조회 불가 탭에 직접 들어가면 응답 대기 중에도 실패 문구가 뜹니다. SEM 요청 상태를 전달해 대기·실패·빈 성공을 구분하고 빈 목록의 표시 기준을 통일하세요. 랜딩의 기존 최상위 `await`도 `DESIGN.md:582-584`의 로딩 경계가 없습니다. 기다리지 않고 카드 안에 로딩 상태를 표시하면 두 문제를 함께 해결할 수 있습니다.
5. **상태 버튼의 접근 가능한 이름에서 상태가 빠집니다.** `frontend/app/components/home/StatusCard.vue:4-29`. 고정된 `aria-label`이 저장소 점검 필요, 계열 0대, 장비 수를 포함한 버튼 본문을 대체합니다. 버튼 안에 `sr-only`로 ‘시스템 상태 자세히 보기’를 추가하고 고정 라벨을 제거하면 요약도 함께 읽힙니다.
6. **탭과 본문 사이에 접근성 연결이 없습니다.** `frontend/app/components/sk/NavPillGroup.vue:24-31`, `frontend/app/pages/status.vue:91-95,118,222,261`. 좌우 키 이동과 선택 표시는 있지만 각 탭이 어느 패널을 제어하는지 알 수 없습니다. 탭에 고유 ID와 `aria-controls`를 주고 대응하는 본문에 `role="tabpanel"`, ID, `aria-labelledby`를 연결하세요. 요약처럼 내부에 포커스 대상이 없는 패널에는 `tabindex="0"`도 필요합니다.
7. **소개가 운영 중인 두 계열을 준비 중으로 안내합니다.** `frontend/app/pages/intro.vue:519-525,770-780`. VeritySEM과 Provision은 모두 활성 링크입니다. `frontend/app/pages/ebeam/veritysem/index.vue:9-10`과 `provision/index.vue:9-10`은 FAB별 장비 목록으로 이동합니다. E-Beam 진입 안내에 두 계열을 넣고 ‘준비 중 페이지’ 항목과 기존 메모를 삭제하세요.

## nit

1. `DESIGN.md:526`, `frontend/app/pages/index.vue:17-18,82,109,125` — 계측에 Thickness만 추가하면 단일 링크 카드도 두 행을 차지합니다. 페이지는 내장 서비스 ID도 직접 구분합니다. 문서의 ‘단일 링크는 한 행’, ‘페이지는 서비스를 명시하지 않음’에 각각 배치 예외와 내장 카드 슬롯 예외를 적으세요.
2. `frontend/app/components/status/CountBar.vue:2-5` — 막대 안팎의 3px 모서리는 `DESIGN.md:473-482`의 허용 값에 없습니다. 두 곳에 같은 반경 토큰을 적용하세요.
3. `docs/contributing/template-structure.md:174-175` — 세 서비스 등록 검증을 ‘묶음에 카드가 하나씩’으로 쓰면 두 장만 추가된 것으로 읽힙니다. 문서 예시대로 구성한 합성 입력에서는 계측에 한 장, 운영 도구에 두 장이 추가됩니다. 추가 수를 구분해 적으세요.
4. `frontend/app/components/status/Dot.vue:6,16` — 현재 호출부는 정상·오류·미확인만 넘깁니다. 사용하지 않는 `warn` 타입과 색상 분기는 삭제할 수 있습니다.

## 문제를 찾지 못한 범위와 검증 한계

- 등록이 없을 때 기본 두 카드, 등록 시 묶음별 카드 추가, 로컬·외부 경로, 아이콘 기본값과 번들 목록 연결에서 추가 문제는 발견하지 못했습니다. 설치된 Lucide에서 내장·기본·예시 아이콘 5개를 확인했습니다. 등록 카드는 단일 링크이고 내장 카드의 FAB 선택과 장비 링크는 서로 중첩되지 않습니다. 상태 요약은 두 줄 구조입니다.
- 표준 `/tool-roster` 이동과 `/status?tab=pending`은 같은 식별자와 `sem_list`로 이어집니다. 정상 이동에서 중복 기록 근거는 없었습니다. 요약과 조회 불가 탭은 집계에서 제외됩니다. `frontend/app/data/notices.ts`의 이동 안내도 코드와 일치합니다.
- Node 관련 테스트 5개 파일 69건과 백엔드 feature_map 테스트 258건이 통과했습니다. 백엔드는 이 작업 폴더에 가상환경이 없어 원본 저장소의 Python 3.11 가상환경으로 현재 작업 폴더의 코드를 실행했습니다.
- 빌드와 브라우저·스크린리더·사내 환경 검증은 수행하지 않았습니다. 실제 배포 번들의 아이콘 표시, 슬로건과의 픽셀 높이, 실제 조회 로그 건수는 미확인입니다.
