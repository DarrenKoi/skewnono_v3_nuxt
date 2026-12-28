# msr_image — office 마이그레이션

## 개요

`msr_image`는 OpenSearch 문서를 읽는 다른 기능들과 달리 **순수 FTP** 소스입니다.
office 어댑터는 계측 장비(HITACHI SEM) FTP 서버에 직접 접속해 이미지/cond 파일을
가져오는 relay 역할을 수행합니다.
캐시 계층만 MinIO를 사용합니다.

Hitachi 이미지는 순수 FTP 입니다. AMAT(VeritySEM · Provision)은 장비 안의 위치를 알아내려고
측정 이력 문서나 측정 파일을 함께 읽습니다. 아래 절을 봅니다.

## AMAT 이미지 (2026-12-23)

AMAT `class_name`(예: `DI/S2/CWE`)에는 `/` 가 들어갑니다. **라우트의 경로 조각 검사는 풀지
않았습니다.** `eqp_ip` 로 장비 명부(`sem_list`)에서 계열을 찾고, AMAT 이면 요청의 `class_name` 을
버린 뒤 그 자리에 계열 이름(`veritysem` / `provision`)을 넣습니다. 위치는 서버 기록으로만 정합니다.
규칙은 `amat.py` 에 있습니다.

| 항목 | VeritySEM | Provision |
| --- | --- | --- |
| 접속 | tool IP | data IP (`ip_note == "data-ip confirmed"`) |
| 파일 | `<output_path>/<recipe 폴더>/Images/<run>/<JPEG>` | `spreadsheet_path` 옆 `Images/<TIFF>` 의 한 페이지 |
| 화면의 이미지 이름 | JPEG 파일명 그대로 | `<TIFF 파일명>#<이미지 ID>.webp` |
| 캐시 key | `<eqp_ip>/veritysem/<msr>/<JPEG>` | `<eqp_ip>/provision/<msr>/<TIFF>#<ID>.webp` |
| 미리보기 | JPEG 을 그대로 씁니다(CD-SEM 과 같습니다) | 그 페이지만 WebP 로 바꾼 것 |
| 원본 다운로드 | JPEG | 없습니다. TIFF 가 수 GB 라 내려 주지 않습니다 |

- **VeritySEM recipe 폴더** (2026-12-28): 문서에 `verity_report_dir` 이 있으면 그 `Reports` 의
  형제인 `Images` 만 봅니다. 새로 수집되는 문서에만 있는 필드입니다. 없는 문서는 `class_name`
  경로를 보고, 폴더가 없거나 실행 폴더를 찾지 못하면 원본 KLA(`minio_msr`) 헤더의
  `PROCESS_DEVICE` 와 `LAYER` 로 경로를 복원합니다. 장비가 응답하지 않은 것(503)은 폴더가 없다는
  뜻이 아니므로 복원을 시도하지 않습니다.
- **VeritySEM run 폴더**: `minio_msr` 의 마지막 이름(원본 KLA 파일명)에서 `YYYYMMDD_HHMMSS_` 를
  떼어, `Images/` 바로 아래에서 그 접두사로 시작하는 폴더를 찾습니다. 정확히 1개가 아니면 404
  입니다. 문서의 timestamp 를 쓰거나 슬롯 번호로 폴더 이름을 조립하지 않습니다.
- **Provision 프레임**: 이미지 ID 는 1부터 세는 페이지 번호입니다. `tiff_frames.py` 가 FTP 구간
  읽기(`FtpClient.read_range`)로 페이지 위치와 그 페이지의 픽셀만 읽습니다. TIFF 에 없는 ID 는
  404 이며 다른 페이지로 대신하지 않습니다. 구간 읽기(REST)를 지원하지 않는 서버는 503 이고,
  파일 전체를 받는 우회 경로는 없습니다. 찾은 페이지 위치는 프로세스 안에
  5분 동안 기억합니다. 위치를 찾는 데 20초가 넘으면 503 으로 답하고, 다시 요청하면 이어서 찾습니다.
- **Provision 사이트 폴더** (2026-12-29): `provision_image_refs` 가 비어 있고 실행 UNC
  (`provision_results_image_path`)와 row 의 상대 경로(`provision_image_site_path`)가 모두 있으면, 그
  측정점의 폴더에 있는 TIFF 목록을 보입니다. `GET /api/msr-images?...&sequence=<row 의 sequence>` 가
  폴더 하나를 조회합니다. 실행 전체를 한꺼번에 조회하지는 않습니다(row 가 12만 개일 수 있습니다).
  - UNC 의 공유명 `data1` · `data2` · `data3` · `data4` 를 `P_Drive` · `Q_Drive` · `R_Drive` ·
    `S_Drive` 로 바꿉니다(office 확인 2026-12-29). 실행마다 정하며 `Data2`, `data 2` 도 `data2` 입니다.
    다른 공유명은 404 입니다. 명부에 `X_Drive` 형태의 루트가 없으면 표기를 지어내지 않고 503 입니다.
  - 접속은 UNC 의 서버가 아니라 확인된 `data_ip` 로만 합니다. 루트의 대소문자는 장비 명부의
    `spreadsheet_path` 를 따릅니다.
  - 이미지 이름은 `<TIFF 파일명>@<sequence>-<폴더 값>.webp` 입니다. sequence 는 페이지가 아닙니다. 폴더 값은
    폴더 경로의 hash 입니다. 측정을 다시 적재해 폴더가 바뀌면 이름도 바뀌므로, 72시간 캐시와 브라우저 캐시의
    예전 이미지가 새 이름으로 나오지 않습니다. 화면은 자신이 받은 두 경로(`run_path`, `site_path`)를 함께
    보내고, 서버가 기억한 폴더와 다르면 측정 파일을 다시 읽어 비교합니다. 경로로 쓰지는 않습니다. IMAGELIST 숫자는 쓰지 않습니다. TIFF 에 페이지가 둘 이상이면 어느 것인지 알 수 없으므로 404 입니다.
- **예전 pickle**: `provision_image_refs` 도 두 경로도 없으면 이미지 ID 만 있으므로 이미지를 보이지 않습니다.
  다시 적재해야 합니다. ID 가 정수가 아니거나 1보다 작은 쌍도 버립니다. 로그에 `has neither provision_image_refs` 가 남습니다.
- **550 응답**: 폴더나 파일이 없다는 뜻일 때만 404 이고 다음 폴더를 봅니다. 접근 거부를 뜻하는 말
  (`denied`, `permission`, `not allowed`, `거부`, `권한`)이 있으면 503 입니다.
- **보존**: 두 계열 모두 기존 캐시 prefix 아래에 저장하므로 72시간 정리 작업 둘(앱의
  `image_cache_purge`, Airflow `minio_purge_image_cache`)이 그대로 지웁니다.

### Office 적용 순서

1. `sem_list` · `msr_file` · `msr_image` 의 `office_example.py` 가 모두 바뀌었습니다. 세 기능의
   `office.py` 를 함께 갱신합니다. `sem_list` 를 빼면 VeritySEM 이 `no output_path` 503 입니다.
2. 사무실 Windows PC 에서 Provision 을 보려면 프록시 호스트의 `ftp_handler` 도 올립니다
   (`/read_range_sknn_v3` 추가, [`deployment-ftp-proxy.md`](../../docs/deployment-ftp-proxy.md)).
   올리지 않으면 Provision 이미지만 503 이고 나머지는 그대로 동작합니다. Cloud 는 관계없습니다.
3. `.env` 의 `SKEWNONO_TOOL_FTP_ACCOUNTS` 에 두 계열 계정이 있는지 봅니다.
4. 적재기 패치를 배포하고 Provision 측정을 다시 적재합니다.
5. `python -m backend.msr_image.providers.office` 를 실행합니다. 계열마다 장비 3대까지 이미지를
   1장씩 받아 `OK` / `FAIL` / `CHECK` 를 찍습니다.

VeritySEM 도 `utf-8` 이면 장비의 한글 "없음" 응답을 550 으로 알아보지 못해, 예전 문서의 KLA 헤더
복원을 시도하지 않고 503 이 됩니다. `latin-1` 이면 문제없습니다.

사무실 PC 에서는 `SKEWNONO_TOOL_FTP_ENCODING=latin-1` 이 필요합니다. `utf-8` 이면 data host 의 한글
"없음" 응답을 프록시가 원문대로 전하지 못해, 두 번째 `Images` 폴더를 찾지 않고 503 이 됩니다.

`OFFICE-VERIFY`: `verity_report_dir` 의 표기와 KLA 헤더 두 값의 표기입니다. 5번 smoke 가 VeritySEM
장비마다 실제로 쓴 폴더와 세 필드, 헤더 값을 함께 찍습니다. `KLA header` 가 폴더 이름과 다르면 예전
문서의 복원만 404 가 되고 다른 측정의 이미지가 나오지는 않습니다.

`OFFICE-VERIFY`: Provision 사이트 폴더의 상대 경로 모양, `spreadsheet_path` 와 다른 드라이브의 대소문자,
TIFF 한 개가 1페이지인지입니다. 5번 smoke 가 UNC, 바꾼 FTP 경로, TIFF 개수를 찍고 한 장을 열어 봅니다.

`OFFICE-VERIFY`: Provision `Images` 가 `Spreadsheet` 폴더의 옆인지 안인지(둘 다 차례로 찾습니다),
data host 가 REST 를 지원하는지, 840 페이지 TIFF 의 마지막 이미지를 처음 열 때 걸리는 시간입니다.
페이지 위치를 앞에서부터 따라가므로 TIFF 마다 처음 한 번은 페이지 수만큼 작은 읽기가 필요합니다.
이 시간이 15초를 넘으면 화면이 기다리지 않고 이미지를 따로 요청하며, worker 마다 다시 찾습니다.
길게 나오면 찾은 위치를 worker 끼리 공유하는 작업이 필요합니다. 840장짜리 job 이 걸리는 시간도 함께
잽니다. job 슬롯은 전체 계열이 2개를 나눠 쓰고 Provision job 은 연결 하나로 차례로 받습니다.

## 실측값 (office 확인 2026-08-10)

`scripts.probes.measure_msr_image_ftp` 를 실장비 대상으로 돌려 얻은 값입니다. 추측이던
추측이던 것 4가지가 모두 확정됐습니다.

| 항목 | 실측 | 반영 |
| --- | --- | --- |
| cold fetch 1장 | 133 ms (login 94 ms + 전송 39 ms) | — |
| download_all 1장 | 0.20 s (동시성 6) | `_SECONDS_PER_IMAGE = 0.4` (×2 헤드룸) |
| 동시성 6 vs 1 | 2.0× | `SKEWNONO_TOOL_FTP_CONCURRENCY=6` 유지 |
| 프록시 상한 | 한 연결당 약 149장 | `_PROXY_HOST_TIMEOUT_CAP` 그대로 |
| 커넥션 풀링 | login 이 cold fetch 의 71% | **만들 가치 있음** |
| MinIO PUT 파이프라이닝 | PUT 16 ms vs fetch 78 ms (21%) | **만들지 않음** |

**가장 중요한 발견: cold fetch 의 71%가 login 입니다** (94 ms / 133 ms). 이미지가
작고 링크가 빨라서 전송이 아니라 접속이 비용의 대부분입니다. 이전 추정치 `5.0`은
"multi-MB TIFF" 를 가정한 값이라 12배 과대했습니다.

과대했다는 것이 오작동을 뜻하지는 않았습니다 — 이 값은 backstop 이라, 크면 실제로
멈춘 연결을 몇 분 더 붙들고 있을 뿐입니다. 죽은 장비 감지는 `ftp_timeout` 의 몫이고
이 숫자와 무관합니다.

그래서 **커넥션 풀링이 이 경로의 가장 큰 레버**입니다. 지금은 이미지 1장마다 새
세션을 열어 매번 94 ms 를 냅니다.

반대로 **MinIO PUT 파이프라이닝은 만들지 않습니다.** 캐시 쓰기가 FTP 워커 스레드
안에서 돌아 그 연결의 다음 RETR 을 막는 것은 사실이지만, 실측이 PUT 16 ms 대 fetch
78 ms (연결당 21% 추가)로 나왔습니다. 이 정도로는 파이프라이닝이 들여올 복잡성
(쓰기를 별도 스레드로 넘기고, 그 실패를 어떻게 보고하며, 정리 시점을 어떻게
맞출지)을 정당화하지 못합니다. 같은 노력을 풀링에 쓰는 편이 4배 낫습니다.

두 판단이 정확히 반대로 갈렸다는 점이 이 측정의 의의입니다. 둘 다 "블로킹 I/O 가
연결을 막는다" 는 같은 모양의 문제였고, 숫자 없이는 어느 쪽도 고를 수 없었습니다.

## 장비 부하 — 무엇이 세션을 여는가 (2026-08-10)

장비 FTP 는 엔지니어들과 나눠 쓰는 희소 자원이므로, 어느 순간에 우리가 쥐고 있는
동시 세션 슬롯 수가 곧 우리가 지불하는 비용입니다. 두 경로가 장비에 접속합니다.

| 경로 | 예산 |
| --- | --- |
| warm job (`download_all`) | Redis 로 워커 간 `max_jobs` x `ftp_concurrency` |
| cold GET (`fetch_image`) | 이미지별 single-flight (프로세스 내) |

cold GET 은 예산이 없었고 같은 파일에 대한 동시 요청마다 세션을 열었습니다. 이제
`single_flight.single_flight(key, fetch)` 가 캐시키별로 묶습니다 — 선두만 `fetch`
를 실행하고, 그동안 도착한 요청들은 **선두의 결과를 그대로 건네받습니다.**

fetch 가 **실패하면** 캐시에 아무것도 쓰이지 않으므로, 대기자가 캐시를 다시 읽어도
구제되지 않습니다. 그래서 선두의 예외를 뒤에 줄 서 있던 요청들에 그대로 다시 던집니다.
두 가지가 여기에 걸려 있습니다.

- 아픈 장비에 대기자들이 차례로 한 번씩 더 다녀가지 않습니다. 요청 1건의 서버 측
  수명은 fetch **1회**(`host_timeout`)로 유지되며, k 번째 대기자가 k 배로 늘어져
  `wsgi.ini` 의 `harakiri` 에 워커째 잡히는 일이 없습니다.
- 예외 객체가 원본 그대로이므로 `ImageNotFound` → 404, `SourceUnavailable` → 503
  매핑이 그대로 동작합니다. office 어댑터는 지금처럼 `errors.py` 의 타입을 던지기만
  하면 되고, 추가로 맞출 규약은 없습니다.

실패는 **기억하지 않습니다.** 시도 항목은 대기자를 깨우기 전에 지워지므로, 그 뒤에
도착한 요청은 새 시도로 장비에 다시 갑니다. 장비가 살아난 것을 캐시된 오류가 가리는
동작은 의도적으로 넣지 않았습니다.

커넥션 풀링은 **하지 않습니다.** 유휴 세션이 장비 슬롯을 점유해 이 목표와 정면으로
충돌합니다.

## ⚠ 2026-08-10 — cond 숨김 폴더가 목록 필터를 통과하던 버그

`list_images` 가 확장자만 보고 걸렀는데, cond 사이드카는 `.{이미지명}` 이라는
**숨김 디렉터리**라 `.jpeg` 로 끝납니다. 그래서 이미지 목록이 두 배로 부풀고 그
절반은 RETR 시 550 을 돌려줬습니다(디렉터리이므로). 갤러리에서는 절반이 깨진
썸네일로, 실측 스크립트에서는 `ImageNotFound: .S12_A0001-01AP.jpeg` 로 드러났습니다.

집에서 잡히지 않은 이유는 mock 이 실물보다 정돈돼 있었기 때문입니다 — 테스트의 가짜
listing 에 숨김 폴더가 없었습니다. 지금은 들어 있습니다.

**`office.py` 를 다시 복사하십시오** — 수정이 `office_example.py` 에 있습니다:

```powershell
.venv\Scripts\python -m scripts.adapters.sync_office_adapters msr_image
```

## ⚠ 2026-08-09 이후 첫 office 배포에서 반드시 할 일

`ftp_handler` vendored 사본을 upstream(`flask_modules`)과 동기화하면서
**깨지는 변경 하나**가 들어왔습니다. 아래 두 가지를 하지 않으면 Windows(사내
로컬 PC) 경로가 부팅부터 실패합니다.

1. **프록시 호스트에 장비 FTP 자격증명 환경변수를 설정하십시오.**

   ```text
   FTP_PROXY_FTP_USER=<장비 FTP 계정>
   FTP_PROXY_FTP_PASSWORD=<비밀번호>
   ```

   프록시가 `os.environ[...]`로 직접 읽으므로, **환경변수가 없으면
   `KeyError` → 500** 입니다.

   2026-08-09 에는 클라이언트가 `user`/`password`를 아예 직렬화하지 않도록
   바꾸었습니다(클라우드가 http-only 라 평문 노출을 줄이려는 의도). 그 결과
   프록시는 `cfg.ftp_user` 가 무엇이든 자기 환경 계정으로만 로그인했고,
   계열이 갈리는 장비가 등장하는 순간 **틀린 계정으로 조용히 접속**합니다.
   2026-08-28 에 되돌렸습니다 — 클라이언트 생성자 계정이 다시 본문에 실리고
   (direct 어댑터의 `spec.user or self.user` 와 같은 규칙), 환경변수 쌍은
   계정을 싣지 않은 요청의 기본값으로 남습니다. FTP 자체가 USER/PASS 를 같은
   망에 평문으로 보내므로 본문에서만 가린 것은 실익이 없었습니다.
   `office.py` 는 여전히 고칠 필요가 없습니다.
2. **`office.py`를 다시 복사하십시오** — `cp providers/office_example.py
   providers/office.py`. `office.py`는 gitignore 대상이라 `git pull`이
   갱신하지 않는데, 이번에 템플릿의 `_downloader`/`_host_timeout`이 바뀌었습니다.
   복사하지 않으면 옛 코드가 200을 계속 돌려주며 `host_timeout` 수정이 적용되지
   않습니다(부팅 로그의 `STALE office.py` 경고를 확인하십시오).

동일 이유로 `recipe_search`의 office 어댑터도 같은 프록시를 쓰므로, 1번을
하지 않으면 함께 실패합니다.

프록시 위치도 바뀌었습니다 — `proxy_downloader.py`의 `PROXY_URL`이
`skewnono-scheduler1-webapp.aipp01.skhynix.com`을 가리킵니다. 블루프린트가
그 앱에 마운트되어 있으므로 위 환경변수 두 개는 **그 앱의 프로세스 환경**에
들어갑니다(uWSGI라면 그 앱 `wsgi.ini`의 `env =` 줄).

프록시 절반은 skewnono 번들에 실려가지 않으므로 따로 올려야 합니다. 전체 절차는
[`docs/deployment-ftp-proxy.md`](../../docs/deployment-ftp-proxy.md) 입니다.

### 계열이 섞이면 — 장비별 계정 (2026-08-10)

위 두 환경변수는 **플릿 기본값**이지 유일한 계정이 아닙니다. `HostSpec`
(그리고 `UploadSpec`)이 자기 `user`/`password`를 실으면 그 호스트만 다른
계정으로 로그인합니다. 안 실은 호스트는 프록시 환경변수를 그대로 씁니다.

지금 이 어댑터가 닿는 장비는 전부 Hitachi 공용 계정(`hitachi`/`hid`)이라
아무것도 싣지 않으며, 그래서 요청 본문은 이 필드가 생기기 전과 바이트 단위로
동일합니다. AMAT 계열(VeritySEM/Provision)을 붙일 때 그 장비의 spec 에만
계정을 넣으십시오 — `_TOOL_FTP_*` 를 계열별로 나누는 작업이 함께 필요합니다.

## 규칙

- 먼저 추적 스켈레톤을 복사한 뒤 그 복사본에서만 작업합니다:
  `cp providers/office_example.py providers/office.py`. `office.py`는
  `.gitignore`에 등록되어 있어 office 현장에만 존재하므로 `git pull` 시
  충돌하지 않습니다.
- `providers/office.py`만 수정합니다. `routes.py`, `data.py`,
  `providers/office_example.py`, `providers/mock.py`, `contracts.py`,
  `tests/`는 건드리지 않습니다.
- `ftp_handler`(vendored)는 절대 수정하지 않고 `FtpFleetDownloader`를
  인스턴스화만 합니다. 코드 안에서 모듈 수준 이름 `FtpFleetDownloader`로
  참조해야 테스트가 monkeypatch로 대체할 수 있습니다.
- 전송 계층은 import 시점에 플랫폼으로 선택됩니다. office 로컬 PC(Windows)는
  장비로의 직접 FTP가 차단되어 있으므로 `ftp_handler.proxy`(HTTP 프록시 경유)를,
  그 외(Phase 3 클라우드 등 직접 접속 가능한 호스트)는
  `ftp_handler.direct_downloader`를 import합니다. 두 클래스는 생성자·메서드
  표면이 동일하고 dataclass(`HostSpec`/`ListDir`/report류)도 공유하므로 import
  한 줄만 다릅니다. 프록시의 위치와 인증(`PROXY_URL`/`PROXY_TOKEN`)은
  `ftp_handler/proxy/proxy_downloader.py` 상단의 모듈 상수이며 배포마다 한 번만
  수정합니다.
- 완료 기준: 아래 확인 명령이 모두 초록색으로 통과하는 것입니다.

## 엔드포인트별 동작

| 함수 | 시그니처 | 동작 |
| --- | --- | --- |
| `list_images` | `(eqp_ip, class_name, msr, _config=None) -> list[str]` | FTP로 디렉터리를 리스팅하고 `.jpeg`/`.jpg`/`.tif`/`.tiff`만 필터링합니다 (tool 은 JPEG 프리뷰와 TIFF 원본을 함께 저장 — 2026-07-24 office 확인) |
| `fetch_image` | `(locator, _config=None) -> FetchedImage` | 이미지 바이트를 내려받아 확장자 기준 content-type(`image/jpeg` 또는 `image/tiff`)으로 반환하고, cond 사이드카는 best-effort로 붙입니다. 브라우저는 TIFF 를 `<img>` 로 렌더링하지 못하므로 frontend 는 TIFF 에 다운로드 fallback 을 보여줍니다 |
| `download_all` | `(eqp_ip, class_name, msr, names, on_file, concurrency=6, _config=None)` | 같은 장비를 가리키는 `HostSpec` n개를 한 번의 fleet 호출로 넘겨 연결 n개로 분산하고, 파일별 진행 상황을 `on_file` 콜백에 스트리밍으로 보고합니다 |

- `GET /msr-image?...&preview=1` 은 `preview.py` 의 `to_preview()` 를 거칩니다
  (2026-08-08): 바이트가 실제 TIFF(magic 판별)면 Pillow 로 WebP 변환(16-bit
  grayscale 은 0.5/99.5 percentile stretch 로 8-bit 정규화), 아니면 그대로
  통과합니다. adapter 는 이 flag 를 모릅니다 — 변환은 route 계층입니다.
  Pillow 는 lazy import 라 미설치 host 도 preview 외 경로는 전부 동작합니다
  (requirements.txt `Pillow>=10`, preflight 검사 포함). 변환 실패는 원본 그대로
  + WARNING (500 금지).
- **변환 결과(WebP)는 캐시에 저장됩니다** (2026-08-09). 키는 원본 키에
  `.preview.webp` 를 덧붙인 별도 엔트리이고(`cache.PREVIEW_SUFFIX`), 원본
  엔트리는 그대로 남습니다. 그래서 preview 요청은 여전히 tool fetch 를 추가로
  만들지 않으면서, **같은 이미지를 다시 볼 때 Pillow 디코드/인코드를 반복하지
  않습니다**. 이전에는 매 GET 마다 재변환했고, 이것이 preview 요청 비용의
  대부분이었습니다(TIFF 디코드 + float64 percentile + WebP 인코드가 전부
  GIL 을 잡는 CPU 작업).
  - 저장 대상은 **실제 TIFF→WebP 변환뿐**입니다. `to_preview()` 의 나머지 두
    갈래(mock 의 SVG-labeled-as-TIFF 재라벨, 무변환 통과)는 바이트가 동일해서
    캐시할 것이 없고, 저장하면 `.preview.webp` 라는 이름이 거짓이 됩니다.
  - 렌디션은 원본과 같은 prefix 아래 있으므로 앱 purge 와 Airflow DAG
    `minio_purge_image_cache` 가 **추가 규칙 없이 함께** 훑습니다.
  - office 어댑터는 이 변경과 무관합니다 — 캐시 계층만 바뀌었습니다.
- MinIO 캐시 `get()` 은 히트 시 왕복 2회(GET + stat), 미스 시 1회입니다
  (2026-08-09). 이전에는 `exists()` 프로브까지 3회였고, 그 프로브와 GET
  사이에 purge 가 끼면 "캐시 없음"이어야 할 상황이 500 으로 터졌습니다.
  not-found 는 이제 GET 예외의 `.code`(`NoSuchKey`/`NoSuchObject`/`NotFound`)
  로 판별합니다. 왕복 1회는 body 와 stat 을 함께 주는 minio_handler 호출이
  있어야 가능한데, 해당 패키지는 vendored 라 `flask_modules` 와 동시에
  고쳐야 하므로 보류했습니다.
- **`host_timeout` 을 명시합니다** (2026-08-09). 이전에는 ftp_handler 기본값
  (direct 60초 / proxy 45초)을 그대로 썼는데, 이 값은 그 연결에 몇 개를
  걸었는지와 무관한 상수입니다. 그래서 큰 warm job 은 **전송 중에** 포기되었고,
  포기된 워커 스레드는 죽지 않으므로 `on_file` 이 job registry 와
  `download_all` 이 `download()` 반환 뒤에 flush 하는 pairing 상태에 계속
  써 넣었습니다 → `RuntimeError: dictionary changed size during iteration`
  으로 잡 전체가 error 가 되거나 `done > total` 이 됩니다. 이제
  `_host_timeout()` 이 가장 바쁜 연결의 이미지 수 × `_SECONDS_PER_IMAGE`
  (5초, **OFFICE-VERIFY** — 실제 warm job 계측 전까지는 추정치)로 예산을
  키우고, `SKEWNONO_TOOL_FTP_HOST_TIMEOUT` 이 하한입니다. 크게 잡아도
  안전합니다 — 죽은 장비는 `ftp_timeout`(8초)이 소켓 단위로 걸러냅니다.
  ftp_handler 쪽에도 짝이 되는 방어가 들어갔습니다: 포기된 호스트의
  `on_file` 은 게이트가 닫혀 더 이상 호출되지 않으며, `download()` 가
  반환한 시점에는 콜백이 실행 중이지도, 앞으로 실행되지도 않습니다.
- **proxy 경로에는 상한이 있습니다.** 프록시 요청 1건은 스펙 여러 개(batch)를
  싣고 있고, 프록시 호스트의 uWSGI 는 `harakiri=75`초에 요청을 통째로 죽입니다
  (`ftp_handler/proxy/wsgi.ini`, 그 파일 주석도 "host_timeout 을 올리면 이 값도
  같이 올려라"라고 적고 있습니다). 그래서 예산을 harakiri 위로 올리면 다운로드가
  길어지는 게 아니라 **배치 전체가 한꺼번에 죽습니다** — 호스트 하나가 타임아웃
  되는 것보다 나쁩니다. `_PROXY_HOST_TIMEOUT_CAP`(60초)이 이를 막고, direct
  (클라우드) 경로는 요청을 감싸는 uWSGI 가 없으므로 무제한입니다. proxy 에서
  더 큰 잡이 필요하면 `SKEWNONO_TOOL_FTP_HOST_TIMEOUT_MAX` 와 `wsgi.ini` 의
  `harakiri` 를 **반드시 함께** 올리십시오. 상한에 걸린 잡은 평범한 호스트
  실패로 떨어지고, 프론트는 이미지별 재시도로 이미 이를 흡수합니다.
- **계측 스크립트로 위 추정치를 실측하십시오** —
  `.venv/bin/python -m scripts.probes.measure_msr_image_ftp`. 장비에는 아무것도 쓰지
  않습니다(A~C는 읽기 전용, D는 `--minio` 옵트인이며 `<prefix>_measure/` 에
  썼다가 스스로 지웁니다). locator 를 안 주면 meas_hist 최신 문서에서 스스로
  찾습니다. 네 가지에 답합니다: ①connect+login 비용 → 커넥션 풀링을 만들
  가치가 있는가 ②이미지당 전송 시간 → `_SECONDS_PER_IMAGE = 5.0` 이 맞는가
  ③`ftp_concurrency = 6` 이 실제로 더 빠른가 ④MinIO PUT 비용 → 업로드
  파이프라이닝이 값어치를 하는가. 마지막에 소스에 그대로 넣을 수 있는 형태로
  상수를 출력하며, 추천값이 프록시 한계를 넘으면 숫자 대신 경고를 냅니다.
  결과를 이 문서에 남기고 `OFFICE-VERIFY` 를 `office 확인 YYYY-MM-DD` 로
  바꾸십시오.
- 경로 조립은 `paths.py`(`image_dir`/`image_path`/`cond_path`)가 전담하며,
  office 어댑터는 이를 그대로 재사용합니다. `_ROOT`(`/HITACHI/DEVICE/HD`)가
  실제 장비 경로와 다르면 `paths.py`를 함께 확인해야 합니다.
- 에러 매핑: 디렉터리 리스팅 실패는 `SourceUnavailable`, 이미지 파일이 없으면
  `ImageNotFound`, 그 외 fetch 실패는 `SourceUnavailable`로 변환합니다. 단
  VeritySEM 의 `Images` 폴더를 장비가 550 으로 거절하면 폴더가 없는 것이므로 `ImageNotFound` 입니다. cond
  파일 다운로드 실패는 에러로 취급하지 않고 `cond=None`으로 넘어갑니다.

## 환경 변수

| 키 | 의미 | 기본값 |
| --- | --- | --- |
| `SKEWNONO_TOOL_FTP_USER` | 장비 FTP 계정 | `hitachi` |
| `SKEWNONO_TOOL_FTP_PASSWORD` | 장비 FTP 비밀번호 | `hid` |
| `SKEWNONO_TOOL_FTP_ACCOUNTS` | 위 계정이 닿지 않는 장비의 fab/tool 별 계정. `KEY=user:password` 를 쉼표로 나열하며 KEY 는 `eqp_id`, `fab_name`, 계열(`VERITYSEM`, `PROVISION`) 중 하나이며 이 순서로 우선합니다(대소문자 무시). KEY 뒤에 `@DATA` 를 붙이면 Provision data IP 전용 계정입니다. 목록에 없는 장비는 위 계정을 씁니다 | 빈 값 |
| `SKEWNONO_TOOL_FTP_PORT` | FTP 포트 | `21` |
| `SKEWNONO_TOOL_FTP_CONCURRENCY` | `download_all`의 최대 동시 연결 수 | `6` |
| `SKEWNONO_TOOL_FTP_ENCODING` | 장비 FTP 파일명 문자셋(listing 디코딩과 RETR 경로 인코딩 모두). `utf-8` 이면 해석되지 않는 이름 하나가 그 디렉터리 listing 전체를 실패시킵니다. 장비에서 발견된 비ASCII 이름은 한글이 아니라 손상된 바이트였으므로(office 확인 2026-10-14) `latin-1` 을 씁니다. 모든 바이트를 그대로 통과시켜 실패하지 않습니다. recipe_search 도 같은 값을 씁니다. 알 수 없는 이름은 경고 후 `utf-8` | `utf-8` |
| `SKEWNONO_TOOL_FTP_TIMEOUT` | 연결/응답 타임아웃(초); 소켓 작업 단위 상한이라 죽은 장비 탐지는 이 값이 담당 | `8.0` |
| `SKEWNONO_TOOL_FTP_HOST_TIMEOUT` | 연결 1개가 통째로 포기되기까지의 하한(초). `download_all`은 그 연결에 실제로 걸린 이미지 수만큼 이 값을 키웁니다 | `60.0` |
| `SKEWNONO_TOOL_FTP_HOST_TIMEOUT_MAX` | 위 확장의 상한(초). `0`은 무제한. 미설정 시 proxy(Windows) 경로만 `60.0`, direct(클라우드) 경로는 무제한 | `0.0` |
| `SKEWNONO_TOOL_SUBNETS` | 허용 서브넷 CIDR 목록(쉼표 구분); SSRF 가드용 IP 검증에 사용 | 빈 값(제한 없음) |
| `SKEWNONO_IMAGE_CACHE_BUCKET` | MinIO 캐시 버킷 | 없음(office에서 필수 설정) |
| `SKEWNONO_IMAGE_CACHE_PREFIX` | MinIO 캐시 오브젝트 키 prefix | `image_cache/` |
| `IMAGE_CACHE_DIR` | 홈/mock 디스크 캐시 루트(office에서는 사용하지 않음) | `var/image_cache` |
| `IMAGE_CACHE_TTL_HOURS` | 캐시 보존 시간; 이보다 오래된 항목을 purge가 삭제 | `72`(3일) |
| `IMAGE_CACHE_PURGE_HOUR` | 야간 purge cron 실행 시각(0–23) | `3` |
| `SKEWNONO_MSR_IMAGE_MAX_JOBS` | 동시 실행 가능한 다운로드 job 수 | `2` |
| `SKEWNONO_MSR_IMAGE_JOB_TTL` | job 상태 보존 시간(초); Redis 키 TTL로도 사용 | `3600` |
| `REDIS_HOST`/`REDIS_PORT`/`REDIS_PASSWORD` | multi-worker job 상태 저장소; 설정 시에만 Redis 레지스트리 선택 | 없음 |

## MinIO 캐시 prefix 주의사항

- `SKEWNONO_IMAGE_CACHE_BUCKET`/`SKEWNONO_IMAGE_CACHE_PREFIX`는 측정 데이터가
  저장되는 버킷·prefix(`minio_handler/minio_config.py`가 가리키는 것)와
  **반드시 분리**해야 합니다. 캐시는 TTL 경과 시 통째로 삭제(`purge`)되므로,
  측정 원본 데이터와 같은 prefix를 공유하면 원본이 함께 지워질 수 있습니다.
- `minio_cache.py`의 `MinioImageCache`는 클라이언트를 `use_prefix(None)`로
  passthrough 상태로 두고 `_key()`만을 유일한 prefix 소스로 사용합니다.
  따라서 `minio_config.py`의 기본 PREFIX(`2067928/`)는 적용되지 않으며,
  `SKEWNONO_IMAGE_CACHE_PREFIX`에 사용자 네임스페이스를 포함한 **전체
  prefix**를 넣어야 합니다. office 레이아웃(bucket=`user`,
  네임스페이스=`2067928/` — `minio_config.py`와 동일, 2026-07-24 확인)
  기준 설정:

  ```text
  SKEWNONO_IMAGE_CACHE_BUCKET=user
  SKEWNONO_IMAGE_CACHE_PREFIX=2067928/image_cache/
  ```

  측정 데이터는 `2067928/hitachi_sem/...` 아래에 있으므로 두 prefix 는
  겹치지 않고, purge 는 `2067928/image_cache/` 아래만 지웁니다.

  클라이언트에 별도 default prefix까지 설정하면 `_resolve_key()`가 prefix를
  두 번 붙이게 되어 `put`/`get`/`exists`/`stat` 모두 어긋나고, `purge`가
  넘겨받는 오브젝트 이름도 이미 이중 prefix가 붙은 상태라 `delete_many`가
  재차 잘못 resolve해 아무것도 지우지 못하는(에러 없이 조용히 실패하는)
  상황이 생깁니다. `msr_file` MIGRATION.md에 기록된 동일 함정을 참고하십시오.

## job 상태 저장소 (multi-worker)

`POST /api/msr-images`가 만든 job의 상태를 어디에 두는지는 `jobs.py`의
`make_registry(cfg, provider)`가 결정합니다. 선택 조건은 **두 가지가 모두**
참일 때만 Redis입니다.

| 조건 | 저장소 | 이유 |
| --- | --- | --- |
| provider가 `office`이고 `REDIS_HOST`가 설정됨 | `RedisJobRegistry` | 요청이 다른 프로세스에 도달할 수 있음 |
| 그 외 전부 | `MemoryJobRegistry` | 단일 프로세스이므로 외부 의존성이 불필요함 |

office라는 사실만으로는 부족합니다. Redis 없이 단일 워커로 띄운 office
인스턴스도 그대로 동작해야 하기 때문입니다. 반대로 `REDIS_HOST`만 있는 것도
근거가 되지 못합니다. home에서도 다른 기능 때문에 `REDIS_*`가 설정되어 있을 수
있기 때문입니다.

`gunicorn -w N`으로 띄우면 `POST`를 받은 워커와 폴링을 받는 워커가 서로 다른
프로세스일 수 있습니다. 이때 job 상태가 프로세스 메모리에 있으면 옆 워커에서
정상 실행 중인 job을 폴링이 404로 응답하게 됩니다. `RedisJobRegistry`는 그
상태를 모든 워커가 이미 공유하는 Redis로 옮깁니다.

### 키 레이아웃

```text
skewnono:msr_image:job:<job_id>    HASH   job_id status total done ok ng
skewnono:msr_image:fail:<job_id>   LIST   실패 건당 JSON {name, error}
```

- 실패 목록은 `:failures` 접미사가 아니라 **별도 prefix**를 씁니다.
  `running_count()`의 job 스캔이 리스트 키를 집어 들면 `HGET`이 WRONGTYPE
  오류를 내기 때문입니다.
- 카운터는 read-modify-write가 아니라 `HINCRBY`로 증가시킵니다. bounded
  다운로드 풀의 여러 스레드가 같은 job을 동시에 갱신하므로, get/put 경합이
  생기면 진행 카운트가 조용히 유실됩니다.
- 모든 키에 `SKEWNONO_MSR_IMAGE_JOB_TTL`(기본 3600초)을 걸고 갱신할 때마다
  다시 설정합니다. 따라서 완료된 job은 스스로 사라지고, 다운로드 도중 죽은
  워커가 `max_jobs` 슬롯을 영구히 점유하지 못합니다.

### 주의: `create_bounded`는 원자적이지 않습니다

메모리 구현과 달리 Redis 쪽 `create_bounded`는 "개수 확인 → 생성"이 한 번의
원자적 연산이 아닙니다. 두 워커가 같은 순간에 `POST`를 받으면 둘 다 통과할 수
있습니다. 이는 soft 자원 가드로서 **허용된 초과**입니다. 최악의 경우 동시
다운로드가 몇 개 늘어날 뿐이고, job 키가 TTL로 만료되므로 슬롯이 새지 않고
스스로 복구됩니다. 엄밀한 원자성은 Lua 스크립트가 필요한데, 얻는 것에 비해
home에서 검증할 수 없다는 비용이 큽니다.

home/mock은 단일 프로세스이므로 `MemoryJobRegistry`를 그대로 유지합니다.

## 비동기 다운로드 시작 (202)

`POST /api/msr-images`는 디렉터리 리스팅을 **기다리지 않고** 즉시
`202 {job_id}`를 반환합니다. 리스팅은 장비 FTP 왕복이라 요청 경로에서 가장
느린 단계이기 때문입니다. office 어댑터를 만들 때 다음을 유의하십시오.

- `list_images`는 요청 스레드가 아니라 백그라운드 워커에서 호출됩니다.
- job은 리스팅 **전에** 생성되므로 `total`이 `0`(미확정)으로 시작하고,
  리스팅이 끝난 뒤 워커가 실제 개수로 채웁니다.
- 따라서 `list_images`가 `SourceUnavailable`을 던져도 `POST`가 503을 주지
  않습니다. 클라이언트는 이미 `job_id`를 받았기 때문에, 그 실패는 폴링
  응답의 `status: "error"`로 드러납니다. 절대 `done`으로 끝나서는 안 됩니다.
  `done`은 클라이언트가 "이미지가 0장인 성공"으로 읽기 때문입니다.
- IP 검증·경로 세그먼트 검증은 그대로 요청 경로에 남아 동기 400을 반환합니다.

## 후속 과제 2 (종결): 태그 기반 native lifecycle — office에서 불가

- 현재 `purge()`는 애플리케이션 레벨에서 `last_modified`를 스캔해 TTL이
  지난 오브젝트를 `delete_many`로 지우는 방식입니다(스케줄러가 주기 호출).
- MinIO/S3의 native lifecycle 규칙(태그 기반 만료)으로 대체하는 안은
  **office에서 불가함이 확인되어 종결**되었습니다(2026-07-24). office
  계정은 `user/<사번>/...` prefix 아래 오브젝트 접근만 허용되며, lifecycle
  설정 등 버킷 수준 작업 권한이 없습니다. prefix 밖 키에 대한 조회는
  `NotFound`가 아니라 `AccessDenied`로 응답됩니다(msr_file 스모크 테스트의
  raw exists 프로브가 이렇게 실패하는 것이 정상입니다).
- 따라서 애플리케이션 레벨 purge가 유일한 정리 수단이며, 계속 유지합니다.
- office 기준 정리 주체는 **둘**입니다. (1) 이 앱의 APScheduler purge가 매일
  `IMAGE_CACHE_PURGE_HOUR`시에 돌고, (2) Airflow DAG `minio_purge_image_cache`
  (`flask_modules` 저장소의 `airflow_mgmt/`, 매일 03:35 KST)가 같은 prefix를
  `last_modified` 기준으로 훑습니다. 둘 다 **3일**로 맞춰져 있습니다
  (2026-08-02에 7일에서 함께 줄였습니다, user-confirmed). DAG는 앱이
  내려가 있는 동안 쌓인 오브젝트를 잡는 안전망이므로, 이 앱의 보존 기간만 더
  짧게 바꾸면 DAG는 영구히 아무것도 찾지 못합니다. 한쪽을 조정하면 반드시 다른
  쪽도 함께 맞추십시오.
- 혼동 주의: `IMAGE_CACHE_TTL_HOURS`/`IMAGE_CACHE_PURGE_HOUR`는 **MinIO 설정이
  아니라 Flask 프로세스가 읽는 앱 환경 변수**입니다. MinIO 권한과 무관하므로
  `.env`만 고치면 보존 기간을 조정할 수 있습니다. 저장 시각을 우리가 따로
  기록할 필요도 없습니다 — `last_modified`는 PUT 시점에 MinIO 서버가 찍어
  주고 일반 `list_objects` 응답으로 돌아오며, 이는 prefix 범위의 오브젝트
  읽기 권한만 있으면 되는 작업입니다.

## 확인

```bash
SKEWNONO_MSR_IMAGE_PROVIDER=office .venv/bin/pytest backend/msr_image/tests/test_office_template.py
.venv/bin/python -m backend.msr_image.providers.office
```

두 명령 모두 저장소 루트에서 실행해야 합니다. 첫 번째는 템플릿 로직(경로
조립 + fleet downloader 사용법)이 fake `FtpFleetDownloader`로 검증되는지 확인하는
회귀 테스트입니다. 두 번째는 self-contained 스모크 테스트로, meas_hist에서
최신 문서(msr/class_name/eqp_ip/minio_pkl)를 찾아 pickle의
`mp_image_name NN` 컬럼(정답 목록)과 `list_images()`의 FTP 리스팅을 대조하고
이미지 1장을 `fetch_image()`로 실제로 내려받습니다. 요청 경로는 순수 FTP
그대로이며 OpenSearch/MinIO 는 `__main__` 진단 블록에서만 import 됩니다.
pickle 이름이 tool FTP 에 없으면 `MISSING`, tool 에만 있는 파일은 `extra`
(대개 정상)로 출력됩니다.
