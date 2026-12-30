# 동료 페이지 연결 안내

Home에서 공통 코드를 만들고 Office에서 동료의 작업 공간을 연결합니다.
Git 업데이트 방향은 **Home → Office**입니다. 동료의 소스와 사내 주소는 Office에만 둡니다.

동료 코드는 Git 이력으로 병합하지 않습니다. 동료가 처음부터 `apps/<slug>/`와
`backend/contrib/<slug>/` 두 폴더 구조로 만들고, 소유자는 그 폴더를 같은 자리에 그대로 붙여넣습니다.
두 폴더는 Home Git이 무시하므로 공통 코드 업데이트와 충돌하지 않습니다.

| 상황 | Office에서 준비할 것 | 안내 |
| --- | --- | --- |
| 동료가 이미 사내 서버에서 운영합니다. | 카테고리, 페이지 이름, 주소를 담은 파일 하나 | [링크 연결](linked/README.md) |
| SKEWNONO와 함께 배포하거나 같은 출처에서 API를 호출합니다. | 등록 파일, 독립 앱 빌드, 필요한 경우 Flask 패키지 | [코드 통합](in-repo/README.md) |

## 가장 빠른 연결 방법

Office의 저장소 루트에서 `apps/my_tool/workspace.json`을 만듭니다.
예시 주소를 검토한 사내 앱 주소로 바꿉니다.

```json
{
  "category": "운영 도구",
  "label": "Foup Manager",
  "description": "FOUP 위치와 사용 이력",
  "icon": "package",
  "url": "https://tool.example.internal/"
}
```

Nuxt 개발 서버를 다시 시작하거나 배포용 프런트엔드를 다시 빌드합니다.
랜딩 페이지의 **운영 도구** 아래에 생긴 **Foup Manager** 카드를 엽니다.
장비를 먼저 선택할 필요가 없습니다. 실험실 메뉴에는 추가되지 않습니다.

서비스 하나가 카드 하나입니다. `label`이 카드 제목, `description`이 그 아래 한 줄 설명입니다.
`category`는 카드가 놓일 묶음이며 `계측`(E-Beam, AFM과 같은 묶음)이나 `운영 도구` 중에서 고릅니다.
다른 이름을 쓰면 그 이름의 묶음이 뒤에 생기고, 생략하면 **작업 공간** 묶음에 들어갑니다.
항목마다의 규칙은 [등록 파일](template-structure.md#등록-파일)에 있습니다.

공유할 주소는 `/my-tool`입니다. 나중에 같은 폴더에서 앱을 직접 빌드해도 이 주소를 유지합니다.

## 문서 읽는 순서

1. [아키텍처와 기존 기능에 미치는 영향](architecture.md)에서 배포 방식을 정합니다.
2. [파일 구조와 소유권](file-structure.md)에서 동료가 맡을 경로와 이름을 정합니다.
3. [Office 작업 절차](office-workflow.md)에 따라 사내에서 검토하고 통합·배포합니다.

동료에게 무엇을 어떻게 나눠 줄지, 등록 파일에 무엇을 적을지, SKEWNONO에서 무엇이 남았는지는
[템플릿 구조와 확장 계획](template-structure.md)에 있습니다.

코드를 통합할 동료는 [시작 템플릿과 로컬 개발](starter/README.md)에서 출발합니다.
두 폴더를 복사해 자기 PC에서 SKEWNONO를 Mock 모드로 띄우고 개발합니다.

## 동료와 사내 LLM에 공유할 문서

- 같은 버전의 [CLAUDE.md](../../CLAUDE.md), [AGENTS.md](../../AGENTS.md),
  [DESIGN.md](../../DESIGN.md)를 읽기 전용 참고 자료로 공유합니다.
  공통 개발 규칙은 CLAUDE.md를 먼저 읽고 AGENTS.md에서 보충합니다.
- 독립 앱의 작업 지침은 [링크형 템플릿](linked/AGENTS.md) 또는
  [통합형 템플릿](in-repo/AGENTS.md)을 복사해 소유자와 범위를 채웁니다.
  독립 저장소의 루트 지침을 SKEWNONO 루트 지침으로 덮어쓰지 않습니다.
- UI는 [Building a Page That Merges Cleanly](../../DESIGN.md#building-a-page-that-merges-cleanly)의
  CSS 예제와 병합 전 점검표를 적용합니다. 독립 화면에는 공통 CSS가 자동으로 로드되지 않습니다.
  이동·탭 선택은 `--sk-ink`, 필터 선택은 `--sk-brand`, 강조선은 `--sk-accent`를 씁니다.
  기존 화면과 나란히 놓고 밝은 테마와 어두운 테마, 표 간격, 키보드 포커스,
  로딩·빈 결과·오류 표시를 비교합니다.
