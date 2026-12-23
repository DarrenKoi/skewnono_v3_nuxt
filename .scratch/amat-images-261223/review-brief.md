# Review brief — AMAT measurement images (branch work/amat-images)

Review `git diff main...HEAD` in this worktree. READ-ONLY for source: write only
`.scratch/amat-images-261223/codex-review.md`. Do not start servers. Run focused tests with
`/Users/daeyoung/Codes/skewnono_v3_nuxt/.venv/bin/python -m pytest <paths> -q`.

## Requirements (from the user)
- VeritySEM: JPEG names are right. `/` in class_name made the API answer 400. Do NOT loosen the
  validation; the server resolves `<output_path>/<class_name>/Images/<run>/<file>`. `<run>` = the one
  directory under Images/ sharing the original KLA file name's `YYYYMMDD_HHMMSS_` prefix. KLA name is
  the last segment of `minio_msr`. Never build it from slot numbers or the document timestamp.
- Provision: `df_result_data.provision_image_refs` = `(("wafer.tif", 1), ("wafer.tif", 2))`, ID = 1-based
  TIFF page. TIFFs are several GB, 640-840 pages, on data_ip in Images next to the spreadsheet. Convert
  only that frame to WebP. Cache key separates MSR + TIFF + ID. Never download the TIFF whole per
  request or hold it in memory. A wrong/missing ID must never show another frame. Data with only an ID
  must not have its file name guessed.
- Previews WebP like CD-SEM (TIFF converts, JPEG passes). MinIO cache 72 h like CD-SEM, and really purged.
- `ftp_handler` is a shared module: additions only, existing behaviour must not change.
- Repo rules: CLAUDE.md (office_example templates, office facts in docs/datatables AND mock.py).

## Look hardest at
1. `backend/msr_image/tiff_frames.py`: wrong-frame risk, BigTIFF, truncated reads, concurrency, memory.
2. `ftp_handler/core/client.py` `read_range`: control channel state after hanging up mid-transfer;
   real server reply variants; can it ever return bytes from the wrong offset?
3. `backend/msr_image/amat.py` + `routes.py`: path traversal, SSRF, credentials to a wrong host, regressions
   for Hitachi (roster outage, IPs not in the roster, cached images).
4. `providers/office_example.py`: lru_cache staleness, job behaviour on a dead host, Windows proxy path.
5. `msr_file` office adapter: what a DataFrame column of tuples looks like in practice.
6. Frontend consumers of image names (`wafer.tif#12`): anything that parses, links or downloads them.

## Output
Per finding: severity (blocker / should / nit), file:line, concrete failing input, suggested fix. Verify by
running code where you can; say what you could not verify. Skip style. End with a one-line verdict.
