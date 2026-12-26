# 4단계(H/W 관리) 구현 계획 의견 요청

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-4-plan.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.
작업 트리: `/Users/daeyoung/Codes/skewnono-ui-refresh`. 옛 코드는 `git show main:frontend/app/components/ebeam/HardwareView.vue` 처럼 읽어 주세요(작업 트리에 초안이 있을 수 있습니다).
시안: `docs/design/ui-refresh-261224/app.js` 의 `── H/W 관리` 구간과 263–268행. 그림은 `/private/tmp/claude-501/s/829404991989/scratchpad/r5/hw-load.png`.

목표: 장비·서비스·항목·기간이 모두 같은 검은 버튼인 것을 뜻에 따라 나누고, 704px 에서 시작하는 첫 데이터를 위로 올립니다. 백엔드와 응답은 바꾸지 않습니다.

## 계획

1. **제목 줄**: `EbeamMetaBar flat`. 서비스 7개는 제목 줄의 밑줄 탭(`SkNavPillGroup`)으로 옮깁니다. 항목에 `group` 을 두어 `데일리` / `분기` 글자를 탭 사이에 넣습니다(보조 글자, 탭 아님). 통계는 `장비 ON 19 / 19`, `4시간 주기`. 모델을 고르기 전에도 탭은 그대로 보입니다(지금과 같음).
2. **선택 띠**: 두 줄. `모델` 줄(테라코타 칩, 여러 개 선택, 오른쪽에 All/On/Off 와 검색), `장비` 줄(검은 칩). 모델을 먼저 고르는 순서(2026-08-25 결정)는 유지합니다. 선택 장비의 상세 줄은 결과 카드 머리로 옮기고, `n대 중 m대` 는 걸러졌을 때만 남깁니다.
3. **결과 카드 머리**: 장비 ID(19px) + 제조사·모델·fab·IP·버전, 오른쪽에 기간(2주/3주/4주 → 데이터를 좁히므로 테라코타 칩), 날짜 선택, BM/PM 표시 스위치. 서비스의 긴 이름과 설명은 `SkInfoTip` 으로 옮깁니다.
   그 아래 한 줄에 Available·fetched_at·지표 카드(문서 수, 기준일 …). 요약 문장은 지금과 같은 조건에서만 보입니다. 회색 안쪽 상자는 없앱니다.
4. **장비를 바꾸는 동안**: 같은 서비스라면 이전 장비의 이름과 값을 함께 두고 "ECDX261 로 바꾸는 중입니다" 를 적습니다. 그동안 결과 영역은 `inert` + 흐리게 해서 옛 장비 값으로 조작할 수 없게 합니다. 서비스가 바뀌면 지금처럼 로딩 표시입니다.
   카드 머리와 패널의 `selected-eqp`, `cohortSettings` 는 모두 `servicePayload.eqp_id` 를 기준으로 합니다. BM/PM 마커는 두 응답의 `eqp_id` 가 같을 때만 그립니다.
5. **FDC**: `장비 / Fab 전체` 와 항목 탭이 두 줄이던 것을 한 줄로 합칩니다. 왼쪽은 항목 밑줄 탭, 오른쪽은 `장비 / Fab 전체` 작은 전환.
   Contactpin 표: `Values` 를 값 1–4 열로 나누고(`contactpinRows` 가 최대 4개로 자릅니다), 판정은 네 가지로 구분합니다. Conduction 은 평범한 글자, UnstableConduction 은 노란 배지와 옅은 행, NotConduction 은 빨간 배지와 옅은 행, 모르는 값은 회색 배지. 행 전체 클릭과 Enter 는 유지하고, 마지막 열에 `앞뒤 30분 recipe ›` 를 보여 줍니다.
6. **색**: `metricToneClass` 와 상태 글자의 emerald / amber / rose 를 `--sk-*-ink` 로 바꿉니다.
7. **AMAT 의 H/W 화면**(`HwMonitorView`): 제목 줄만 `flat` 으로 맞춥니다.

## 물을 것

- 4번이 기존 `refreshingInPlace`, `inspectAt`, `compareIds`, Fab 전체(`fdcFleet`), KeepAlive 가 아닌 언마운트와 부딪히는 곳. 이 방식이 위험하면 지금의 스피너를 그대로 두는 편이 나은지.
- 1번에서 탭 사이에 글자를 넣을 때의 접근성, 폭이 모자랄 때.
- 다른 패널(BSM, MDC, SCE, Sharpness, Reso Center, BM/PM)이 회색 상자가 없어지면 어색해지거나 깨지는 곳.
- 지금 있는 동작 중 이 계획에서 빠진 것.

항목별로 그대로 / 고쳐서 / 반대, blocker / should / nit 와 file:line 을 적어 주세요.
