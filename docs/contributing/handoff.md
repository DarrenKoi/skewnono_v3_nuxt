# 동료 페이지 확장 구조 인계

2026-12-14 기준입니다. Home의 공통 확장 코드와 문서를 `main`에 커밋·푸시했습니다.
Office 확인 항목은 [동료 작업 공간 연결 확인표](../office-migration/to-office-workspace-contrib-261214.md)에
있고, 회신 전까지 Office 동작은 미검증입니다.

## 확정한 방향

- Git 업데이트는 **Home → Office 단방향**입니다. 동료 코드와 사내 URL은 Office에서만
  관리하고 병합합니다. Office 전용 기능에는 Mock을 만들지 않습니다.
- 진입점은 **랜딩 페이지의 카테고리 카드**입니다. E-Beam Metrology와 AFM Metrology
  다음에 새 카드를 배치합니다. 장비 선택 없이 진입하며 실험실 메뉴에는 추가하지 않습니다.
  기존 장비 수와 System Status 집계는 그대로 둡니다.
- 같은 카테고리의 링크는 한 카드에 모입니다. 분류를 생략하면 `작업 공간`으로 묶습니다.
  기존 장비 카드와 이름을 같게 써도 그 카드 안으로 합쳐지지 않습니다.
- 동료에게 같은 버전의 [CLAUDE.md](../../CLAUDE.md), [AGENTS.md](../../AGENTS.md),
  [DESIGN.md](../../DESIGN.md)를 공유합니다. 독립 앱은 공통 CSS나 헤더를 자동으로
  상속하지 않으므로 DESIGN.md의 독립 앱용 예제와 점검표를 적용합니다.

## 등록에서 화면까지

Office에서 `apps/my_tool/workspace.json`을 만듭니다. 다음은 예시이며 실제 등록값은 미정입니다.

```json
{
  "category": "Process Analytics",
  "label": "공정 분석",
  "url": "https://tool.example.internal/"
}
```

1. [nuxt.config.ts](../../frontend/nuxt.config.ts)가 시작·빌드 시 등록 파일을 읽습니다.
   [workspace.ts](../../frontend/app/utils/office/workspace.ts)가 이름과 주소를 검사합니다.
   폴더 이름 `my_tool`에서 진입 주소 `/my-tool`을 만듭니다.
2. [index.vue](../../frontend/app/pages/index.vue)가 등록된 경로를 카테고리별로 묶습니다.
   [WorkspaceRedirect.vue](../../frontend/app/WorkspaceRedirect.vue)가 선택한 주소로 이동합니다.
3. [링크형](linked/README.md)은 동료 서버에서 운영합니다. [통합형](in-repo/README.md)은
   같은 등록 파일의 `url`을 `/ws/my_tool/index.html`로 바꾸고 Vite 앱을 Nuxt보다 먼저
   빌드합니다. 두 방식 모두 공유 주소는 `/my-tool`입니다.
4. 통합형에 API가 필요하면 기존 Flask 자동 등록 경로인 `backend/contrib/my_tool/`에
   패키지를 둡니다. `/api/my_tool/...`의 권한과 경로 충돌은 별도로 확인합니다.

설계 배경은 [아키텍처](architecture.md), 담당 경로는 [파일 구조](file-structure.md),
빌드·배포·복구는 [Office 작업 절차](office-workflow.md)에 있습니다.

## 이전 세션에서 확인한 범위

- Home에서 프런트엔드 테스트 2,251개와 타입 검사, Markdown 검사를 통과했습니다.
  ESLint 오류는 없었고 기존 경고가 2개 있었습니다. 등록 유무 두 조건에서 빌드했습니다.
- 임시 앱으로 브라우저에서 카테고리 두 개 생성, 동일 카드에 링크 두 개 표시,
  링크형·통합형 이동과 기존 실험실 메뉴 유지를 확인했습니다.
- 실제 Office 인증, 사내 서버 연결, 동료 Flask 패키지, 사내 배포와 복구는 미검증입니다.

## 다음 세션에서 이어갈 일

1. 첫 동료 앱의 담당자, 카테고리, 페이지 이름, 폴더 이름과 배포 방식을 정합니다.
   아직 예시 앱을 상시 등록하지 않았습니다.
2. Office에서 확인표를 실행하고 회신을 `docs/office-migration/`에 기록합니다.
   B로 돌아온 항목은 Home에서 고칩니다.
3. Office에서 사내 원본 보관 위치를 정하고 첫 앱을 연결합니다.
   `apps/<slug>/`와 `backend/contrib/<slug>/`는 Git이 무시하므로 별도 백업이 필요합니다.
   다음 Home 업데이트 후에도 사내 원본으로 다시 조립하고 확인할 수 있어야 합니다.
