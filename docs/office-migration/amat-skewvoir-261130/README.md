# VeritySEM · Provision 스큐보아 데이터 준비 — Home → Office (2026-11-30)

- 작성일: 2026-11-30입니다.
- 수신자: 사무실에서 원시 데이터를 조사하고 적재기(loader)를 만드는 Office agent입니다.
- 목적: 스큐보아(`/skewvoir`)가 CD-SEM · HV-SEM 에서 하는 분석을 VeritySEM · Provision 에서도
  하도록, 원시 데이터에서 **무엇을 뽑아 어떤 모양으로 적재할지** 정합니다.
- 원칙: 새 형식을 만들지 않습니다. CD-SEM · HV-SEM 이 이미 쓰는 **필드 이름 · 단위 · 저장 위치
  규칙을 그대로 따르고**, AMAT 원시 데이터의 값을 그 칸에 끼워 넣습니다. 그러면 SKEWNONO 쪽은
  index 이름과 몇 가지 분기만 더하면 됩니다.

## 읽는 순서

| 순서 | 파일 | 하는 일 |
| --- | --- | --- |
| 1 | [01-skewvoir-fields.md](01-skewvoir-fields.md) | 스큐보아가 읽는 필드 전체 목록, 우선순위, AMAT 에서 채울 후보 |
| 2 | [02-raw-data-search.md](02-raw-data-search.md) | FTP 원시 파일을 찾아 형식을 확인하는 작업 + 답안지 |
| 3 | [03-loader-spec.md](03-loader-spec.md) | 확인이 끝난 뒤 만들 적재기의 출력 규격 |
| 4 | [04-loader-checklist.md](04-loader-checklist.md) | 적재기를 만들면서 · 만든 뒤 확인할 항목과 회신 답안지 |
| 5 | [05-home-connection-check.md](05-home-connection-check.md) | Home 연결(측정 이력 · 스큐보아) 뒤 Office 에서 확인할 항목과 회신 답안지 |
| - | [reply-log.md](reply-log.md) | 받은 회신 원문과 home 이 반영한 내용 |

02 의 답이 오기 전에는 03 을 구현하지 않습니다. 03 의 이름 · 경로는 **제안**이며 02 의 답으로
확정합니다.

## 스큐보아가 읽는 세 층 (CD-SEM · HV-SEM 기준)

| 층 | 저장소 | 1건의 단위 | SKEWNONO 소비처 | 스키마 문서 |
| --- | --- | --- | --- | --- |
| A 측정 이력 | OpenSearch `meas_hist_cdsem` / `meas_hist_hvsem` | 측정 1회(MSR 1개) = 문서 1개 | `backend/meas_hist`, `ebeam/_office_meas_hist.py` | `docs/datatables/hitachi/meas_hist.txt` |
| B 측정 파일 | MinIO `hitachi_sem/{cdsem,hvsem}/dict_pkl/YYYY/MM/DD/` 의 pickle dict | 측정 1회 = pickle 1개 | `backend/msr_file` | `docs/datatables/hitachi/msr_file_pickle.txt` |
| C 측정 이미지 | 장비 FTP `/HITACHI/DEVICE/HD/{class_name}/images/{msr}/` | 측정 point 이미지 1장 | `backend/msr_image` | `docs/datatables/hitachi/msr_image_ftp.txt` |

A 가 목록과 검색, B 가 wafer map · 통계 · 교차 MSR 비교 · FDC, C 가 갤러리입니다. **A 와 B 가
있으면 스큐보아의 핵심 화면이 열립니다.** C 는 그 다음입니다.

## VeritySEM · Provision 에서 이미 확보한 것 (그대로 재사용)

| 확보한 것 | 출처 | 스큐보아에서의 쓰임 |
| --- | --- | --- |
| 장비 명부와 계열 판정 | `v3_df_sem_list` 의 `eqp_model_cd` 접두사 `VERITY*` / `PROVISION*` | `eqp_id` · `fab_name` · `fac_id` · `eqp_model_cd` 는 원시 파일에서 파싱하지 않고 명부에서 붙입니다 |
| VeritySEM host | `v3_df_verity_hosts` — tool IP = data IP, `output_path` = `/D_Drive/Output`, `veridity_path` = `/C_Drive/Veridity/Reports`(45대, 9대는 Veridity 없음 `""`) | 측정 결과 파일 위치 |
| Provision data host | `v3_df_provision_hosts` — `data_ip`, `spreadsheet_path`(wafer 단위 측정 CSV), `ip_note` | 측정 CSV 위치. `ip_note == "data-ip confirmed"` 인 행만 씁니다 |
| FTP 계정 | 계열별(VeritySEM `rtauser`, Provision tool IP `amat` · data IP `wf`), `SKEWNONO_TOOL_FTP_ACCOUNTS` | 적재기와 SKEWNONO 가 같은 계정 조회를 씁니다 |
| recipe 이름 형식 | `v3_df_verity_recipes` `<TYPE>/<DEVICE>/<LAYER>/<JOB>`, `v3_df_provision_recipes` `<ProductID>/<LayerID>/<RecipeName>` | 측정 이력의 `full_name` 을 이 `recipe_id` 와 **같은 문자열**로 적재하면 recipe 현황 화면과 바로 이어집니다 |
| lot 단위 작업 | `v3_df_verity_tool_meas` (`eqp_id`, `recipe_id`, `lot_id`, `start_tm`, `end_tm`, `dur_min`) | 적재한 측정이 lot 작업을 빠짐없이 덮는지(작업 단위 커버리지) 대조하는 기준. lot 작업 1건이 wafer 측정 여러 건을 만들 수 있으므로 행 수끼리 비교하지 않습니다. 이 key 의 시각 기준 · `lot_id` 형식도 아직 `OFFICE-VERIFY` 입니다. Provision 에는 없습니다 |
| 시각 규약 | `*_hw_monitor`, recipe key 모두 offset 없는 KST | 측정 이력의 시각도 offset 없는 KST 로 적재합니다 |
| H/W 로그 | OpenSearch `verity_hw_monitor` / `provision_hw_monitor` | 스큐보아 FDC 와는 별개입니다. 측정 파일에 FDC 가 없으면 FDC 칸은 비워 둡니다 |

## 아직 없는 것

- 측정 이력(A), 측정 파일(B), 측정 이미지 경로(C) 모두 **소스가 없습니다.** FTP 원시 파일에서
  만들어야 합니다 (`docs/datatables/veritysem/README.md`, `docs/datatables/provision/README.md`).
- 원시 파일의 하위 구조 · 형식은 `OFFICE-VERIFY` 입니다. 02 가 이것을 확인합니다.

## 회신 방법

02 의 답안지만 돌려주시면 됩니다. 답은 사용자가 옮겨 적으므로 짧은 줄과 글자로 답합니다.
원시 파일 내용(측정값, lot, 사내 경로 전체)은 회신에 넣지 않습니다. 열 이름과 형식만 적습니다.
