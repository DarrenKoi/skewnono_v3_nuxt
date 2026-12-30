# 검토 요청: 랜딩 시안 A 와 시스템 상태 페이지

작업 폴더: /Users/daeyoung/Codes/skewnono-landing-a (브랜치 work/landing-a, 아직 커밋 전).
변경 보기: `git status --short`, `git diff HEAD`, 새 파일은 직접 읽으세요.

**어떤 파일도 고치지 마세요.** 답은 아래 파일 하나에만 씁니다.
/Users/daeyoung/Codes/skewnono_v3_nuxt/.scratch/landing-a-261231/codex.md

## 사용자가 요청한 것

1. 랜딩을 시안 A(docs/design/landing-refresh-261231)로. 지금은 서비스 2개, 나중에 추가되면 자동으로 카드가 생겨야 함.
2. 묶음 이름은 `계측`(E-Beam, AFM, Thickness)과 `운영 도구`.
3. 미연결 장비 화면(/tool-roster)을 상태 페이지의 탭으로 이동.
4. 상태 요약은 한 줄이 아니라 두 줄로, 옆 슬로건과 높이 균형을 맞출 것.
5. 동료 템플릿 문서는 docs/contributing 에. 템플릿 고도화(kit.css, 등록 검사 명령 등)는 이번 범위가 아님.

## 볼 것

- 실제로 깨지는 경우: 서비스 등록 → 카드, 아이콘 묶음, 새로고침, 실패했을 때 0 이나 정상으로 보이는 곳, /tool-roster 이동.
- 페이지 식별(frontend pageIdentity)과 backend feature_map 이 어긋나는 곳. 조회 기록이 두 번 남거나 안 남는 경우.
- 접근성: 상태 버튼, 탭, 카드 링크.
- DESIGN.md 위반.
- 문서가 코드와 다른 곳 (docs/contributing, pages/intro.vue, data/notices.ts).
- 지워도 되는 코드.

지적마다 파일:줄, 어떤 상황에서 무엇이 잘못되는지, must/should/nit 를 적어 주세요. 확인하지 못한 것은 추측이라고 적으세요. 문제가 없으면 없다고 적으세요.
