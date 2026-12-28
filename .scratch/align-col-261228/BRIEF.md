# Review brief: 정렬 이미지 beside the recipe on 라이브 알람

Read-only review of the uncommitted diff (`git diff`). Do not edit any tracked file. Keep it short: this is a small change.
Write the findings to `.scratch/align-col-261228/codex-review.md` (blocker / should / nit, file:line, failing case).

The user (2026-12-28): people on the line often click the align images to check them and work from there, and the column is
at the far right; the mouse path must not be awkward, so move it to the right of Recipe or similar.

Change: the 정렬 이미지 column sits between Recipe and 알람, the button has its text again and is one size larger (100×28),
and the column shares are adjusted (floor 1175px). Measured: rows stay 44px and nothing wraps from 1920 down to 1536 with
the sidebar open and two fabs selected.

Please check: header and cells in the same order, the group row's colspan, and anything about opening, closing and going
to the next alarm that makes repeated checking awkward for a mouse user.
