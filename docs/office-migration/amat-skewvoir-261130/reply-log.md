# 회신 기록 — VeritySEM · Provision 스큐보아

Office agent 의 회신을 원문 그대로 남기고, 읽은 방법과 반영한 내용을 함께 적습니다.

| 회신 | 날짜 | 답하는 문서 | 반영 |
| --- | --- | --- | --- |
| 1 | 2026-12-07 | 03 (적재기 출력 규격), 04 (점검표) | 측정 이력 · MSR 부모 조회 연결, 스큐보아 계열 페이지 |
| 2 | 2026-12-23 | 01 의 C (측정 이미지) | VeritySEM · Provision 이미지 연결 |

## 회신 1 — 2026-12-07

### 원문

> AMAT (Verity, Provision) 연동 요청.
>
> 알릴 사항:
> 두 계열의 A 문서와 MinIO 원본, Pickle 저장은 확인했습니다. provision 좌표 수정은 로컬 표본 5/5 통과했고, 운영 반영, 백필 전입니다. VeritySEM Die 경계와 Provision 이미지 파일명은 Office 확인이 남아있습니다.
>
> Office는 오류 CSV의 개별 처리와 기존 ID를 보존하는 Provision 백필을 반영했습니다.
>
> 이번에 요청할 것 to home agent(you):
>
> 1. 공용 측정 이력과 MSR 부모 조회에 meas_hist_veritysem/ meas_hist_provision을 연결해 주세요. 응답에 계열을 구분하고, 상세는 문서의 minio_pkl로 기존 render를 사용해주세요.
> 2. 스큐보아 계열 선택, url, 분석화면에서 veritysem / provision이 유지되게 해 주세요. 계열별 장비, 날짜 필터, 전체 MSR로 정확히 1건 조회, 상세 & 통계를 검증해 주세요.
> 3. 연결 변경을 office_example.py에 반영. mock, 회귀 테스트, 데이터 계약 문서에 반영해주세요. 웨이퍼의 die 위 점 배치는 office 좌표 확인 후 함께 검증하겠습니다.

### 읽은 방법

- "A 문서" 는 03 의 A 층(측정 이력 OpenSearch 문서)입니다. 두 index 가 03 규격대로 적재되었다고
  읽었습니다. 필드 형식의 세부(특히 `msr` 의 실제 모양)는 회신에 없으므로 `OFFICE-VERIFY` 로
  남깁니다.
- "오류 CSV 의 개별 처리" 는 01 의 `msr_check` 규칙(변환 실패 측정은 문서를 만들지 않고 로그에
  남김)을 건별로 적용했다는 뜻으로 읽었습니다.
- "응답에 계열을 구분" 은 측정 이력 row 의 `tool_type` 이 `veritysem` / `provision` 으로 나오는
  것입니다. 계열을 지정하지 않은 조회(msr 조회)에서는 hit 의 index 이름에서 계열을 되찾습니다.
- "계열 선택, url" 은 상단의 계열 전환과 `/ebeam/<계열>/skewvoir` 경로입니다. 예전 코드는 CD-SEM
  이 아닌 계열을 모두 `/ebeam/cd-sem/...` 으로 보냈습니다.

### 반영 (home)

- 측정 이력: `tool_type=veritysem` / `provision` 은 그 계열의 index 만 읽습니다. 계열을 지정하지
  않은 검색은 지금처럼 Hitachi 두 index 만 봅니다 — CD-SEM · HV-SEM 스큐보아와 Recipe 검색의
  측정 이력에 열 수 없는 AMAT 행이 섞이지 않게 하기 위해서입니다.
- msr 조회(측정 이력 · 측정 파일 부모 문서)와 H/W 시각 창 조회는 네 index 를 모두 봅니다. 측정
  파일 상세는 문서의 `minio_pkl` 로 기존 경로를 그대로 씁니다.
- Recipe 현황 · 불량 이슈 등 Hitachi 전용 화면과 기준 날짜(anchor)는 바꾸지 않았습니다.
- 스큐보아: `/ebeam/veritysem/skewvoir`, `/ebeam/provision/skewvoir` 화면과 상단 탭을 열었습니다.
  AMAT 화면의 검색 · 장비 목록은 그 계열로 고정되고, 분석 화면 URL 도 그 계열을 유지합니다.
- mock: 두 계열의 측정 이력을 기존 행과 따로 만들어 붙였습니다(기존 행은 그대로).
- 데이터 계약 문서: `docs/datatables/veritysem/meas_hist.txt` (두 계열을 한 문서에).

- 확인 요청: [05-home-connection-check.md](05-home-connection-check.md) 로 보냈습니다.
- 함께 반영(사용자 결정 2026-12-07): 분석 화면이 직접 고른 측정을 30일 측정 이력에서만 찾아
  31~60일 전 측정이 비교에서 빠지던 것을, 모든 계열에서 msr 로 따로 찾도록 고쳤습니다.

### 남은 것

- 이미지(C 층): 회신 2 에서 연결했습니다.
- 웨이퍼 die 위 점 배치: Provision 좌표 수정의 운영 반영 · 백필 뒤 함께 검증합니다.
- VeritySEM die 경계: office 확인 대기.

## 회신 2 — 2026-12-23 (측정 이미지)

### 원문

> VeritySEM: 적재된 Jpeg 파일명은 정상. "/" 가 든 class_name 때문에 API가 400을 반환하고, FTP
> 어댑터는 hitach 전용임. 검증을 풀지 말고 서버에서 측정 장비 정보로
> `<output_path>/<recipe parent>/Images/<run>/<filename>`을 해석할 것. 장비 3대에서 실제 JPEG 확인.
>
> Provision: office 패치가 df_result_data.provision_image_refs에 (TIFF 파일명, 이미지 ID)를 보존함.
> data_ip의 spreadsheet 옆 Images에서 Tiff 확인. ID에 대응하는 프레임만 WebP로 변환하고, 캐시 키는
> MSR + TIFF + ID로 구분할 것. 수 GB Tiff를 요청마다 내려받거나 메모리에 통째로 올리지 말 것. ID만
> 있으면 데이터는 파일명을 추측하지 말 것.
>
> office 패치는 아직 미배포. 기존 pickle에는 새 필드가 없으므로 과거 데이터는 별도 재처리 필요

Home 의 질문에 대한 답:

> (이미지 ID ↔ 프레임) 1부터 시작. 장비 2대에서 tiff 3개를 받아 확인해보니, tiff는 각각 840, 640,
> 640 페이지였고, csv의 id는 모두 1~N이었습니다. 별도 이미지 id 태그는 발견되지 않았음. 틀리다고 다른
> 프레임으로 대체하지 말 것.
>
> (refs 모양) 튜플의 튜플. 안쪽 튜플은 tiff 파일명 :str, 이미지 ID :int
>
> (run 폴더) recipe parent는 class_name 입니다. run은 KLA 파일명 전체와 같은 게 아닙니다. Images/
> 바로 아래에서 원본 KLA 파일명의 `YYYYMMDD_HHMMSS_` 접두사가 같은 디렉터리 하나를 찾으면 됩니다.
> 슬롯 번호로 폴더명을 조립하지 말고, 검색 결과의 timestamp가 아닌 원본 KLA 파일명에서 접두사를
> 뽑으세요. 전부 일치했고 중복 0입니다.

### 읽은 방법

- 답의 예시에서 KLA 는 `DI/S2/CWE`, 이미지는 `DI/S2/CWD` 로 적혀 있었습니다. "recipe parent 는
  class_name" 이라는 설명에 따라 같은 폴더(`CWE`)로 읽었습니다.
- "spreadsheet 옆 Images" 는 `Spreadsheet` 폴더의 옆으로 읽고, 거기 없으면 그 안의 `Images` 를
  봅니다. 파일명이 정확히 같아야 하므로 다른 wafer 가 나오지 않습니다.

### 반영 (home)

- `backend/msr_image/MIGRATION.md` 의 AMAT 절에 규칙과 Office 적용 순서를 적었습니다.
- 이 폴더의 05 번 2-14(이미지가 표시되지 않음)는 이 반영 뒤에는 "이미지가 표시됨" 이 기대값입니다.
