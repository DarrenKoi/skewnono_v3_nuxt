# Codex 1차 의견 요청: 랜딩 페이지 시안 방향과 동료 템플릿 구조

추적 중인 파일은 **하나도 수정하지 마세요** (do not modify any tracked file).
쓰는 파일은 `.scratch/landing-refresh-261231/codex-r1.md` 하나뿐입니다. 서버와 브라우저를 띄우지 마세요.

## 사용자 요청 (원문)

> skewnono 랜딩 페이지를 새로 리뉴얼하고 싶어. 시안들을 5개 정도 보고 싶어.
> 1. 앞으로 협업을 통해 새로운 항목들이 추가될텐데 어떤 UI로 추가되는게 좋을까? Thickness Metrology, Foup Manager,
>    File Manager등 여러 기능들이 앞으로 추가되고 사용자들에게 서비스가 제공될거야.
> 2. 시스템 Status가 중복이 되고 있음. DB 연결에 대한 status와 장비 연결에 대한 status가 분리되어 있음. 하나로 합치고
>    별도 페이지를 만들까? 또는 쉽게 요약으로 볼 수 있게 해야 함.
> 3. 새로운 서비스들이 추가되면 E-Beam Metrology, AFM 등등의 Component도 사이즈가 줄어야 다른 서비스의 카드들이
>    추가될텐데, 어떤 식으로 세련되게 만들 수 있을까?

> (추가) 협업을 위해 동료들에게 template을 제공해야 하는데 어떤 식으로, 어떤 파일 구조와 기본 세팅들을 제공해줘서 쉽게
> skewnono에 merge할 수 있을 지, 그 구조를 docs에 작성해줘. 확장성을 위해 skewnono의 현 파일 구조를 바꿔야 하면 알려줘.

이번 산출물은 **HTML 시안 5개 + 상태 페이지 시안 + docs 문서**입니다. 앱 코드는 고치지 않습니다.

## 볼 것

- 화면: `docs/design/landing-refresh-261231/current/landing-light.webp` (1920×1080)
- 코드: `frontend/app/pages/index.vue`, `components/home/*`, `pages/tool-roster.vue`, `utils/office/workspace.ts`,
  `utils/headerNav.ts`, `frontend/nuxt.config.ts` 의 `pages:extend`, `backend/health/`, `backend/__init__.py` 의 contrib 로더
- 규칙: `DESIGN.md`, `docs/adr/0006-page-grouping-by-domain-and-object.md`
- 동료 안내: `docs/contributing/**` (시작 템플릿 `starter/` 는 이미 있습니다)

## 코드에서 알 수 없는 사실

- 사용자는 1920×1080 마우스 환경입니다. 하루 60~70명이 대부분 매일 같은 화면으로 갑니다.
- 장비가 몇 대 미연결인 것은 평소 상태입니다(사무실 390대 중 수십 대). DB 가 끊기는 것은 사고입니다.
- 이 저장소는 공개 GitHub 입니다. 사내는 익명 pull 만 가능하므로 동료 코드와 사내 주소는 여기 올라올 수 없습니다.
- 랜딩의 FAB 선택은 e-beam 링크에만 쓰입니다. AFM 은 장비마다 fab 이 정해져 있습니다.
- 여러 기능의 데이터를 엮는 허브 페이지는 유지보수 이유로 기각된 적이 있습니다. 링크만 두는 것은 괜찮습니다.

## 내가 생각한 시안 5개

모두 슬로건, 반출 금지 고지를 유지하고, FAB 선택은 E-Beam 안으로 옮기며, 서비스 2 / 5 / 12개일 때를 눌러 볼 수 있게 합니다.

- **A. 서비스 카드 격자**: 같은 규격의 카드가 계측 / 운영 도구 두 묶음으로. 카드 안에 하위 링크를 칩처럼. 상태는 슬로건 옆 한 줄.
- **B. 서비스 목록표**: 서비스 하나가 한 행(이름, 설명, 바로 가기, 상태, 담당). 상태가 열이 되어 서비스마다 붙음.
- **C. 이어서 하기**: 검색창과 최근 본 화면, 즐겨찾기가 먼저. 서비스는 작은 아이콘 줄.
- **D. 왼쪽 서비스 목록 + 오른쪽 상세**: 고른 서비스의 장비 계열과 기능 바로 가기가 오른쪽에. 새 서비스는 왼쪽 한 줄.
- **E. FAB × 장비 현황판**: 행은 장비 계열, 열은 fab, 칸은 연결 대수. 칸을 누르면 그 계열·fab 으로 이동. FAB 선택과 System Status 를 대신함. 다른 서비스는 아래 작은 타일.

상태: DB 는 판정(정상/장애), 장비는 판정 없이 대수만. 랜딩에는 한 줄 요약, 자세한 것은 `/status` 한 페이지
(데이터 저장소 3개 + 계열별 연결 + 지금의 `/tool-roster` 미연결 장비)로 합침.

## 내가 생각한 템플릿 방향

지금 구조(`apps/<slug>/` + `backend/contrib/<slug>/`, 폴더 교체로 병합)를 유지하고 다음만 보탭니다.

1. `workspace.json` 에 선택 필드 `description`, `icon`, `group`(metrology/operation), `owner`, `stage` 추가.
2. E-Beam·AFM 도 `index.vue` 하드코딩에서 빼서 `utils/services.ts` 목록 하나로. 랜딩은 이 목록과 workspace 를 같은 모양으로 그림.
3. `apps/_kit/` (이것만 Git 추적): 토큰·글꼴 CSS, 상단 바, fetch 래퍼, Vite 공통 설정. 지금은 토큰 195줄이 템플릿마다 복사됨.
4. `python -m scripts.workspaces new|check <slug>`: 복사·이름 바꾸기와 넘기기 전 검사를 한 명령으로.
5. contrib 등록 실패(`SKEWNONO_CONTRIB_FAILED`)를 상태 페이지에 표시.

## 답해 주세요

### A. 시안
1. 다섯 개 가운데 서로 너무 비슷하거나 버릴 것이 있나요? 있으면 대신 넣을 구조를 하나 제안하세요.
2. 각 시안이 서비스 12개일 때 깨지는 지점 한 줄씩.
3. 하나만 고른다면 무엇이고 왜인가요? 두 번째는? 섞는다면 무엇을 섞나요?
4. 상태 통합 방식에 반대할 점. 특히 "장비는 판정하지 않는다"와 `/tool-roster` 흡수.

### B. 템플릿
5. 1~5 가운데 필요 없는 것, 빠진 것. 코드로 확인되는 문제는 file:line 으로.
6. 현 파일 구조에서 **반드시** 바꿔야 할 것과 바꾸면 안 되는 것.

짧고 구체적으로. 칭찬이나 요약은 필요 없습니다. 끝나면 파일을 쓰고 멈추세요.
