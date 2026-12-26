# 0단계(공통 기반) 구현 계획 — 상의

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-0-plan.md` 하나입니다.
작업 트리: `/Users/daeyoung/Codes/skewnono-ui-refresh` (branch `work/ui-refresh`, main 과 같은 상태). 서버와 브라우저는 띄우지 마세요.

사용자 결정(2026-12-26): 권장 순서대로 구현(공통 기반 → 장비 리스트 → 라이브 알람 → Recipe 현황 → H/W 관리 → 장비간 스큐),
장비간 스큐는 1440px 유지, 선택 칩의 테라코타는 진하게, 단계마다 Codex 와 상의하고 리뷰를 받습니다.
시안: `docs/design/ui-refresh-261224/`. 규칙: `DESIGN.md`(먼저 고치고 코드가 따릅니다). 대상 화면은 1920×1080 입니다.

## 계획

1. **상태 글자 토큰.** `--sk-ok-ink / -warn-ink / -bad-ink` 를 추가합니다(라이트 oklch 0.48 0.11 145 / 0.50 0.10 70 / 0.51 0.17 28,
   다크는 기존 값). 점·막대·테두리는 기존 토큰을 두고, 글자로 쓰는 `text-(--sk-ok|warn|bad)` 약 153곳(아이콘 포함)과
   `color: var(--sk-*)` 글자를 `-ink` 로 바꿉니다. `--sk-ink-subtle` 은 라이트 0.54, 다크 0.66 으로 진하게 합니다.
   NuxtUI 의 `--ui-success/-warning/-error` 도 `-ink` 로 연결해 UAlert·UBadge 의 노란 글자를 한 곳에서 고칩니다.
2. **테라코타.** `--sk-brand` 를 채움 전용 값으로 바꿉니다: 라이트 `#B54F33`(흰 글자 4.80), 다크 `#C4422D`(4.76).
   다크에서 `#C4422D` 를 글자로 쓰면 카드 위 3.22 로 지금(4.28)보다 나빠지므로, `text-(--sk-brand)` 약 35곳은 이미 있는
   `--sk-brand-ink` 로 옮기고, 다크 `--sk-brand-ink` 를 지금의 크림색 `#F3DCD2` 에서 oklch(0.74 0.13 38)
   (카드 위 6.71, brand-soft 위 5.74)로 바꿉니다. 크림색은 본문 잉크와 구분되지 않아 AFM 의 "기준 밖" 표시가 사라지기 때문입니다.
   차트 팔레트 `SK_SCALE` 의 `#C75A3C` 는 데이터 색이므로 그대로 둡니다.
3. **공지 띠.** `announcement/Banner.vue` 의 UAlert 를 유지하고 `ui` 만 바꿔 제목과 본문을 한 줄에, 글자는 잉크로 둡니다.
   긴 본문은 줄바꿈하며 자르지 않습니다. 시안의 "자세히" 는 갈 곳이 없어 넣지 않습니다.
4. **밑줄 탭.** `main.css` 에 `.sk-tabs / .sk-tab` 을 두고(`aria-selected`, `aria-current="page"` 로 활성 표시)
   `SkNavPillGroup` 과 `EquipmentStatusSubTabs` 가 입습니다. 역할과 키보드 동작은 지금 마크업 그대로입니다.
   Recipe 현황, H/W 의 자체 탭은 각 화면 단계에서 바꿉니다.
5. **헤더 폭.** e-beam 과 AFM 경로에서만 `UHeader` 컨테이너를 셸 폭으로 넓힙니다. 나머지는 1280px 그대로입니다.
6. **스큐보아 결과.** 체크박스 테두리를 `app.config.ts` 의 `checkbox` 에서 `--sk-ink-muted` 로 한 번에 진하게 하고,
   `ResultTable.vue` 의 행 화살표에 "열기" 를 붙입니다.
7. **제목 줄.** 시안 다섯 화면은 `MetaBar` 카드 대신 카드 없는 제목 줄(아래 1px 선, 탭·갱신 시각 한 줄)을 씁니다.
   `MetaBar.vue` 는 27개 화면이 함께 쓰므로 여기서 한 번에 바꾸려 합니다. `stats` 는 큰 숫자 대신 `라벨 값` 인라인으로,
   `interactiveStats`(누르면 필터)는 칩 모양으로 유지합니다. `layouts/default.vue` 의 위 여백도 32px → 16px 로 줄입니다.
8. `DESIGN.md`(토큰 블록 포함), 팀원용 `docs/contributing/starter/.../style.css`, Known Gaps 를 같은 변경에서 맞춥니다.

## 물어볼 것

- 각 항목을 **그대로 / 고쳐서 / 빼기** 로 답하고, 고칠 것은 구체적으로 적어 주세요. 특히 2번의 토큰 역할 변경과 7번을 공통 단계에 넣는 것.
- 기계적으로 바꾸면 깨지는 곳을 실제 코드에서 찾아 file:line 으로 적어 주세요. 예: 어두운 이미지 위의 글자, `currentColor` 로 점이나
  테두리를 그리는 곳, 테스트가 클래스 문자열을 고정한 곳(`utils/recipeStatusSummary.test.ts:110`), CSS 변수를 JS 로 읽어 차트에 넘기는 곳.
- `--ui-success/warning/error` 를 `-ink` 로 연결할 때 solid 버튼과 배지가 라이트·다크에서 읽히는지.
- `MetaBar` 의 어떤 사용처가 카드 없는 모양에서 깨지는지(예: `leading`, `actions` 슬롯, sticky, 메타 바를 직접 감싼 곳).
- 이 단계에서 확인할 화면 목록과 빠뜨리기 쉬운 검사.

blocker / should / nit 로 적고, 확인하지 못한 것은 미검증이라고 적어 주세요.
