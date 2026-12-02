# 04. 적재기 점검표

- 작성일: 2026-12-02입니다.
- 결정(user-confirmed 2026-12-02): VeritySEM · Provision 원시 데이터는 **적재 단계에서**
  CD-SEM · HV-SEM 형태로 바꿉니다. SKEWNONO 에 중간 변환기를 두지 않고, 화면이 vendor 마다
  원래 key 를 따로 읽지도 않습니다.
- 이 문서는 [01](01-skewvoir-fields.md) ~ [03](03-loader-spec.md) 을 구현하면서, 그리고 구현한
  뒤에 확인할 항목입니다. 필드 규격은 01 · 03 이 정본이며 여기서 다시 정하지 않습니다.

변환 실수는 대부분 **에러 없이** 화면을 틀리게 만듭니다. 조회가 빈 결과를 내거나, wafer map 이
뒤집히거나, 시각이 9시간 밀립니다. 그래서 아래 항목은 "적재가 성공했다"가 아니라 "값이
맞다"를 확인합니다.

## 0. 적재기를 쓰기 전에 정할 것

[02 의 답안지](02-raw-data-search.md)로 아래가 정해져야 합니다. 하나라도 "모름"이면 그 항목에
기대는 변환을 만들지 않고 회신에 적습니다.

| 번호 | 정할 것 | 틀리면 생기는 일 |
| --- | --- | --- |
| 0-1 | 측정 1회의 단위(파일 · 폴더 · 이어 붙인 파일)와 `msr` 을 만드는 규칙 | 측정이 합쳐지거나 쪼개지고, 다시 적재할 때 중복 문서가 생깁니다 |
| 0-2 | 원시 시각의 기준(KST · UTC · 장비 현지) | 화면 전체가 9시간 밀립니다 |
| 0-3 | stage 좌표의 단위(nm · µm · mm), 원점(중심 · 모서리), Y 축 방향 | wafer map 이 밀리거나 위아래가 뒤집힙니다 |
| 0-4 | die index 가 원시 파일에 있는지, 없으면 pitch · 원점으로 계산할 수 있는지 | die index 가 없으면 wafer map 에 점이 하나도 그려지지 않습니다 |
| 0-5 | 측정 항목(parameter) 이름 목록과 각 단위(길이 · 각도 · 비율) | 각도 항목이 nm 로 표시됩니다 |
| 0-6 | 원시 파일의 `recipe` 문자열이 recipe key 의 `recipe_id` 와 같은 모양인지 | recipe 현황 화면과 이어지지 않고, 교차 MSR 비교가 다른 recipe 를 한 그룹으로 묶습니다 |

## 1. 실행 환경

| 번호 | 확인 | 방법 |
| --- | --- | --- |
| 1-1 | 적재기의 pickle 을 **SKEWNONO 가 도는 환경**에서 열 수 있습니다 | SKEWNONO 의 `.venv` 로 `pickle.loads` 해 봅니다(2절의 스크립트가 이것을 합니다). 클라우드는 numpy 2 이상 · pandas 2.2.2 이상입니다. 적재기를 pandas 3 로 돌리면 문자열 열이 `str` dtype 으로 저장되므로, pandas 2.x 환경에서도 열리는지 꼭 봅니다 |
| 1-2 | 적재기의 Python · numpy · pandas 버전을 회신에 적습니다 | `python -c "import sys, numpy, pandas; print(sys.version.split()[0], numpy.__version__, pandas.__version__)"` |
| 1-3 | MinIO 자격 증명이 `user/2067928/` 아래만 씁니다 | 그 밖에 쓰면 AccessDenied 입니다 (03 의 1절) |

## 2. B — pickle 점검

### 2-1. SKEWNONO 의 읽기 코드로 한 번 통과시키기

SKEWNONO 가 사무실에서 pickle 을 읽을 때 쓰는 함수(`build_response`)는 네트워크 없이 돌아갑니다.
적재기가 만든 pickle 을 이 함수에 그대로 넣어 봅니다. 저장소 루트에서 실행합니다.

```bash
.venv/bin/python - <<'EOF'
import pickle, sys
from backend.msr_file.providers.office_example import build_response

path = "<내려받은 pickle 경로>"          # MinIO 에서 받은 파일 1개
parent = {"class_name": "<A 문서의 class_name>"}
payload = pickle.loads(open(path, "rb").read())

print("keys:", sorted(payload))
r = build_response("<msr>", parent, payload)
print("rows:", r["total"], "parameters:", r["parameters"])
print("first row:", r["rows"][0] if r["rows"] else None)
print("exe_detail_info:", r["exe_detail_info"])

# 좌표 일치: 화면은 stage 좌표에서 die 를 역산합니다(frontend/app/utils/waferGeometry.ts 의
# snapToDieCell). 그 결과가 chip_number 와 같아야 합니다. 단위 · 원점 · 축 방향 · offset 중
# 하나라도 틀리면 여기서 어긋납니다.
exe = payload["exe_detail_info"]
pair = lambda s: [float(v) for v in str(s).split(",")]
half = float(exe["wafer_size"]) / 2
off_x, off_y = pair(exe["map_offset"])
pitch_x, pitch_y = pair(exe["chip_pitch"])
rows = [x for x in r["rows"] if x["mp_number"] >= 0]
bad = 0
for x in rows:
    sx, sy = pair(x["stage_coordinate"])
    col = round((sx - half - off_x) / pitch_x)
    row = round((sy - half - off_y) / pitch_y)
    bad += f"{col},{row}" != x["chip_number"].replace(" ", "")
print("die mismatch:", bad, "/", len(rows))
EOF
```

- 예외가 나거나 `rows` 가 0 이면 실패입니다.
- `first row` 에서 `chip_number`, `stage_coordinate`, `cd_value` 가 비어 있으면 실패입니다.
- `meas_condition_mag` 가 `0`, `meas_method` 가 `""` 이면 그 열을 못 찾은 것입니다. 열 이름의
  공백(`meas_condition mag`)과 철자를 01 의 B-1 과 대조합니다.
- `die mismatch` 가 0 이 아니면 실패입니다. 거의 전부 어긋나면 단위(µm · mm)나 원점(중심 ·
  모서리)이 틀린 것이고, 한쪽 축만 어긋나면 그 축의 방향이나 `map_offset` 이 틀린 것입니다.
  `chip_pitch` · `map_offset` · `wafer_size` 가 `""` 이면 이 계산은 오류로 멈춥니다. 그 측정은
  wafer 격자를 그릴 수 없으므로 0-4 를 다시 봅니다.
- FDC 가 없는 측정(`dynamic_fdc = {}`)에서는 `dynamic_fdc keys do not match the row sequences`
  경고가 한 줄 나옵니다. 예상된 경고입니다. FDC 가 **있는** 측정에서 이 경고가 나오면
  `dynamic_fdc` 의 key 가 `sequence` 와 어긋난 것이므로 실패입니다.

### 2-2. 값 점검

| 번호 | 확인 | 실패 시 증상 |
| --- | --- | --- |
| 2-2-1 | top-level key 가 6개(`df_result_data`, `exe_detail_info`, `alignment`, `fixed_fdc`, `dynamic_fdc`, `spm_dict`)입니다 | 해당 화면이 비어 있습니다 |
| 2-2-2 | `sequence` · `mp_number` 는 정수 dtype, `cd_value` 는 float dtype 입니다 | 정렬과 통계가 문자열 기준으로 어긋납니다 |
| 2-2-3 | `cd_value` 에 NaN 이 없고, `None` 은 `mp_number < 0` 인 행에만 있습니다 | 평균 · 표준편차가 NaN 이 되거나, 실패 point 가 정상값처럼 보입니다 |
| 2-2-4 | `stage_coordinate` 의 x · y 가 모두 `0` ~ `wafer_size`(nm) 범위입니다 | 점이 wafer 밖에 그려집니다. 중심 원점을 그대로 넣으면 절반이 음수가 됩니다 |
| 2-2-5 | 2-1 의 `die mismatch` 가 0 입니다 | die 칸과 측정 점이 어긋나거나 wafer map 이 뒤집힙니다 |
| 2-2-6 | `chip_number` 가 원점 die 기준 상대값입니다. `map_origin` 의 die 가 `"0,0"` 으로 적힙니다 | 교차 MSR 비교에서 같은 site 를 다른 site 로 판정합니다 |
| 2-2-7 | 길이 항목의 값이 nm 크기입니다. 예를 들어 CD 의 중앙값이 1 보다 작으면 µm 로 넣은 것입니다 | 값이 1000배 작게 보입니다 |
| 2-2-8 | 각도 · 비율 항목은 0-5 에서 정한 단위로 들어가고, 그 이름을 회신에 적습니다 | Home 이 단위 규칙에 더하기 전까지 nm 로 표시됩니다(예상된 일입니다) |
| 2-2-9 | `exe_detail_info` 의 값이 전부 문자열이고, 모르는 칸은 `""` 입니다. 지어내지 않습니다 | wafer 격자가 잘못 그려집니다 |
| 2-2-10 | `exe_detail_info.recipe_name` 이 A 문서의 `recipe_name` 과 같습니다 | 교차 MSR 비교의 recipe 그룹이 어긋납니다 |
| 2-2-11 | FDC 이름이 AMAT 원문이고 값이 float 입니다. 원시 파일에 없으면 `{}` 이며 H/W monitor 등 다른 소스에서 채우지 않습니다 | 없던 장비 상태가 측정과 연결된 것처럼 보입니다 |

## 3. A — 측정 이력 index 점검

| 번호 | 확인 | 방법 | 실패 시 증상 |
| --- | --- | --- | --- |
| 3-1 | mapping 이 `meas_hist_cdsem` 과 같습니다 | `GET <index>/_mapping` 에서 `eqp_id` · `full_name` · `recipe_name` · `lot_id` · `msr` 에 `.keyword` 서브필드가 있는지 봅니다 | 조회가 **에러 없이 빈 결과**를 냅니다 |
| 3-2 | 모든 문서에 `msr` 필드가 있고, 문서 수 = `msr.keyword` 고유 수입니다 | `exists` 쿼리 수, `cardinality` 집계 | 조각 검색이 죽고, 같은 측정이 두 번 보입니다 |
| 3-3 | `full_name` = `recipe_name` = recipe key 의 `recipe_id` 원문입니다 | 적재한 `recipe_name` 중 `v3_df_verity_recipes` / `v3_df_provision_recipes` 의 `recipe_id` 집합에 있는 비율을 셉니다. 비율만 회신합니다 | recipe 현황 화면과 이어지지 않습니다 |
| 3-4 | `class_name` = `recipe_id` 의 마지막 `/` 앞 부분입니다 | 문서 몇 개를 눈으로 봅니다 | class 필터가 어긋납니다 |
| 3-5 | `eqp_id` 가 모두 `v3_df_sem_list` 에 있고, `fab_name` · `fac_id` · `eqp_model_cd` 가 그 행과 같습니다 | 명부와 대조합니다 | fab 필터에서 장비가 사라집니다 |
| 3-6 | `eqp_ip` 는 tool IP(`sem_list.eqp_ip`)입니다. Provision 의 `data_ip` 가 아닙니다 | Provision 문서 몇 개를 명부와 대조합니다 | 이미지 주소가 틀립니다 |
| 3-7 | `timestamp` · `start_time` · `end_time` 이 `2026-11-30T09:10:00` 모양입니다. `Z` · `+09:00` · 소수 초가 없습니다 | 정규식 `^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$` | 화면이 9시간 밀립니다 |
| 3-8 | 시각이 실제로 KST 입니다 | VeritySEM: 같은 장비 · lot 의 `v3_df_verity_tool_meas` 행의 `start_tm` ~ `end_tm` 안에 측정 `timestamp` 가 드는 비율을 셉니다. 9시간 밀렸다면 거의 0 입니다 | 화면이 9시간 밀립니다 |
| 3-9 | `start_time` · `end_time` · `meastime` 은 값이 있거나 필드가 없습니다. `""` 나 `0` 이 없습니다 | `term` 쿼리로 `meastime: 0` 수를 셉니다 | 평균 측정 시간이 낮게 나옵니다 |
| 3-10 | `meastime` = `end_time - start_time`(초)입니다 | 문서 몇 개를 계산해 봅니다 | TAT 가 틀립니다 |
| 3-11 | `fail_ratio` 가 0 ~ 100 이고 `fail_images / total_images * 100` 입니다. `total_images == 0` 이면 `0.0` 입니다 | `max` 집계가 1 이하이면 0~1 비율로 넣은 것입니다 | 측정 상태 판단이 틀립니다 |
| 3-12 | `total_images` · `fail_images` · `align_fail` · `meastime` 이 그 측정의 pickle 에서 계산한 값과 같습니다 | 측정 몇 개를 pickle 과 대조합니다 | 목록과 상세 화면의 숫자가 다릅니다 |
| 3-13 | `align_fail` 은 `Pass` / `Fail` / `NA`, `msr_check` 는 `Yes` / `No` 만 있습니다 | `terms` 집계 | 상태 판정에서 빠집니다 |
| 3-14 | `minio_pkl` · `minio_msr` 이 `amat_sem/` 으로 시작합니다. `2067928/` 이 붙어 있지 않습니다 | `prefix` 쿼리 | pickle 을 `2067928/2067928/...` 에서 찾아 실패합니다 |
| 3-15 | 모든 문서의 `minio_pkl` 이 MinIO 에 실제로 있습니다 | 하루치 문서의 key 전부를 `stat` 합니다 | 스큐보아에서 깨진 행이 됩니다 |
| 3-16 | 문서에 `id` · `tool_type` · `vendor_nm` · `lot_cd` 가 없고, NaN 이 없습니다 | 문서 몇 개를 봅니다 | SKEWNONO 가 파생하는 값과 충돌합니다 |

## 4. 적재 동작 점검

| 번호 | 확인 | 방법 |
| --- | --- | --- |
| 4-1 | 같은 구간을 다시 적재해도 문서 수가 그대로입니다 | 하루치를 두 번 돌리고 수를 비교합니다 |
| 4-2 | checkpoint 보다 앞부터 다시 훑어 늦게 생긴 파일을 잡습니다 | 03 의 4절 3번입니다. 다시 훑는 폭을 회신에 적습니다 |
| 4-3 | 실패한 host 는 checkpoint 를 갱신하지 않고, 다른 host 의 적재를 멈추지 않습니다 | 접속이 안 되는 host 1대를 섞어 돌려 봅니다 |
| 4-4 | 올리는 순서가 원본 → pickle → A 문서입니다 | 중간에 끊긴 실행 뒤에 3-15 를 다시 봅니다 |
| 4-5 | 적재한 측정 수 = 그날 그 장비 FTP 의 측정 단위 수입니다 | 03 의 5절 확인 1입니다 |
| 4-6 | VeritySEM: `v3_df_verity_tool_meas` 의 lot 작업마다 겹치는 측정이 1건 이상 있습니다 | 03 의 5절 확인 2입니다. 행 수끼리는 비교하지 않습니다 |
| 4-7 | 원본은 있는데 pickle 변환에 실패한 측정은 문서를 만들지 않고 적재기 로그에 남깁니다 | 실패한 측정 수와 대표 원인을 회신에 적습니다 |

## 5. 회신 답안지

값(실제 lot, 측정값, IP, 사내 경로 전체)은 적지 않습니다. 번호와 글자 · 숫자로만 답합니다.
계열마다 V = VeritySEM, P = Provision 으로 따로 답합니다.

```text
[0] 0-1~0-6 중 02 답과 달라진 것: 없음 / 번호와 한 줄
[1] 1-1 pandas 2.x 에서 열림: 예 / 아니오(오류 한 줄)
    1-2 버전: python _ / numpy _ / pandas _
[2] 2-1 build_response: 통과 / 실패(오류 한 줄), die mismatch: _ / _
    2-2 실패한 번호: 없음 / 번호 목록
    2-2-8 각도 · 비율 항목 이름과 단위: 없음 / 이름=단위 목록
[3] 실패한 번호: 없음 / 번호 목록
    3-3 recipe_id 일치 비율: _%
    3-8 tool_meas 시각 안에 든 비율(V 만): _%
[4] 실패한 번호: 없음 / 번호 목록
    4-2 다시 훑는 폭: _
    4-5 측정 수 / FTP 단위 수: _ / _
    4-6 측정이 겹치는 lot 작업 비율(V 만): _%
    4-7 변환 실패 측정 수와 대표 원인: _
```
