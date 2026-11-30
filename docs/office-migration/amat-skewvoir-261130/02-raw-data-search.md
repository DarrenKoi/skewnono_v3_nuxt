# 02. 원시 데이터 찾기 — 작업과 답안지

[01-skewvoir-fields.md](01-skewvoir-fields.md) 의 P0 · P1 칸을 원시 파일의 어느 값으로 채울 수
있는지 확인합니다. **읽기만 합니다.** FTP 에는 목록(LIST)과 내려받기(RETR)만 보냅니다.

## 1. 먼저 받아 둘 것

`main` 을 다시 받습니다. 이 회차의 스크립트 `scripts/probes/probe_amat_raw_layout.py` 가 들어
있습니다. FTP 접속 화면(`/ebeam/<계열>/tool-files`)이 사무실에서 VeritySEM · Provision 장비에
접속되는 상태여야 합니다 — 스크립트가 그 화면과 같은 계정 · host 조회를 씁니다.

## 2. 작업

### 작업 1. 폴더 구조 보기

저장소 루트에서 실행합니다.

```bash
python -m scripts.probes.probe_amat_raw_layout
```

계열마다 접속되는 장비 한 대를 골라, 아래 시작 경로에서 최신 하위 폴더 2개씩 3단계까지
내려가며 폴더 수 · 파일 수 · 확장자를 찍습니다.

| 계열 | host | 시작 경로 | 근거 |
| --- | --- | --- | --- |
| VeritySEM | tool (= data) | `/D_Drive/Output` | `v3_df_verity_hosts.output_path` |
| VeritySEM | tool | `/C_Drive/Veridity/Reports` | `v3_df_verity_hosts.veridity_path` |
| Provision | data | 명부의 `spreadsheet_path` | `v3_df_provision_hosts` |
| Provision | data, tool | `/I_Drive`, `/D_drive` | 2026-10-14 회신 |

시작 경로마다 명부에서 그 경로에 맞는 상태가 `On` 인 장비(Output · Provision data 는
`data_available`, Veridity 는 `veridity`, Provision tool 은 `tool_available`)를 최대 3대 시도하고,
열리는 첫 장비에서 멈춥니다. 출력은 시작 경로 기준 상대 경로이며 숫자가 든 조각은 `<n>` 으로
가립니다.

`FAIL 550` 은 경로가 없을 때와 **권한이 없을 때 모두** 나옵니다. 550 만으로 "없음" 으로 확정하지
말고, FTP 접속 화면에서 상위 폴더를 열어 그 이름이 보이는지 확인합니다.

### 작업 2. 표본 파일 내려받기

작업 1 에서 측정 결과로 보이는 곳이 나오면 저장합니다.

```bash
python -m scripts.probes.probe_amat_raw_layout --save 3
```

폴더마다 20 MB 이하 파일 중 최신 3개를 `var/amat_skewvoir_samples/<계열>_<host>_<eqp_id>/<시작 경로 이름>/<시작
경로 아래 상대 경로>` 에 저장합니다(폴더가 달라도 같은 이름의 파일이 덮이지 않습니다). `var/` 는 gitignore 대상입니다. **이 파일은 사내 데이터이므로 커밋하지 않습니다.**
더 깊이 봐야 하면 `--depth 5 --width 3` 처럼 늘립니다.

### 작업 3. 표본 파일 읽기

저장한 파일을 열어 아래를 확인합니다. 바이너리면 확장자와 앞 16바이트(hex)만 봅니다.

1. **측정 1회의 단위** — 파일 하나인지 폴더 하나인지, 그 이름이 어떤 조각으로 이루어지는지
   (날짜 · recipe · lot · wafer · slot · 일련번호 등). 장비가 달라도 같은 이름이 나올 수 있는지.
2. **형식** — CSV / 탭 구분 텍스트 / XML / `key=value` / 바이너리 중 무엇인지, 머리말(header)
   블록과 표(table) 블록이 나뉘는지.
3. **측정값 표** — 1행이 무엇인지(point 1개, point × 항목 1개, die 1개), 열 이름 목록.
4. **위치** — die index(열 · 행)와 stage 좌표가 있는지, 좌표 단위(nm / µm / mm). 좌표 원점이
   wafer 중심인지 모서리인지, Y 축이 위로 증가하는지. die index 가 배열의 절대 index 인지 원점
   die 기준 상대값(원점 = `0,0`, 음수 있음)인지.
5. **wafer 배치** — die pitch, die 배열 크기, wafer 지름, 원점 die 가 머리말에 있는지.
   die index 가 없다면 stage 좌표와 pitch · 원점으로 계산할 수 있는지.
6. **식별 · 시각** — lot_id, wafer_id, slot, recipe 문자열, 시작 · 종료 시각과 그 형식.
   recipe 문자열이 recipe key(`v3_df_verity_recipes` / `v3_df_provision_recipes`)의
   `recipe_id` 와 **글자 그대로** 같은지.
7. **이미지** — 측정 point 이미지가 같은 폴더에 있는지, 다른 경로인지, 없는지. 확장자. 측정값
   표에 이미지 파일명 열이 있는지.
8. **alignment · score** — alignment 결과(성공/실패, offset, score)와 point 별 측정 score.
9. **장비 조건** — 가속 전압, 배율, 빔 전류 등 장비 상태 값이 측정 1회 단위 또는 point 단위로
   있는지.
10. **VeritySEM Veridity `Reports`** — 측정 1회마다 하나씩 생기는 결과인지, 다른 성격의 파일인지.
11. **Provision** — `spreadsheet_path` 의 CSV(wafer 단위)와 `/I_Drive` · `/D_drive` 의 결과가 같은
    측정의 다른 형태인지, 이미지는 어느 host 에 있는지.

VeritySEM 은 확인한 측정 1회의 lot · 시각을 `v3_df_verity_tool_meas` 의 행과 맞춰 봅니다
(같은 `eqp_id` · `lot_id` 에 `start_tm` ~ `end_tm` 이 겹치는 행이 있는지). lot 작업 1건에 측정이
몇 건 대응하는지(예: wafer 마다 1건)도 적습니다. 맞으면 그 key 가 lot 작업 단위 누락 점검의
기준이 됩니다.

## 3. 답안지

값(실제 lot, 측정값, IP, 사내 경로 전체)은 적지 않습니다. 열 이름과 형식, 글자 답만 적습니다.
경로는 `<date>/<recipe>/<lot>` 처럼 자리 이름으로 적습니다.

### 글자로 답하는 질문 (계열마다 V = VeritySEM, P = Provision 으로 따로 답합니다)

**A. 측정 1회는 무엇입니까.**
1. 파일 1개 → 이름 모양 한 줄
2. 폴더 1개 → 폴더 이름 모양 한 줄, 안의 파일 종류
3. 한 파일에 여러 측정이 이어 붙음
4. 찾지 못함

**B. 결과 파일 형식은 무엇입니까.**
1. CSV · 탭 텍스트 (머리말 없음)
2. CSV · 탭 텍스트 (머리말 블록 + 표 블록)
3. XML
4. `key=value` · INI
5. 바이너리 · 기타 → 확장자

**C. 측정값 표의 1행은 무엇입니까.**
1. point × 항목 1개 (항목이 행으로 늘어남)
2. point 1개 (항목이 열로 늘어남)
3. die 1개
4. 표가 없음

**D. 위치 정보는 무엇이 있습니까.**
1. die index + stage 좌표
2. stage 좌표만
3. die index 만
4. 없음
→ 좌표 단위 한 단어(nm / um / mm), 원점 한 단어(center / corner / 모름),
die index 기준 한 단어(abs / rel / 모름)

**E. wafer 배치(die pitch · 배열 · wafer 지름 · 원점)가 있습니까.**
1. 전부 있음
2. 일부 있음 → 있는 것 나열
3. 없음

**F. 시작 · 종료 시각이 있습니까.**
1. 둘 다 있음 → 형식 한 줄(예: `YYYY/MM/DD HH:MM:SS`), 시간대(KST / UTC / 모름)
2. 하나만 있음 → 어느 것
3. 파일 수정 시각뿐임

**G. recipe 문자열이 recipe key 의 `recipe_id` 와 글자 그대로 같습니까.**
1. 같음
2. 조각은 같으나 구분자 · 순서가 다름 → 차이 한 줄
3. 다른 이름 체계임
4. recipe 정보가 없음

**H. 측정 point 이미지는 어디에 있습니까.**
1. 결과와 같은 폴더 → 확장자
2. 다른 경로 → 경로 모양 한 줄, host(tool / data)
3. 없음
4. 모름

**I. 표에 이미지 파일명 열이 있습니까.**
1. 있음 (point 와 이미지가 이어짐)
2. 없음 (파일명 규칙으로만 이어짐) → 규칙 한 줄
3. 이미지 없음

**J. alignment 결과와 point score 가 있습니까.**
1. 둘 다
2. alignment 만
3. score 만
4. 없음

**K. 장비 조건 값이 있습니까.**
1. 측정 1회 단위로 있음
2. point 단위로 있음
3. 둘 다
4. 없음

**L. (V 만) Veridity `Reports` 는 무엇입니까.**
1. 측정 1회마다 하나인 결과 리포트
2. recipe · 설정 관련 파일
3. 다른 것 → 한 줄
4. 모름

**M. (V 만) 측정 1회가 `v3_df_verity_tool_meas` 의 행과 맞습니까.**
1. 맞음 (lot · 장비 · 시각이 겹침) → lot 작업 1건당 측정 수
2. 일부만 맞음 → 짐작 한 줄
3. 맞지 않음

**N. (P 만) spreadsheet CSV 와 `/I_Drive` · `/D_drive` 의 관계는 무엇입니까.**
1. 같은 측정의 다른 형태 (CSV = 요약, 드라이브 = 원본)
2. 서로 다른 데이터
3. 드라이브 쪽은 측정 결과가 아님
4. 모름

**O. 적재기는 어디에 만들 수 있습니까.**
1. 기존 Hitachi 측정 이력 scheduler 에 계열을 더함
2. AMAT recipe key 를 만드는 정기 작업 옆에 새로 만듦
3. 다른 곳 → 한 줄
4. 모름

### 열 이름 목록

계열 · 파일 종류마다 한 줄씩, 머리말 key 와 표의 열 이름을 원문 그대로 적습니다(값 없이).

```text
V 머리말: <key>, <key>, ...
V 표:     <열>, <열>, ...
P 머리말: <key>, <key>, ...
P 표:     <열>, <열>, ...
```

### 회신 양식

작업 1 출력은 `<n>` 으로 가린 그대로 옮기되, 숫자가 없는 조각에 recipe · lot · 장비 이름이
남아 있으면 `<recipe>` · `<lot>` · `<eqp>` 로 바꿉니다.

```text
작업 1 출력 (== 줄과 그 아래 들여쓴 줄, 가린 상태)
V: A B C D(단위 원점 기준) E F G H I J K L M
P: A B C D(단위 원점 기준) E F G H I J K N
O
열 이름 목록
```
