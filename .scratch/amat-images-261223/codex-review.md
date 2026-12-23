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
