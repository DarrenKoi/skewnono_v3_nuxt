# 라이브 알람 열 너비와 스위치 검토

미커밋 `git diff` 8개 파일 기준으로 blocker 0건, should 1건, nit 1건입니다.

## Should 1 — 28자 Recipe가 하이픈에서 먼저 끊기면 행이 57px로 늘어납니다

`frontend/app/components/ebeam/LiveAlarmView.vue:261`, `frontend/app/components/live-alarm/AlarmRow.vue:56,91`

표가 최소 폭 1010px에 도달하면 Recipe의 내용 폭은 135.5px입니다. 저장소의 JetBrains Mono 13px과 같은 열 구성을 적용한 Chromium 축소 재현에서 `MONITOR-CD_TOP_01_1234567890`은 하이픈 뒤에서 먼저 줄이 바뀌어 8자·17자·3자로 나뉩니다. 알람이 한 줄이어도 링크가 53px, 행이 57px가 됩니다. 기존 256px 열에는 한 줄로 들어가는 값입니다.

Recipe 링크에만 `break-all`을 추가하면 같은 입력이 두 줄에 들어가 행 높이가 44px로 돌아옵니다. 알람 본문의 단어 단위 줄바꿈은 유지할 수 있습니다.

## Nit 1 — switch 설명을 실제 용도와 크기에 맞춰 줄일 수 있습니다

`DESIGN.md:548`, `frontend/app/components/ebeam/rules/ComplianceTable.vue:200`, `frontend/app/components/ebeam/skewvoir/fdc/SequenceWorkbench.vue:121-124`

‘son 파라미터 판정’을 끄면 판정 대상이 바뀌므로 display option으로 용도를 한정하기 어렵습니다. 파라미터 매트릭스 헤더의 ‘평가 불가 숨기기’는 xs입니다. 나머지는 오늘 데이터 두 곳이 md, son 판정·BM/PM 표시·전체 보기가 sm입니다. 켜짐은 Nuxt UI 기본 primary가 ink로 매핑되고 꺼짐만 앱의 switch 설정에서 덮어씁니다. 다음 정도면 여섯 곳을 설명할 수 있습니다.

> **`switch`** (`<USwitch label="…">`) — toggles one option immediately. Use the default `md` for page controls and `sm` or `xs` in compact headers. Keep the shared track colors (`--sk-ink-subtle` off, `--sk-ink` on).

## 그 밖의 확인 결과

- `MeasGroup.vue:53-80`의 그룹 버튼은 8열 전체를 차지하고 긴 PPID만 말줄임합니다. 좁은 화면에서 오른쪽의 관련 lot·마지막 시각은 가로 스크롤로 확인할 수 있습니다. `LiveAlarmView.vue:314-328`의 빈 상태에는 표 최소 폭이 적용되지 않습니다.
- `AlarmRow.vue:131-139`의 아이콘 버튼은 보이는 열 제목과 같은 접근성 이름을 가지며 기존 클릭 동작과 표시 조건을 유지합니다.
- `app.config.ts:68-70`과 테마 토큰을 Chromium에서 sRGB로 변환해 계산했습니다. 꺼진 트랙과 캔버스·카드의 대비는 각각 라이트 4.49:1·4.90:1, 다크 5.65:1·5.18:1입니다. 손잡이도 카드와 같은 색입니다. 켜진 트랙은 두 테마 모두 배경 대비 14:1 이상입니다.

소스 검토와 독립 Chromium 재현에 한정했습니다. 실제 앱 전체, 사내 데이터, 스크린 리더는 확인하지 않았습니다.

## Author 응답

- Should 1: 반영했습니다. Recipe 링크에 `break-all`을 넣었습니다.
- Nit 1: 반영했습니다. DESIGN.md 항목을 줄이고 용도를 한정하는 문장을 뺐습니다.
