# 동료용 시작 템플릿과 로컬 개발

SKEWNONO에 붙여넣을 작업 공간을 처음부터 맞는 구조로 만들기 위한 시작 템플릿입니다.
배포된 SKEWNONO는 공식 주소로 쓰고, 개발은 자기 PC에서 합니다.

개발용 틀은 따로 없습니다. **SKEWNONO 저장소를 Mock 모드로 띄운 것이 곧 틀입니다.**
신원 확인, 요청 제한, 오류 응답이 배포 환경과 같은 코드로 동작하므로 로컬에서 통과한 것이
붙여넣은 뒤에도 그대로 동작합니다. 기존 기능은 가짜 데이터로 뜨고 사내 접속 정보가 필요 없습니다.

## 들어 있는 것

```text
docs/contributing/starter/
├── apps/my_tool/                    화면 (Vite + Vue 3 앱)
│   ├── workspace.json               랜딩 카드의 묶음, 이름, 설명, 아이콘, 주소
│   ├── package.json                 Vue 3, Vite, Vue 플러그인
│   ├── vite.config.js               경로와 /api 프록시. 폴더 이름에서 슬러그를 읽습니다
│   ├── index.html                   페이지 뼈대
│   └── src/
│       ├── main.js                  앱을 띄우고 SKEWNONO의 테마를 따릅니다
│       ├── App.vue                  API 호출, 로딩·빈 결과·오류 표시
│       └── style.css                DESIGN.md의 토큰과 기본 스타일
└── backend/contrib/my_tool/         API (Flask 패키지)
    ├── __init__.py
    ├── routes.py                    요청 검증과 응답. 폴더 이름에서 슬러그를 읽습니다
    ├── data.py                      사내 데이터 접근. 지금은 예시 값을 돌려줍니다
    ├── tests/test_routes.py         정상 응답, 잘못된 요청 400, 소스 장애 503
    └── MIGRATION.md                 소유자, 사내 소스, 운영·복구 메모
```

화면은 `/api/<slug>/items`를 불러 표로 보여 주는 한 장입니다. 여기서 시작해 고쳐 나갑니다.

## Nuxt가 아니라 순수 Vue로 만듭니다

SKEWNONO는 Nuxt로 만들었지만 작업 공간은 순수 Vue 3로 만들어도 문제가 없습니다.
작업 공간은 따로 빌드한 정적 파일이고, SKEWNONO에서 넘어올 때 페이지 전체가 바뀝니다.
두 앱이 한 화면에서 함께 실행되지 않으므로 버전이나 라이브러리가 서로 부딪히지 않습니다.

대신 Nuxt가 주던 것은 없습니다. 아래는 직접 준비합니다.

| Nuxt에 있던 것 | 순수 Vue에서 |
| --- | --- |
| `ref`, `computed` 등의 자동 import | `import { ref } from 'vue'`로 직접 가져옵니다 |
| `useFetch`, `useAsyncData` | `fetch`를 직접 부릅니다 |
| 폴더 기반 라우팅 | 화면이 여러 장이면 `vue-router`를 추가하고 해시 방식(`createWebHashHistory`)을 씁니다 |
| NuxtUI 컴포넌트, 헤더, 장비·Fab 선택 | 없습니다. `style.css`의 `sk-*` 클래스로 만듭니다 |

Vue 단일 파일 컴포넌트로 만들어 두면 나중에 SKEWNONO의 Nuxt 화면으로 옮길 때도 그대로 쓸 수 있습니다.

## 1. 받아서 복사합니다

1. SKEWNONO 저장소를 받습니다. 공개 저장소라 로그인이 필요 없습니다.
2. 아래 두 폴더를 저장소 루트의 같은 자리에 복사하면서 이름을 자기 슬러그로 바꿉니다.
   루트에 `apps` 폴더가 없으면 먼저 만듭니다.

   | 템플릿 | 복사할 자리 |
   | --- | --- |
   | `docs/contributing/starter/apps/my_tool/` | `apps/<slug>/` |
   | `docs/contributing/starter/backend/contrib/my_tool/` | `backend/contrib/<slug>/` |

3. `apps/<slug>/workspace.json`의 `url`을 `/ws/<slug>/index.html`로 고치고 카드에 나올 `category`, `label`, `description`, `icon`을
   [등록 파일](../template-structure.md#등록-파일) 설명에 맞춰 정합니다.
4. [AGENTS.md 템플릿](../in-repo/AGENTS.md)을 두 폴더에 복사해 채웁니다. 사내 LLM이 읽는 작업 규칙입니다.

이름을 바꿀 곳은 **폴더 이름 두 개와 `workspace.json`의 `url` 한 줄**입니다. 나머지 경로는 코드가
폴더 이름에서 읽습니다. 슬러그는 영문 소문자로 시작하고 단어를 밑줄로 잇습니다(`my_tool`).
하이픈은 쓰지 않습니다. 기존 페이지와 겹치지 않는지는 [파일 구조](../file-structure.md#이름-정하기)에서 확인합니다.

두 폴더는 SKEWNONO의 Git이 무시합니다. `git status`에 나타나지 않는 것이 정상이며,
원본은 자기 사내 저장소나 보관 위치에서 관리합니다.

## 2. 백엔드를 띄웁니다

Python 3.11을 씁니다. 동료 PC에는 Python 패키지 설치 환경과 Node, npm이 준비되어 있습니다(소유자 확인 2026-12-14).
저장소 루트에서 실행합니다. Windows 기준이며, macOS·Linux에서는 `.venv/bin/python`을 씁니다.

```bat
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r backend\requirements.txt -r backend\requirements-dev.txt
```

`backend/.env` 파일을 만들고 아래 한 줄을 적습니다. 이 파일도 Git이 무시합니다.

```text
SKEWNONO_DATA_PROVIDER=mock
```

이 줄은 반드시 넣습니다. 없으면 사내 PC에서는 Office 모드로 판정될 수 있습니다.
이 설정은 SKEWNONO의 기존 기능에만 적용됩니다. 자기 `data.py`는 설정과 무관하게 사내 소스를 직접 읽습니다.

```bat
.venv\Scripts\python.exe index.py
```

`http://localhost:5050/api/<slug>/items`가 JSON으로 응답하면 준비가 끝난 것입니다.
파이썬 파일을 저장하면 서버가 스스로 다시 시작합니다.

## 3. 화면을 개발합니다

```bash
npm --prefix apps/<slug> install
npm --prefix apps/<slug> run dev
```

`http://localhost:5173/ws/<slug>/`를 엽니다. `/api` 요청은 2번의 Flask로 전달됩니다.
Flask 포트를 바꿨다면 `API_TARGET` 환경 변수에 주소를 넣고 개발 서버를 띄웁니다.

SKEWNONO의 Nuxt는 띄우지 않아도 됩니다. 랜딩 카드와 진입 주소 `/<slug-kebab>`까지 보고 싶을 때만
아래를 추가로 실행하고 `http://localhost:3000`을 엽니다.

```bash
npm --prefix apps/<slug> run build
npm --prefix frontend install
npm --prefix frontend run dev
```

Nuxt는 시작할 때만 등록 파일을 읽으므로 `workspace.json`을 고치면 다시 시작합니다.

## 4. 신원을 바꿔 확인합니다

로컬에서는 쿠키가 없으면 관리자입니다. 운영 사용자는 대부분 일반 사용자이므로 한 번은 바꿔서 봅니다.
브라우저 개발자 도구의 Application → Cookies → `localhost`에 `LASTUSER` 쿠키를 넣습니다.

| `LASTUSER` 값 | 신원 | 기대 |
| --- | --- | --- |
| 없음 | 관리자 `local-dev` | 정상 응답 |
| 숫자(예: `1234567`) | 일반 사용자 | 정상 응답, `user_id`가 그 숫자 |
| `X`로 시작 | 차단된 사용자 | 403 |

요청한 사용자는 `routes.py`에서 `g.user_id`로 읽습니다. 화면을 숨기는 것만으로는 권한이 되지 않으므로
제한이 필요하면 `routes.py`에서 검사합니다.

## 5. 템플릿에서 고칠 곳

| 파일 | 할 일 |
| --- | --- |
| `data.py` | 예시 값을 사내 조회로 바꿉니다. 연결은 함수 안에서 열고, 읽지 못하면 `RuntimeError`를 던집니다 |
| `routes.py` | 엔드포인트를 추가합니다. 경로는 모두 `/<slug>/`로 시작합니다 |
| `tests/test_routes.py` | 엔드포인트마다 정상 응답과 503을 하나씩 둡니다 |
| `src/App.vue` | 화면을 만듭니다. 컴포넌트는 `src/` 아래에 추가합니다 |
| `src/style.css` | 위쪽 토큰과 기본 스타일은 고치지 않습니다. 자기 스타일은 아래에 덧붙이고 색은 `--sk-*`만 씁니다 |
| `MIGRATION.md` | 소유자, 읽는 사내 소스, 공통 파일 변경 요청을 채웁니다 |

필요한 npm 패키지는 `apps/<slug>/package.json`에 직접 추가합니다. 글꼴 파일과 화면 점검표는
[DESIGN.md](../../../DESIGN.md#building-a-page-that-merges-cleanly)의 2단계와 5단계에 있습니다.
백엔드에서 지켜야 할 규칙 전체는 [코드 통합 안내](../in-repo/README.md#백엔드)에 있습니다.

## 6. 넘기기 전에 검사합니다

저장소 루트에서 실행합니다.

```bat
.venv\Scripts\python.exe -m pytest backend/contrib/<slug> -q
.venv\Scripts\python.exe -m ruff check backend/contrib/<slug>
npm --prefix apps/<slug> run build
```

`ruff check .`은 Git이 무시하는 폴더를 건너뛰고 통과로 표시하므로 폴더를 지정합니다.
빌드 결과는 `frontend/public/ws/<slug>/`에 생깁니다.

## 7. 넘깁니다

`apps/<slug>/`와 `backend/contrib/<slug>/` 두 폴더를 그대로 전달합니다.
`node_modules`와 빌드 결과는 넣지 않습니다. 소유자는 기존 두 폴더를 지우고 받은 폴더를 붙여넣은 뒤
[Office 작업 절차](../office-workflow.md)에 따라 빌드하고 배포합니다.

## 확인 범위

Home에서 2026-12-14에 확인했습니다. 템플릿을 다른 이름으로 복사해 테스트 3개, ruff, 빌드,
개발 서버의 `/api` 프록시, 일반·차단 신원, 밝은·어두운 테마, 오류 표시가 동작했습니다.
기존 기능과 같은 폴더 이름을 썼을 때 동료 패키지만 빠지는 것도 확인했습니다.
Windows와 사내 npm 저장소에서의 동작은 Office에서 확인합니다.
