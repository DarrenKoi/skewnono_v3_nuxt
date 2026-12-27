# Codex 검토 — AFM 측정 상세 개편 (시안 A 구현)

추적 파일은 **수정하지 마세요**. 결과는 `.scratch/afm-detail-261227/codex-review.md` 에만 씁니다. 서버·브라우저를 띄우지 마세요. `npm test`·`typecheck` 는 이미 통과했습니다(2,261개).

- 요구: `docs/design/afm-refresh-261227` 시안 A(이미지 중심). 사용자: "수치와 높이 맵도 중요하긴 하지만, 이미지를 주로 봐." 시안 설명은 같은 폴더 `notes.js` 의 `detail.a`.
- 변경: `git diff HEAD` 와 새 파일. 진입점 `frontend/app/pages/afm/[tool]/[filename].vue`, 상태 `composables/useAfmImages.ts`, 순수 함수 `utils/afmDetail.ts`, 화면 `components/afm/detail/*`.
- 화면 캡처: `.scratch/afm-detail-261227/shots/`. 이미지가 도형인 것은 홈 mock 이 원래 그렇게 만들기 때문입니다.
- 규칙: `DESIGN.md`, `CLAUDE.md`(프런트), 백엔드 변경 없음.

## 봐 주세요 (막음 / 고침 / 사소, file:line 과 실패하는 입력을 함께)

1. **정확성**: 다른 포인트·블록·회차·종류의 값이나 이미지를 섞어 보여 주는 경우. 특히 반복 측정(회차), 멈춘 블록(행 없음), 한 Site 여러 포인트, Align·Tip 공통 이미지, 포인트를 빨리 넘길 때.
2. **빠진 기능**: `git show HEAD:frontend/app/components/afm/detail/{PointRail,PointSummary,ProfileImage,AnalysisImages,HeatmapChart,SiteGrid}.vue` 에 있던 것 가운데 갈 곳이 없는 것.
3. **사무실 데이터**: `docs/datatables/afm/*.txt`, `backend/afm/providers/office_example.py` 와 어긋나는 가정.
4. 키보드·접근성, 이벤트 정리, 불필요한 다시 그리기, 필요 이상으로 복잡한 코드.
5. 문서(`docs/afm/feature-summary.md`, `DESIGN.md`)가 코드와 다른 곳.

취향 의견은 빼고 70줄 이내로 써 주세요.
