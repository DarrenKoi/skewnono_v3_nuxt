# 게시판 계획 검토

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/board-261227/codex-1-plan.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.

## 사용자가 정한 것 (바꾸자고 하지 마세요)

- App 정보 메뉴에 게시판을 추가합니다. 사용자가 불편·불만이나 유용한 정보를 올립니다.
- 익명 작성은 안 됩니다. 회사 쿠키(`cookie`)로 확인된 사용자만 글·댓글·추천을 남깁니다. 사번을 직접 입력한 사용자(`declared`)는 공개 글을 읽기만 합니다.
- 기본은 전체 공개입니다. 작성자나 운영자가 비공개로 바꿀 수 있고, 비공개 글은 작성자와 운영자만 봅니다.
- 추천(👍)과 댓글을 넣습니다.
- 자동 테스트는 HTTP API 경계에서만 합니다(`tdd`).

## 계획

1. **저장** — `backend/board/{routes,store}.py`. `providers/` 없이 SQLite 한 벌입니다(`chat/store.py` 선례). 경로는 `SKEWNONO_BOARD_DB` → 클라우드 `/project/workSpace/board_data/board.db` → 집 `backend/board/board.db`(gitignore). 배포가 `backend/` 를 통째로 바꾸므로 그 바깥에 둡니다.
2. **표** — `posts(id, author_id, author_name, author_dept, category, title, body, private_by, created_at, updated_at)`, `likes(post_id, user_id)` 기본키 둘, `comments(id, post_id, author_id, author_name, author_dept, body, created_at)`. 외래키 `ON DELETE CASCADE`. 이름·부서는 작성 시점의 `lookup_member` 값을 저장하고, 이름을 모르면 사번을 씁니다. 사번 비교는 대문자로 맞춥니다.
3. **비공개** — `private_by` 는 NULL(공개) / `author` / `admin`. 비공개로 바꾼 쪽만 다시 공개할 수 있습니다. 운영자가 가린 글을 작성자가 되살리거나, 작성자가 운영자에게만 쓴 글을 운영자가 공개하는 일을 막습니다. 운영자는 남의 글을 고칠 수 없고 숨기거나 지울 수만 있습니다.
4. **권한 판정** — 신뢰하는 요청은 `_auth/admin.py` 의 `TRUSTED_SOURCES`(cookie, local)뿐입니다. API 토큰과 직접 입력한 신원은 자기 사번이라도 비공개 글을 못 보고 쓰지도 못합니다. 볼 수 없는 글은 모든 경로에서 404 입니다(403 이면 글이 있다는 사실이 샙니다). 공개 글에 대한 권한 없는 수정·삭제는 403 입니다.
5. **API**
   - `GET /api/board/posts` → `{posts, can_write}`. 볼 수 있는 글 전부(본문 포함), 최신순. 글마다 `like_count, comment_count, liked, mine, private_by, can_delete, can_toggle_private, by_admin`.
   - `GET /api/board/posts/<id>` → `{post, comments, can_write}`
   - `POST /api/board/posts` `{category, title, body, private}` · `PATCH /posts/<id>` `{category, title, body}`(작성자) · `DELETE /posts/<id>`
   - `PUT /posts/<id>/private` `{private}` · `PUT|DELETE /posts/<id>/like`(멱등) · `POST /posts/<id>/comments` `{body}` · `DELETE /comments/<id>`(댓글 작성자·운영자)
   - 응답에 사번은 넣지 않습니다. 길이 제한은 제목 100, 본문 5000, 댓글 1000자. 본문은 평문이고 화면에서 줄바꿈만 살립니다.
6. **화면** — `/board` 목록(1280px): 분류 칩(전체 / 불편·건의 / 정보 공유), 비공개 칩(볼 수 있는 비공개 글이 있을 때), 최신순·추천순, 제목·내용·작성자 검색, 글쓰기 버튼. `/board/[id]` 상세: 본문, 추천, 댓글, 수정·비공개·삭제. 글쓰기와 수정은 같은 모달입니다. 삭제는 확인을 한 번 받습니다. 쓸 수 없는 사용자에게는 이유를 적습니다.
   - 검색·정렬은 화면에서 합니다. 목록이 본문까지 다 싣습니다(글 수천 건이 되면 서버 페이지로 바꿉니다).
7. **메뉴·집계** — `HEADER_LINKS` 에 공지사항 다음으로 추가. `/board` 는 공지사항처럼 순위에서 빼는 ops 페이지로 두 곳(`pageIdentity.ts`, `feature_map.py`)과 계약 fixture 에 추가합니다. 앱 소개(`intro.vue`)와 공지사항(`data/notices.ts`)에 한 항목씩 넣습니다. `.env.example` 과 `docs/deployment.md` 에 DB 경로를 적습니다.
8. 하지 않는 것: 첨부 이미지, 마크다운, 알림 배지, 처리 상태, 대댓글, 페이지 나누기.

## 봐 주실 것

- 비공개 글이 새는 경로(목록, 상세, 추천, 댓글, 댓글 삭제, 건수, 로그, 활동 집계, 오류 문구, 브라우저 캐시, 공용 PC 에서 신원이 바뀔 때).
- 동시 요청: 운영자가 숨기는 순간 작성자가 수정, 삭제된 글에 댓글, uWSGI 네 프로세스의 첫 테이블 생성.
- CSRF: 이 앱은 쿠키 신원입니다. 다른 사이트가 사용자의 브라우저로 글을 쓰게 할 수 있는지, 기존 쓰기 경로와 비교해 주세요.
- `/project/workSpace/board_data` 가 배포·preflight·pack 규칙과 충돌하는지.
- API 테스트에서 꼭 있어야 할 시나리오와, 과한 것.

항목별로 그대로 / 고쳐서 / 반대와 이유, blocker / should / nit, file:line 을 적어 주세요. 동의만 하지 말고 실제로 깨질 경로를 찾아 주세요.
