# Review brief: 라이브 알람 without the 사건 범위 panel, on real text

Read-only review of the uncommitted diff (`git diff HEAD`). Do not edit any tracked file.
Write the findings to `.scratch/alarm-text-261228/codex-review.md` (blocker / should / nit, file:line, failing case).

## What the user said (2026-12-28)

1. The office screen reads `9006 FAILURE IN DETECTION OF WAFER ALIGNMENT`, then a STEP of 20 characters, 이벤트 `WaferLoad`,
   상태 `PROC`.
2. Long recipe names have 28 characters (`class/recipe`).
3. "사건 범위. 20분 안에서 이런 범위안에 드는 케이스가 얼마나 많을 지 의문. 이 COMPONENT는 의미가 없을 수 있음." Asked what
   to do with it, the user chose to remove it.

## Change

- `ScopePanel.vue`, `scopeGroups`, `inScope`, the picked-group filter and their tests are gone. The 측정 실패 grouping stays.
- The table takes the whole width. Every column is a percentage and 알람 has the rest, with a 1170px floor.
- 9006's text and the spelling of the event and state are corrected in the datatable doc, contracts, MIGRATION, mock, tests,
  fixture and API sample. The step and the long recipe name in the mock are invented on purpose (this repository is public):
  same form and length as the real ones. Do not ask for the real ones.

Measured in the browser on this mock: every row is 44px, the alarm line, its second line and a 28-character recipe are on
one line each, from 1920 down to 1536 with the sidebar open, two fabs selected.

## Please check

- Anything left over from the panel, or removed that something else still reads.
- The filter chips, the empty state and the scroll reset after the picked filter went away.
- Whether the docs and the mock say the same.
