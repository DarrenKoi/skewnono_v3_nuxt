# 장비 리스트 리뷰 — f9951b7d

블로커(blocker)와 should는 없습니다. nit 2건입니다.

- **nit** `frontend/app/components/ebeam/ToolInventoryView.vue:348` — Provision에서 (Data, Tool)이 각각 ('', 'On'), ('', 'Off')인 두 대를 넣으면 미확인 설명에는 둘 다 해당하지만 실제로는 첫 대만 미확인이고 두 번째는 Offline입니다. 설명을 “Offline 없이 Data 또는 Tool 점검이 남은 장비”로 바꾸면 분류 기준과 일치합니다.
- **nit** `frontend/app/components/ebeam/ToolInventoryView.vue:52` — Provision에서 Tab으로 Offline 칩에 포커스를 옮기면 기존 툴팁을 대체한 HTML `title`만으로는 키보드 사용자가 화면에서 판정 기준을 확인하기 어렵습니다. 설명이 있는 칩에는 포커스 시에도 열리는 기존 `UTooltip`을 권장합니다.

기본 순서, 검색·모델과 상태의 교차 건수, 빈 목록과 필터 결과 없음의 문구 구분, Excel·복사의 화면 순서 유지, 칩 그룹명과 눌림 상태에는 문제가 없습니다. fab과 장비군은 경로가 바뀌면서 페이지가 다시 생성되므로 이전 필터가 남는 경로를 찾지 못했습니다.

HEAD 한 커밋을 정적으로 검토했고 `toolStatus.test.ts` 3건이 통과했습니다. 서버와 브라우저는 실행하지 않아 실제 포커스 표시와 파일·클립보드 출력은 확인하지 않았습니다.
