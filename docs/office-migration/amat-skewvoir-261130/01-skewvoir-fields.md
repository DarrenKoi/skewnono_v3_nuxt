# 01. 스큐보아가 읽는 필드와 AMAT 후보

CD-SEM · HV-SEM 에서 스큐보아가 실제로 읽는 필드를 층별로 적었습니다. 이름 · 단위 · 형식은
**바꾸지 않고 그대로** 적재합니다. "AMAT 후보" 칸은 원시 파일에서 찾을 값이며, 02 의 조사로
확정합니다.

우선순위는 다음과 같습니다.

| 등급 | 뜻 |
| --- | --- |
| P0 | 없으면 스큐보아가 열리지 않습니다. 목록 · 단일 MSR 요약 · wafer map |
| P1 | 교차 MSR 비교, 갤러리, alignment. 없으면 그 화면만 `unavailable` 입니다 |
| P2 | FDC, SPM. 원시 파일에 없으면 비워 둡니다. 다른 소스에서 지어내지 않습니다 |

정본 계약은 `backend/meas_hist/contracts.py`, `backend/msr_file/contracts.py`,
`backend/msr_image/contracts.py` 입니다. 이 문서와 어긋나면 코드가 맞습니다.

## A. 측정 이력 문서 (측정 1회 = 문서 1개)

| 필드 | 형식 (CD/HV 기준) | 등급 | 스큐보아 쓰임 | AMAT 후보 |
| --- | --- | --- | --- | --- |
| `msr` (= `_id`) | 문자열, 전역 유일 | P0 | 모든 화면의 식별자, 파일 · 이미지 주소 | 측정 1회의 파일 또는 폴더 이름(stem). 장비 사이에 겹칠 수 있으면 `eqp_id` 를 붙입니다. **필드로도 저장합니다** (`_id` 에만 두면 조각 검색이 죽습니다) |
| `eqp_id`, `fab_name`, `fac_id`, `eqp_model_cd` | 문자열 | P0 | 필터, 장비별 뷰 | 원시 파일에서 파싱하지 않습니다. 접속한 host 로 명부를 찾아 복사합니다 (아래 "join 규칙") |
| `eqp_ip` | IPv4 문자열 | P0 | 이미지 주소의 한 조각 | `v3_df_sem_list.eqp_ip`(tool IP). Provision 의 data IP 는 여기에 넣지 않습니다 |
| `lot_id` | 문자열 | P0 | 검색, lot 묶음 | 결과 파일 머리말 또는 파일명. VeritySEM 은 `v3_df_verity_tool_meas.lot_id` 와 같은 형식이어야 합니다 |
| `full_name` | `class_name/recipe_name` | P0 | recipe 그룹 키 | **recipe key 의 `recipe_id` 원문 그대로**. 자르거나 정규화하지 않습니다 |
| `recipe_name` | 문자열 | P0 | 필터, 표시, **교차 MSR 비교의 recipe 동일성** | **`recipe_id` 원문 그대로** (= `full_name`). 마지막 조각만 넣으면 `FI/S2/POM/COMMON` 과 `FI/S3/OTHER/COMMON` 이 같은 recipe 로 묶입니다 — 스큐보아의 비교 그룹은 `recipe_name` 하나로 정해집니다 |
| `class_name` | 문자열 | P0 | 필터, 표시 | `recipe_id` 의 마지막 `/` 앞 부분 (제안). 예: `FI/S2/POM`, `4S8/4S8_CBL_C0A_UPH_4P` |
| `timestamp` | date, offset 없는 KST | P0 | 정렬, 기간 필터, anchor | 측정 종료 시각. 없으면 시작 시각, 그것도 없으면 결과 파일의 수정 시각. **항상 채웁니다** |
| `start_time`, `end_time` | date, offset 없는 KST | P0 | 측정 시간, H/W 시각 연결 | 결과 파일의 시작 · 종료. **모르면 필드를 빼고** `""` 를 넣지 않습니다(date mapping 이 문서를 거절합니다) |
| `meastime` | long, 초 | P0 | 측정 상태 판단, TAT | `end_time - start_time`. 둘 중 하나라도 모르면 **필드를 뺍니다**. `0` 을 넣으면 평균 측정 시간의 분모(`value_count`)에 들어가 TAT 가 낮아집니다 |
| `msr_check` | `"Yes"` / `"No"` | P0 | 측정 상태 판단 | Hitachi 와 같은 뜻 — **원본 측정 파일이 있으면** `"Yes"`. 원본은 있으나 pickle 변환에 실패한 측정은 문서를 만들지 않고 적재기 로그에 남깁니다 |
| `minio_pkl` | MinIO 상대 key | P0 | B 를 여는 유일한 경로 | 03 의 경로 규칙 |
| `minio_msr` | MinIO 상대 key | P1 | 원본 내려받기 | 원본 파일을 그대로 올린 key |
| `align_fail` | `"Pass"` / `"Fail"` / `"NA"` | P1 | 측정 상태 판단 | 결과 파일의 alignment 결과. 없으면 `"NA"` |
| `total_images`, `fail_images` | 정수 | P1 | 측정 상태 판단 | **이미지 장 수** 기준입니다(point 수가 아닙니다). point 하나가 여러 장을 가질 수 있습니다. 이미지 수를 알 수 없으면 둘 다 `0` 입니다 |
| `fail_ratio` | float, **백분율 0~100** | P1 | 측정 상태 판단 | `fail_images / total_images * 100`. `total_images == 0` 이면 나누지 않고 `0.0`. 0~1 비율로 저장하지 않습니다 |
| `idp_name`, `idw_name` | 경로 문자열 | P2 | 표시 | Hitachi 전용 개념입니다. AMAT recipe 파일 경로가 있으면 넣고, 없으면 `""` |
| `search_all` | wildcard | P2 | 지금은 읽지 않습니다 | 현재 자유 검색(q)은 `recipe_name` · `full_name` · `lot_id` · `eqp_id` · `msr` 등의 `.keyword` 부분 일치와 `_id` 일치로 동작합니다. Hitachi index 와 mapping 을 맞추려고 넣는다면 `build_search_all_value` 로, `msr` 이 들어간 상태에서 만듭니다 |

문서에 넣지 않는 것: `id`, `tool_type`, `vendor_nm`, `lot_cd` — SKEWNONO 가 조회 시 index 이름과
명부에서 파생합니다.

## B. 측정 파일 (pickle dict, 측정 1회 = 1개)

pickle 은 아래 key 를 가진 dict 입니다. 구조는 `docs/datatables/hitachi/msr_file_pickle.txt` 와
같게 만듭니다.

### B-1. `df_result_data` — pandas DataFrame, 1행 = 측정 point 1개 × parameter 1개

| 열 | 형식 | 등급 | 스큐보아 쓰임 | AMAT 후보 |
| --- | --- | --- | --- | --- |
| `sequence` | int, MSR 전체의 전역 일련번호 1,2,3… | P0 | 측정 순서 축, FDC 와 짝짓기 | 결과 행의 측정 순서 |
| `chip_number` | `"col,row"` die index, **원점 die 기준 상대값** (원점 die = `"0,0"`, 음수 가능) | P0 | wafer map, 교차 MSR 동일 site 판정 | die 열 · 행 번호. 배열의 절대 index 라면 `map_origin` 을 빼서 넣습니다. 화면은 이 값을 그대로 쓰고 `map_origin` 을 빼 주지 않습니다 |
| `stage_coordinate` | `"x,y"` nm 정수, **wafer 왼쪽 아래 모서리 원점** (중심 = `wafer_size/2, wafer_size/2`) | P0 | wafer map 위치, 중심→가장자리 분석 | stage X, Y. 중심 원점 좌표면 `wafer_size/2` 를 더하고, mm · µm 이면 nm 로 바꿉니다. 축 방향(Y 가 위로 증가)도 02 에서 확인해 맞춥니다 |
| `mp_number` | int, die 안의 point 번호. 데이터 없는 point 는 음수 | P0 | site 식별 (die + mp) | 측정 point 번호 |
| `parameter` | 문자열 | P0 | parameter 선택, 단위 판정 | 측정 항목 이름(CD, Space, Pitch …). 원문 그대로 |
| `cd_value` | float, 없으면 `None` | P0 | 모든 통계 · 지도 | 측정값. NaN 이 아니라 `None`. 길이는 nm, 각도(`SIDEWALL_ANGLE` 등)는 도(°) — 아래 "단위" |
| `dnum_group` | `"a,b"` | P2 | 표시 | 대응 개념이 없으면 `"-1,-1"` |
| `no_of_mp_image`, `mp_image_name 01`, `mp_image_name 02` … | int, 파일명 (열 이름에 공백) | P1 | 갤러리 | 그 point 의 이미지 파일 basename |
| `meas_condition mag` / `vac` / `pixel` | int, int, `"w,h"` | P1 | 교차 MSR 호환성 | 배율, 가속 전압(V), 이미지 픽셀 |
| `addressing1_score`, `addressing2_score`, `measurement_score` | 정수 또는 `None` | P1 | 측정 품질 | pattern recognition / 측정 score |
| `meas_method` | `Score` / `Width` / `Edge` | P1 | 교차 MSR 호환성(`method-mismatch`) | 측정 알고리즘. 대응표는 02 에서 정합니다 |
| `object` | `MP` / `Space` / `Line` | P1 | 표시 | 측정 대상 |
| `meas_kind` | `Multi Point` / `Single Point` / `None` | P2 | 표시 | 있으면 |

**단위:** `df_result_data` 에는 단위 열이 없고 SKEWNONO 가 parameter 이름으로 단위를 정합니다
(`backend/msr_file/providers/mock.py` 의 `_unit`, 모르는 이름은 nm). 따라서 적재기는 parameter
마다 값을 **그 이름이 뜻하는 단위**로 넣습니다 — 길이는 nm, 각도는 도. AMAT 전용 각도 · 비율
항목이 있으면 이름과 단위를 02 의 열 이름 목록에 함께 적어 주십시오. Home 이 단위 규칙에
더합니다. 그 전까지 그런 항목은 nm 로 잘못 표시됩니다.

### B-2. `exe_detail_info` — dict, 값은 전부 문자열

| key | 형식 | 등급 | 스큐보아 쓰임 | AMAT 후보 |
| --- | --- | --- | --- | --- |
| `class`, `recipe_name` | A 와 같은 값 | P0 | 표시, **교차 MSR 비교의 recipe 동일성** | A 의 `class_name`, `recipe_name`(= `recipe_id` 원문) |
| `lot_id`, `wafer_id` | 문자열 | P0 | 표시, wafer 구분 | 결과 머리말 |
| `process` | 문자열 | P2 | 표시 | layer / step 이름 |
| `chip_array` | `"cols,rows"` | P0 | wafer map 격자 | die 배열 크기 |
| `chip_pitch` | `"x,y"` nm | P0 | wafer map 격자 | die pitch. 단위를 nm 로 맞춥니다 |
| `wafer_size` | nm 문자열 (`"300000000"` = 300 mm) | P0 | wafer 외곽 | 300 mm 이면 `"300000000"` |
| `map_offset` | `"x,y"` nm | P0 | 격자 원점 | die grid offset |
| `map_origin` | `"col,row"` die index | P0 | 격자 원점 | 원점 die 의 index |
| `idp_name`, `idw_name` | 문자열 | P2 | 표시 | A 와 같은 값 |

wafer map 의 점은 **유효한 `chip_number` 와 `stage_coordinate` 가 함께 있어야** 그려집니다. stage
좌표만 있고 die index 가 없으면 점이 그려지지 않습니다. 그때는 die pitch · 원점으로 die index 를
계산할 수 있는지 02 에서 확인합니다. die 배열 정보(`chip_array` ~ `map_origin`)를 찾지 못한 key 는
`""` 로 둡니다. 지어내지 않습니다.

### B-3. 나머지 key

| key | 형식 | 등급 | AMAT 후보 |
| --- | --- | --- | --- |
| `alignment` | `{"image_file": {"1": 파일명}, "offset": {"1": [방법, x, y]}, "score": {"1": "896"}}` | P1 | alignment 단계별 결과. 없으면 세 dict 모두 `{}` |
| `fixed_fdc` | `{param: float}` 측정 시작 전 장비 상태, MSR 당 1값 | P2 | 원시 파일의 장비 조건 값. **AMAT 원문 이름 그대로** 적고 Hitachi 이름으로 바꾸지 않습니다 |
| `dynamic_fdc` | `{"<sequence>": {param: float}}` point 별 장비 상태 | P2 | 위와 같습니다 |
| `spm_dict` | `{"vave": [], "Vol": [], "wf_len": []}` | P2 | 대응 값이 없으면 빈 리스트 셋 |

## C. 측정 이미지

| 항목 | CD/HV 기준 | 등급 | AMAT 후보 |
| --- | --- | --- | --- |
| 주소 | (`eqp_ip`, `class_name`, `msr`, 파일명) 넷으로 경로를 다시 조립 | P1 | 이미지 폴더를 이 넷(또는 `msr` 하나)으로 다시 만들 수 있는지 02 에서 확인합니다 |
| 형식 | `.jpeg` / `.jpg` 프리뷰 + `.tif` 원본 | P1 | 확장자 집합 |
| cond 사이드카 | `.{name}/cond.txt` (crosshair 표시) | P2 | Hitachi 전용입니다. 없으면 생략합니다 |

**주의:** AMAT 의 `class_name` 에는 `/` 가 들어갑니다(위 A 의 제안). SKEWNONO 의 이미지 라우트는
provider 를 부르기 전에 `/` 가 든 조각을 400 으로 거부하므로, AMAT 이미지 주소는 `class_name` 이
아닌 별도 식별자로 조립해야 합니다. 그 변경(라우트 · 캐시 key 포함)은 02 의 답을 받아 Home 에서
합니다. 적재기는 이미지 폴더의 위치 규칙만 알려 주면 됩니다. Provision 은 이미지를 data host
에서 꺼낼 가능성이 높습니다(그것도 02 에서 확인합니다).

## join 규칙 (이미 확정된 것)

- 장비 식별은 **접속한 host → 명부** 순서입니다. `eqp_id` 를 파일명에서 파싱하지 않습니다.
  - VeritySEM: 접속한 IP = `v3_df_sem_list.eqp_ip` → 그 행의 `eqp_id`.
  - Provision: 접속한 IP = `v3_df_provision_hosts.data_ip` 이고 `ip_note == "data-ip confirmed"`
    인 행 → `eqp_id` → `v3_df_sem_list` 행. `data_ip` 를 `sem_list.eqp_ip` 와 join 하지 않습니다.
- fab 은 명부의 `fab_name` 입니다. `fab_id` 는 쓰지 않습니다. `fac_id = R3`, `fab_name = R4` 조합이
  실재하므로 둘을 서로에서 유도하지 않습니다.
- 시각은 offset 없는 KST 입니다. 원시 파일 시각이 UTC 면 KST 로 바꾸고 offset 을 떼서 저장합니다.
  KST 값에 UTC 표기를 붙이면 화면이 9시간 밀립니다.
