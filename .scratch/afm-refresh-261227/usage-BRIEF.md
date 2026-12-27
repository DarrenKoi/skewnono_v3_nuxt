# Codex 검토 — AFM 팁 모니터링 재확인 + 가동 현황 개편 (시안 A 구현)

추적 파일은 **수정하지 마세요**. 서버·브라우저를 띄우지 마세요. 테스트와 타입 검사는 제가 돌립니다(통과). 취향 의견은 빼 주세요.

## 1. 팁 모니터링 재확인 → `.scratch/afm-refresh-261227/tips-review-2.md` (30줄 이내, 먼저)

`tips-review.md` 의 지적을 반영해 커밋했습니다(HEAD). 각 지적이 풀렸는지와 새로 생긴 오류만 쓰세요. 의도해서 남긴 것: 빈 Recipe 와 이름이 정말 '이름 없음' 인 Recipe 를 나누지 않음, 저장 파일명에 지표 없음, Approach 평균·미완료 합계 요약 없음(시안에 없음).

## 2. 가동 현황 검토 → `.scratch/afm-refresh-261227/usage-review.md` (45줄 이내)

- 요구: `docs/design/afm-refresh-261227` 의 가동 현황 시안 A(한 날짜 축). 설명은 `notes.js` 의 `usage.a`, 화면은 `s-usage.js` 의 `usageA`.
- 변경: `git diff HEAD` 와 새 파일 `components/afm/usage/{DayLanes,DayList,RecipeRank}.vue`. 진입점 `pages/afm/[tool]/usage.vue`, 순수 함수 `utils/afmUsage.ts`.
- 지운 것: `DayBars.vue`, `HourHeat.vue`, `dailyByRecipe`, `failureDaily`.
- 시안의 `3개월` 은 목록 전체를 보는 `전체` 로 두었습니다.

(막음 / 고침 / 사소, file:line 과 실패하는 입력을 함께)

1. 앞 기간 비교: 같은 시각까지 세기, 비교를 끄는 조건, 자정·월말, 시각 없는 측정.
2. 비율과 미기록, 시작 시각과 세션 시각, 날짜 없는 측정이 문구와 다른 경우.
3. 차트: 네 칸의 축과 고른 날 띠가 어긋나는 경우, 90일일 때, 툴팁, 클릭.
4. 상태: 기간을 바꿀 때 고른 날, 목록이 다시 조회됐을 때, 장비 사이.
5. 빠진 기능, 키보드·접근성, 필요 이상으로 복잡한 코드, 문서 5절과 다른 곳.
