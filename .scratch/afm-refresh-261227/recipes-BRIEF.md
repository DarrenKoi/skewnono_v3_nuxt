# Codex 검토 — AFM 가동 현황 재확인 + Recipe 현황 개편 (시안 A 구현)

추적 파일은 **수정하지 마세요**. 서버·브라우저를 띄우지 마세요. 테스트와 타입 검사는 제가 돌립니다(통과). 취향 의견은 빼 주세요.

## 1. 가동 현황 재확인 → `.scratch/afm-refresh-261227/usage-review-2.md` (25줄 이내, 먼저)

`usage-review.md` 의 지적을 반영해 커밋했습니다(HEAD). 각 지적이 풀렸는지와 새로 생긴 오류만 쓰세요. 앞 기간 비교에서 시작 시각이 없는 측정은 비교를 끄는 대신 두 기간의 마지막 날에서 똑같이 뺐습니다(MAP608 은 늘 일부가 비어 있어 끄면 비교가 항상 꺼집니다).

## 2. Recipe 현황 검토 → `.scratch/afm-refresh-261227/recipes-review.md` (40줄 이내)

- 요구: `docs/design/afm-refresh-261227` 의 Recipe 현황 시안 A(지금 구조 다듬기). 설명은 `notes.js` 의 `recipes.a`, 화면은 `s-recipes.js` 의 `recipesA`·`rDetail`.
- 변경: `git diff HEAD` 와 새 파일 `components/afm/recipes/{Table,Detail,UseStrip}.vue`. 진입점 `pages/afm/[tool]/recipes.vue`, 순수 함수 `utils/afmRecipes.ts`.
- 사무실에서는 Recipe 가 수백 종, 한 Recipe 에 측정 수백 건일 수 있습니다.

(막음 / 고침 / 사소, file:line 과 실패하는 입력을 함께)

1. 표와 상세의 숫자가 문구와 다른 경우: 미완료 분모, 자료 건수, 90일 띠, 지난 날수, Point, null 값.
2. 정렬·검색·칩·선택이 어긋나는 경우, 상세에서 돌아왔을 때, 목록이 다시 조회됐을 때, 장비 사이.
3. 빠진 기능: `git show HEAD:frontend/app/pages/afm/[tool]/recipes.vue` 와 비교.
4. Recipe 수백 종일 때의 속도, 키보드·접근성, 필요 이상으로 복잡한 코드, 문서 6절과 다른 곳.
