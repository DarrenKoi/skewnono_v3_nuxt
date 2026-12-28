# Review brief — Provision site TIFFs, -999, Labels Legend (2026-12-29)

You are reviewing, READ-ONLY. Do not edit any source file, do not commit. Write your
findings to `.scratch/provision-site-261229/codex-review.md` and stop.

Range: `git diff main...work/provision-site` (this worktree). Python: `.venv/bin/python`.

## What the user asked for

1. A Provision pickle now has `exe_detail_info.provision_results_image_path` (UNC of the run) and
   `df_result_data.provision_image_site_path` (relative, per row). When `provision_image_refs` is
   empty and both paths are there, turn them into an FTP path and show the TIFF list of that
   site. The IMAGELIST number must never be used as a page number.
2. Mapping verified at the office: `\\server\data3\WaferResults\...\Images` ->
   `/R_Drive/WaferResults/.../Images`. Shares data1/2/3/4 -> P/Q/R/S_Drive, decided PER RUN from
   the UNC share, `Data2` and `data 2` equal `data2`. Connect to the confirmed `data_ip` of the
   tool roster, never to the UNC server. The FTP root uses the letter case the roster shows.
   One site held 271 TIFFs.
3. `-999` in existing Provision pickles is excluded from aggregation.
4. The office loader will put the CSV's Labels Legend into the pickle (measurement name, attribute
   name, measurement type per DM column). Read what DM000 means from that metadata; only
   `Dimension` counts as CD. Files without a legend: CD status unknown, values kept as before.

## Standing constraints

- Never show another image in place of the right one; never guess a TIFF name or page; never
  download a whole wafer TIFF.
- `providers/office_example.py` is the template the office copies; mock.py must stand in for the
  real data faithfully. Facts go in both `docs/datatables/` and `mock.py`.
- One Provision wafer can have more than 120,000 rows for one parameter.
- UI follows `DESIGN.md` (tokens only). Korean UI text and docs.

## Please look hardest at

1. `backend/msr_image/amat.py` (`unc_folder`, `_drive_root`, `provision_site_dir`, `_site_folders`
   cache): traversal, wrong folder, stale cache after a file is loaded again, memory.
2. `backend/msr_image/providers/office_example.py` (`list_site_images`, `_fetch_frame`) and
   `tiff_frames.py` (`only=`): wrong image, error mapping (404 vs 503), connection use.
3. `backend/msr_file/provision.py` and its use in `office_example.py` / `mock.py`: is anything
   that is not a CD still counted somewhere, or a CD silently dropped? Other readers of these rows
   (`backend/meas_hist/lot_parameter.py`, the frontend, `backend/ebeam/_office_msr_cd.py`)?
4. Frontend: `composables/useSiteTiffs.ts` (races, stale names on another point, retry), the three
   hosts (SemImage, ImageViewer, SiteEvidenceDrawer), 271 names, 120,000 rows.
5. Tests that would pass even if the behaviour were broken.

## Report format

For each finding: severity (blocker / should / nit), `file:line`, the concrete input that fails and
what happens, and a suggested fix. Run code to confirm where you can. Say explicitly which of the
four requests you checked and found correct. No praise, no summary of the diff.

# Second pass

The author answered under your findings in `codex-review.md`; the fixes are the last commit of
the branch (`git show HEAD`). Check each answer against the code, look for anything the fixes broke,
and append `# 2차 확인` to `codex-review.md`: resolved / open per finding, plus new findings in the
same format. Still READ-ONLY for every source file.

# Third pass

Only check the last commit (`git show HEAD`) against the author's "Author 응답 (2차)": 1, 5, 9, 10, and
whether the commit broke anything. Items marked 유지 are decided. Append `# 3차 확인` (short) to
`codex-review.md`. READ-ONLY for every source file.
