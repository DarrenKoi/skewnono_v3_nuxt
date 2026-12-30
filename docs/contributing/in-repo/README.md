# 저장소 안에서 기여하기

동료의 코드가 SKEWNONO 저장소에 들어오고, SKEWNONO 와 함께 배포되고, 신원과 API 를
그대로 씁니다. 공통 규칙(진입 주소, 슬러그, 반입, 검토)은 [상위 안내](../README.md)에
있고, 여기에는 이 방향에만 해당하는 것을 적습니다.

## 격리 원칙

- **백엔드**: `backend/contrib/<slug>/` 아래만 fail-soft 로 로드합니다. import 가
  실패하거나 `bp` 가 없으면 그 패키지만 빠지고 부팅 로그에
  `contrib feature ... failed to load` 가 남습니다. 핵심 기능은 지금처럼 부팅 시
  즉시 실패합니다.
- **프런트엔드**: 검증 전 작업 공간은 **자기 빌드를 따로 가지는 Vite 앱**으로
  만듭니다. SKEWNONO 의 Nuxt 빌드에 들어간 코드는 문법 오류 하나로 전체 빌드를 막기
  때문에, 같은 Nuxt 안의 폴더는 승격 뒤에만 씁니다.

## 동료가 시작하기

[시작 템플릿](../starter/README.md)의 두 폴더를 복사해 자기 PC에서 개발합니다.
아래 백엔드·프런트엔드 규칙을 이미 지킨 상태에서 출발하므로 넘길 때 구조를 고칠 일이 없습니다.

## Office에서 통합하기

[파일 구조](../file-structure.md)에 따라 사내에서 관리하는 폴더만 배치합니다.
[Office 작업 절차](../office-workflow.md)에 따라 `apps/<slug>/workspace.json`을 등록하고
동료 앱을 먼저 빌드합니다. 공통 소스 수정이 필요하면 `MIGRATION.md`에 이유를 기록하고
소유자와 협의합니다.

## 백엔드

```text
backend/contrib/<slug>/
├── __init__.py            # from .routes import bp  (앱 팩토리는 이 패키지에서 bp 를 찾습니다)
├── AGENTS.md              # 이 폴더의 AGENTS.md 템플릿을 복사해 채웁니다
├── routes.py              # bp = Blueprint("<slug>", __name__), 경로는 /<slug>/... 로 시작
├── data.py                # 사내 OpenSearch/Redis 를 직접 읽습니다
├── tests/
│   ├── __init__.py        # 없으면 다른 기능의 test_routes.py 와 이름이 충돌합니다
│   └── test_routes.py     # 정상 응답 shape 하나, 소스 없을 때 503 하나
└── MIGRATION.md           # 소유자와 목적, 읽는 사내 소스와 부르는 API, 공유 파일을 건드린 이유
```

- 앱 팩토리가 `routes.py` 를 찾아 `backend.contrib.<slug>` 패키지를 import 하고 그
  `bp` 를 `/api` 아래에 등록합니다. 등록 코드는 고치지 않습니다.
- 신원(LASTUSER 쿠키와 API 토큰), 요청 제한, 에러 JSON, 활동 로그는 자동으로
  상속됩니다. 요청한 사용자는 `flask.g.user_id` 입니다.
- 공유 코드 중 import 해도 되는 것은 `backend._core` (예: `request_args.resolve_fab_name`)
  뿐입니다. 다른 기능 패키지나 `_runtime`, `_auth`, `_logging` 은 import 하지 않습니다.
- `data.py` 는 **import 시점에 사내 자원을 만지지 않습니다.** 연결은 첫 호출에서
  엽니다. import 시점에 실패하면 자기 패키지가 통째로 빠져 모든 엔드포인트가 404 가
  됩니다.
- 사내 소스를 못 읽을 때는 `raise RuntimeError("...")` 를 그대로 던집니다. 전역
  핸들러가 **정확히 `RuntimeError` 인 예외**만 JSON 503 으로 바꾸고, 서브클래스는
  500 으로 남깁니다. 잘못된 요청은 `flask.abort(400)` 입니다. Home에는 이 패키지를 배치하지 않습니다.
- `providers/` 폴더는 만들지 않습니다. mock/office 이중화는 집에서 개발하는 소유자의
  장치이지 기능의 자격 요건이 아닙니다. 이 아래의 `providers/` 는 SKEWNONO 의 제공자
  선택에 포함되지 않으므로 `SKEWNONO_<FEATURE>_PROVIDER` 로 바꿀 수 없습니다.
- 모든 경로는 `/<slug>/...` 로 시작합니다. 폴더 이름 밖의 경로를 하나라도 등록하면
  패키지 전체가 등록에서 빠지고 부팅 로그에 남습니다. 다른 기능의 경로를 가리지
  않게 하기 위해서입니다. 기존 기능이 이미 쓰는 API 첫 경로(`chat`, `afm` 등)와 같은
  폴더 이름도 같은 이유로 빠집니다.
- 요청 전후 처리는 `@bp.before_request` 처럼 Blueprint 범위로만 겁니다.
  `before_app_request`, `app_errorhandler` 같은 앱 전체 훅을 등록한 패키지는 빠집니다.
- 새 pip 의존성은 `backend/requirements.txt` 편집이므로 소유자와 상의합니다.
- 요청 제한은 사용자당 `/api/*` 전체 공유 예산(50 req / 5 s)입니다. 한 화면이 그
  예산을 넘는 작업 공간은 먼저 요청 수를 줄이고, 그래도 안 되면 소유자가
  `backend/__init__.py` 의 `_EXEMPT_BLUEPRINTS` 에 넣습니다.
- 주기 작업은 기능 폴더 안에서 스레드나 타이머로 띄우지 않습니다. 실행 프로세스가
  하나로 정해져 있기 때문입니다. `backend/_scheduler/tasks/<slug>.py` 에 두고
  `backend/_scheduler/registry.py` 에 등록하는데, 이 등록은 공유 파일 편집이므로
  소유자와 상의합니다.
- `home-to-office` 감사는 `backend/contrib/**` 를 건너뜁니다. 이 아래는 처음부터
  사무실 전용이기 때문입니다.

## 프런트엔드

### 독립 Vite 앱

```text
apps/<slug>/                          # 저장소 루트. frontend/ 밖이라 SKEWNONO 의 lint/typecheck 가 보지 않습니다
├── workspace.json                    # 랜딩 카드의 묶음, 이름, 설명, 아이콘, 주소
├── AGENTS.md
├── package.json
├── vite.config.ts                    # base: '/ws/<slug>/', build.outDir: '../../frontend/public/ws/<slug>', build.emptyOutDir: true
└── src/...
```

- `emptyOutDir: true`를 반드시 적습니다. 출력 폴더가 앱 폴더 밖이면 Vite는 이전 산출물을
  지우지 않아 예전 파일이 배포에 계속 섞입니다.

- 빌드 결과가 `frontend/public/ws/<slug>/` 에 놓이고, Nuxt 는 `public/` 을 빌드 결과에
  그대로 복사합니다. 이 경로는 gitignore 되어 있으므로 산출물은 commit 하지 않고,
  사무실 빌드 때 Vite 빌드가 다시 만듭니다. 클라우드의 Flask 는 요청 경로와 정확히 일치하는 파일이 있으면
  그 파일을, 없으면 SPA 의 `index.html` 을 돌려주므로 `/ws/<slug>/index.html` 이 그대로
  열립니다. 공통 진입 페이지가 이 주소로 보냅니다.
- `/ws/` 접두어는 SKEWNONO 페이지가 아닌 경로여야 합니다. `nuxt generate` 가 페이지마다
  `<경로>/index.html` 을 만들기 때문에, Vite 앱을 `public/<slug>/` 에 두면 진입
  페이지의 출력물과 같은 자리에서 충돌합니다.
- **해시 라우터**를 씁니다. `/ws/<slug>/foo` 같은 깊은 경로는 파일이 없어 SKEWNONO 의
  404 화면이 뜨고, 페이지 조회 비콘까지 `ws` 슬러그로 찍힙니다. 디렉터리 index 도
  찾지 않으므로 링크는 항상 `/ws/<slug>/index.html#/...` 형태입니다.
- 같은 origin 이므로 LASTUSER 쿠키와 `/api/*` 호출이 그대로 동작합니다. API 주소는
  `/api/<slug>/...` 상대 경로입니다.
- 개발 중에는 `vite build` 뒤 SKEWNONO 의 Nuxt dev 서버(`public/` 을 서빙)에서
  `/ws/<slug>/index.html` 로 확인합니다. Vite dev 서버를 쓰려면 자기 `vite.config.ts`
  에 `/api` 프록시를 `http://localhost:5050` 으로 둡니다.
- 사무실 빌드 순서에 이 앱의 `vite build` 를 Nuxt 빌드 **앞에** 둡니다.
- 헤더, 툴/fab 컨텍스트, 디자인 토큰, NuxtUI 는 없습니다. 토큰과 폰트는 CSS 를 따로
  가져옵니다. 앱 내부 이동은 Nuxt가 추적하지 않습니다.

### Nuxt 화면으로 옮기는 경우

Office 전용 앱의 기본 배포 단위는 독립 앱입니다. Nuxt 헤더와 상태를 반드시 공유해야 하면
공통 코드 변경이 필요한 별도 작업으로 협의합니다. Office에서 공통 페이지를 직접 수정하면
다음 Home 업데이트와 충돌할 수 있습니다.

공통 앱 소유자가 Nuxt 통합을 검토할 때는 아래 기준으로 변경 범위를 확인합니다.
이 경로는 Home Git이 추적하므로 사내 전용 코드를 그대로 옮기는 절차에는 포함하지 않습니다.

| 대상 | 검토 기준 |
| --- | --- |
| 페이지 | `frontend/app/pages/my-tool/index.vue`와 기존 등록 파일을 동시에 사용하지 않습니다. 정식 페이지로 전환하면 등록 파일을 지우고 `utils/services.ts`에 카드를 추가합니다. |
| 컴포넌트 | `components/myTool/`에 모으고 `DESIGN.md`의 공통 토큰을 적용합니다. |
| API | `composables/useMyToolApi.ts`에서 `joinApiPath(useRuntimeConfig().public.apiBase, '/my_tool/...')`로 주소를 만듭니다. |
| 유틸과 통계 | `utils/myTool/`에서 명시적으로 import합니다. 하위 페이지를 묶을 때 `utils/pageIdentity.ts`의 규칙과 fixture를 함께 검토합니다. |

## 게이트

```bash
.venv/bin/python -m pytest backend/contrib/<slug> -q   # 저장소 루트
.venv/bin/python -m ruff check backend/contrib/<slug>   # 폴더를 지정합니다
npm run lint:md                                        # Markdown 을 고쳤다면, 저장소 루트
npm --prefix apps/<slug> run build                    # 독립 앱 빌드
```

`ruff check .`은 Git이 무시하는 `backend/contrib/<slug>/`를 건너뛰고 통과로 표시합니다
(Home 확인 2026-12-14). 동료 폴더는 항상 경로를 지정해 검사합니다.

Vite 앱의 게이트는 자기 `package.json` 에 둡니다. SKEWNONO 의 게이트는 그 앱을 보지
않습니다.
