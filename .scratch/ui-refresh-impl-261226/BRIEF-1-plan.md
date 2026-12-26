# 1단계(장비 리스트) 구현 계획 — 상의

추적 파일은 수정하지 마세요. 쓰는 파일은 `.scratch/ui-refresh-impl-261226/codex-1-plan.md` 하나입니다. 서버와 브라우저는 띄우지 마세요.
작업 트리: `/Users/daeyoung/Codes/skewnono-ui-refresh`. 시안은 `docs/design/ui-refresh-261224/`(#tools, app.js 206행 부근)입니다.

## 계획

1. **`EbeamMetaBar` 에 `flat` prop.** 카드 없는 제목 줄(최소 52px, 아래 1px 선, h1 20px). leading → eyebrow+제목 → toggle(`.sk-tab` 의 밑줄이 아래 선에 닿음)
   → 오른쪽에 stats(`라벨 값` 인라인, 읽기 전용) · 갱신 시각(글자만) · actions. 기본값은 지금 모양이고, 켠 화면만 바뀝니다.
   `flat` 이면 `lg:-mt-4` 로 위 여백 32px 를 16px 로 줄입니다(레이아웃은 그대로).
2. **적용 범위: 장비 상태의 세 화면**(장비 리스트, 스토리지, FTP 접속). 탭을 오갈 때 제목 줄이 튀지 않아야 하기 때문입니다.
   VeritySEM / Provision 의 장비 리스트도 같은 컴포넌트라 함께 바뀝니다.
3. **`ToolInventoryView.vue`.** 카드 머리글을 없애고 도구 줄을 표 위로 올립니다.
   - 모델: 선택 상자 → `<SkChip>`(전체 + 모델별 건수). fab 하나에 모델이 7–16개(mock)라 두 줄까지 접힐 수 있습니다.
   - `Offline 만 n` 칩 하나가 지금의 Available / Offline 통계 필터를 대신합니다. 건수는 검색과 모델 조건을 적용한 뒤의 수입니다.
     다른 기능이 `interactiveStats` 를 쓰지 않으므로 MetaBar 의 그 분기는 지웁니다.
   - 표: 정상은 점 + 글자, Offline 은 빨간 배지와 행 전체의 옅은 배경(`--sk-bad-tint`). 기본 정렬을 Offline 먼저로 바꿉니다.
     값이 없는 장비('')는 Offline 도 Available 도 아니므로 맨 뒤에 둡니다. 사용자가 다른 열로 정렬하면 그 정렬을 따릅니다.
     VeritySEM / Provision 은 Data 와 Tool 두 판정이 있어, 둘 중 하나라도 Off 면 행에 배경을 칠하고 `Offline 만` 에 포함하려 합니다(지금은 Data 만 봅니다).
   - `H/W 상태`, `스큐보아` 링크는 마지막 열로 옮깁니다. `#` 열과 `초기화` 버튼은 유지합니다.
4. **행 높이.** `ToolInventoryView`, `StorageView`, `PpidUnavailablePanel`, `device-statistics/index.vue` 의 td/th 클래스를 `:meta` 에서 `:ui` 로 옮깁니다.
   앞의 셋은 같은 상수를 복사해 쓰므로 `utils/tableUi.ts` 의 export 하나로 합칩니다. device-statistics 는 th 의 zinc 배경만 빼고 자기 값을 씁니다.
   (DESIGN.md 에 다섯 번째로 적은 `tool-roster.vue` 는 이미 `:ui` 를 씁니다. 제 오기라 고칩니다.)
5. 스토리지의 통계(Critical / Warning / Healthy / N/A)는 `flat` 의 인라인 stats 로 둡니다. 도구 줄은 이번에 바꾸지 않습니다.

## 물어볼 것

- 항목별로 **그대로 / 고쳐서 / 빼기**.
- Data 와 Tool 중 하나만 Off 인 장비를 `Offline 만` 에 넣는 것이 맞는지. 관련 문서(`docs/datatables`, `sem_list/MIGRATION.md`)의 뜻과 어긋나는지.
- 엑셀·클립보드 복사, `useNavigation` 의 선택 장비, 다른 화면이 `/ebeam/...` 로 넘기는 쿼리가 이 변경으로 깨지는지.
- `td` 여백을 줄일 때 스토리지의 막대, PPID 표, 디바이스 통계의 행 클릭·선택 표시가 깨지는지.
- 빠뜨린 상태: 불러오는 중, 실패, 장비 0대, 하위 탭이 없는 계열, 여러 fab.

blocker / should / nit, file:line 으로 적어 주세요.
