# Codex 검토 — AFM 팁 모니터링 개편 (시안 A 구현)

추적 파일은 **수정하지 마세요**. 결과는 `.scratch/afm-refresh-261227/tips-review.md` 에만 씁니다. 서버·브라우저를 띄우지 마세요. 테스트와 타입 검사는 제가 돌립니다(통과).

- 요구: `docs/design/afm-refresh-261227` 의 팁 모니터링 시안 A(근거 먼저). 설명은 `notes.js` 의 `tips.a`, 화면은 `s-tips.js` 의 `tipsA`.
- 변경: `git diff HEAD` 와 새 파일 `components/afm/tips/{State,List,Evidence,ParamChart,RecipeSpread}.vue`. 진입점 `frontend/app/pages/afm/[tool]/tips.vue`, 순수 함수 `utils/afmTips.ts`.
- 지운 것: `tips/Spark.vue`, `trend/HealthStrip.vue`, `trend/HealthChart.vue`, `tipCategories`·`tipHealth`·`tipChanges`.
- 사무실에서는 한 장비 3개월에 측정 수천 건, 팁 하나에 수백 건일 수 있습니다.
- 규칙: `DESIGN.md`, `CLAUDE.md`. 백엔드 변경 없음. 기준 범위는 참고 범위이고 원인을 말하지 않습니다.

## 봐 주세요 (막음 / 고침 / 사소, file:line 과 실패하는 입력을 함께)

1. **판정이 예전과 달라지는 입력**: `git show HEAD:frontend/app/utils/afmTips.ts` 의 `tipCategories` 와 새 `tipUnits`. 의도한 차이는 시각을 읽지 못한 측정을 맨 앞(가장 오래된 쪽)에 두는 것 하나입니다.
2. **화면의 말과 숫자**: 최근 n건, 기준 범위 표기, 탭의 숫자, Recipe 별 건수, 선택이 풀릴 때의 이유가 실제와 다른 경우. null, 값 하나, 폭 0 인 범위, 이름 없는 Recipe.
3. **차트**: 축, 띠, 점선 상자, 확대, 팁이나 값을 바꿨을 때.
4. **상태**: 저장된 선택이 다른 팁·Recipe·장비로 새는 경우, 목록이 다시 조회됐을 때.
5. **빠진 기능**: 예전 `tips.vue` 의 기능 가운데 갈 곳이 없는 것.
6. 키보드·접근성, 필요 이상으로 복잡한 코드, 문서(`docs/afm/feature-summary.md` 4절)와 다른 곳.

취향 의견은 빼고 50줄 이내로 써 주세요.
