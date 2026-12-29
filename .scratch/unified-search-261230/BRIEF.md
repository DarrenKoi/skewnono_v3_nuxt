# 스큐보아 통합 검색 (2026-12-30)

Do not modify any tracked file. Write only the REVIEW file you are asked for.
Do not start servers. Answer in Korean, findings as blocker / should / nit with
file:line and a concrete failing case. No style remarks. At most 80 lines.

## 사용자가 정한 것

- 스큐보아 검색의 카테고리에 CD-SEM, HV-SEM, VeritySEM, Provision 이 모두 나오고 함께 검색됩니다.
- Time-Series 세트는 한 계열로만 묶습니다 (CD-SEM + HV-SEM 도 섞지 않습니다).

## 설계

1. Backend: `/api/meas-hist/search`, `/facets` 의 `tool_type` 을 반복 인자로 받습니다
   (`?tool_type=cd-sem&tool_type=provision`). 미지정(None)은 지금처럼 Hitachi 쌍입니다.
   여러 계열의 보존 기간 기준(anchor)은 고른 계열 anchor 중 최신입니다.
   행의 계열은 hit 의 `_index` 에서 얻습니다. `/api/meas-hist` 와 `lot-parameter` 는 단일 값 그대로입니다.
2. Frontend 검색: 네 landing(`/ebeam/<family>/skewvoir`)이 같은 검색 세션, 필터, 작업 세트,
   최근 본 측정을 공유합니다. 카테고리를 고르지 않으면 네 계열을 모두 명시해 보냅니다.
   딥링크(`?q=&fab=`)는 저장된 카테고리/모델/EQ 선택을 비웁니다 (안 그러면 0건이 됩니다).
   옛 계열별 작업 세트 4개는 새 key 하나로 한 번 옮깁니다. 옛 필터는 옮기지 않습니다.
3. 행을 열면 그 행의 계열 분석 화면으로 갑니다. 세트에 계열이 섞이면 Time-Series 버튼을 막고 이유를 보여 줍니다.
   분석 화면의 후보 풀은 자기 계열만 (`otherSemFamily` 삭제). 예전의 섞인 공유 링크는 계속 열립니다.
4. 결과 표에 계열 열을 추가합니다.

사내 반영: `meas_hist` 의 office.py 를 새로 복사해야 합니다.
