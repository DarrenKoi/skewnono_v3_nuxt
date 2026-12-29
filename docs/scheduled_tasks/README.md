# 주기적으로 정리하는 데이터 목록

DB 와 저장소에 쌓이는 key 가운데 **무엇을, 누가, 언제, 며칠 기준으로 지우는지** 모아 둔
문서입니다. 정리 작업이 이 저장소, `flask_modules` 의 Airflow, OpenSearch ISM 세 곳에
나뉘어 있어 한곳에서 추적하려고 만들었습니다 (2026-12-30).

이 문서는 **코드에 적힌 설정**을 옮긴 것입니다. 사무실에서 실제로 켜져 있는지는 별개이며,
확인이 필요한 것은 [확인할 것](#확인할-것)에 있습니다.

## 갱신 규칙

- 새 key, index, 폴더를 적재하기 시작하면 이 문서에 한 줄을 더합니다. 지우지 않기로 한
  것도 "지우지 않는 것"에 이유와 함께 적습니다.
- 보존 기간이나 시각을 바꾸면 코드와 이 문서를 같은 커밋에서 고칩니다.
- `backend/_scheduler/registry.py` 의 작업 이름이 이 문서에 없으면 테스트가 실패합니다
  (`test_every_job_is_in_the_scheduled_tasks_doc`). 다른 저장소와 ISM 은 자동으로 검사하지 않습니다.

## 1. SKEWNONO backend 스케줄러

등록은 `backend/_scheduler/registry.py`, 실행 기록은 `GET /api/health/jobs`(관리자)입니다.
시각은 KST 입니다.

| 작업 | 시각 | 대상 | 보존 | 설정 |
| --- | --- | --- | --- | --- |
| `image_cache_purge` | 매일 03:10 | MinIO `2067928/image_cache/` (CD-SEM · HV-SEM · VeritySEM · Provision 공용) | 72시간 | `IMAGE_CACHE_TTL_HOURS`, `IMAGE_CACHE_PURGE_HOUR` |
| `amat_pickle_purge` | 매일 04:20 | MinIO `2067928/amat_sem/{veritysem,provision}/dict_pkl/YYYY/MM/DD/` | 61일 | `SKEWNONO_AMAT_PICKLE_RETENTION_DAYS` (0 이면 끔) |
| `weekly_snapshot_sweep` | 월요일 02:30 | MinIO `2067928/device_statistics/weekly_trend/*.json` (CD-SEM) | 최근 26주 | `SKEWNONO_WEEKLY_TREND_KEEP_WEEKS` |
| `log_retention` | 매일 00:20 | 서버의 `/project/workSpace/logs` 로그 파일 | 7일 | `SKEWNONO_LOG_RETENTION_DAYS` |

삭제하지 않는 작업도 둘 있습니다. `weekly_snapshot_write`(월요일 01:00)는 주간 스냅샷을 쓰고,
`uwsgi_touch_reload`(매일 00:05)는 서버를 다시 띄웁니다.

## 2. Airflow (`flask_modules` 저장소)

`airflow_mgmt/dags/` 에 있습니다. 세 DAG 모두 **기본값이 dry-run** 이라, Airflow Variable 을
`false` 로 바꾸기 전에는 성공으로 끝나도 아무것도 지우지 않습니다.

| DAG | 시각 | 대상 | 보존 | dry-run Variable |
| --- | --- | --- | --- | --- |
| `minio_purge_old_pickles` | 매일 04:05 | MinIO `2067928/hitachi_sem/{cdsem,hvsem}/dict_pkl/` | 61일 | `msr_pickle_purge_dry_run` |
| `minio_purge_image_cache` | 매일 03:35 | MinIO `2067928/image_cache/` (`image_cache_purge` 의 예비) | 3일 | `image_cache_purge_dry_run` |
| `minio_purge_old_logs` | 매일 (`@daily`) | MinIO bucket `eqp-logs` 의 날짜 폴더 | 90일 | `minio_purge_dry_run` |

- 이미지 캐시의 보존 기간은 두 저장소가 같아야 합니다. 한쪽을 바꾸면 다른 쪽도 바꿉니다.
- pickle 의 61일은 측정 이력의 60일 조회 창에서 나왔습니다. 60일 이하로 줄이면 검색되는 측정의
  상세 화면이 열리지 않습니다.

## 3. OpenSearch ISM

`ops_index_mgmt/` 의 스크립트가 정책을 만들고, 삭제는 OpenSearch 가 backing index 단위로 합니다.

| alias | 보존 | 스크립트 |
| --- | --- | --- |
| `meas_hist_cdsem`, `meas_hist_hvsem` | 365일 | `hitachi_sem_msr_info.py` |
| `ebeam_tas_lot_hist` | 365일 | `ebeam_tas_lot_hist.py` |
| `network_fdc_cdsem` | 365일 | `network_fdc_cdsem.py` |
| `sharpness_monitor_cdsem` | 365일 | `sharpness_monitor_cdsem.py` |
| `beam_shape_cdsem`, `reso_center_cdsem` | 1095일 | `beam_reso_cdsem.py` |
| `cdsem_idp_ver`, `hvsem_idp_ver` | 1095일 | `hitachi_idp_ver.py` |
| `fab_inform_notes` | 1095일 | `fab_inform_notes.py` |
| `tool_maintenance_plan` | 1095일 | `tool_maintenance_plan.py` |
| `skewnono_logging` / `skewnono_logging_local` | rollover 후 540일 / 30일 | `skewnono_logging.py` |
| `skewnono_chat_logging` / `skewnono_chat_logging_local` | rollover 후 365일 / 30일 | `skewnono_chat_logging.py` |

## 4. 별도 작업 없이 스스로 정리되는 것

| 대상 | 방식 | 코드 |
| --- | --- | --- |
| Redis 라이브 알람 이벤트 | 30분 지난 항목은 갱신 때 제거, key 는 하루 뒤 만료 | `backend/ebeam/live_alarm/contracts.py` |
| Redis 짧은 링크 | 365일 TTL | `backend/short_links/providers/office_example.py` |
| Redis 이미지 다운로드 작업 상태 | 1시간 TTL | `backend/msr_image/redis_jobs.py` |
| Redis `skewnono:scheduler:logs` | 최근 500건만 유지 | `backend/_scheduler/runlog.py` |
| SQLite 채팅 대화 | 30일 지난 대화를 목록 조회 때 삭제 | `backend/chat/store.py` |
| SQLite 게시판의 글에 붙지 않은 이미지 | 7일 지나면 다음 업로드 때 삭제 | `backend/board/store.py` |

## 5. 지우지 않는 것

| 대상 | 이유 |
| --- | --- |
| MinIO `hitachi_sem/{cdsem,hvsem}/raw_msr/` | 원본입니다. 계속 쌓이며, 보존 기간은 정하지 않았습니다 |
| MinIO `amat_sem/{veritysem,provision}/raw_msr/` | 원본입니다. VeritySEM 은 이미지 폴더를 찾을 때 KLA 머리말도 읽습니다 |

## 확인할 것

이 저장소에서 삭제 작업을 찾지 못했거나, 사무실에서만 확인할 수 있는 항목입니다.

| 대상 | 확인할 내용 |
| --- | --- |
| OpenSearch `meas_hist_veritysem`, `meas_hist_provision` | `ops_index_mgmt/` 에 정책이 없습니다. rollover 60일 · 삭제 365일로 거는 [지시문](../office-migration/to-office-amat-meas-hist-ism-261230.md)을 만들었습니다(2026-12-30, 회신 전). 회신이 오면 3번 표로 옮깁니다 |
| OpenSearch `verity_hw_monitor`, `provision_hw_monitor` | 10분 단위로 쌓이는데 `ops_index_mgmt/` 에 정책이 없습니다. 보존 기간과 삭제 주체를 확인합니다 |
| AFM Redis 목록과 MinIO 객체 | 3개월로 정했습니다(`docs/datatables/afm/afm_redis.txt`). 삭제는 적재 쪽 몫이며 실제로 도는지 확인합니다 |
| Airflow DAG 3개 | dry-run Variable 이 `false` 인지 확인합니다 |
| `amat_pickle_purge` | 첫 실행 뒤 로그의 삭제 폴더 수와 `/api/health/jobs` 의 `end` 기록을 확인합니다 |
