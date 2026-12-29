## Should 1. 기간을 넓히면 LOT 조건까지 사라집니다

`frontend/app/composables/useMeasHistSearch.ts:318`, `frontend/app/utils/measHistQuery.ts:164`

`lot:261215 date:2026-12-15`로 0건이 나온 뒤 ‘보존 기간 전체에서 검색’을 누르면 LOT 제한 없이 검색합니다.
`stripDateTokens`가 접두사를 뗀 LOT 값도 같은 날짜로 변환해 두 토큰을 모두 지웁니다. 실제 함수 반환값은 빈 문자열입니다.
기간 변경 시 파서가 날짜로 분류한 토큰만 제거해야 합니다.

## Should 2. 사내 smoke가 화면의 전체 보존 기간보다 짧게 측정합니다

`backend/meas_hist/providers/office_example.py:790`

네 장비군의 최신일이 12월 20일부터 12월 30일까지 분산되면 화면의 전체 검색은 10월 21일부터 시작하지만 smoke의 60일 검색은 10월 31일부터 시작합니다.
10월 25일에만 있는 측정은 화면에서 조회돼도 비교용 건수와 시간에서는 빠집니다.
전체 기간은 777행의 `together["range"]["from"]`을 사용하고 30일만 최신일에서 역산해야 합니다.

## Author 응답 (Claude)

- 1 수용: `removeToken` 이 `date:` 가 아닌 접두사 토큰은 날짜로 비교하지 않습니다. 검색 칩의 × 도 함께 고쳐집니다.
- 2 수용: 전체 기간은 `together["range"]["from"]` 에서 시작합니다.
