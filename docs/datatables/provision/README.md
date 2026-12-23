# Provision 데이터 테이블

이 폴더는 Provision (Applied Materials) CD-SEM 의 office 데이터 스키마
문서를 담는 폴더입니다. 측정 데이터 소스는 아직 없으며, 장비 명부(`provision_hosts.txt`)와
recipe 목록 · 사용량(`../veritysem/recipe_usage.txt`), H/W 모니터(`provision_hw_monitor.txt`)만 연결되어 있습니다.

## 추가 절차

`.claude/skills/add-vendor/SKILL.md` 의 절차를 따릅니다. 그 스킬은
`backend/<feature>/providers/<family>/` 골격을 만들고 mock/office
adapter 를 도입하며, 이 폴더에 스키마 문서를 추가하는 작업까지 한 흐름으로
처리합니다.

## 현재까지 확인된 사실 (user-confirmed 2026-10-13)

| 항목 | 상태 |
| --- | --- |
| 장비 명부 | 있습니다. `sem_list` 소스에 포함되며 `eqp_model_cd` 접두사 `PROVISION*` 로 구분합니다 (`../hitachi/sem_list.txt`) |
| FTP | 사내에서 접속할 수 있습니다. 계정은 Hitachi 와 다른 이 계열 전용이며 호스트마다 다릅니다. 장비(tool IP)는 `amat`, result data(data IP)는 `wf` 입니다(비밀번호는 사무실 `.env` 에만 둡니다, user-confirmed 2026-12-23). 측정 결과는 FTP 의 `/I_Drive` 와 `/D_drive/` 두 곳에 쌓입니다(같은 날 확인). 두 곳의 역할 차이와 하위 구조·파일 형식은 `OFFICE-VERIFY` 입니다 |
| 측정 단위 | 측정 1회가 파일 또는 폴더 1개입니다 (user-confirmed 2026-10-14) |
| Redis · OpenSearch 소스 | 측정 데이터 소스는 **없습니다.** 읽을 대상이 아니라 적재(loader)부터 만들어 나가야 합니다. 단, 장비별 data host 명부 Redis `v3_df_provision_hosts` 와 tool version `v3_df_provision_version` 이 있으며, `sem_list` 가 이 둘로 Provision 의 장비 리스트·미연결을 판정합니다 (`provision_hosts.txt`, user-confirmed 2026-10-23) |
| data host | 이 계열은 데이터를 장비 IP 가 아닌 **별도 data host IP** 에서 꺼냅니다. `sem_list` 의 `eqp_ip` 는 장비 IP 이므로 데이터 추출에 쓰지 않습니다. 측정 CSV export 는 data host FTP 의 P-drive(`spreadsheet_path`)에 있습니다 (user-confirmed 2026-10-23) |
| recipe 목록 · 사용량 | 있습니다. Redis `v3_df_provision_recipes`(장비별 recipe 목록), `v3_df_provision_recipe_usage`(일별 사용량), `v3_provision_unique_rcp_list`(장비 상주 recipe, 이름 user-confirmed 2026-11-30)이며 `ebeam/recipe_usage` 가 읽습니다. VeritySEM 과 달리 목록 key 에 `in_mes` · `in_snapshot` 이 없고, lot 단위 측정 key 도 없습니다 (user-confirmed 2026-11-30). MES 작업 이력의 집계이고 측정값은 아닙니다. 스키마는 VeritySEM 과 한 문서에 있습니다 (`../veritysem/recipe_usage.txt`, user-confirmed 2026-11-12) |
| H/W 모니터 | 있습니다. OpenSearch `provision_hw_monitor` 이며 장비 하드웨어 로그를 10분 단위로 집계한 index 입니다. `ebeam/hardware` 의 hw-monitor 가 읽습니다 (`provision_hw_monitor.txt`, user-confirmed 2026-11-30). 측정값은 아닙니다 |
| 측정 이력 | **없습니다.** `meas_hist` 에 이 계열 문서가 없으며 적재부터 만들어야 합니다. 위 recipe 사용량 key 는 작업 횟수 · wafer 수 · 소요 시간만 담습니다 |
| 알람 ALID | Hitachi(9006 / 9007 / 9035)와 다릅니다. 실제 코드는 `OFFICE-VERIFY` (추후 확인 예정) |

따라서 이 계열의 **측정 데이터** feature 는 "기존 소스에 어댑터를 붙이는" 작업이
아니라 "FTP 에서 소스를 만드는" 작업이 먼저입니다. recipe 목록 · 사용량과 H/W 모니터는
예외이며 이미 Redis · OpenSearch 에 적재되어 있습니다.
