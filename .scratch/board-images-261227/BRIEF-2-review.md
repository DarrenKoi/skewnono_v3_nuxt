# 게시판 이미지 코드 리뷰

`git show HEAD` 가 대상입니다. 추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/board-images-261227/codex-2-review.md` 하나입니다. 서버(3101, 5055)는 제가 띄웠으니 끄거나 새로 띄우지 마세요. pytest(`/Users/daeyoung/Codes/skewnono_v3_nuxt/.venv/bin/python -m pytest backend/board tests/test_rate_limit.py -q`)는 실행해도 됩니다.

계획에서 바꾼 것: 이미지를 글과 함께 보내지 않고 붙여 넣는 즉시 `POST /board/images` 로 한 장씩 보냅니다. 글과 댓글은 번호만 담습니다. 요청 하나를 1MB 밑으로 두려는 것입니다.

확인한 것: 실제 클립보드 붙여넣기(신뢰된 paste 이벤트), 드롭, Excel 셀(글자 유지), 41MB 사진, 읽을 수 없는 파일, 6장째 거부, 댓글, 수정.

봐 주실 것:

1. `store._place_images`: 남의 사진, 다른 글의 사진, 댓글 사진이 섞이는 경로. `comment_id IS ?` 와 빈 목록의 `NOT IN ()`.
2. `get_image`: 볼 수 없는 사진이 새는 경로. 신원이 없는 사용자의 임시 사진.
3. 하루 지난 임시 사진 지우기가 쓰던 초안을 깨는 경우와 그때 화면.
4. `Editor.vue`: 순서, 중복 업로드, 저장 중 붙여넣기, 닫힌 뒤 도착한 응답, 두 편집기가 동시에 떠 있을 때(수정 창 + 댓글).
5. `boardImage.ts`: 끝나지 않는 반복, 메모리, 투명 PNG, 회전된 사진.
6. 빠진 테스트와 지워도 되는 코드.

각 항목에 blocker / should / nit, file:line, 실제 실패 경로를 짧게 적어 주세요.
