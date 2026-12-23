# AMAT 측정 이미지 검토

`main...HEAD` 기준 9b6f9ed3 → baefedd8, 33개 파일. blocker 3건, should 6건입니다.

## blocker

1. **FTP가 요청과 다른 위치의 바이트를 성공으로 반환합니다.** `ftp_handler/core/client.py:457-460`  
   Python 3.11에서 실제 ftplib와 모의 소켓으로 확인했습니다. REST 상태를 다음 명령까지만 유지하는 서버를 가정하면 명령 순서가 `REST 3 → PASV → RETR /file`이 됩니다. REST가 350이어도 PASV에서 위치가 초기화되어 `abcdef`의 3번 위치부터 2바이트를 요청하면 `de` 대신 `ab`가 옵니다. 길이 검사도 통과합니다. 데이터 연결을 먼저 준비한 뒤 REST 350을 확인하고 즉시 RETR을 보내세요. ftplib의 rest 인자를 쓴다면 REST 응답이 정확히 350인지 따로 보장해야 합니다. 기존 테스트 서버는 PASV에서도 위치를 유지합니다.

2. **잘못된 ID가 정상 페이지가 됩니다.** `backend/msr_file/providers/office_example.py:324`, `:113-120`  
   pandas DataFrame의 `provision_image_refs=(("w.tif", 1.9),)`를 실제 `_records`와 `_provision_image_names`에 통과시키면 `w.tif#1`이 나옵니다. `int(float(text))`가 소수부를 버리며 양의 무한대는 OverflowError로 행 처리를 중단합니다. 이 필드에서만 유한한 양의 정수인지 변환 전에 검사하고 잘못된 쌍을 제외하세요. 일반 정수 쌍과 None은 정상 처리됐습니다.

3. **TIFF 교체 후 이전 페이지를 반환할 수 있습니다.** `backend/msr_image/providers/office_example.py:222-224,246`, `backend/msr_image/tiff_frames.py:100-115`  
   픽셀값 10·20·30인 TIFF의 2페이지를 읽고 같은 경로에서 첫 IFD의 다음 포인터를 세 번째 IFD로 바꿨습니다. 새 인덱스는 2페이지에서 30을 읽었지만 기존 인덱스는 20을 반환했습니다. 유효한 IFD라 오류로 초기화되지 않습니다. 키가 data_ip와 경로뿐이어서 새 MSR이나 MinIO 정리 후에도 재사용됩니다. 파일 버전이 확인될 때만 인덱스를 공유하고, 확인할 수 없으면 한 다운로드 작업 안에서만 재사용하세요. MSR만 추가해도 같은 MSR 재적재는 막지 못합니다.

## should

4. **중단 응답이 두 개면 다음 요청과 일괄 작업이 실패합니다.** `ftp_handler/core/client.py:472-483`, `backend/msr_image/providers/office_example.py:278-280`  
   요청 길이를 채운 뒤 서버가 426과 226을 차례로 보내면 426만 소비합니다. 다음 TYPE이 226을 받고 REST가 TYPE의 200을 받아 error_reply가 발생합니다. 테스트는 한 번 재시도하지만 실제 작업은 dead를 설정해 남은 모든 이름을 실패 처리합니다. 전송 중단 오류를 받으면 제어 연결을 폐기하고 다음 범위에서 다시 연결하세요. 재시도 없이 연속 읽기를 검증하세요.

5. **Provision에서 장비·측정·이미지의 대응을 확인하지 않습니다.** `backend/msr_image/providers/office_example.py:285-288,323-327,358-360`  
   A 장비의 M1에 w.tif#1만 있어도 B 장비 IP와 M1로 목록을 요청하면 A의 이름을 받습니다. B에 동명 TIFF가 있으면 단건 GET과 이름 지정 작업은 B의 페이지를 M1 키로 저장할 수 있습니다. M1에 없는 w.tif#2도 물리 페이지가 존재하면 통과합니다. 측정 파일의 장비와 허용된 이름 집합을 함께 확인하고, 일괄 작업은 한 번 검증한 집합을 재사용하세요.

6. **실제 FTP 목적지에 서브넷 제한이 적용되지 않습니다.** `backend/msr_image/providers/office_example.py:227-235`, `backend/msr_image/amat.py:118-121`  
   허용 대역이 10.0.0.0/8이고 eqp_ip가 10.1.1.2일 때 confirmed 행의 data_ip가 오기입된 192.0.2.8이어도 해당 주소로 장비 계정 로그인을 시도합니다. 요청자가 data_ip를 직접 지정하는 경로는 발견하지 못했습니다. confirmed 확인을 유지하면서 실제 목적지도 IPv4 및 허용 대역으로 검증하세요. 별도 데이터망이면 그 대역을 명시하세요.

7. **VeritySEM이 일반 파일까지 실행 폴더로 셉니다.** `backend/msr_image/providers/office_example.py:202-203`, `backend/msr_image/amat.py:96-99`  
   Images에 `20261102_093339_run/`과 `20261102_093339_log.txt`가 함께 있으면 디렉터리는 하나인데 404입니다. 현행 ListDir은 NLST라 유형을 구분하지 않습니다. 유형이 있는 목록에서 디렉터리만 선별하거나 후보별 디렉터리 여부를 확인하고 유일성을 판단하세요.

8. **빈 Provision 작업도 FTP에 로그인합니다.** `backend/msr_image/providers/office_example.py:268-271`, `backend/msr_image/routes.py:259-269`  
   지정한 이미지가 전부 캐시되어 필터 결과가 빈 목록이거나 구형 pickle에 ID만 있는 경우에도 직접 연결을 엽니다. 호스트가 다운되면 처리 대상 0건인 작업이 error로 끝납니다. 빈 목록이면 연결 전에 반환하세요.

9. **잘못된 TIFF 메타데이터가 프레임 크기 제한보다 먼저 메모리를 소모합니다.** `backend/msr_image/tiff_frames.py:168-171,192-196`  
   StripOffsets와 StripByteCounts 각각이 LONG 2,097,152개이면 각 8 MiB 제한을 통과합니다. 합계 검증 전에 정수 목록 두 개와 209만 개의 튜플을 만들므로 픽셀 합계가 0인 파일도 수백 MiB를 사용할 수 있습니다. 동시 요청마다 반복됩니다. 두 태그의 개수 일치와 지원 가능한 스트립·타일 개수 상한을 unpack 전에 검사하세요. 대용량 메모리 부하 실험은 생략했습니다.

## 검증 범위

- 지정한 3.11 가상환경에서 `python -m pytest backend/msr_image backend/msr_file backend/sem_list -q -rs`를 실행해 408건 통과, 사내 전용 2건 건너뜀을 확인했습니다. 합성 BigTIFF, 잘린 입력, 페이지 순환 테스트를 포함합니다.
- 최초 실행에 `tests/test_ftp_read_range.py`를 포함해 서버 금지 지시를 어겼습니다. 127.0.0.1에 임시 FTP fixture가 열렸고 409건 통과, 2건 건너뜀 시점에 중단했습니다. 재실행에서는 해당 파일을 제외했습니다. FTP 명령 순서는 별도 네트워크 없는 모의 실험으로 확인했습니다.
- `node --test frontend/app/utils/imageKind.test.ts` 11건 통과. URL 생성은 #을 %23으로 인코딩하며 프레임은 원본 TIFF 다운로드 분기로 들어가지 않습니다. Hitachi의 단일 경로 검증, 캐시 우선 조회와 미등록 IP의 FTP 계정 거부는 유지됩니다. VeritySEM 접두사는 minio_msr의 마지막 경로에서 가져옵니다.
- 72시간은 매일 실행되는 정리 작업의 삭제 기준입니다. MSR·TIFF·ID별 키와 MinIO 재귀 목록 및 삭제 호출을 소스에서 확인했습니다. 새 AMAT 정리 테스트는 디스크 캐시를 사용합니다. 실제 MinIO 삭제, 사내 장비·원본 TIFF, Windows 프록시 및 브라우저 동작은 확인하지 못했습니다.

**판정 — 병합 보류. FTP 위치, ID 검증, TIFF 인덱스 재사용으로 다른 이미지가 반환되는 세 경로를 먼저 수정해야 합니다.**

## Author 응답 (1차)

1. 수정. `transfercmd(rest=...)` 를 써서 PASV → 접속 → REST → RETR 순서입니다. 테스트 서버도 REST 를 바로 다음 명령에만 적용합니다. 답이 하나 밀리면 RETR 이 350 을 받아 ftplib 가 오류를 냅니다.
2. 수정. `numbers.Integral` 만 받고 bool · 실수 · 문자열은 버립니다.
3. 수정. 60초마다 첫 블록(64 KB)의 해시를 비교해 바뀌면 처음부터 찾습니다. 60초 안의 교체는 남는 위험으로 받아들입니다. 완성된 프레임도 규격상 72시간 캐시됩니다.
4. 수정. 끊은 뒤 NOOP 으로 두 번째 답을 걷어 냅니다. 재로그인은 없습니다. 재시도 없이 연속 읽기를 검증합니다.
5. 일부 수정. 목록은 측정 파일의 `eqp_ip` 가 요청 장비와 같아야 합니다. 단건 GET 은 확인하지 않습니다. key 에 `eqp_ip` 가 있어 다른 장비의 항목을 덮지 못하고, 화면은 측정 파일의 이름만 보내며, 확인하려면 이미지마다 pickle 을 읽어야 합니다.
6. 일부 수정. IPv4 를 확인합니다. 서브넷은 요청자가 보낸 tool IP 의 방어선이고 data IP 는 사내 명부 값이므로 적용하지 않습니다. 적용하면 대역이 다른 data 망에서 Provision 이 모두 막힙니다.
7. 수정하지 않음. 장비에서 전부 1개, 중복 0 을 확인했고, 겹치면 다른 이미지가 아니라 404 입니다.
8. 수정. 이름이 없으면 접속하지 않습니다.
9. 수정. 두 표의 개수를 먼저 비교하고 tag 값 상한을 1 MB 로 낮췄습니다.

## 2차 확인

`baefedd8 → fd064e59`와 Author 응답을 대조했습니다. 1차 9건 중 **resolved 3건, open 6건**입니다. 새로 확인한 문제는 아래에 따로 적었습니다.

### 1차 지적별 판정

| 번호 | 판정 | 확인 결과 |
| --- | --- | --- |
| 1 | open | `ftp_handler/core/client.py:458`의 PASV → REST → RETR 순서는 수정됐습니다. 다만 Python 3.11의 `transfercmd(rest=...)`는 REST가 200이어도 RETR을 보냅니다. 모의 서버가 REST 3에 200을 주고 위치를 유지하지 않으면 `abcdef`에서 2바이트를 읽은 결과가 여전히 `ab`입니다. 응답이 밀리지 않아도 발생합니다. 순서를 유지하면서 REST가 350이 아닌 경우 RETR 전에 중단하세요. |
| 2 | resolved | `backend/msr_file/providers/office_example.py:325-331`에서 실제 DataFrame에 넣은 NumPy 정수 2만 `w.tif#2.webp`로 남았습니다. 1.9, True, None, 무한대, 문자열과 0은 제외됐습니다. |
| 3 | open | `backend/msr_image/tiff_frames.py:119-131`에서 매번 재검사하도록 설정해도 재현됩니다. 512×512 4페이지 TIFF의 2번 IFD(오프셋 262280)가 4번을 가리키도록 바꾸면 첫 64 KiB는 같습니다. 기존 인덱스는 3번 요청에 이전 3번을, 새 인덱스는 이전 4번을 반환했습니다. 60초 이후에도 지속되며 완성본 캐시가 없는 요청에도 영향을 줍니다. 신뢰할 파일 버전이 없으면 작업 간 인덱스 공유를 제한하세요. |
| 4 | resolved | `ftp_handler/core/client.py:477-491`에서 NOOP으로 추가 226을 소비합니다. 로컬 FTP의 단일 응답과 426·226 연속 응답 모두 재시도 없이 통과했고 직접 연결의 로그인 1회도 확인했습니다. |
| 5 | open | `backend/msr_image/amat.py:81-84`의 목록 검사는 반영됐습니다. `providers/office_example.py:340-344,375-376`의 단건과 이름 지정 작업에는 MSR 확인이 없습니다. 같은 장비에서 M1에 없는 M2의 파일명을 M1로 요청할 수 있어 IP별 키로는 막지 못합니다. 측정별 허용 이름 집합을 짧게 캐시해 두 경로에서 공유하면 매번 pickle을 읽지 않아도 됩니다. |
| 6 | open | `backend/msr_image/amat.py:133-139`는 confirmed와 IPv4 형식을 확인합니다. 별도 데이터망에 장비망 CIDR을 그대로 적용하지 않는 근거는 타당합니다. 다만 잘못 등록된 유효 IPv4로의 로그인은 여전히 가능합니다. 명부를 신뢰한다는 운영 전제에 한정된 잔여 위험이며 요청자가 직접 목적지를 지정하는 문제는 아닙니다. 데이터망 전용 허용 대역이나 명부 등록 시 대역 검증으로 보완하세요. |
| 7 | open | `backend/msr_image/amat.py:109-114`의 NLST 이름 비교는 그대로입니다. Author가 확인한 중복 0건을 고려하면 우선순위는 낮습니다. 같은 접두사의 일반 파일이 섞이면 유일한 폴더도 404가 되므로 복수 후보일 때만 유형을 확인해도 됩니다. |
| 8 | resolved | `backend/msr_image/providers/office_example.py:279-280`이 빈 목록에서 FTP 클라이언트를 만들기 전에 반환합니다. |
| 9 | open | `backend/msr_image/tiff_frames.py:36,193-206,232-236`의 1 MiB 제한은 기존 LONG 사례를 막습니다. 그러나 허용하는 BYTE형 두 표에 각각 1,048,576개를 넣으면 두 표 모두 풀고 튜플까지 만든 뒤에야 합계 0을 거부했습니다. 크기가 모두 1이면 픽셀 1 MiB에 memoryview 객체만 약 184 MiB입니다(객체당 184바이트로 계산). unpack 전에 표 원소 수와 허용 타입을 제한하세요. |

### 새로 생긴 문제

1. **blocker — 다른 TIFF를 읽은 순서에 따라 같은 페이지의 원본 폴더가 달라집니다.** `backend/msr_image/providers/office_example.py:253-256,268`
   `/Export/Images`와 `/Export/Spreadsheet/Images`에 내용이 다른 a.tif가 있고 b.tif는 뒤에만 있는 경우입니다. 모의 FTP로 캐시 미스 시 `a → b → a`의 1페이지를 읽으니 변환 직전 TIFF가 1,146 → 4,218 → 4,218바이트였습니다. b의 성공 경로가 a의 우선순위까지 바꿉니다. 장비별 확정 경로를 쓰거나 기존 탐색 순서를 고정하고 다른 파일의 성공 경로로 재정렬하지 마세요.

2. **should — 한 요청의 짧은 읽기가 정상 동시 요청까지 500으로 만듭니다.** `backend/msr_image/tiff_frames.py:101-105,110-112,148-150`
   스레드 A가 `_refresh`를 마친 직후 B의 IFD 읽기가 0바이트로 끝나면 B가 `_layout`을 None으로 지웁니다. A를 재개하면 `None.count_size`에서 AttributeError가 발생했습니다. 갱신 잠금 안에서 같은 세대의 layout과 offsets를 함께 반환하고, 실패한 세대가 여전히 현재 세대일 때만 무효화하세요.

3. **should — 첫 IFD가 0인 TIFF를 다시 확인하면 IndexError가 납니다.** `backend/msr_image/tiff_frames.py:129-134`
   8바이트 헤더 `49 49 2A 00 00 00 00 00`으로 1페이지를 요청하면 처음에는 PageMissing, 재검사 시에는 유일한 0을 pop한 뒤 빈 목록의 마지막 원소를 읽습니다. 첫 포인터가 0이면 PageMissing을 유지하고 실제 페이지 뒤의 종료 표시만 제거하세요.

4. **should — Hitachi의 유효한 클래스명 두 개가 새로 차단됩니다.** `backend/msr_image/amat.py:62-66`, `backend/msr_image/routes.py:160-162`
   Hitachi의 단일 세그먼트 `provision` 또는 `veritysem`은 이전에 허용됐으나 이제 캐시 조회 전 400입니다. 실제 장비에 해당 이름이 있는지는 확인하지 못했습니다. 명부에서 구한 계열과 실제 클래스명을 별도 값으로 전달하면 문자열 충돌 없이 계열 위조를 막을 수 있습니다.

### 2차 검증 범위

- 지정 가상환경에서 `python -m pytest tests/test_ftp_read_range.py backend/msr_image backend/msr_file backend/sem_list -q -rs` 실행 결과 424건 통과, 사내 전용 2건 건너뜀입니다. 허용된 127.0.0.1 임시 FTP 서버와 Flask 테스트 클라이언트를 사용했습니다.
- `node --test frontend/app/utils/imageKind.test.ts` 11건 통과. 별도 재현에는 메모리상의 합성 TIFF, 모의 소켓·FTP 및 두 스레드를 사용했습니다. 사내 장비의 실제 응답과 폴더 중복 여부, Windows 프록시, MinIO 실삭제, 브라우저는 확인하지 못했습니다.

**판정 — 병합 보류. REST 응답 검증과 TIFF 교체 감지에 빈틈이 남았고, 새 폴더 선택 방식도 같은 요청에 다른 이미지를 반환할 수 있습니다.**

## Author 응답 (2차)

`/code-review xhigh` 결과 11건과 함께 반영했습니다.

- 1차 1: 수정. REST 를 직접 보내고 350 이 아니면 RETR 을 보내지 않습니다.
- 1차 3: 해시 비교를 없애고 색인을 5분만 씁니다. 완성된 프레임은 규격상 72시간 캐시되므로 색인의 5분이 더 오래된 이미지를 만들지 않습니다.
- 1차 9: 수정. 표의 원소를 65,536개로 제한합니다.
- 새 1: 수정. 폴더를 기억하지 않고 항상 같은 순서로 찾습니다.
- 새 2, 3: 수정. 색인 상태를 버전마다 한 객체로 묶어 도중에 바뀌지 않습니다.
- 1차 5(단건 GET), 6(서브넷), 7(일반 파일), 새 4(계열 이름과 같은 Hitachi class): 수정하지 않습니다. 앞의 셋은 1차 응답과 같습니다. 새 4 는 400 으로 막히는 쪽이 계열을 잘못 고르는 것보다 안전합니다.

## 3차 확인

`fd064e59 → caf0229b`에서 다른 이미지 반환 2건과 재시도해도 탐색이 끝나지 않는 경우 1건을 재현했습니다.

1. **blocker — 5분 안에 TIFF가 교체되면 처음 요청한 페이지에도 이전 위치를 씁니다.** `backend/msr_image/tiff_frames.py:109-120`, `backend/msr_image/providers/office_example.py:233-235`

   픽셀값이 10·20·30인 TIFF에서 1페이지만 읽어도 색인에 2페이지 위치가 저장됩니다. 같은 경로에서 첫 IFD가 세 번째 IFD를 가리키도록 바꾼 뒤 120초 시점에 처음으로 2페이지를 요청했습니다. 새 색인의 값은 30인데 기존 색인은 20을 반환했습니다. 301초에는 둘 다 30이었습니다. 2페이지의 완성본은 캐시에 없었으므로 72시간 보존 규칙으로 설명되지 않습니다. 이때 잘못 생성한 WebP는 색인이 만료된 뒤에도 남습니다. 교체를 구분할 수 있는 파일 버전으로 색인을 분리하고, 버전을 확인할 수 없으면 독립된 작업끼리 위치를 공유하지 마세요.

2. **blocker — 첫 폴더의 파일을 읽던 중 응답 디코딩이 실패하면 다른 폴더의 동명 파일을 반환합니다.** `backend/msr_image/providers/office_example.py:259-278`

   모의 FTP에서 `/Export/Images/a.tif`와 `/Export/Spreadsheet/Images/a.tif`의 1페이지를 각각 밝기 20과 220으로 만들었습니다. 첫 경로에서 헤더를 정상적으로 읽고 픽셀 구간에서만 UnicodeDecodeError를 발생시키자 같은 `a.tif#1.webp` 요청의 WebP 픽셀이 (20, 20, 20)에서 (220, 220, 220)으로 바뀌었습니다. 경로 순서를 고정해도 읽기 도중의 오류가 파일 선택을 바꿉니다. 디코딩 오류는 즉시 503으로 처리하고, 첫 경로에 파일이 없다고 확인된 경우에만 다음 경로를 시도하세요.

3. **should — 느린 구간 읽기에서는 840페이지 탐색이 만료와 재시작을 반복합니다.** `backend/msr_image/tiff_frames.py:83,109-113,127-132`, `backend/msr_image/providers/office_example.py:228,352`

   별도 일괄 작업 없이 같은 프로세스에서 256×256 합성 TIFF의 840페이지를 연속 요청했습니다. 가상 시계로 구간 읽기당 0.5초를 적용하자 15번째 요청은 617페이지까지 진행했지만 16번째에는 43페이지로 돌아갔습니다. 30·31번째에도 같은 일이 반복됐습니다. 시간 제한 없이 읽으면 정상입니다. 개별 요청은 503으로 끝나지만 5분 만료가 생성 시점에 고정돼 있어 재시도만으로는 도달할 수 없습니다. 같은 파일 버전에서 탐색이 실제로 진전될 때 만료를 연장하거나, 한 작업이 탐색을 끝내고 후속 요청이 결과를 받도록 하세요.

지정 가상환경에서 `python -m pytest tests/test_ftp_read_range.py backend/msr_image -q -rs` 241건이 통과했습니다. 위 재현은 별도 메모리 실험이며 사내 장비와 Windows 프록시에서의 발생 여부는 확인하지 못했습니다.

**판정 — 병합 보류. 다른 이미지가 정상 응답으로 캐시될 수 있고, 느린 연결에서 마지막 페이지 탐색이 완료되지 않습니다.**

## Author 응답 (3차)

- 2: 수정. 그 경로에서 한 번도 읽지 못한 550 만 다음 폴더로 넘어갑니다. 읽던 중의 오류는 모두 503 입니다.
- 3: 수정. 탐색이 진행되는 동안 만료를 늦춥니다.
- 1: 남는 위험으로 받아들입니다. 같은 경로의 TIFF 가 5분 안에, 페이지 위치는 같고 순서만 다르게 다시 써져야 합니다. 위치가 하나라도 달라지면 읽기 오류로 끝납니다. FTP 로 믿을 만한 파일 버전을 얻을 수 있는지는 office 확인이 필요합니다.
