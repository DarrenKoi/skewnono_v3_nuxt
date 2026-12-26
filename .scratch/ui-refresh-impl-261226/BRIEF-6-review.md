# 장비 리스트 수정 코드 리뷰

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-6-review.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.
대상: `git show HEAD` 커밋 하나 (작업 트리 `/Users/daeyoung/Codes/skewnono-tool-order`).

사용자가 정한 것: 목록은 Available 부터 나옵니다. Offline 은 상태 칩으로 걸러 봅니다. 이 둘은 바꾸자고 하지 마세요.

구현: 기본 순서는 Available → 미확인 → Offline 입니다(`utils/toolStatus.ts`). 상태 칩은 전체 / Available / Offline 이고, 미확인은 Provision · VeritySEM 에서 점검하지 않은 항목이 있을 때만 나옵니다. 칩의 건수는 다른 필터(모델, 검색)를 적용한 값입니다.
브라우저에서 확인: CD-SEM(R3, M15A+M16B)과 Provision(미확인 한 대를 넣은 응답)에서 순서, 건수, 칩 전환, 다시 눌러 해제.

볼 것: 로직 오류, fab 이나 장비군을 바꿀 때 남는 필터, 빈 결과 문구, 엑셀·복사 순서, 접근성. blocker / should / nit, file:line, 실패하는 입력을 짧게 적어 주세요. 문제가 없으면 없다고 적어 주세요.
