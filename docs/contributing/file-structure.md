# 작업 공간 파일 구조와 소유권

예시 기능은 `my_tool`입니다. 같은 구조의 복사용 파일이 [시작 템플릿](starter/README.md)에 있습니다. **링크만 연결하면 Office에서 필요한 파일은
`apps/my_tool/workspace.json` 하나입니다.** 코드를 통합할 때만 나머지를 추가합니다.

```text
skewnono_v3_nuxt/
├── apps/my_tool/                        Office 전용 사본
│   ├── workspace.json                   랜딩 카드의 묶음, 이름, 설명, 아이콘, 주소
│   ├── AGENTS.md                        동료 작업 규칙
│   ├── package.json, package-lock.json  독립 앱 의존성 및 빌드 명령
│   ├── vite.config.ts                   정적 경로와 빌드 출력 위치
│   └── src/                             동료 화면
├── backend/contrib/my_tool/             Office 전용 사본, API가 필요할 때만 추가
│   ├── __init__.py                      bp 노출
│   ├── routes.py                        요청 검증과 응답
│   ├── data.py                          사내 데이터 접근
│   ├── tests/                           API 검사
│   └── MIGRATION.md                     소유자, 의존성, 운영·복구 방법
└── frontend/public/ws/my_tool/          빌드 결과만 배치
    ├── index.html
    └── assets/
```

## 이름 정하기

- 폴더 이름은 영문 소문자로 시작하고 소문자·숫자 단어를 밑줄 하나로 구분합니다.
  `my_tool`은 페이지 `/my-tool`, Flask Blueprint `my_tool`, API `/api/my_tool/...`에 대응합니다.
- 이름은 동료가 정합니다. 등록 전에 기존 페이지, 다른 앱 이름, Blueprint 이름과 API 첫 경로를 대조합니다.
  프런트엔드 경로 검사만으로 API 충돌을 찾을 수 없습니다.
- 기존 기능과 같은 이름(`storage`, `sem_list` 등)을 쓰면 동료 패키지가 등록에서 빠지고
  부팅 로그에 `contrib feature ... failed to load`가 남습니다. 기존 기능은 그대로 동작합니다.
- `workspace.json`은 BOM 없는 UTF-8 JSON으로 저장합니다. Windows PowerShell 5.1의
  `Set-Content -Encoding UTF8`과 `Out-File -Encoding utf8`은 BOM을 붙이고, `>`는 UTF-16으로 씁니다.
  PowerShell에서는 `[IO.File]::WriteAllText($path, $json)`을 사용하고 `$path`에는 절대 경로를 줍니다.
  읽는 쪽은 UTF-8 BOM을 무시하지만 UTF-16은 읽지 못합니다.
  건너뛴 파일은 Nuxt 시작 로그의 `[office] Skipping` 줄에 사유와 함께 나옵니다.
- `category`는 랜딩에서 카드를 모으는 묶음의 이름입니다.
  앞뒤 공백을 제거한 뒤 대소문자까지 같으면 같은 묶음입니다. 생략하면 `작업 공간`을 사용합니다.
  `label`은 카드 제목이고, `description`과 `icon`은 생략할 수 있는 한 줄 설명과 Lucide 아이콘 이름입니다.
  `url`은 사내 HTTP(S) 절대 주소 또는 정확히 `/ws/my_tool/index.html`입니다.
  경로는 폴더 이름에서 만들어집니다. 표시 이름만 바꿔도 북마크는 유지됩니다.

## Home에서 유지하는 공통 파일

| 파일 | 역할 |
| --- | --- |
| [nuxt.config.ts](../../frontend/nuxt.config.ts) | 시작·빌드 시 등록 파일을 찾아 페이지를 추가합니다. |
| [workspace.ts](../../frontend/app/utils/office/workspace.ts) | 등록 파일을 검증합니다. |
| [services.ts](../../frontend/app/utils/services.ts) | 랜딩에 나올 서비스와 묶음 순서를 정합니다. |
| [WorkspaceRedirect.vue](../../frontend/app/WorkspaceRedirect.vue) | 등록한 주소로 이동합니다. |
| [index.vue](../../frontend/app/pages/index.vue) | 랜딩 페이지에 묶음별로 서비스 카드를 표시합니다. |
| [backend/__init__.py](../../backend/__init__.py) | Flask 기능을 자동 발견하고 등록합니다. |
| [.gitignore](../../.gitignore) | Office 사본과 빌드 결과를 Home Git 추적에서 제외합니다. |

기능마다 `frontend/app/pages/`, `headerNav.ts`, 공통 `package.json`이나 Flask 팩토리를
수정할 필요가 없습니다. [Office 작업 절차](office-workflow.md)에서 사본을 관리합니다.
