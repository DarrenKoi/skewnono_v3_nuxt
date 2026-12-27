# Codex 검토 — AFM 시계열 비교 개편 (시안 D 구현)

추적 파일은 **수정하지 마세요**. 결과는 `.scratch/afm-refresh-261227/trend-review.md` 에만 씁니다. 서버·브라우저를 띄우지 마세요. 테스트와 타입 검사는 제가 돌립니다.

- 요구: `docs/design/afm-refresh-261227` 의 시계열 비교 시안 D(질문별 보기). 설명은 같은 폴더 `notes.js` 의 `trend.d`, 화면은 `s-trend.js` 의 `trendD`.
- 변경: `git diff --cached`(새 파일 포함). 진입점 `frontend/app/pages/afm/[tool]/see-together.vue`, 화면 `components/afm/trend/*`, 순수 함수 `utils/afmPair.ts`, `utils/afmTrend.ts`(tipRuns·pointIssues·trendAnswer), `utils/afmProfile.ts`(2D 단면), 조회 `composables/useAfmProfileLoads.ts`. `detail/SiteGrid.vue` 는 카드 껍데기를 페이지로 옮기고 `delta` 를 더했습니다.
- 화면 캡처: `.scratch/afm-refresh-261227/shots/`. 이미지가 도형인 것은 홈 mock 이 그렇게 만들기 때문입니다.
- 탭은 한 번에 하나만 마운트합니다. 탭 안의 선택은 `useState` 로 남깁니다.
- 규칙: `DESIGN.md`, `CLAUDE.md`. 백엔드 변경 없음.

## 봐 주세요 (막음 / 고침 / 사소, file:line 과 실패하는 입력을 함께)

1. **정확성**: 문장(Answer)이 계산과 다르거나 원인을 말하는 경우, 다른 측정·포인트·Recipe·블록의 값을 섞는 경우. 특히 Recipe 가 섞인 그룹, 반복 측정, 멈춘 블록, 포인트 행이 없는 측정, 값이 하나뿐인 그룹, 기준 1건 고정, 같은 시각의 측정, 시각을 못 읽은 측정.
2. **빠진 기능**: `git show HEAD:frontend/app/pages/afm/[tool]/see-together.vue` 와 지운 `trend/{KpiStrip,Section,PointsChart,StabilityChart,VarianceSplit,Repeatability}.vue`, 바뀐 `TrendChart`·`HealthStrip` 의 기능 가운데 갈 곳이 없는 것. (겹친 선 차트는 행렬로 대신하기로 했습니다)
3. **상태**: 탭·측정·블록·그룹을 바꿀 때 낡은 값이 남거나, `useState` 가 다른 장비·그룹으로 새는 경우. 늦게 온 응답.
4. 키보드·접근성, 불필요한 조회와 다시 그리기, 필요 이상으로 복잡한 코드.
5. 문서(`docs/afm/feature-summary.md` 3.3, `DESIGN.md`)가 코드와 다른 곳.

취향 의견은 빼고 70줄 이내로 써 주세요.
