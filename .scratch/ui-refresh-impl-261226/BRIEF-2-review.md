# 2단계(라이브 알람) 코드 리뷰

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-2-review.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.
대상: `git diff main...HEAD -- frontend/app/components/ebeam/LiveAlarmView.vue frontend/app/components/live-alarm frontend/app/utils/liveAlarm.ts frontend/app/utils/liveAlarm.test.ts DESIGN.md` (작업 트리 `/Users/daeyoung/Codes/skewnono-ui-refresh`).
작업 트리에는 3단계 초안이 섞여 있을 수 있으니 커밋된 내용만 봐 주세요. 스크린샷: `/private/tmp/claude-501/s/829404991989/scratchpad/a2/*.png` (`m2`, `mdark`, `stale2`, `never`, `nc`, `base2`).

## 의견을 이렇게 반영했습니다

- 범위가 켜져 있으면 저장된 유형은 목록·묶음·빈 문구에 쓰지 않습니다. 범위 칩을 끄면 저장된 유형으로 돌아가고, `전체 보기` 는 `all` 을 저장합니다. 칩에는 fab 을 붙입니다.
- stale 문구는 "일부 빠져 있을 수 있습니다" 로 했습니다. 연속 실패(`error`)면 배지는 `연결 불안정`, 시각은 절대 시각입니다. 첫 응답 전에는 통계와 시각을 숨깁니다.
- 필터를 바꾸면 표가 맨 위로 갑니다. 폴링으로는 움직이지 않습니다. `th` 에 `scope="col"`.

받아들이지 않은 것: 좁은 폭에서 레일을 아래로 내리는 것(사용자는 1920×1080 만 씁니다), 모달을 표 밖으로 옮기는 것(행이 빠지면 닫히는 것은 전부터의 동작입니다), 방향키 단축키 유지(칩은 버튼이라 Tab 으로 이동합니다).

브라우저에서 확인: 17행 노출(전에는 4행), 유형·범위 전환과 저장값, 0건·지연·이력 없음·미설정, 두 fab, 긴 recipe 이름, 폴링 3회 실패, 범위 해제 후 포커스, 정렬 이미지 창.

볼 것: 로직 오류, 뜻하지 않게 사라진 동작, `<table>` 구조와 접근성, 문구. blocker / should / nit, file:line, 실패하는 입력을 적어 주세요. 문제가 없으면 없다고 적어 주세요.
