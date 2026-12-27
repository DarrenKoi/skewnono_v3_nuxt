# Codex 검토 — AFM 측정 검색 개편 (시안 A 구현)

추적 파일은 **수정하지 마세요**. 결과는 `.scratch/afm-refresh-261227/search-review.md` 에만 씁니다. 서버·브라우저를 띄우지 마세요. 테스트와 타입 검사는 제가 돌립니다(통과).

- 요구: `docs/design/afm-refresh-261227` 의 측정 검색 시안 A(상태가 보이는 표). 설명은 `notes.js` 의 `search.a`, 화면은 `s-search.js` 의 `searchA`·`dock`.
- 변경: `git diff HEAD`. 진입점 `frontend/app/pages/afm/[tool]/index.vue`, 표 `components/afm/SearchTable.vue`(옛 SearchBar), 하단 줄 `GroupDock.vue`(옛 DataGroupingCard), `HistoryMenu.vue`(옛 ViewHistoryCard), 순수 함수 `utils/afmSearch.ts`, 팁 이름 `utils/afmInfo.ts` 의 `tipLabel`.
- 목록은 사무실에서 최대 3개월치, 한 장비에 수천 건일 수 있습니다. 홈 mock 은 36건입니다.
- 규칙: `DESIGN.md`, `CLAUDE.md`. 백엔드 변경 없음.

## 봐 주세요 (막음 / 고침 / 사소, file:line 과 실패하는 입력을 함께)

1. **정확성**: 건수·정렬·페이지·담기 후보·상태 칩이 실제 목록과 다른 경우. null 값, 날짜 없는 행, 빈 slot, 같은 파일명, 그룹이 가득 찬 때.
2. **빠진 기능**: `git show HEAD:frontend/app/components/afm/{SearchBar,DataGroupingCard,ViewHistoryCard}.vue` 의 기능 가운데 갈 곳이 없는 것.
3. **상태**: 다른 장비로 새는 상태, 목록이 다시 조회됐을 때, 브라우저에 예전 형식으로 저장된 그룹·기록.
4. 수천 건일 때의 속도, 키보드·접근성, 필요 이상으로 복잡한 코드.
5. 문서(`docs/afm/feature-summary.md` 3.1)가 코드와 다른 곳.

취향 의견은 빼고 60줄 이내로 써 주세요.
