# AGENTS.md 템플릿 (저장소 안에서 기여)

이 파일을 `backend/contrib/<slug>/AGENTS.md` 와 `apps/<slug>/AGENTS.md` 에 복사하고
`<...>` 를 채웁니다. 아래 가로줄 밑이 동료의 사내 LLM 이 읽는 본문입니다.

---

# `<slug>` 작업 공간

- 소유자: `<이름>`
- 목적: `<한 줄>`
- 읽는 사내 소스: `<OpenSearch 인덱스 / Redis 키>`
- 부르는 SKEWNONO API: `<없음 또는 목록>`

## 이 저장소에서 당신의 자리

당신은 SKEWNONO 저장소 안의 **한 기능**를 맡습니다. 담당 경로 밖의 코드는 소유자의
것이고, 당신이 만든 것이 깨져도 SKEWNONO 가 뜨도록 설계되어 있습니다. 그 설계를
지키는 것이 당신의 첫 번째 규칙입니다.

작업 전에 SKEWNONO 루트의 `CLAUDE.md`, `AGENTS.md`, `DESIGN.md`와
`docs/contributing/README.md`, `docs/contributing/in-repo/README.md`를 읽습니다.
독립 앱에도 DESIGN.md의 CSS 예제와 병합 전 점검표를 적용합니다.

## 반드시 지킬 것

1. **편집 범위.** `backend/contrib/<slug>/` 와 `apps/<slug>/` 안만 편집합니다. 카테고리, 페이지 이름과 주소는
   `apps/<slug>/workspace.json`에 등록합니다. 공통 파일 변경이 필요하면
   `MIGRATION.md`에 이유를 적어 소유자에게 맡깁니다.
2. **import 범위.** 공유 코드 중 import 해도 되는 것은 `backend._core` 뿐입니다. 다른
   기능 패키지(`backend.sem_list` 등), `backend._runtime`, `backend._auth`,
   `backend._logging` 은 import 하지 않습니다.
3. **슬러그.** 백엔드 폴더와 API 접두어는 `<slug>` (snake_case), 페이지 경로는
   `/<slug-kebab>` 입니다. 바꾸지 않습니다.
4. **패키지 모양.** `__init__.py` 에 `from .routes import bp`, `routes.py` 에
   `bp = Blueprint("<slug>", __name__)`, 모든 경로는 `/<slug>/...` 로 시작
   (하나라도 벗어나면 패키지 전체가 등록에서 빠집니다),
   `tests/__init__.py` 가 있어야 합니다.
5. **import 시점에 사내 자원을 만지지 않습니다.** 연결은 첫 호출에서 엽니다.
6. **에러.** 사내 소스를 못 읽으면 `raise RuntimeError("...")` (정확히 이 클래스),
   잘못된 요청은 `flask.abort(400)`. 다른 기능의 예외 클래스를 가져오지 않습니다.
7. **동시성.** 스레드, 타이머, 스케줄러를 만들지 않습니다. 주기 작업이 필요하면
   `MIGRATION.md` 에 적고 소유자에게 맡깁니다.
8. **의존성.** `backend/requirements.txt` 와 `frontend/package.json` 을 편집하지
   않습니다. 새 패키지가 필요하면 `MIGRATION.md` 에 적습니다.
9. **providers/ 를 만들지 않습니다.** mock/office 이중화는 이 폴더에 해당하지 않습니다.
10. **요청 수.** 사용자당 `/api/*` 예산이 50 req / 5 s 이고 SKEWNONO 전체와 공유합니다.
    한 화면에서 반복 호출을 만들지 않습니다.
11. **프런트엔드는 `apps/<slug>/` 의 Vite 앱입니다.** `base: '/ws/<slug>/'`,
    `outDir: '../../frontend/public/ws/<slug>'`, `emptyOutDir: true`, 해시 라우터. 빌드 산출물은 gitignore
    되어 있으니 commit 하지 않습니다. `frontend/app/` 안에 컴포넌트를 만들지 않습니다
    (승격 전).
12. **버전 관리.** 두 폴더는 Home Git에서 무시합니다. 사내 원본에서 검토와 병합을
    마치고 Office에 배치합니다. Home으로 보내지 않습니다.
13. **문서.** `MIGRATION.md` 와 이 파일은 한국어 `~입니다` 체로 씁니다. 표는
    markdownlint `MD060` compact 스타일입니다.

## 끝내기 전에 돌릴 것

```bash
.venv/bin/python -m pytest backend/contrib/<slug> -q   # 저장소 루트
.venv/bin/python -m ruff check backend/contrib/<slug>   # 폴더를 지정합니다
npm run lint:md                                        # 저장소 루트
npm --prefix apps/<slug> run build
```

`ruff check .`은 Git이 무시하는 이 폴더를 건너뛰고 통과로 표시하므로 쓰지 않습니다.

앱 자체 테스트와 `docs/contributing/office-workflow.md`의 통합 확인을 진행합니다.
