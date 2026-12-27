# 게시판 코드 리뷰

`git show HEAD` 가 대상입니다. 추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/board-261227/codex-2-review.md` 하나입니다. 서버(3001, 5055)는 제가 띄워 두었으니 끄거나 새로 띄우지 마세요. 필요하면 읽기와 pytest(`/Users/daeyoung/Codes/skewnono_v3_nuxt/.venv/bin/python -m pytest backend/board -q`)만 하세요.

## 계획 검토에서 달리 정한 것

- **Origin 검사 없음**: PUT·PATCH·DELETE 는 사전 요청이 필요하고 CORS 는 `localhost:3100` 만 허용합니다. POST 는 JSON 이 아니면 필드가 비어 400 입니다(테스트 있음). 기존 쓰기 경로와 같은 수준입니다. 실제로 뚫리는 요청이 있으면 그 요청을 적어 주세요.
- **이름이 없으면 사번을 보입니다**: 사용자가 익명 글을 금지했습니다. "이름 미등록" 은 사실상 익명입니다.
- **신원 쿠키 자체의 신뢰**: 앱 전체가 `LASTUSER` 를 믿습니다. 이번 범위가 아닙니다.
- **탭 숨김 때 화면 가리기 없음**: 응답은 `no-store` 이고, 페이지를 떠나면 Nuxt 가 데이터를 비웁니다. 직접 입력한 신원에는 비공개 글이 애초에 가지 않습니다.

## 봐 주실 것

1. 비공개 글이나 사번(`author_id`)이 새는 경로. `_select`, `_find`, `delete_comment` 를 특히 봐 주세요.
2. 트랜잭션: `isolation_level=None` + `executescript` + `BEGIN IMMEDIATE`, 예외 때 롤백, 잠금 만료 503.
3. 화면: 저장 실패 때 입력이 사라지는지, 두 번 누를 때, 404 로 바뀔 때, 다른 글로 이동할 때, 접근성.
4. `PostModal` 의 초안 유지와 수정 모드가 섞이는 경우.
5. 배포: 첫 기동 때 `/project/workSpace/board_data` 를 만들지 못하면 어떻게 보이는지.
6. 테스트가 구현을 따라 쓴 것처럼 통과하는 곳, 빠진 시나리오.
7. 지워도 되는 코드.

각 항목에 blocker / should / nit, file:line, 실제 실패 경로를 적어 주세요. 문제가 없으면 없다고 적으세요.
