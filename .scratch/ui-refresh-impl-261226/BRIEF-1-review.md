# 1단계(장비 리스트) 코드 리뷰

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-1-review.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.
대상: `git diff main...work/ui-refresh` (작업 트리 `/Users/daeyoung/Codes/skewnono-ui-refresh`) 와, 0단계 리뷰를 반영한 커밋 `365e0e6e`(이미 main).
스크린샷: `/private/tmp/claude-501/s/829404991989/scratchpad/a1/*.png` (`off.png` 는 Offline 이 있는 두 fab, `amat-light.png` 는 VeritySEM, `devtable.png` 는 디바이스 통계 표 보기).

## 계획 의견을 이렇게 반영했습니다

- AMAT 는 `data_available` / `tool_available` 원본을 읽습니다. 판정은 `utils/toolStatus.ts` 한 곳이고 테스트로 고정했습니다(PV001 형태 포함).
  칩 이름은 AMAT `점검 실패만`, Hitachi `Offline 만` 이고 API 와 엑셀의 Available 값은 그대로입니다.
- 기본 정렬은 `sorting = []` 일 때만 (실패 → 정상 → 미점검) → 장비 ID → fab. 열을 누르면 그 열만 봅니다. 초기화도 같은 상태로 돌아갑니다.
- 칩 건수는 서로의 조건만 반영합니다. 0건 칩도 누를 수 있습니다. fab 이 바뀌어 고른 모델이 사라지면 전체로 돌아갑니다.
- `toolTableUi` 는 td/th 만, tr 은 각 표의 meta 에 둡니다. 제목 줄 `flat`, interactiveStats 제거, 요청 실패 화면과 0대 문구 추가.

브라우저에서 확인한 것: 필터·초기화·정렬·검색, 0건 칩 해제, H/W 링크(여러 fab 유지)와 스큐보아 링크(그 행의 fab), 디바이스 통계의 행 클릭과 체크박스 각 1회.
확인하지 못한 것: 엑셀 파일 내용, 클립보드, 요청 실패 화면, FTP 에서 장비를 고른 뒤의 제목 줄.

## 볼 것

1. `ToolInventoryView.vue` 의 로직 오류와 옛 동작 중 뜻하지 않게 사라진 것.
2. `MetaBar.vue` 의 기본 모양이 다른 24개 호출부에서 그대로인지. `flat` 이 긴 eyebrow, actions, 좁은 폭에서 어떻게 되는지.
3. `toolStatus.ts` 판정과 문서의 뜻. 4. `:ui` 로 옮긴 네 표의 클래스 병합 결과. 5. DESIGN.md 문장.

blocker / should / nit, file:line, 실패하는 입력을 적어 주세요. 문제가 없으면 없다고 적어 주세요.
