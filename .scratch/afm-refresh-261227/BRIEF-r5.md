# Codex 5차 — 측정 상세 A 를 이미지 중심으로 다시 그린 것 검토

추적 파일(`docs/design/**`, `frontend/**`, `backend/**`)은 **수정하지 마세요**. 쓰는 파일은 `.scratch/afm-refresh-261227/codex-r5.md` 하나입니다. 서버·브라우저를 띄우지 마세요.

사용자 답변(2026-12-27): "수치와 높이 맵도 중요하긴 하지만, 이미지를 주로 봐." 그래서 상세 A 를 바꿨습니다.

- 변경: `git diff` (특히 `s-detail.js` 의 detailA·bigIm·thumb·boardOf, `notes.js` 의 detail.a 와 AUDIT, `app.js` 의 1–4 키와 '측정 바꿔 보기').
- 화면: `.scratch/afm-refresh-261227/shots/` 의 detail-a(한 장), A-arr(Site 배열), A-tbl(포인트 표), A-np·A-nparr(프로파일 없는 측정), A-tip, A-al, A-miss(이미지 없는 포인트).
- 비교 대상은 지금 앱입니다: `frontend/app/components/afm/detail/{AnalysisImages,ProfileImage,HeatmapChart,SiteGrid,MeasurementPointsTable,PointSummary}.vue`, `frontend/app/pages/afm/[tool]/[filename].vue`, `backend/afm/providers/office_example.py`, `docs/datatables/afm/*.txt`.

## 답해 주세요 (50줄 이내, 막음 / 고침 / 사소)

1. 이미지를 주로 보는 사용자에게 이 배치가 맞는지. 더 나은 배치가 있으면 하나만, 이유와 함께.
2. 지금 이미지 기능 가운데 갈 곳이 없는 것.
3. 사실 오류: "프로파일 이미지 카드는 Result 와 같은 파일", "5EAP1501 은 모든 측정에 프로파일이 없다", 크기 숫자, 재사용한다는 코드. file:line 으로.
4. 화면이 데이터가 뒷받침하지 않는 말을 하는 곳, 겹침·잘림.
