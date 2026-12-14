# Office에서 연결하고 업데이트하기

## 1. 사내에서 원본과 배포 사본을 분리합니다

Home Git은 공통 코드만 Office로 전달합니다. **동료 코드의 병합은 사내에서 끝납니다.**
사내 Git을 쓸 수 있으면 별도 저장소에서 동료의 변경을 검토·병합합니다.
없으면 사내 공유 경로에 버전별 원본과 이전 배포본을 보관합니다.
Home으로 patch, 사내 주소, 소스, 데이터를 보내지 않습니다.

사내 원본도 [같은 상대 경로](file-structure.md)를 쓰면 검토한 버전을 그대로 옮길 수 있습니다.
예를 들어 `apps/my_tool/`과 `backend/contrib/my_tool/` 두 폴더만 배포 사본에 반영합니다.
병합은 Git 이력이 아니라 **폴더 교체**입니다. 기존 폴더 위에 덮어쓰면 삭제된 파일이 남으므로
두 폴더를 먼저 지운 뒤 검토한 버전을 붙여넣습니다.
사내 원본 버전과 Home의 `git rev-parse HEAD` 값을 함께 기록합니다.

## 2. 연결 방식을 선택합니다

- **링크형**은 [등록 예제](README.md#가장-빠른-연결-방법)대로 주소를 적고 4단계로 갑니다.
- **통합형**은 동료 앱을 독립적으로 빌드합니다. 등록 파일을 아래처럼 바꾸면
  기존 링크형의 진입 주소를 유지할 수 있습니다. 새 API가 필요하면
  [백엔드 규칙](in-repo/README.md#백엔드)에 따라 패키지를 추가합니다.

```json
{
  "category": "Process Analytics",
  "label": "공정 분석",
  "url": "/ws/my_tool/index.html"
}
```

## 3. 통합형 앱을 먼저 빌드합니다

사내에서 승인한 의존성을 준비하고 동료 앱 자체의 테스트를 실행합니다.
Vite 설정 예시입니다. 출력 경로는 자기 앱 폴더로 한정합니다.

```ts
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/ws/my_tool/',
  build: { outDir: '../../frontend/public/ws/my_tool', emptyOutDir: true }
})
```

`emptyOutDir: true`가 없으면 Vite는 앱 폴더 밖의 출력 폴더를 비우지 않아 이전 산출물이 남습니다.

저장소 루트에서 실행합니다. 백엔드가 없는 앱은 Python 두 줄을 생략합니다.
Windows에서는 `.venv/bin/python`을 `.venv\Scripts\python.exe`로 바꿉니다.

```bash
.venv/bin/python -m ruff check backend/contrib/my_tool
.venv/bin/python -m pytest backend/contrib/my_tool -q
npm --prefix apps/my_tool run build
```

새로 생성한 `frontend/public/ws/my_tool/index.html`과 자산 파일을 확인합니다.
여러 앱이면 모두 빌드한 뒤 다음 단계로 갑니다. 오래된 산출물도 파일 검사에 통과하므로
빌드 실패 시 배포를 중단합니다. Flask 패키지가 바뀌면 백엔드를 재시작합니다.

## 4. 전체 앱을 확인하고 배포합니다

- 등록 파일을 바꿀 때마다 Nuxt 개발 서버를 다시 시작합니다.
  배포할 때는 저장소 루트에서 `npm --prefix frontend run build`를 실행합니다.
  실행 중인 서버에서 JSON만 수정해도 랜딩 카드가 즉시 바뀌지는 않습니다.
- 빌드 로그의 `[office] Skipping`과 Flask 부팅 로그의 `contrib feature`를 확인합니다.
  누락된 등록 파일은 경고 없이 제외됩니다. 랜딩 카드별 링크를 예정된 앱 목록과 대조합니다.
- 랜딩 페이지에서 해당 카테고리의 링크, `/my-tool` 직접 접속, 새로고침, 뒤로 가기와 기존 페이지를 확인합니다.
  통합형은 정적 자산, 실제 사내 데이터 조회, 권한 거부와 오류 화면도 확인합니다.
  링크형은 목적지 서버의 사용자 인증과 복귀 링크를 확인합니다.
- 기존 사내 배포 절차에 따라 새 프런트엔드 결과물과 필요한 Flask 패키지를 함께 배포합니다.
  Git 추적 파일만 복사하는 배포 방식에서는 Office 전용 패키지가 빠집니다.

## 5. 다음 Home 업데이트와 복구

1. Office 사본에만 남은 변경을 먼저 사내 원본에 보관합니다.
   `git status`에는 무시된 파일이 보이지 않습니다. `git clean -fdx`와 폴더 교체는
   사본을 삭제할 수 있습니다. 이미 추적 중인 파일은 gitignore로 보호되지 않습니다.
2. Home 업데이트를 적용하고 경로 충돌과 기존 API 변경을 확인합니다.
   사내 원본에서 필요한 폴더만 다시 배치하고 위 빌드와 검증을 반복합니다.
3. 장애 시 직전의 Home 버전과 사내 버전, 빌드 결과를 한 세트로 복구합니다.
   랜딩 링크와 진입 경로만 빼려면 해당 `workspace.json`을 등록 경로 밖으로 옮기고 재빌드합니다.
   완전 철회 시 정적 결과물과 Flask 패키지도 배포 대상에서 빼고 서버를 재시작합니다.
