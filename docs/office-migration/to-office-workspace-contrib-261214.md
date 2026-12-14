# 동료 작업 공간 연결 확인표 (2026-12-14)

동료가 만든 페이지를 SKEWNONO 랜딩 페이지에 연결하고, 동료 코드를 폴더째 붙여넣어 함께 배포하는
구조를 Home 에서 만들었습니다. 이 문서는 그 구조가 Office 환경(Windows, 사내 npm 저장소, 실제 신원,
배포 묶음)에서 그대로 동작하는지 확인하는 항목과 회신 답안지입니다.

Home 에서 확인한 것은 macOS 에서의 빌드, 임시 앱의 랜딩 카드와 이동, 임시 Flask 패키지의 응답입니다.
아래 항목은 Office 에서만 확인할 수 있습니다.

답은 글자 하나로 적습니다.

| 글자 | 뜻 |
| --- | --- |
| A | 적힌 기대대로입니다 |
| B | 다릅니다. 무엇이 다른지 한 줄로 적습니다 |
| ? | 확인하지 못했습니다 |

값(사내 주소, IP, 사번, 사내 경로)은 적지 않습니다. 버전 번호와 화면·로그 문구만 적습니다.

## 무엇이 추가되었는지

| 항목 | 동작 |
| --- | --- |
| 등록 파일 | `apps/<폴더>/workspace.json` 하나가 랜딩 카드 하나와 진입 주소 하나를 만듭니다 |
| 진입 주소 | 폴더 `zz_probe` 는 주소 `/zz-probe` 가 됩니다. 폴더 이름에 하이픈은 쓸 수 없습니다 |
| 랜딩 페이지 | 등록 파일이 없으면 이전과 같습니다. 있으면 E-Beam, AFM 카드 뒤에 카테고리 카드가 생깁니다 |
| 동료 백엔드 | `backend/contrib/<폴더>/` 에 둔 Flask 패키지가 자동 등록됩니다. 깨져도 그 패키지만 빠집니다 |
| Git | `apps/` 와 `backend/contrib/` 아래의 폴더, `frontend/public/ws/` 는 Git 이 무시합니다 |

이 확인표는 임시 앱 `zz_probe` 를 만들어 확인한 뒤 지웁니다. 운영에는 올리지 않습니다.

## 0. 준비

1. SKEWNONO 의 최신 코드를 받습니다(`git pull`). `office.py` 복사는 필요하지 않습니다.
2. 저장소 루트에 `apps` 폴더가 아직 없는 상태에서 Nuxt 개발 서버를 다시 시작합니다.

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 0-1 | Nuxt 시작 로그 | 오류 없이 시작합니다. `[office] Skipping` 으로 시작하는 줄이 없습니다 |
| 0-2 | 랜딩 페이지 | 카드, 실험실 메뉴, System Status 숫자가 받기 전과 같습니다 |

0-1 이 B 이면 여기서 멈추고 오류의 첫 줄을 회신합니다.

## 1. 링크형 (주소만 등록)

저장소 루트에 `apps/zz_probe/workspace.json` 을 UTF-8 로 만듭니다. `url` 에는 사내에서 열리는 아무
사내 페이지 주소를 넣습니다. 그 주소는 회신에 적지 않습니다.

```json
{
  "category": "확인용",
  "label": "링크 확인",
  "url": "http://여기에-사내-페이지-주소/"
}
```

Nuxt 개발 서버를 다시 시작합니다. 등록 파일은 시작할 때만 읽습니다.

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 1-1 | 랜딩 페이지 | `확인용` 카드가 새로 생기고 그 안에 `링크 확인` 한 줄이 있습니다. 기존 카드는 그대로입니다 |
| 1-2 | `링크 확인` 을 누름 | 등록한 사내 페이지로 이동합니다 |
| 1-3 | 이동한 뒤 브라우저 뒤로 가기 | 랜딩 페이지로 돌아옵니다. 사내 페이지로 다시 튕기지 않습니다 |
| 1-4 | 주소창에 `/zz-probe` 를 직접 입력 | 같은 사내 페이지로 이동합니다 |
| 1-5 | 저장소 루트에서 `git status --short` | `apps/` 로 시작하는 줄이 없습니다 |
| 1-6 | 실험실 메뉴와 System Status 숫자 | 받기 전과 같습니다. 실험실 메뉴에 `링크 확인` 이 없습니다 |

다음은 등록 파일이 잘못되었을 때의 동작입니다. `workspace.json` 의 마지막 `}` 를 지우고 Nuxt 를 다시
시작합니다.

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 1-7 | Nuxt 시작 로그 | `[office] Skipping` 으로 시작하는 줄이 한 번 나오고 서버는 정상으로 뜹니다 |
| 1-8 | 랜딩 페이지 | `확인용` 카드만 사라지고 나머지는 정상입니다 |

확인한 뒤 `}` 를 되돌립니다.

## 2. 통합형 (폴더째 붙여넣기)

동료가 넘겨준 두 폴더를 그대로 붙여넣는 상황을 흉내 냅니다. 아래 파일 여섯 개를 만듭니다.

`apps/zz_probe/workspace.json` 은 `label` 과 `url` 을 바꿉니다.

```json
{
  "category": "확인용",
  "label": "통합 확인",
  "url": "/ws/zz_probe/index.html"
}
```

`apps/zz_probe/package.json`

```json
{
  "name": "zz-probe",
  "private": true,
  "type": "module",
  "scripts": { "build": "vite build" },
  "devDependencies": { "vite": "^8.0.0" }
}
```

`apps/zz_probe/vite.config.js`

```js
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/ws/zz_probe/',
  build: { outDir: '../../frontend/public/ws/zz_probe', emptyOutDir: true }
})
```

`apps/zz_probe/index.html`

```html
<!doctype html>
<html lang="ko">
  <head>
    <meta charset="utf-8">
    <title>zz_probe</title>
  </head>
  <body>
    <h1>zz_probe</h1>
    <p><a href="/">SKEWNONO로 돌아가기</a></p>
    <pre id="out">불러오는 중</pre>
    <script type="module">
      fetch('/api/zz_probe/ping')
        .then(async res => res.status + ' ' + await res.text())
        .catch(err => '요청 실패: ' + err)
        .then((text) => { document.getElementById('out').textContent = text })
    </script>
  </body>
</html>
```

`backend/contrib/zz_probe/__init__.py`

```python
from .routes import bp
```

`backend/contrib/zz_probe/routes.py`

```python
from flask import Blueprint, g, jsonify

bp = Blueprint("zz_probe", __name__)


@bp.get("/zz_probe/ping")
def ping():
    return jsonify({"user_id": getattr(g, "user_id", None)})
```

저장소 루트에서 실행합니다.

```bash
npm --prefix apps/zz_probe install
npm --prefix apps/zz_probe run build
```

사내 npm 저장소에 Vite 8 이 없으면 `"vite"` 의 버전을 설치되는 것으로 바꾸고 2-1 을 B 로 적습니다.
설치 자체가 안 되면 2-1, 2-2 를 B 로 적고, `apps/zz_probe/index.html` 을
`frontend/public/ws/zz_probe/index.html` 로 손으로 복사한 뒤 계속합니다.

Flask 와 Nuxt 개발 서버를 모두 다시 시작합니다.

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 2-1 | `install` 결과 | 오류 없이 끝납니다 |
| 2-2 | `build` 결과 | `frontend/public/ws/zz_probe/` 에 `index.html` 과 `assets/` 안의 js 파일 하나가 생깁니다. 출력에 `will not be emptied` 가 없습니다 |
| 2-3 | Flask 시작 로그 | `contrib feature` 로 시작하는 `failed to load` 줄이 없습니다 |
| 2-4 | 랜딩 페이지의 `통합 확인` 을 누름 | 제목 `zz_probe` 화면이 열리고 그 아래에 `200 {"user_id":"..."}` 가 보입니다 |
| 2-5 | 그 `user_id` 값 | 주소창에 `/api/me` 를 열었을 때 보이는 본인 식별값과 같습니다. `null` 이 아닙니다 |
| 2-6 | 화면의 `SKEWNONO로 돌아가기` 를 누름 | 랜딩 페이지로 돌아옵니다 |
| 2-7 | 저장소 루트에서 `git status --short` | `apps/`, `backend/contrib/`, `frontend/public/ws/` 로 시작하는 줄이 없습니다 |
| 2-8 | `ruff check backend/contrib/zz_probe` (평소 쓰는 Python 으로 `-m ruff`) | `All checks passed!` 입니다 |

다음은 동료 패키지가 깨졌을 때의 동작입니다. `routes.py` 의 맨 위에 아래 한 줄을 넣고 Flask 를 다시
시작합니다.

```python
raise ValueError("probe")
```

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 2-9 | Flask 시작 | 서버는 정상으로 뜹니다. 로그에 `contrib feature backend.contrib.zz_probe failed to load, skipped` 가 있습니다 |
| 2-10 | 기존 페이지 아무 곳 | 평소대로 데이터가 나옵니다 |
| 2-11 | `통합 확인` 화면 | `200` 대신 `404` 로 시작하는 줄이 보입니다 |

확인한 뒤 그 한 줄을 지우고 Flask 를 다시 시작합니다.

## 3. 배포 묶음 (운영에 올리지 않음)

무시된 폴더가 배포 묶음에 실제로 들어가는지 봅니다. 평소 순서대로 프런트엔드를 빌드하고
`scripts.deploy.pack` 을 실행합니다. `pack_copy` 는 이번에는 실행하지 않습니다. 배포용 폴더에 임시
앱이 섞이지 않게 하기 위해서입니다.

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 3-1 | 프런트엔드 빌드 | 성공합니다. `[office] Skipping` 줄이 없습니다 |
| 3-2 | 묶음 안의 `backend/contrib/zz_probe/routes.py` | 있습니다 |
| 3-3 | 묶음 안의 `frontend/.output/public/ws/zz_probe/index.html` | 있습니다 |
| 3-4 | 묶음 안의 `apps` 폴더 | 없습니다(소스는 묶음 대상이 아닙니다) |

다음은 회사 Git 으로 push 하는 배포용 폴더에서 실행합니다. 파일을 만들지 않고 무시 규칙만 묻는
명령입니다.

```bash
git check-ignore -v backend/contrib/zz_probe/routes.py frontend/.output/public/ws/zz_probe/index.html
```

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 3-5 | 위 명령의 출력 | 아무것도 출력하지 않습니다(두 경로 모두 무시되지 않습니다) |

3-5 가 B 이면 출력의 맨 앞(어느 파일의 몇 번째 줄 규칙인지)만 적습니다. 만든 묶음은 지웁니다.

## 4. Home 이 모르는 사실

| 번호 | 질문 | A | B |
| --- | --- | --- | --- |
| 4-1 | Office 작업 폴더에 Home 업데이트를 받는 방법 | 같은 폴더에서 `git pull` 만 합니다 | 폴더를 새로 받거나 `git clean` 을 씁니다(한 줄) |
| 4-2 | 사내 Git 에 동료 코드 보관용 저장소를 새로 만들 수 있습니까 | 있습니다 | 없습니다(대신 쓸 보관 수단의 종류 한 줄) |
| 4-3 | 동료 PC 에서 SKEWNONO 를 받아 Flask 와 Nuxt 를 띄울 수 있습니까(Python 3.11, Node, 사내 npm·pip 저장소) | 있습니다 | 없습니다(무엇이 막히는지 한 줄) |
| 4-4 | 운영 배포는 지금도 배포용 폴더에서 회사 Git 으로 push 하는 방식입니까 | 그렇습니다 | 아닙니다(한 줄) |

4-1 이 B 이면 무시된 동료 폴더가 업데이트 때 함께 지워지므로 Home 에서 절차를 바꿉니다.

값 질문입니다. 한 줄로 적습니다. 정해진 것이 없으면 `미정` 으로 적습니다.

- 4-5 처음 연결할 동료 앱의 현재 상태. 예: `사내 서버에서 운영 중`, `소스만 있음`, `아직 없음`
- 4-6 그 앱의 기술 구성. 예: `Flask+Jinja`, `Streamlit`, `Vue+Flask`, `정적 HTML`
- 4-7 그 앱이 SKEWNONO 에서 필요로 하는 것. 예: `없음`, `로그인 신원만`, `기존 API 도`

## 5. 정리

1. `apps/zz_probe/`, `backend/contrib/zz_probe/`, `frontend/public/ws/zz_probe/` 를 지웁니다.
2. Flask 와 Nuxt 개발 서버를 다시 시작합니다.
3. 다음 실제 배포 전에 프런트엔드를 다시 빌드합니다. 3번에서 만든 빌드 결과에 임시 앱이 남아 있습니다.

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 5-1 | 랜딩 페이지 | `확인용` 카드가 없고 받기 전과 같습니다 |
| 5-2 | 주소창에 `/zz-probe` 를 직접 입력 | 404 화면입니다. 임시 앱으로 이동하지 않습니다 |

## 6. 회신 답안지

```text
[0] 0-1 _  0-2 _
[1] 1-1 _  1-2 _  1-3 _  1-4 _  1-5 _  1-6 _  1-7 _  1-8 _
[2] 2-1 _  2-2 _  2-3 _  2-4 _  2-5 _  2-6 _
    2-7 _  2-8 _  2-9 _  2-10 _  2-11 _
[3] 3-1 _  3-2 _  3-3 _  3-4 _  3-5 _
[4] 4-1 _  4-2 _  4-3 _  4-4 _
    4-5 앱 상태: ________
    4-6 기술 구성: ________
    4-7 필요한 것: ________
[5] 5-1 _  5-2 _
B 로 답한 번호의 한 줄 설명:
```
