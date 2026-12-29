# 03. 적재기 출력 규격 (제안)

[02-raw-data-search.md](02-raw-data-search.md) 의 답이 온 뒤에 구현합니다. 이 문서의 이름 · 경로는
**제안**이며, 02 의 답과 다르면 02 의 답이 이깁니다. 확정되면 `docs/datatables/veritysem/` ·
`docs/datatables/provision/` 에 스키마 문서로 옮기고 이 문서는 기록으로 남깁니다.

## 1. 출력 셋

| 층 | 제안 | CD/HV 대응 |
| --- | --- | --- |
| A 측정 이력 | OpenSearch index `meas_hist_veritysem`, `meas_hist_provision` | `meas_hist_cdsem`, `meas_hist_hvsem` |
| B 측정 파일 | key `amat_sem/{veritysem,provision}/dict_pkl/YYYY/MM/DD/<msr>.pkl` | `hitachi_sem/{cdsem,hvsem}/dict_pkl/...` |
| B' 원본 | key `amat_sem/{veritysem,provision}/raw_msr/YYYY/MM/DD/<msr>/<원본 파일명>` (폴더 단위면 `<msr>.zip` 1개) | `hitachi_sem/.../raw_msr/...` |
| 적재 checkpoint | Redis `v3_<verity\|provision>_meas_hist_cursor` | `v3_verity_tool_meas_cursor` 와 같은 용도 |

- **A 의 `minio_pkl` · `minio_msr` 에는 위 key 를 그대로(`amat_sem/...`) 저장합니다.** 실제 위치는
  `user` bucket 의 `2067928/` prefix 아래(`user/2067928/amat_sem/...`)이지만, 읽는 쪽이 설정된
  prefix 를 붙이므로 문서에 `2067928/` 을 넣으면 `2067928/2067928/...` 을 찾습니다. Hitachi 의
  `hitachi_sem/...` 과 같은 규칙입니다.
- 원본 key 에 `<msr>` 을 넣는 이유: 같은 날 두 측정의 원본 파일명이 같으면(`result.csv`) 뒤의 것이
  앞의 것을 덮습니다.
- `YYYY/MM/DD` 는 그 측정 `timestamp` 의 KST 날짜입니다.
- MinIO 자격 증명은 `user/2067928/` 아래만 씁니다. 그 밖은 AccessDenied 입니다.
- 보존: `dict_pkl` 은 SKEWNONO backend 스케줄러의 `amat_pickle_purge` 가 매일 04:20 KST 에 61일
  기준으로 지웁니다(2026-12-30 추가). Hitachi 용 Airflow DAG `minio_purge_old_pickles` 에는 폴더를
  더하지 않습니다. `raw_msr` 은 지우지 않습니다.

## 2. A — index mapping

**`meas_hist_cdsem` 의 mapping 을 그대로 복사합니다.** 문자열 필드는 text + `.keyword` 서브필드,
`timestamp` · `start_time` · `end_time` 은 date, `meastime` 은 long, `search_all` 은 wildcard 입니다.
SKEWNONO 의 측정 이력 조회가 `eqp_id.keyword` · `full_name.keyword` 같은 서브필드로 거르므로, mapping
이 같으면 조회 코드를 그대로 씁니다. `*_hw_monitor` 처럼 keyword 전용으로 만들면 조회가 아무 문서도
찾지 못합니다(에러 없이 빈 결과). 두 방식을 한 index 에 섞지 않습니다.

문서 규칙:

- `_id` = `msr`, 그리고 **`msr` 필드도 저장합니다.** `_id` 에 쓰려고 원본에서 pop 하지 않습니다
  (Hitachi 적재기의 2026-08-20 결함).
- `search_all` 은 지금 SKEWNONO 가 읽지 않습니다(01 의 A 표). mapping 을 Hitachi 와 맞추려고
  넣는다면 `backend/meas_hist/opensearch_query.py` 의 `build_search_all_value` 로, `msr` 이 들어
  있는 상태에서 만듭니다.
- 필드 목록과 형식은 01 의 A 표입니다. `id` · `tool_type` · `vendor_nm` · `lot_cd` 는 넣지 않습니다.
- 시각은 offset 없는 KST 문자열(`2026-11-30T09:10:00`)입니다. `Z` 나 `+09:00` 을 붙이지 않습니다.
- `fail_ratio` 는 0~100 백분율입니다.
- 결측: 문자열 필드는 `""`, `align_fail` 은 `"NA"`, 이미지 개수는 `0` 으로 채웁니다. 단
  `start_time` · `end_time` · `meastime` 은 **모르면 필드를 뺍니다**(빈 문자열은 date mapping 이
  거절하고, `0` 은 평균 측정 시간을 낮춥니다). `timestamp` 는 항상 채웁니다. NaN 을 넣지 않습니다.

## 3. B — pickle

`pickle.dumps` 한 dict 1개이며 key 는 `df_result_data`, `exe_detail_info`, `alignment`,
`fixed_fdc`, `dynamic_fdc`, `spm_dict` 입니다. 형식은 01 의 B 표와
`docs/datatables/hitachi/msr_file_pickle.txt` 를 따릅니다.

- `df_result_data` 의 열 이름은 Hitachi 와 같게 씁니다. 공백이 든 이름(`meas_condition mag`,
  `mp_image_name 01`)도 Hitachi 원문 그대로입니다.
- `cd_value` 는 float 또는 `None` 입니다. `mp_number < 0` 인 행만 `None` 입니다.
- 좌표 · pitch · wafer 지름은 nm 정수 문자열입니다. `stage_coordinate` 는 wafer 모서리 원점,
  `chip_number` 는 원점 die 기준 상대 index 입니다(01 의 B-1). 단위 · 원점 변환은 적재기에서
  끝냅니다.
- `exe_detail_info.recipe_name` 은 A 의 `recipe_name` 과 같은 `recipe_id` 원문입니다.
- `exe_detail_info` 의 값은 전부 문자열입니다.
- FDC 이름은 AMAT 원문 그대로 적습니다. 없으면 `{}` 입니다.
- pandas 3 에서 문자열 열은 `str` dtype 이 됩니다. 읽는 쪽이 `object` 로 가정하지 않으므로
  괜찮지만, 숫자 열(`sequence`, `mp_number`, `cd_value`)은 숫자 dtype 으로 둡니다.

## 4. 적재 순서

계열마다 같은 흐름입니다.

1. **대상 host:** VeritySEM 은 `v3_df_verity_hosts` 에서 `available == "On"` 인 행의 `eqp_ip` 와
   `output_path`(행의 값 그대로). Provision 은 `v3_df_provision_hosts` 에서
   `ip_note == "data-ip confirmed"` 인 행의 `data_ip` 와 02 에서 확정한 경로.
2. **장비 식별:** host 행의 `eqp_id` → `v3_df_sem_list` 행에서 `fab_name` · `fac_id` ·
   `eqp_model_cd` · `eqp_ip` 를 복사합니다. 명부에 없는 장비는 건너뜁니다.
3. **새 측정 찾기:** checkpoint 보다 **조금 앞(예: 1시간)부터** 다시 훑고, 이미 적재한 `msr` 은
   건너뜁니다. checkpoint 시각 "이후" 만 읽으면 같은 시각에 늦게 생긴 파일(두 번째 wafer)이
   영영 빠집니다. 같은 `msr` 은 덮어쓰므로 다시 적재해도 안전합니다.
4. **변환:** 원시 파일 → pickle dict → A 문서. A 의 요약값(`total_images`, `fail_images`,
   `fail_ratio`, `align_fail`, `meastime`)은 pickle 에서 계산합니다. 두 값이 어긋나지 않게 합니다.
5. **올리기:** 원본 → pickle → A 문서 순서입니다. 문서가 없는 pickle 은 무해하지만, pickle 이 없는
   문서는 스큐보아에서 깨진 행이 됩니다.
6. **checkpoint 갱신:** 그 host 에서 끝까지 성공한 훑기의 마지막 측정 시각을 Redis 에 씁니다.
   중간에 실패한 host 는 갱신하지 않습니다.

읽기 실패한 host 는 건너뛰고 다음 실행에서 다시 시도합니다. 한 host 의 실패로 전체를 멈추지
않습니다.

## 5. 첫 slice

- VeritySEM 장비 1대, 하루치, A + B 만 적재합니다. 이미지(C)는 다음 회차입니다.
- 확인 1: 적재한 MSR 수 = 그날 그 장비 FTP 의 측정 단위(파일 또는 폴더) 수.
- 확인 2: 같은 날 · 같은 장비의 `v3_df_verity_tool_meas` 행마다 lot · 시각이 겹치는 MSR 이 1건
  이상 있는지(작업 단위 커버리지). 행 수끼리는 비교하지 않습니다 — lot 작업 1건이 wafer 측정 여러
  건을 만들 수 있습니다.
- 확인 3: 아무 측정 하나의 pickle 을 열어 01 의 P0 열이 모두 채워졌는지, `chip_number` 원점
  die 가 `0,0` 이고 `stage_coordinate` 가 0 ~ `wafer_size` 범위인지.
- 그 다음 Provision 장비 1대로 같은 확인을 합니다.

## 6. Home 이 할 일 (Office agent 는 하지 않습니다)

02 · 03 의 결과를 받으면 SKEWNONO 쪽에서 아래를 바꿉니다. Office agent 는 이 코드를 고치지 않고,
갱신된 `office_example.py` 를 사용자가 복사합니다.

- `ebeam/_office_meas_hist.py` 의 tool_type → index 표에 두 index 추가, 응답의 tool_type 판별.
- `msr_file` 은 문서의 `minio_pkl` 을 그대로 읽으므로 경로 분기가 필요 없습니다. MSR → 부모
  문서 조회가 새 index 도 보도록만 넓힙니다.
- `msr_image` 의 AMAT 이미지 경로 규칙과 Provision data host 사용. AMAT `class_name` 에는 `/` 가
  들어가므로 화면의 class 이름과 이미지 요청 · 캐시의 식별자를 분리합니다(라우트가 provider 전에
  `/` 를 400 으로 거부합니다).
- `msr_file` 의 parameter → 단위 규칙에 AMAT 전용 각도 · 비율 항목을 더합니다.
- mock 과 `docs/datatables/{veritysem,provision}/` 에 확정 사실을 기록합니다.
- 스큐보아 화면의 계열 선택에 VeritySEM · Provision 을 엽니다.
