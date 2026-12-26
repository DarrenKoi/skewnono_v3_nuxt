# 0단계(공통 기반) 코드 리뷰

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-0-review.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.
대상: `git diff main...work/ui-refresh` (작업 트리 `/Users/daeyoung/Codes/skewnono-ui-refresh`).
스크린샷(라이트·다크 17개 화면): `/private/tmp/claude-501/s/829404991989/scratchpad/a0/*.png`, 바꾸기 전은 `../before/*.png`.

## 계획 의견을 이렇게 반영했습니다

- 1: `-ink` 세 개, 점과 글자 분리(BackendHealthCard, AnomalyBadge, TrendChart, SpatialLayerMap, PointsChart), solid hover 불투명화, alert 설명 opacity-100.
  subtle 배지와 공지의 배경은 `-soft` 토큰으로 고정했습니다(글자색에서 섞으면 탁해집니다).
- 2: 채움 `--sk-brand`, 글자 `--sk-brand-ink`. 칩 숫자는 검정 16% 배경 + brand-fg(계산 6.28 / 6.25). 사용자가 색 분리를 확정했고,
  같은 이유로 `text-(--sk-accent)` 18개 파일과 채팅의 크림슨 글자도 brand-ink 로 옮겼습니다.
- 4: `.sk-tab`, NavPillGroup 은 일반 button. 5: 경로 판정으로 container 만. 6: MSR 이 있는 행에만 열기 버튼.
- 7: 제목 줄과 위 여백은 이 단계에서 뺐습니다. 장비 리스트 단계에서 카드 없는 형태를 추가합니다.
- 8: DESIGN.md 토큰 블록 = main.css = starter 확인.

검사: vitest 2256 통과, eslint 오류 0, typecheck 오류 0, lint:md 0. 브라우저에서 렌더된 글자의 대비를 재서 12개 화면을 확인했습니다.
남은 미달은 info 배지, 디바이스 통계의 `chipClass` 크림슨(기존 Known Gaps), Mag/Pixel 의 투명도 낮은 보조 글자, 랜딩 슬로건(CI 색)입니다.

## 볼 것

1. 바꾸면 안 되는데 바뀐 곳: 이미지 위 글자, 차트 색과 범례의 짝, 채움으로 쓰이던 `text-*` + `currentColor`.
2. 놓친 곳: 글자인데 아직 `--sk-ok/warn/bad/brand/accent` 를 쓰는 곳, 문서와 다른 곳.
3. `app.config.ts` 의 compoundVariants 가 다른 variant 나 기존 호출부의 `ui`/`class` 와 충돌하는지.
4. NavPillGroup 호출부 5곳에서 폭·정렬·키보드가 깨지는지. ResultTable 의 이벤트 전파.
5. DESIGN.md 의 새 문장이 코드와 맞는지.

blocker / should / nit, file:line, 실패하는 입력을 적어 주세요. 문제가 없으면 없다고 적어 주세요.
