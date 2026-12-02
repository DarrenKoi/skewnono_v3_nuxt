# 04. 적재기 점검표

- 작성일: 2026-12-02입니다.
- 결정(user-confirmed 2026-12-02): VeritySEM · Provision 원시 데이터는 **적재 단계에서**
  CD-SEM · HV-SEM 형태로 바꿉니다. SKEWNONO 에 중간 변환기를 두지 않고, 화면이 vendor 마다
  원래 key 를 따로 읽지도 않습니다.
- 이 문서는 [01](01-skewvoir-fields.md) ~ [03](03-loader-spec.md) 을 구현하면서, 그리고 구현한
  뒤에 확인할 항목입니다. 필드 규격은 01 · 03 이 정본이며 여기서 다시 정하지 않습니다.

변환 실수는 대부분 **에러 없이** 화면을 틀리게 만듭니다. 조회가 빈 결과를 내거나, wafer map 이
뒤집히거나, 시각이 9시간 밀립니다. 그리고 SKEWNONO 의 읽기 코드는 틀린 값을 많이 덮어 줍니다
(숫자로 못 바꾸는 값은 `0`, 모르는 `align_fail` 은 `NA`, NaN 은 `None`). 그래서 SKEWNONO
화면이나 응답만 보고 판단하지 않고, **적재기가 쓴 원래 값**을 아래 스크립트로 검사합니다.

## 0. 적재기를 쓰기 전에 정할 것

[02 의 답안지](02-raw-data-search.md)로 아래가 정해져야 합니다. 하나라도 "모름"이면 그 항목에
기대는 변환을 만들지 않고 회신에 적습니다.

| 번호 | 정할 것 | 틀리면 생기는 일 |
| --- | --- | --- |
| 0-1 | 측정 1회의 단위(파일 · 폴더 · 이어 붙인 파일)와 `msr` 을 만드는 규칙 | 측정이 합쳐지거나 쪼개지고, 다시 적재할 때 중복 문서가 생깁니다 |
| 0-2 | 원시 시각의 기준(KST · UTC · 장비 현지) | UTC 를 KST 로 취급하면 화면 전체가 9시간 밀립니다 |
| 0-3 | stage 좌표의 단위(nm · µm · mm), 원점(중심 · 모서리), X · Y 축 방향 | wafer map 이 밀리거나 뒤집힙니다 |
| 0-4 | die index 가 원시 파일에 있는지, 없으면 pitch · 원점으로 계산할 수 있는지 | `chip_number` 가 없으면 유효 측정점과 die 집계가 빠지고, 실패 point 표시만 남을 수 있습니다 |
| 0-5 | 측정 항목(parameter) 이름 목록과 각 단위(길이 · 각도 · 비율) | SKEWNONO 는 항목 이름으로 단위를 정합니다(모르는 이름은 nm). 이름이 그 규칙에 없는 각도 · 비율 항목은 nm 로 표시됩니다 |
| 0-6 | 원시 파일의 recipe 문자열이 recipe key 의 `recipe_id` 와 같은 모양인지 | recipe 현황 화면과 이어지지 않고, 교차 MSR 비교가 다른 recipe 를 한 그룹으로 묶습니다 |

## 1. 실행 환경

| 번호 | 확인 | 방법 |
| --- | --- | --- |
| 1-1 | 적재기의 pickle 을 **SKEWNONO 가 도는 환경**에서 열 수 있습니다 | 2-1 의 스크립트를 SKEWNONO 의 `.venv` 로 돌립니다. 클라우드는 numpy 2 이상 · pandas 2.2.2 이상입니다. 적재기를 pandas 3 로 돌리면 문자열 열이 `str` dtype 으로 저장되므로, pandas 2.x 환경에서도 열리는지 꼭 봅니다 |
| 1-2 | 적재기의 Python · numpy · pandas 버전을 회신에 적습니다 | `python -c "import sys, numpy, pandas; print(sys.version.split()[0], numpy.__version__, pandas.__version__)"` |
| 1-3 | MinIO 자격 증명이 `user/2067928/` 아래만 씁니다 | 그 밖에 쓰면 AccessDenied 입니다 (03 의 1절) |

## 2. B — pickle 점검

### 2-1. 점검 스크립트

pickle 1개를 원래 값 그대로 검사하고, 끝으로 SKEWNONO 가 사무실에서 pickle 을 읽는 함수
(`build_response`, 네트워크 없이 돕니다)에 통과시킵니다. A 문서(`_source` 를 JSON 으로 저장한
파일)를 `DOC` 에 주면 A 와 B 가 같은 측정을 가리키는지도 봅니다. 위 두 줄의 경로만 바꿔 저장소
루트에서 실행합니다.

```bash
PKL='<pickle 파일 경로>'
DOC=''   # A 문서 JSON 경로. 없으면 '' 로 둡니다
.venv/bin/python - "$PKL" "$DOC" <<'EOF'
import json, logging, math, pickle, sys
from backend.msr_file.providers.office_example import build_response

logging.disable(logging.WARNING)  # 읽기 코드의 경고 문구에는 msr 이 들어 있습니다
fails = []
def check(name, bad, total=None):
    if bad:
        fails.append(name)
    print(("FAIL " if bad else "ok   ") + name + ("" if total is None else f" ({bad}/{total})"))

payload = pickle.loads(open(sys.argv[1], "rb").read())
doc = json.load(open(sys.argv[2], encoding="utf-8")) if len(sys.argv) > 2 and sys.argv[2] else None

missing = lambda v: v is None or (isinstance(v, float) and math.isnan(v))
num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
whole = lambda v: num(v) and float(v).is_integer()
text = lambda v: isinstance(v, str) and v.strip() != ""

keys = ["df_result_data", "exe_detail_info", "alignment", "fixed_fdc", "dynamic_fdc", "spm_dict"]
check("top-level key 6개", int(not isinstance(payload, dict) or sorted(payload) != sorted(keys)))
if fails:
    sys.exit(1)
df, exe = payload["df_result_data"], payload["exe_detail_info"]
check("df_result_data 는 DataFrame, exe_detail_info 는 dict", int(not hasattr(df, "columns") or not isinstance(exe, dict)))
if fails:
    sys.exit(1)

# 열 이름은 Hitachi 원문 그대로(공백 포함). 없으면 읽기 코드가 0 · "" 로 채워 숨깁니다.
for col in ["sequence", "chip_number", "stage_coordinate", "mp_number", "parameter", "cd_value"]:
    check(f"P0 열 {col}", int(col not in df.columns))
for col in ["no_of_mp_image", "mp_image_name 01", "meas_condition mag", "meas_condition vac",
            "meas_condition pixel", "meas_method", "object"]:
    if col not in df.columns:
        print(f"WARN P1 열 없음: {col} (원시 파일에 없으면 회신에 적습니다)")
if fails:
    sys.exit(1)

n = len(df)
check("행이 있음", int(n == 0))
seq = df["sequence"].tolist()
check("sequence 는 정수 1..N, 행마다 하나",
      int(not all(whole(v) for v in seq) or sorted(int(v) for v in seq) != list(range(1, n + 1))))
check("mp_number 는 정수", sum(not whole(v) for v in df["mp_number"]), n)
# 빈 parameter 는 Hitachi 에서도 정상입니다(장비 안정화용 dummy point). 개수만 봅니다.
print(f"info 빈 parameter 행: {sum(not text(v) for v in df['parameter'])}/{n}")
rows = df.to_dict(orient="records")
valid = [r for r in rows if whole(r["mp_number"]) and r["mp_number"] >= 0]
nodata = [r for r in rows if whole(r["mp_number"]) and r["mp_number"] < 0]
check("유효 point(mp_number >= 0)가 있음", int(not valid))
check("유효 point 의 cd_value 가 유한한 숫자", sum(not num(r["cd_value"]) for r in valid), len(valid))
check("mp_number < 0 행의 cd_value 는 결측", sum(not missing(r["cd_value"]) for r in nodata), len(nodata))
check("exe_detail_info 값은 전부 문자열", sum(not isinstance(v, str) for v in exe.values()))
for k in ("class", "recipe_name", "lot_id"):
    check(f"exe_detail_info.{k} 가 채워져 있음", int(not text(exe.get(k))))

# 좌표: 화면(frontend/app/utils/waferGeometry.ts 의 stagePosMm · snapToDieCell)과 같은 순서
# (nm → mm 변환 뒤 offset 빼고 pitch 로 나눔)와 같은 반올림(JS Math.round, .5 는 위로)으로
# stage 좌표에서 die 를 역산해 chip_number 와 비교합니다. 단위 · 원점 · offset · 한 축 반전이
# 여기서 드러납니다.
def pair(s):
    try:
        a, b = (float(v) for v in str(s).replace("(", "").replace(")", "").split(","))
        return (a, b) if math.isfinite(a) and math.isfinite(b) else None
    except ValueError:
        return None
geo_raw = [exe.get(k, "") for k in ("wafer_size", "map_offset", "chip_pitch")]
if all(v == "" for v in geo_raw):
    print("SKIP 좌표 검사: wafer_size · map_offset · chip_pitch 가 모두 \"\" (원시 파일에 없음, 0-4 를 회신)")
else:
    try:
        size = float(geo_raw[0])
    except ValueError:
        size = float("nan")
    off, pitch = pair(geo_raw[1]), pair(geo_raw[2])
    geo_ok = math.isfinite(size) and size > 0 and off is not None and pitch is not None and min(pitch) > 0
    check("wafer_size · map_offset · chip_pitch 가 올바른 nm 값, pitch > 0", int(not geo_ok))
    if geo_ok:
        center_nm, js_round = (size / 1e6 / 2) * 1e6, (lambda v: math.floor(v + 0.5))
        bad_xy = out = bad_die = 0
        for r in valid:
            st, chip = pair(r["stage_coordinate"]), pair(r["chip_number"])
            if st is None or chip is None:
                bad_xy += 1
                continue
            x, y = (st[0] - center_nm) / 1e6, (st[1] - center_nm) / 1e6
            out += math.hypot(x, y) > center_nm / 1e6
            col = js_round((x - off[0] / 1e6) / (pitch[0] / 1e6))
            row = js_round((y - off[1] / 1e6) / (pitch[1] / 1e6))
            bad_die += (col, row) != chip
        check("stage_coordinate · chip_number 가 \"x,y\" 숫자", bad_xy, len(valid))
        check("stage 좌표가 wafer 원 안", out, len(valid))
        check("stage 역산 die == chip_number", bad_die, len(valid))

if "no_of_mp_image" in df.columns:
    slots = [c for c in df.columns if str(c).startswith("mp_image_name ")]
    check("이미지 열 이름이 mp_image_name NN", sum(not str(c)[14:].isdigit() for c in slots), len(slots))
    bad_img = 0
    for r in rows:
        names = [r[c] for c in slots if not missing(r[c]) and str(r[c]).strip() != ""]
        bad_img += not whole(r["no_of_mp_image"]) or r["no_of_mp_image"] != len(names)
    check("no_of_mp_image == 채운 mp_image_name 수", bad_img, n)

fixed, dyn = payload["fixed_fdc"], payload["dynamic_fdc"]
check("fixed_fdc 는 {이름: 유한한 숫자}", int(not isinstance(fixed, dict) or not all(num(v) for v in fixed.values())))
check("dynamic_fdc 는 {sequence: {이름: 유한한 숫자}}",
      int(not isinstance(dyn, dict) or not all(isinstance(d, dict) and all(num(v) for v in d.values()) for d in dyn.values())))
if isinstance(dyn, dict) and dyn:
    check("dynamic_fdc key 집합 == sequence 집합", int(set(dyn) != {str(int(v)) for v in seq if whole(v)}))
al = payload["alignment"]
check("alignment 는 {} 이거나 image_file · offset · score dict",
      int(not isinstance(al, dict) or bool(al and (sorted(al) != ["image_file", "offset", "score"]
                                               or not all(isinstance(v, dict) for v in al.values())))))
if isinstance(al, dict) and al:
    check("alignment.offset 값은 [방법, 숫자 x, 숫자 y]", sum(
        not (isinstance(v, (list, tuple)) and len(v) == 3 and num(v[1]) and num(v[2])) for v in al["offset"].values()))
spm = payload["spm_dict"]
check("spm_dict 는 vave · Vol · wf_len 숫자 리스트",
      int(not isinstance(spm, dict) or sorted(spm) != ["Vol", "vave", "wf_len"]
          or not all(isinstance(v, list) and all(num(x) for x in v) for v in spm.values())))

if doc is not None:
    check("A.recipe_name == A.full_name == B.recipe_name (빈 값 아님)",
          int(not text(doc.get("recipe_name")) or not (doc.get("recipe_name") == doc.get("full_name") == exe.get("recipe_name"))))
    check("A.class_name == B.class", int(not text(doc.get("class_name")) or doc.get("class_name") != exe.get("class")))
    check("A.lot_id == B.lot_id", int(not text(doc.get("lot_id")) or doc.get("lot_id") != exe.get("lot_id")))

r = build_response("check", doc or {"class_name": exe.get("class", "")}, payload)
check("build_response 행 수 == pickle 행 수", int(r["total"] != n))
print("info parameter 와 화면 단위:", sorted({(p["parameter"], p["unit"]) for p in r["parameters"]}))
sys.exit(1 if fails else 0)
EOF
```

- `FAIL` 이 하나도 없고 종료 코드가 0 이면 통과입니다.
- `SKIP 좌표 검사` 는 die 배열 정보가 원시 파일에 없어 `""` 로 둔 경우입니다(01 의 B-2). 실패는
  아니지만 그 측정은 wafer 격자를 그릴 수 없으므로 0-4 를 회신합니다. 셋 중 일부만 비었거나 값이
  잘못되면 `FAIL` 입니다.
- `info 빈 parameter 행` 은 실패가 아닙니다. Hitachi 에서도 이름 없는 dummy point 가 있습니다
  (`docs/datatables/hitachi/msr_file_pickle.txt`). 원시 파일에 이름이 있는데 비었다면 변환
  실수입니다.
- 출력에는 검사 이름 · 개수와 parameter 이름(스키마)만 나오고 측정값 · lot · 경로는 나오지
  않습니다. 회신에는 `FAIL` · `WARN` · `SKIP` 줄의 검사 이름과 개수만 옮깁니다.
- 첫 slice 의 측정 중 **적어도 5개**를 돌립니다. 중심에서 먼 point 가 있는 측정을 포함합니다.

### 2-2. 스크립트로 판정하지 못하는 것 (손으로 봅니다)

| 번호 | 확인 | 방법 | 실패 시 증상 |
| --- | --- | --- | --- |
| 2-2-1 | wafer 방향이 장비와 같습니다 | Y 좌표와 die 행 번호를 **함께** 반전하면 스크립트는 통과합니다. 중심에서 먼 point 하나를 골라, 장비 화면이나 원시 파일에서 그 point 가 wafer 의 어느 쪽(위 · 아래 · 왼쪽 · 오른쪽)인지와 적재 값의 부호가 맞는지 봅니다 | wafer map 이 뒤집힙니다 |
| 2-2-2 | `map_origin` · `chip_array` 가 원시 값과 같습니다 | 스크립트의 좌표 계산은 이 둘을 쓰지 않습니다. 원시 파일의 die 배열 크기 · 원점 die 와 대조합니다 | wafer 격자가 잘못 그려집니다 |
| 2-2-3 | 항목마다 값의 단위가 맞습니다 | 항목마다 원시 값 하나를 손으로 환산해 적재 값과 비교합니다. 스크립트가 찍는 `info parameter 와 화면 단위` 에서 각도 · 비율 항목이 nm 로 나오면 그 이름을 회신에 적습니다(Home 이 단위 규칙에 더합니다) | 값이 1000배 다르거나 단위가 틀리게 보입니다 |
| 2-2-4 | `meas_condition` · `meas_method` · `object` 값이 01 의 정의와 대응표에 맞습니다 | 원시 조건이 있는 측정 하나를 대조합니다. 숫자로 못 바꾸는 배율 · 전압은 화면에서 `0` 이 됩니다 | 교차 MSR 비교의 호환성 판정이 틀립니다 |
| 2-2-5 | FDC 가 원시 파일의 장비 조건 값이고, AMAT 원문 이름입니다. 원시 파일에 없으면 `{}` 이며 H/W monitor 등 다른 소스에서 채우지 않습니다 | 측정 하나를 원시 파일과 대조합니다 | 없던 장비 상태가 측정과 연결된 것처럼 보입니다 |

## 3. A — 측정 이력 index 점검

### 3-1. mapping

`meas_hist_cdsem` 과 새 index 의 `GET <index>/_mapping` 을 받아 **필드마다 type 과 서브필드를
비교해 차이가 없어야** 합니다(03 의 2절 "mapping 을 그대로 복사"). 일부 필드만 보지 않습니다.
측정 이력 조회는 `full_name` · `fab_name` · `eqp_id` · `lot_id` · `eqp_model_cd` 의 `.keyword` 와
`class_name` · `msr` 등의 부분 일치, 그리고 `timestamp` 의 date type 에 기댑니다. 하나라도 다르면
그 조회가 **에러 없이 빈 결과**를 냅니다. 차이가 있으면 필드 이름만 회신합니다.

### 3-2. 문서 점검 스크립트

첫 slice 의 문서 **전부**를 `[{"_id": ..., "_source": {...}}, ...]` 모양의 JSON 파일로 저장한 뒤,
위 두 줄의 경로와 계열만 바꿔 실행합니다.

```bash
HITS='<hits JSON 파일 경로>'
FAMILY=veritysem   # 또는 provision
.venv/bin/python - "$HITS" "$FAMILY" <<'EOF'
import json, math, re, sys
from collections import Counter
from datetime import datetime

hits = json.load(open(sys.argv[1], encoding="utf-8"))
family = sys.argv[2]
if family not in ("veritysem", "provision"):
    sys.exit("계열은 veritysem 또는 provision 입니다")
n = len(hits)
fails = []
def check(name, bad):
    if bad:
        fails.append(name)
    print(("FAIL " if bad else "ok   ") + f"{name} ({bad}/{n})")

text = lambda v: isinstance(v, str) and v.strip() != ""
count = lambda v: isinstance(v, int) and not isinstance(v, bool) and v >= 0
TS = re.compile(r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$")
def ts(v):
    if not isinstance(v, str) or not TS.match(v):
        return None
    try:
        return datetime.fromisoformat(v)
    except ValueError:
        return None

def has_nan(v):
    if isinstance(v, float):
        return not math.isfinite(v)
    if isinstance(v, dict):
        return any(has_nan(x) for x in v.values())
    if isinstance(v, list):
        return any(has_nan(x) for x in v)
    return False

src = [h.get("_source", {}) for h in hits]
check("문서가 있음", int(n == 0))
for k in ("msr", "eqp_id", "fab_name", "eqp_ip", "lot_id", "recipe_name", "full_name", "class_name"):
    check(f"{k} 가 비어 있지 않은 문자열", sum(not text(s.get(k)) for s in src))
check("_id == _source.msr", sum(h.get("_id") != h.get("_source", {}).get("msr") for h in hits))
check("msr 이 문서 사이에 유일", sum(c - 1 for c in Counter(str(s.get("msr")) for s in src).values()))
check("id · tool_type · vendor_nm · lot_cd 없음", sum(any(k in s for k in ("id", "tool_type", "vendor_nm", "lot_cd")) for s in src))
check("NaN · inf 없음", sum(has_nan(s) for s in src))
check("full_name == recipe_name", sum(s.get("full_name") != s.get("recipe_name") for s in src))
check("class_name == recipe_name 의 마지막 / 앞", sum(s.get("class_name") != str(s.get("recipe_name", "")).rsplit("/", 1)[0] for s in src))
check("timestamp 가 있고 offset 없는 KST 형식", sum(ts(s.get("timestamp")) is None for s in src))

bad_t = bad_m = 0
for s in src:
    # 키가 있으면(null 포함) 형식을 지켜야 합니다. 모르는 시각은 키를 뺍니다.
    bad_t += any(k in s and ts(s[k]) is None for k in ("start_time", "end_time"))
    st, en = ts(s.get("start_time")), ts(s.get("end_time"))
    if st and en:
        sec = (en - st).total_seconds()
        m = s.get("meastime")
        bad_m += sec < 0 or not count(m) or m != int(sec)
    else:
        bad_m += "meastime" in s
check("start_time · end_time 은 형식에 맞거나 키가 없음", bad_t)
check("meastime == end - start(초), 시각 하나라도 없으면 meastime 도 없음", bad_m)

bad_f = 0
for s in src:
    t, f, r = s.get("total_images"), s.get("fail_images"), s.get("fail_ratio")
    ok = count(t) and count(f) and f <= t and isinstance(r, (int, float)) and not isinstance(r, bool) and 0 <= r <= 100
    bad_f += not ok or abs(r - (f / t * 100 if t else 0.0)) > 1e-6
check("0 <= fail_images <= total_images, fail_ratio 가 0~100 백분율", bad_f)
check("align_fail 이 Pass · Fail · NA", sum(s.get("align_fail") not in ("Pass", "Fail", "NA") for s in src))
check("msr_check 가 Yes", sum(s.get("msr_check") != "Yes" for s in src))

bad_k = 0
for s in src:
    d, msr = ts(s.get("timestamp")), s.get("msr")
    if d is None or not text(msr):
        bad_k += 1
        continue
    base = f"amat_sem/{family}"
    day = f"{d:%Y/%m/%d}"
    raw = s.get("minio_msr")
    raw_ok = isinstance(raw, str) and (
        raw == f"{base}/raw_msr/{day}/{msr}.zip"
        or (raw.startswith(f"{base}/raw_msr/{day}/{msr}/") and "/" not in raw[len(f"{base}/raw_msr/{day}/{msr}/"):]
            and raw[len(f"{base}/raw_msr/{day}/{msr}/"):] != ""))
    bad_k += s.get("minio_pkl") != f"{base}/dict_pkl/{day}/{msr}.pkl" or not raw_ok
check("minio_pkl · minio_msr 가 03 의 key 규칙(계열 · KST 날짜 · msr · 파일명)", bad_k)
sys.exit(1 if fails else 0)
EOF
```

`msr_check` 는 원본이 있는 측정만 문서가 되므로(01 의 A 표) 첫 slice 에서는 전부 `Yes` 여야
합니다.

### 3-3. 손으로 봅니다

| 번호 | 확인 | 방법 | 실패 시 증상 |
| --- | --- | --- | --- |
| 3-3-1 | 장비 식별이 접속 host 에서 나왔습니다 | 01 의 join 규칙으로 **접속한 host 에서 기대 `eqp_id` 를 따로 찾고**, 문서의 `eqp_id` · `fab_name` · `fac_id` · `eqp_model_cd` · `eqp_ip` 가 그 명부 행과 같은지 봅니다. Provision 은 data host → `eqp_id` → 명부의 tool IP 순서입니다 | 다른 장비의 측정으로 보이거나 이미지 주소가 틀립니다 |
| 3-3-2 | 측정마다 `recipe_name` 이 그 원시 파일의 recipe 와 같습니다 | 측정 5개를 원시 파일과 대조합니다. 목록 포함률만으로는 두 측정의 recipe 가 뒤바뀐 것을 못 잡습니다 | 교차 MSR 비교가 다른 recipe 를 섞습니다 |
| 3-3-3 | 적재한 `recipe_name` 이 recipe key 의 `recipe_id` 집합에 있습니다 | `v3_df_verity_recipes` / `v3_df_provision_recipes` 와 대조해 비율만 회신합니다 | recipe 현황 화면과 이어지지 않습니다 |
| 3-3-4 | 시각이 실제로 KST 입니다 | 두 계열 모두, 시간대를 아는 원시 시각 하나(예: 장비 화면의 측정 시각)를 적재 값과 비교합니다. VeritySEM 은 추가로 같은 장비 · lot 의 `v3_df_verity_tool_meas` `start_tm` ~ `end_tm` 안에 `timestamp` 가 드는 비율을 셉니다(9시간 밀렸다면 거의 0 입니다). `end_tm` 이 빈 작업은 분모에서 빼고 수를 따로 적습니다 | 화면이 9시간 밀립니다 |
| 3-3-5 | KST 자정 근처 측정의 MinIO 날짜 폴더가 KST 날짜입니다 | 0 시 ~ 9 시 KST 측정 하나의 `minio_pkl` 날짜를 봅니다(3-2 스크립트가 timestamp 와 대조하지만, timestamp 자체가 UTC 면 둘 다 틀린 채 일치합니다) | pickle 을 다른 날짜에서 찾습니다 |
| 3-3-6 | `total_images` · `fail_images` · `align_fail` · 시각이 원시 결과와 같습니다 | pickle 에는 이 값의 근거가 다 있지 않으므로 원시 파일과 대조합니다. 이미지 **장 수** 기준이며 point 수가 아닙니다 | 목록의 측정 상태가 틀립니다 |
| 3-3-7 | 모든 문서의 `minio_pkl` 과 `minio_msr` 객체가 MinIO 에 실제로 있고, 표본의 pickle 이 그 측정의 것입니다 | 첫 slice 의 key 전부를 `stat` 하고, 표본 3개는 pickle 의 `exe_detail_info` 와 원시 파일을 대조합니다 | 스큐보아에서 깨진 행이 되거나 원본 다운로드가 실패합니다 |

## 4. 적재 동작 점검

| 번호 | 확인 | 방법 |
| --- | --- | --- |
| 4-1 | 다시 적재해도 **같은 msr 집합**이 나옵니다 | 하루치를 두 번 돌리고 문서 수가 아니라 `msr` 집합을 비교합니다. 개수가 같아도 하나가 빠지고 하나가 쪼개질 수 있습니다 |
| 4-2 | 늦게 생긴 파일을 잡습니다 | 첫 실행 뒤, checkpoint 와 같은 시각대의 측정 파일이 하나 더 생긴 상태(또는 그 파일을 첫 실행에서 일부러 빼고)로 다시 돌려 정확히 1건만 늘어나는지 봅니다. 다시 훑는 폭을 회신에 적습니다 |
| 4-3 | 실패한 host 는 checkpoint 를 갱신하지 않고, 다른 host 는 계속 진행합니다 | host 하나를 일부 적재한 뒤 실패하게 해서, 그 host 의 cursor 는 그대로이고 다른 host 의 cursor 는 전진하는지 봅니다 |
| 4-4 | 올리는 순서가 원본 → pickle → A 문서입니다 | 원본을 올린 직후, pickle 을 올린 직후에 각각 중단하고 A 문서가 아직 없는지 봅니다. 실행이 끝난 뒤에는 순서가 틀려도 드러나지 않습니다 |
| 4-5 | 변환에 실패한 측정은 문서가 없고 적재기 로그에 원인이 남습니다 | 일부러 깨뜨린 원시 파일 하나를 섞어 돌립니다 |
| 4-6 | 적재한 측정이 원시 측정 단위와 1:1 입니다 | 그날 그 장비 FTP 의 측정 단위 목록과 `msr` 목록을 대조합니다(03 의 5절 확인 1) |
| 4-7 | VeritySEM: `v3_df_verity_tool_meas` 의 lot 작업마다 겹치는 측정이 1건 이상 있습니다 | 03 의 5절 확인 2입니다. 행 수끼리는 비교하지 않습니다 |

## 5. Home 연결 뒤 (03 의 6절이 끝난 다음 회차)

지금 SKEWNONO 의 측정 이력 index 표에는 두 AMAT 계열이 없어, 1 ~ 4 를 통과해도 화면에는 아직
나오지 않습니다. Home 이 연결한 `office_example.py` 를 사용자가 복사한 뒤, 계열마다 첫 slice 의
측정 하나로 아래를 봅니다.

- 스큐보아 측정 목록에서 그 장비 · 날짜 필터로 나옵니다.
- `msr` 전체로 검색하면 정확히 그 측정 하나가 나옵니다.
- 그 측정의 상세(wafer map · 통계)가 열리고, die 칸 위에 측정 점이 놓입니다.

## 6. 회신 답안지

값(실제 lot, 측정값, IP, 사내 경로, 원시 파일 이름)은 적지 않습니다. 번호와 글자 · 숫자로만
답합니다. 오류는 **오류 종류와 한 줄 원인**만 적고 Python 오류 문구를 그대로 옮기지 않습니다(경로나
원시 값이 들어 있을 수 있습니다). 계열마다 V = VeritySEM, P = Provision 으로 따로 답합니다.

```text
[0] 0-1~0-6 중 02 답과 달라진 것: 없음 / 번호와 한 줄
[1] 1-1 pandas 2.x 에서 열림: 예 / 아니오(오류 종류)
    1-2 버전: python _ / numpy _ / pandas _
[2] 2-1 돌린 측정 수: _, FAIL 난 검사 이름: 없음 / 이름 목록(개수 포함)
    2-1 WARN 난 P1 열: 없음 / 열 이름, SKIP 난 측정 수: _
    2-2 실패한 번호: 없음 / 번호 목록
    2-2-3 nm 로 잘못 나온 각도 · 비율 항목: 없음 / 이름=단위 목록
[3] 3-1 mapping 차이: 없음 / 필드 이름
    3-2 FAIL 난 검사 이름: 없음 / 이름 목록(개수 포함)
    3-3 실패한 번호: 없음 / 번호 목록
    3-3-3 recipe_id 집합에 있는 비율: _%
    3-3-4 tool_meas 시각 안에 든 비율(V 만): _% (end_tm 빈 작업 _ 건 제외)
[4] 실패한 번호: 없음 / 번호 목록
    4-2 다시 훑는 폭: _
    4-6 측정 수 / FTP 단위 수: _ / _
    4-7 측정이 겹치는 lot 작업 비율(V 만): _%
    4-5 변환 실패 측정 수와 대표 원인: _
```
