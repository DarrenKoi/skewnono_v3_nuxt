# Codex 4차 — 3차 지적을 반영한 시안 재검토

추적 파일은 수정하지 마세요. 쓰는 파일은
`/Users/daeyoung/Codes/skewnono_v3_nuxt/.scratch/design-refresh-261224/codex-r4.md` 하나입니다.
작업 트리: `/Users/daeyoung/Codes/skewnono_v3_nuxt` (main, `fa3a3694`에 최종본이 들어 있습니다).
브라우저와 서버는 띄우지 마세요. 렌더 결과는 아래 스크린샷으로 확인합니다.

- 시안: `docs/design/ui-refresh-261224/` (index.html, app.css, app.js, data.js)
- 이번에 새로 찍은 스크린샷: `/private/tmp/claude-501/s/829404991989/scratchpad/r4/*.png`
- 3차 의견: `.scratch/design-refresh-261224/codex-r3.md` 의 B 절

## A. 3차 B 절 항목별 재확인

blocker 4건, should 8건, nit 3건을 표 하나로 정리해 주세요. 열은 항목 / resolved·partial·open / 근거(app.js 줄 번호)입니다.
"고쳤다"는 제 설명을 믿지 말고 최종 코드에서 직접 확인해 주세요. 제가 의도한 처리는 다음과 같습니다.

- 알람: 유형과 범위는 한 번에 하나만 걸립니다. 원본 0건과 필터 0건의 문구를 나눴습니다. 수신 중단은 16:08:30 까지의 기록만 보여 줍니다.
- 스큐: 2대 미만은 추천 없음. "앱의 계산 함수" 문구를 뺐습니다. 좌표, 행렬, 2주치 추세가 고정 예시라는 점과 1440px 폭 문제는 시안 하단 설명에 적었습니다.
- H/W: 자료가 있는 조합(ECDX172, 2주, FDC ContactpinConductionInfo, 장비 범위)만 표를 보이고 나머지는 미제공 안내를 냅니다. 장비 칩은 ID별 하나입니다.
- Recipe: 실행 0건이면 KPI와 일별 추이도 비웁니다. 채우지 않은 탭은 미제공 안내, 막대 차트에는 정렬 지표를 적습니다.
- 장비 리스트: 칩 숫자는 다른 조건을 적용한 뒤의 건수입니다. 초기화가 점검 상태를 바꾸지 않습니다. "19대"는 "19행"으로 고쳤습니다.
- 뷰어: 상단 수치는 항상 기본 상태에서 잽니다. 전체 화면에서는 stage 를 유지하고, 입력 중에는 `data-part` 만 바꿉니다.

## B. 수정하면서 새로 생긴 문제

1. 새 로직(`patch`, `measureAll`, `scopesOf`, `S0`, `keepStage`, `rc.home`)의 오류. 클릭 순서와 잘못된 결과로 적어 주세요.
   특히 `patch` 로 갱신되지 않고 옛 값이 남는 곳, `measureAll` 뒤 상태가 복원되지 않는 경우를 봐 주세요.
2. 화면 문구가 데이터나 코드와 어긋나는 곳. `:meta` 가 `td`/`th` 를 읽지 않는다는 설명도 `ToolInventoryView.vue`,
   `StorageView.vue` 와 NuxtUI `Table.vue` 로 확인해 주세요.
3. 스크린샷에서 보이는 배치 문제(겹침, 잘림, 읽기 어려운 대비).

## C. 디자인 의견

사용자가 어느 화면부터 구현할지 고르려고 합니다. 화면마다 한 줄로 "이대로 구현 / 고쳐서 구현 / 보류"와 이유를 적고,
추천 순서(공통 기반 → 라이브 알람 → 장비간 스큐 → Recipe 현황 → H/W 관리 → 장비 리스트)에 동의하는지 적어 주세요.
동의하지 않으면 대안 순서를 주세요. 제 의견에 맞출 필요는 없습니다.

심각도는 blocker / should / nit. 확인하지 못한 것은 미검증이라고 적어 주세요.
