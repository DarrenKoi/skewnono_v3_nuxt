# Review brief: 라이브 알람 column widths, and the off state of switches

Read-only review of the uncommitted diff in this worktree (`git diff`). Do not edit any tracked file.
Write the findings to `.scratch/alarm-width-261228/codex-review.md` (blocker / should / nit, file:line, failing case).

## What the user said

1. "live-alarm 페이지에서 알람 컬럼이.. 알람 내용이 사실 매우 김. 30~40글자 되는데, 현재 매우 좁은 width로 설정되어 있어서 여러번의 줄바꿈으로 행마다 높이가 매우 김."
2. "Recipe 현황에서 오늘 데이터의 토글 버튼. 눈으로 식별하기 어려움."
3. "토글 관련해서 DESIGN.md에도 업데이트 필요하면 진행."

## Cause and change

- `LiveAlarmView.vue`: every column but 알람 was a fixed width (928px in all), so 알람 got the rest: 410px at a
  1920px window, 235 at 1745, 90 at 1600, 26 at 1536 (Windows scaling or browser zoom). Now the others are as tight as
  their content, Recipe is 15%, the 사건 범위 panel narrows to 300px, and the table has a 1010px floor.
- The 정렬 이미지 button is an icon under a visible 정렬 이미지 header.
- `app.config.ts`: a switch that is off had the `--sk-border-soft` track, which is invisible on the canvas. It is now
  `--sk-ink-subtle` for all six switches. 오늘 데이터 also goes from `sm` to the default `md`.
- `DESIGN.md`: a `switch` entry. `live_alarm_board.txt` and the mock comment: the text length the user gave.

Measured in the browser with a 40-character alarm text and a 28-character recipe: every row is 44px and the alarm is on
one line from 1920 down to 1536, sidebar closed or open. With the sidebar open the card scrolls sideways below about 1690px.

## Please check

- Anything in the row, the 측정 실패 group row or the empty state that the widths or `overflow-auto` break.
- Accessibility of the icon button, contrast of the switch in both themes.
- Whether the DESIGN.md entry is right against how the six switches are used, and not longer than it has to be.
