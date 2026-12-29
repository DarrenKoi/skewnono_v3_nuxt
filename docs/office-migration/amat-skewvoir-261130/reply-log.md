# 회신 기록 — VeritySEM · Provision 스큐보아

Office agent 의 회신을 원문 그대로 남기고, 읽은 방법과 반영한 내용을 함께 적습니다.

| 회신 | 날짜 | 답하는 문서 | 반영 |
| --- | --- | --- | --- |
| 1 | 2026-12-07 | 03 (적재기 출력 규격), 04 (점검표) | 측정 이력 · MSR 부모 조회 연결, 스큐보아 계열 페이지 |
| 2 | 2026-12-23 | 01 의 C (측정 이미지) | VeritySEM · Provision 이미지 연결 |
| 3 | 2026-12-28 | 01 의 C (측정 이미지) | VeritySEM 이미지 폴더, 이미지 전용 실행 |
| 4 | 2026-12-28 | Home 의 질문 (FDC 화면) | VeritySEM · Provision 에 FDC 없음 |
| 5 | 2026-12-28 | Home 의 질문 (FDC 화면) | FDC 경고 로그와 탭 제거 |
| 6 | 2026-12-29 | 01 의 C (측정 이미지), 03 (적재기 출력 규격) | Provision 사이트 TIFF, `-999`, CD 판정 |
| 7 | 2026-12-29 | 회신 6 의 pickle 모양 (Labels Legend) | 합의된 key 이름을 명세와 mock 에 기록 |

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

## 회신 3 — 2026-12-28 (VeritySEM 이미지 폴더, 이미지 전용 실행)

사용자가 전달한 요청입니다.

### 원문

> VeritySEM이 skewvoir/analysis에서 문제가 있음.
>
> 1. 이미지 경로 수정. msr_image에서 verity_report_dir이 있으면 장비의 output_path 아래에서 Reports의
>    형제인 Image를 조회해 주세요. 실행 폴더는 기존 KLA 파일명의 타임스탬프 접두사로 찾습니다. 기존
>    문서에 새 필드가 없고 class_name 경로 조회가 실패하면, 원본 KLA 헤더의 PROCESS_DEVICE와 LAYER로
>    경로를 복원해 주세요.
> 2. 이미지 전용 표시와 CD 집계 처리. msr_file이 부모 문서 (opensearch: meas_hist_veritysem)에서
>    verity_image_only를 읽도록 하고, 값이 true 인 실행은 스큐보아의 CD 통계와 차트에서 제외해 주세요.
>    갤러리는 좌표와 JPEG 참조로 표시합니다. 필드가 없으면 미확정으로 처리하고 기존 CD 동작을 적용합니다.
>    이미지 전용 판정은 office의 스케줄러가 담당합니다.
> 3. 회귀 검증. JPEG 목록과 미리보기가 열리는 지, 플래그가 있는 실행에서 CD 통계 없이 갤러리가
>    표시되는지, 일반 VeritySEM의 CD와 이미지가 정상인지 확인해 주세요.

추가 설명:

> verity_report_dir이 없으면 기존 이미지 경로 조회 사용. verity_image_only가 없으면 미확정으로 둡니다.
> 새로 수집되는 경우에 대해서 두 필드가 적용되고 있기 때문.

### 읽은 방법

- "Reports의 형제인 Image" 는 회신 2 에서 확인된 폴더 이름 `Images` 로 읽었습니다.
- 회신 2 의 예시에서 KLA 는 `CWE`, 이미지는 `CWD` 폴더로 적혀 있던 것을 오타로 읽었습니다. 이번
  요청을 보면 `class_name` 과 실제 폴더가 다른 측정이 있다는 뜻이었을 수 있습니다.
- 추가 설명은 처음 요청의 KLA 헤더 복원을 거두는 말이 아니라고 읽었습니다. 필드가 없으면 기존 경로를
  쓰고, 그 조회가 실패할 때만 헤더를 봅니다.

### 반영 (home)

- 규칙은 `backend/msr_image/MIGRATION.md` 의 AMAT 절과 `backend/msr_file/MIGRATION.md` 의 Status 에
  있습니다. 필드는 `docs/datatables/veritysem/meas_hist.txt` 에 적었습니다.
- Office 에서는 `msr_file` 과 `msr_image` 의 `office.py` 를 함께 갱신해야 합니다.

## 회신 4 — 2026-12-28 (FDC 화면)

이미지 전용 실행의 FDC 분석 화면을 열어 둘지 물은 데 대한 사용자의 답입니다.

### 원문

> FDC 화면은 열어 두고, 작업 폴더와 브랜치 삭제해줘
>
> 그런데, 스큐보아 /anaylsis에 veritysem과 provision은 fdc 정보가 없는 걸로 알고 있어.

### 반영 (home)

- 이미지 전용 실행에서도 FDC 분석 화면이 열리게 했다가, 회신 5 에 따라 탭을 숨기는 것으로 바꿨습니다.
- mock 은 VeritySEM · Provision 측정에 FDC 를 만들지 않습니다. 실제 pickle 에서 `fixed_fdc` 와
  `dynamic_fdc` 가 비어 있는지는 OFFICE-VERIFY 입니다. `docs/datatables/hitachi/msr_file_pickle.txt`
  에 적었습니다.

## 회신 5 — 2026-12-28 (FDC 경고 로그와 FDC 탭)

### 원문

> VeritySEM, Provision은 그 경고 로그 안 남게 수정해줘
>
> VeritySEM과 Provision은 MSR에 FDC가 없으므로 FDC 탭을 숨겨줘.

### 반영 (home)

- `msr_file` office adapter 는 이 두 계열에서 `dynamic_fdc keys do not match the row sequences` 경고를
  남기지 않습니다. Hitachi 는 그대로 남깁니다. `office.py` 를 갱신해야 적용됩니다.
- 스큐보아 분석에서 이 두 계열은 FDC 분석 탭이 없습니다. `view=fdc` 링크는 측정 개요로 열립니다.

## 회신 6 — 2026-12-29 (Provision 사이트 TIFF, -999, Labels Legend)

사용자가 전달한 요청입니다.

### 원문

> Provision skewvoir에서 provision pickle에 exe_detail_info.provision_results_image_path (실행 UNC)와
> df_result_data.provision_image_site_path(행별 상대 경로)를 추가했어.
> provision_image_refs가 비어있고 두 경로가 있으면, 검증된 FTP 경로로 변환해 해당 사이트의 TIFF목록을
> 보여주세요. IMASGELIST 숫자는 페이지 번호로 쓰지 마세요.
>
> 기존 Provision pickle의 -999는 집계에서 제외해주세요.
>
> 사내 데이터 수집을 할 때 provision csv의 Labels Legend를 파싱해 DM 열별 측정명, 속성명, 측정 유형을
> pickle에 넣는 방식으로 진행하겠다. 너 (home agent)는 fixture로 DM000의 의미를 메타데이터에서 읽고,
> Dimesion만 CD 집계에 포함해 주세요. Legend가 없는 기존 것은 CD 여부를 미확인으로 처리해 주세요.

추가 회신(같은 날):

> office에서 검증한 매핑
> UNC \\서버\data3\WaferResults\...\Images -> FTP /R_Drive/WaferResults/.../Images. FTP 접속 대상은
> UNC의 서버 주소 대신 장비 목록의 확인된 data_ip.
>
> 드라이브는 장비별로 하나로 고정하지 않고, 실행마다 ResultsImagePath의 UNC 공유명을 읽어 결정해 주세요.
> 확인된 규칙은 data1/2/3/4 -> P/Q/R/S_Drive입니다. 공유명은 Data2, data 2도 같은 값으로 처리하고, FTP
> 루트는 장비 목록에 보이는 실제 대소문자를 사용해 주세요. 사이트 한 곳에 TIFF가 271개인 표본도
> 있었습니다.

### 읽은 방법

- "Legend가 없는 기존 것은 미확인" 은 회신 3 의 `verity_image_only` 와 같은 뜻으로 읽었습니다. 값은
  예전처럼 집계하고, 화면에 "CD 여부 미확인" 을 표시합니다. 기존 pickle 의 `-999` 를 집계에서 빼 달라는
  요청도 기존 pickle 을 계속 집계한다는 뜻입니다.
- "장비 목록에 보이는 실제 대소문자" 는 장비 명부의 `spreadsheet_path` 로 읽었습니다. 명부에는 드라이브가
  하나만 보이므로 나머지 드라이브도 같은 표기(`/p_drive` 이면 `/r_drive`)로 봅니다. `OFFICE-VERIFY` 입니다.
- TIFF 에 페이지가 둘 이상이면 어느 페이지인지 알려 주는 값이 없으므로 열지 않습니다.

### 적재기에 요청하는 pickle 모양

Legend 를 넣을 key 이름은 회신에 없어 Home 이 정했습니다. 이름이 다르면 모두 미확인으로 나옵니다.

```python
payload["exe_detail_info"]["provision_dm_labels"] = {
    "DM000": {"measurement_name": "...", "attribute_name": "...", "measurement_type": "Dimension"},
    "DM001": {"measurement_name": "...", "attribute_name": "...", "measurement_type": "..."},
}
```

key 는 `df_result_data` 의 `parameter` 값과 글자가 같아야 합니다.

### 반영 (home)

- 규칙은 `backend/msr_file/MIGRATION.md` 의 Status 와 `backend/msr_image/MIGRATION.md` 의 AMAT 절에, 필드는
  `docs/datatables/hitachi/msr_file_pickle.txt` 에 있습니다.
- Office 에서는 `msr_file` 과 `msr_image` 의 `office.py` 를 함께 갱신해야 합니다.

## 회신 7 — 2026-12-29 (Labels Legend 의 pickle 모양 확정)

### 원문

> 전달 완료. Legend 원하는 방식으로 진행하기로 했어.

### 읽은 방법

- 회신 6 의 "적재기에 요청하는 pickle 모양" 을 그대로 쓴다는 뜻으로 읽었습니다. key 는
  `exe_detail_info["provision_dm_labels"]` 이고, 열마다 `measurement_name`, `attribute_name`,
  `measurement_type` 을 넣습니다.
- 적재가 끝났다는 회신은 아닙니다. 적재된 pickle 의 확인은 남아 있습니다(`OFFICE-VERIFY`).

### 반영 (home)

- 코드는 이미 이 모양을 읽으므로 바뀌지 않았습니다. `docs/datatables/hitachi/msr_file_pickle.txt` 와
  `backend/msr_file/providers/mock.py` 의 설명에 합의된 이름임을 적었습니다.
