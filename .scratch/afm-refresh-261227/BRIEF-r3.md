# Codex 3차 — 만든 시안 검토

추적 파일과 `docs/design/afm-refresh-261227/` 는 **수정하지 마세요**. 쓰는 파일은 `.scratch/afm-refresh-261227/codex-r3.md` 하나입니다. 서버·브라우저를 띄우지 마세요.

- 시안 코드: `docs/design/afm-refresh-261227/{lib,data,s-*,notes,app}.js`, `app.css`
- 화면: `.scratch/afm-refresh-261227/shots/<화면>-<안>.png` (1920×1080, 20장). 이미지를 직접 열어 보세요.
- 설명 문구와 점검표: `notes.js` 의 `V`, `AUDIT`, `COMMON`
- 비교 대상: 실제 AFM 페이지 코드(`frontend/app/pages/afm/**`, `components/afm/**`, `utils/afm*.ts`), `backend/afm/contracts.py`, `docs/datatables/afm*.txt`, `DESIGN.md`

## 볼 것
1. **사실 오류**: `notes.js` 가 지금 화면·코드·계약에 대해 하는 말 중 틀린 것. 특히 "목록 응답에 이미 있다", "계약 변경 없음", 재사용한다는 유틸 이름, 51항목, 133장 등. file:line 으로 반박.
2. **거짓을 말하는 화면**: 시안의 문구·수치·색이 데이터가 뒷받침하지 않는 결론을 말하는 곳. 추천 6개(검색 A, 상세 A, 시계열 D, 팁 A, 가동 A, Recipe A)를 가장 꼼꼼히.
3. **빠진 기능**: 지금 되는 일이 추천안에서 갈 곳이 없는 것 (2차에서 말한 것이 해결됐는지 포함).
4. **읽기 어려움**: 스크린샷에서 겹침·잘림·12px 미만·대비 부족·뜻이 불분명한 표시.
5. 추천을 바꿔야 할 화면이 있으면 이유와 함께.

등급은 막음 / 고침 / 사소 로 나누고 80줄 이내로 쓰세요. 잘한 점은 쓰지 마세요.
