# AMAT 스큐보아 Office 지시서 검토

대상은 `1992db75`입니다. VeritySEM lot 작업 스키마는 `work/recipe-usage-v2`의 `beba8e8d`를 대조했습니다. Office FTP·Redis·OpenSearch·MinIO에는 접속하지 않았습니다.

## blocker

- `docs/office-migration/amat-skewvoir-261130/01-skewvoir-fields.md:53` · `docs/office-migration/amat-skewvoir-261130/03-loader-spec.md:49` — 좌표를 nm로 바꾸는 것만으로는 wafer map이 맞지 않습니다. 300 mm wafer에서 중심 원점의 `0,0`을 그대로 저장하면 화면은 두 축에서 반지름을 빼서 `(-150,-150) mm`에 찍습니다. `chip_number`도 배열의 절대 인덱스를 넣으면 틀립니다. 화면은 이미 원점 die에 상대적인 인덱스로 계산하며 `map_origin`을 빼 주지 않습니다. 02에서 원점과 축 방향을 확인하고, 코너 원점의 stage 좌표와 원점 die 기준 상대 인덱스로 변환해야 합니다. 01의 84–85행과 달리 stage 좌표만 있는 결과도 측정점을 그릴 수 없습니다. 점 생성은 유효한 `chip_number`를 함께 요구합니다. 근거는 `frontend/app/utils/waferGeometry.ts:5–15,32–34,79–94`, `frontend/app/utils/waferPoints.ts:56–59`입니다.
- `docs/office-migration/amat-skewvoir-261130/01-skewvoir-fields.md:26` · `:74` — `full_name`에 원문을 보존해도 교차 MSR 비교는 마지막 조각만 봅니다. 예를 들어 `FI/S2/POM/COMMON`과 `FI/S3/OTHER/COMMON`은 둘 다 pickle의 `recipe_name=COMMON`이 됩니다. 단위·방법·배치가 같으면 서로 다른 recipe를 한 비교 그룹에 넣습니다. Home 후속 작업에 비교와 그룹 키가 AMAT의 전체 recipe ID를 사용하도록 명시해야 합니다. 근거는 `frontend/app/utils/skewvoirAnalysis/compatibility.ts:87–94,173–192`입니다.
- `docs/office-migration/amat-skewvoir-261130/03-loader-spec.md:38` — 결측을 일괄적으로 `""`·`0`·`"NA"`로 채우면 시작 시각이 없는 결과에서 문제가 생깁니다. 02의 F-2가 허용하는 종료 시각만 있는 측정에 `start_time=""`을 쓰면 일반 date 매핑은 문서를 거절합니다. `meastime=0`으로 대체하면 `value_count(meastime)` 분모에도 포함되어 이후 TAT 평균이 낮아집니다. 모르는 시작·종료 시각과 소요 시간은 생략하고, 가능한 대표 시각만 `timestamp`에 넣도록 규칙을 명시해야 합니다. 근거는 `docs/datatables/hitachi/meas_hist.txt:28–36,156–182`, `backend/ebeam/recipe_tat/providers/office_example.py:315–336`입니다.
- `docs/office-migration/amat-skewvoir-261130/03-loader-spec.md:89` — 01이 예고한 이미지 경로 분기를 office provider에만 추가하면 `class_name=FI/S2/POM`은 여전히 목록·단건·일괄 다운로드에서 HTTP 400입니다. 라우트가 provider를 부르기 전에 슬래시를 거부합니다. Home 작업에 화면의 class 이름과 이미지 요청·캐시에서 쓰는 안전한 식별자를 분리하는 변경까지 명시해야 합니다. 근거는 `backend/msr_image/routes.py:123–126,149–156,303–309`, `backend/msr_image/paths.py:11–29`입니다.

## should

- `docs/office-migration/amat-skewvoir-261130/01-skewvoir-fields.md:35` — `total_images`·`fail_images`를 point 수로 채우면 이미지 실패율이 달라집니다. 예를 들어 두 point 중 하나에 이미지 3장이 필요하고 그중 한 장만 실패했으며 다른 point는 한 장이 성공했다면, 이미지 기준은 1/4이고 실패 point를 세면 1/2입니다. 이미지 수를 확인할 수 없으면 분모를 0으로 두어 화면에서 미평가로 처리하고, 분모가 0이면 나눗셈을 건너뛰어야 합니다. 근거는 `docs/datatables/hitachi/meas_hist.txt:103–105`, `docs/datatables/hitachi/msr_file_pickle.txt:172–186`, `frontend/app/utils/skewvoirAnalysis/cdu.ts:183–197`입니다.
- `docs/office-migration/amat-skewvoir-261130/01-skewvoir-fields.md:57` — `cd_value`를 항상 nm로 설명하면 `SIDEWALL_ANGLE` 같은 값의 단위 처리가 틀립니다. 이 값은 도 단위로 공급해야 하며, 변환되지 않은 AMAT 전용 각도·비율 이름은 현재 기본값인 nm로 표시될 수 있습니다. 66–68행의 단위 조사와 함께 파라미터별 값의 단위를 규격에 명시해야 합니다. 근거는 `docs/datatables/hitachi/msr_file_pickle.txt:82–106`, `backend/msr_file/providers/mock.py:400–434`입니다.
- `docs/office-migration/amat-skewvoir-261130/01-skewvoir-fields.md:31` — Hitachi의 `msr_check`는 MSR 원본 존재 여부입니다. AMAT에서 pickle 업로드 성공을 그대로 `Yes`로 쓰면, 원본이 없는 파생 pickle도 통과로 취급되고 화면의 MSR 판정에 합격으로 표시됩니다. AMAT 값의 기준을 명시하고, 원본이 존재하나 변환이 실패한 경우는 적재 상태로 따로 다뤄야 합니다. 근거는 `docs/datatables/hitachi/meas_hist.txt:84–101`, `frontend/app/utils/skewvoirAnalysis/cdu.ts:153–164`입니다.
- `docs/office-migration/amat-skewvoir-261130/01-skewvoir-fields.md:38` · `docs/office-migration/amat-skewvoir-261130/03-loader-spec.md:33` — 현재 office 자유 검색은 `search_all`을 조회하지 않습니다. 예를 들어 `search_all`의 재료인 `idp_name`에만 있는 단어를 넣으면 wildcard 필드를 적재했더라도 결과가 없습니다. 현재 동작인 개별 `.keyword` 부분 일치와 `_id` 완전 일치를 문서에 적고, `search_all`을 소비할 계획이면 조회 변경을 포함해야 합니다. 근거는 `backend/meas_hist/opensearch_query.py:27–40`, `backend/meas_hist/providers/office_example.py:298–308,341–357`입니다.
- `docs/office-migration/amat-skewvoir-261130/03-loader-spec.md:12` · `:88` — 저장소의 물리 경로와 A 문서의 키를 구분해야 합니다. 예시의 `2067928/amat_sem/…`을 `minio_pkl`이나 `minio_msr`에 넣으면 현재 reader가 기본 prefix를 다시 붙여 `2067928/2067928/amat_sem/…`을 조회합니다. A에는 두 필드 모두 `amat_sem/…`을 저장해야 합니다. 현재 reader는 저장된 키를 사용하므로 계열별 MinIO 경로 분기 없이 이 키를 처리합니다. 근거는 `backend/msr_file/providers/office_example.py:164–179,225–238`, `minio_handler/base.py:199–204`입니다.
- `docs/office-migration/amat-skewvoir-261130/03-loader-spec.md:13` — 원본 key가 계열·날짜·basename으로만 정해져 같은 날 같은 계열의 두 측정이 `result.csv`를 쓰면 뒤의 원본이 앞의 원본을 덮습니다. 두 측정의 `msr`과 pickle이 달라도 다운로드는 동일한 파일을 반환합니다. 원본 key에 `msr`을 포함해야 합니다. 근거는 `backend/msr_file/providers/office_example.py:221–238`입니다.
- `docs/office-migration/amat-skewvoir-261130/03-loader-spec.md:64` · `:70` — host당 마지막 측정 시각만 남기고 이후 값만 읽으면 같은 시각의 늦은 파일이 누락됩니다. 예를 들어 `09:10:00`의 첫 파일을 적재한 뒤 같은 기록 시각으로 두 번째 wafer 파일이 들어오면 다음 실행에서 제외됩니다. host별로 성공한 범위를 기록하고 경계 시각을 재조회해 안정적인 `msr`로 중복을 제거해야 합니다.
- `docs/office-migration/amat-skewvoir-261130/03-loader-spec.md:78` · `docs/office-migration/amat-skewvoir-261130/README.md:43` — 첫 slice의 MSR 수를 VeritySEM lot 작업의 행 수에 직접 대조할 수 없습니다. 한 lot 작업이 wafer MSR 세 건을 만들면 정상 적재도 3 대 1입니다. Key 5의 `start_tm/end_tm`이 offset 없는 KST인지도 가정이며, `dt`의 기준과 `lot_id` 형식은 아직 확인 대상입니다. lot·장비·시각으로 연결해 작업 단위 커버리지를 검증하고, MSR 적재 수는 원시 측정 단위 수와 대조해야 합니다. 근거는 `work/recipe-usage-v2:docs/datatables/veritysem/recipe_usage.txt:175–193`입니다.
- `docs/office-migration/amat-skewvoir-261130/README.md:38` · `scripts/probes/probe_amat_raw_layout.py:78` — 전 장비에 Veridity Reports 경로가 있는 것처럼 적었지만, VeritySEM 9대는 경로가 비어 있습니다. 첫 `data_available=On` 행에 Reports가 없으면 다른 장비에 존재해도 probe가 실패합니다. Provision tool 대상에서도 첫 행이 `data_available=On, tool_available=Off`이면 뒤에 tool 접속이 되는 행이 있어도 시도하지 않습니다. Output, Reports, Provision tool·data 각각에 해당하는 상태로 고르고, 후보 접속이 실패하면 다음 후보를 시도해야 합니다. 근거는 `docs/datatables/veritysem/verity_hosts.txt:33–46`, `backend/sem_list/providers/office_example.py:265–289,316–335`입니다.
- `scripts/probes/probe_amat_raw_layout.py:56` · `:60` — `--save 3`이 큰 파일을 제외하기 전에 세 개를 자릅니다. 최신 세 개가 20 MiB를 넘으면 바로 다음에 적격 CSV가 있어도 저장하지 않습니다. 또 서로 다른 폴더의 `result.csv` 두 개는 같은 로컬 파일에 써서 하나가 사라집니다. 크기 조건을 적용한 뒤 최신 순으로 고르고, 저장 위치에 출처 폴더를 포함해야 합니다. 두 동작을 가짜 FTP와 메모리 저장소로 재현했습니다.
- `scripts/probes/probe_amat_raw_layout.py:48` · `:65` — 직접 연결에서 첫 번째 하위 폴더가 LIST 5,000줄 제한을 넘으면 클라이언트가 연결을 폐기합니다. `_walk`는 실패를 출력하고 반환하지만 상위 루프는 같은 연결로 다음 폴더를 읽으므로, 정상 폴더까지 실패로 기록됩니다. 연결을 폐기하는 오류 뒤에는 새 연결로 다음 폴더를 검사해야 합니다. 근거는 `ftp_handler/core/client.py:279–283,345–370`입니다.
- `docs/office-migration/amat-skewvoir-261130/02-raw-data-search.md:32` · `:182` — `550`은 경로가 없어도, 존재하는 폴더의 권한이 없어도 나옵니다. 부재로 확정하면 실제 원시 파일 위치를 제외할 수 있습니다. 또한 회신 양식은 75–76행에서 실제 lot·전체 경로를 금지하면서 probe의 원문 출력을 요구합니다. 절대 경로를 포함한 하위 폴더명이 그대로 찍히므로, 회신 전 가변 경로 조각을 자리표시자로 바꾸도록 명시해야 합니다. 근거는 `backend/ebeam/tool_files/routes.py:219–222`, `scripts/probes/probe_amat_raw_layout.py:48–55,85–90`입니다.

## nit

- `docs/office-migration/amat-skewvoir-261130/01-skewvoir-fields.md:59` — 원시 pickle의 열 이름은 `mp_image_name 01`, `mp_image_name 02`처럼 공백이 들어갑니다. 밑줄 이름은 정규화된 형태입니다. 현재 reader는 두 표기를 읽지만 03의 46–47행과 같은 원시 열 이름으로 맞춰야 합니다. 근거는 `docs/datatables/hitachi/msr_file_pickle.txt:172–177`, `backend/msr_file/providers/office_example.py:259–276,280–298`입니다.

## Author 응답 (1차)

17건 모두 반영했습니다. 판단이 들어간 것만 적습니다.

- blocker 2 (recipe 동일성): Home 변경 대신 적재 규칙으로 풀었습니다. AMAT 는 `recipe_name` 과
  `exe_detail_info.recipe_name` 에 `recipe_id` 원문을 넣습니다(= `full_name`). 비교 그룹 키가
  `recipe_name` 하나이므로 코드 변경 없이 충돌이 사라집니다. `class_name` 은 마지막 `/` 앞.
- should (MinIO key): A 에는 `amat_sem/...` 를 저장하도록 바꾸었고, `msr_file` 경로 분기 Home 작업은
  삭제했습니다(부모 문서 조회 범위만 넓힘).
- probe: 폴더마다 새 연결, 크기 필터 후 최신 N, 상대 경로로 저장, 시작 경로별 상태 칸으로 후보
  최대 3대 시도, 출력 경로 가림(`<n>`, `--raw` 로 해제). mock 에서 재실행했습니다.

## 2차 확인 (Codex, 사용량 한도로 중단 — pane 출력에서 옮김)

Codex 가 원점 변환 · recipe 식별 규칙의 수정을 확인했고, probe 에서 두 가지를 새로 찾았습니다.
파일에 쓰기 전에 사용량 한도에 걸렸으므로 Author 가 pane 출력에서 옮겨 적습니다.

- should (new): 시작 경로가 달라도 저장 tag 가 같아 표본이 겹칩니다 → tag 에 시작 경로 이름을 더했습니다.
- should (new): 오류 메시지에 가리지 않은 경로가 남습니다 → 메시지의 경로를 `<path>` 로 바꿉니다.

나머지 1차 finding 의 resolved/open 표시는 받지 못했습니다.
