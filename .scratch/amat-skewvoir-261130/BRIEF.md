# Codex review brief — AMAT skewvoir office docs (commit 1992db75)

Review `git show 1992db75` in this worktree. Read-only except for writing
`.scratch/amat-skewvoir-261130/codex-review.md`. Do not ask questions.

## What it is

Office-agent instructions (Korean) for building VeritySEM/Provision data so
Skewvoir can work like it does for CD-SEM/HV-SEM, plus one read-only FTP probe.

- `docs/office-migration/amat-skewvoir-261130/{README,01,02,03}*.md`
- `scripts/probes/probe_amat_raw_layout.py`

## Check against the repo (the code is the source of truth)

1. Field lists in 01 vs `backend/meas_hist/contracts.py`, `backend/msr_file/contracts.py`,
   `backend/msr_image/contracts.py`, `docs/datatables/hitachi/{meas_hist,msr_file_pickle,msr_image_ftp}.txt`:
   wrong names, wrong units/formats, missing fields Skewvoir actually reads
   (frontend `app/utils/skewvoirAnalysis/`, `app/composables/useSkewvoir*.ts`).
2. Claims about existing AMAT facts vs `docs/datatables/{veritysem,provision}/*.txt`
   (`v3_df_verity_tool_meas` lives on branch `work/recipe-usage-v2`, file
   `docs/datatables/veritysem/recipe_usage.txt` there — `git show work/recipe-usage-v2:docs/datatables/veritysem/recipe_usage.txt`).
3. 03 proposals that would NOT work with the current office adapters
   (`backend/ebeam/_office_meas_hist.py`, `backend/meas_hist/providers/office_example.py`,
   `backend/msr_file/providers/office_example.py`, `backend/msr_image/`).
4. The probe: will it run at the office? `resolve_tool`, `open_client`, `list_details`,
   `download` signatures (`backend/ebeam/tool_files/`, `ftp_handler/core/client.py`),
   sem_list row keys (`data_available`, `spreadsheet_path`), anything that writes to FTP.

## Output

`codex-review.md`: findings as blocker / should / nit, each with file:line and the
concrete wrong statement or failing input. Skip style. Empty list is fine.
