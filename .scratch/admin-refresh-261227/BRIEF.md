# Review brief: admin pages in one shell, downloads on every trend

Review the last commit on `work/admin-refresh` (`git show HEAD`). Read-only: do
not edit source, do not start servers. Write findings to
`.scratch/admin-refresh-261227/codex-review.md` only.

## What was asked (user, Korean)

- Review the admin pages as a whole.
- Trends must be downloadable as Excel or as an image.
- Remove duplicated features.
- Logs and analysis must be either separated or merged.

## Decisions taken (challenge them only with a concrete problem)

- Separated: tabs grouped 분석 / 로그 / 관리 in `frontend/app/pages/admin.vue`.
  Child URLs are unchanged; `/admin` redirects to `/admin/visitors`.
- Removed as duplicates: Endpoint 로그 card, 자주 방문하는 사용자 Top 10, the 30D 요청
  KPI on 방문자, the never-rendered admin guides in `/intro`.
- No backend change.

## Look hardest at

1. The admin gate moved to the shell. Any path where a non-admin sees data, or
   an admin is locked out? (The backend still answers 403.)
2. `useAsyncData` no longer awaited in the child pages: loading, error, refresh
   and stale-data states.
3. `logs.vue`: `asOf` / 종료 left empty, paging, 새로고침, `?identity_source=token`.
4. Sheets: do rows add up to what the card shows; names, 사번, zero days.
5. `useEchart` now returns `downloadImage`; other callers unaffected?
6. `DESIGN.md` compliance and Korean copy.

Gates already green: npm test (2251), typecheck, eslint, lint:md.

## Output format

One finding per item: severity (blocker / should / nit), `file:line`, the
failing input or state, and the fix. Say "no findings" for an area that is clean.
