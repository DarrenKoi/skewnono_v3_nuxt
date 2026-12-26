# 4단계(H/W 관리) 코드 리뷰

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-4-review.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.
대상: 커밋 `feat(hardware): …` 하나 (`git log --oneline -5` 에서 확인, 작업 트리 `/Users/daeyoung/Codes/skewnono-ui-refresh`). 작업 트리에 5단계 초안이 섞일 수 있으니 커밋된 내용만 봐 주세요.
스크린샷: `/private/tmp/claude-501/s/829404991989/scratchpad/a4/*.png` (`hw-after`=FDC, `sheet`=나머지 패널과 AMAT, `dark-after`).

## 의견을 이렇게 반영했습니다

- 이전 결과를 남기는 전환은 `servicePayload` 하나로 그려지는 화면에만 적용합니다. MDC·SCE·Fab 전체는 기존 스피너입니다. 본문은 표시 중인 장비 ID 로 key 를 주어 새 장비가 오면 다시 마운트됩니다.
- BM/PM 마커는 두 응답의 `eqp_id` 가 같을 때만 그립니다. 로스터가 아니라 응답끼리 비교합니다.
- 분류 글자는 `aria-hidden` 이고 각 탭의 `aria-label` 에 분류를 넣었습니다. 방향키 순서는 7개 탭 그대로입니다.
- HV-SEM 에서는 Fab 전체 전환을 숨기고 보기를 장비로 고정합니다. 집계 실패와 빈 집계를 구분합니다.
- Contactpin 은 값 네 칸을 항상 그리고, 판정은 `row.state` 네 가지를 구분합니다. 조회에는 원래 `row.ts` 를 넘깁니다.

받아들이지 않은 것: ON/전체 건수의 중복 제거(ID 중복은 집의 mock 에만 있습니다), 종료일이 바뀌는 동안의 BM/PM 마커 숨김(전부터의 동작입니다).

브라우저에서 확인: 첫 데이터 704 → 496px, 지연된 응답에서 장비 연속 전환·기간 변경·MDC·Fab 전체·요청 실패, 7개 패널과 AMAT 화면.
HV-SEM 화면도 확인했습니다. 확인하지 못한 것: NotConduction 과 모르는 판정 행(mock 에 없음).

볼 것: 로직 오류, 사라진 동작, 접근성. blocker / should / nit, file:line, 실패하는 입력을 적어 주세요. 문제가 없으면 없다고 적어 주세요.
