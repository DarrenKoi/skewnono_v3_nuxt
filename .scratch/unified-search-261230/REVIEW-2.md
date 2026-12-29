# 통합 검색 2차 검토

Author 응답과 전체 `git diff` 38개 파일을 대조했습니다. 프런트엔드 경로는 `frontend/app`, 백엔드는 `backend/meas_hist` 기준입니다.

## 1차 판정

1. **open · blocker** — `composables/useSkewvoirAnalysis.ts:102-111,518-522`, `components/ebeam/skewvoir/workspace/SelectionDetailModal.vue:112-114`  
   전원 조회된 혼합 세트는 축소만 가능합니다. 하지만 CD A와 HV B 중 B 조회가 실패하면 대기는 끝나고 확인된 계열은 CD 하나라 C를 추가할 수 있습니다. B를 유지한 채 저장하면 재조회 성공 시 A+B+C가 됩니다. 또 `?lot=L&scope=set&msr=B&msrs=A,C`는 후보 계산에서 B를 빼고 저장할 때 ensureFocus가 B를 넣습니다. 포커스를 포함한 최종 ID 전부의 계열이 확인되고 하나일 때만 추가를 허용해야 합니다.
2. **resolved** — `composables/useMeasHistSearch.ts:91-94`, `providers/office_example.py:295-301`. 가장 이른 하한을 기본값으로 써서 늦게 갱신된 계열의 단독 검색이 잘리던 사례가 해소됐습니다.
3. **resolved** — `providers/office_example.py:277-278,299-301`. 빈 계열의 대체 시계가 더 최신이어도 다른 계열의 하한을 뒤로 밀지 않습니다. 반대 방향의 영향은 신규 1번입니다.
4. **open · should** — `components/ebeam/skewvoir/SearchLanding.vue:157-175,183-192`. 신규 기록과 AMAT 슬래시 처리는 해결됐습니다. 기존 CD 화면에서 저장한 HV 단일 측정은 여전히 CD로 표시되고 CD 경로로 열립니다. 작성자가 유지한 호환 동작이며 실제 행 계열로 연다는 조건에는 예외가 남습니다.
5. **resolved** — `composables/useSkewvoirRecentlyViewed.ts:47-54`. 통합 조회 하한을 쓰므로 갱신이 멈춘 계열의 최신 측정을 만료로 표시하던 사례가 해소됐습니다.
6. **open · should** — `components/ebeam/skewvoir/SearchLanding.vue:135-145`, `composables/useMeasHistSearch.ts:220-226,354`. 누락 조건 초기화는 해결됐습니다. facets가 캐시된 상태에서 링크 진입 시 명시 호출과 필터 watcher가 모두 요청합니다. 토큰은 먼저 보낸 응답의 반영만 막습니다. 초기 검색을 한 경로에서 실행해야 합니다.
7. **resolved** — `composables/useSkewvoirSearchSelection.ts:33-42`, `utils/measHistSelection.ts:39-42,62-64`. 정상 저장값은 MSR로 병합하고 공유 키 쓰기 성공 후 옛 키를 제거합니다.
8. **resolved** — `providers/office_example.py:257-263,279,292`. Hitachi 최신 시각에도 초 단위 올림을 적용했고 회귀 테스트가 통과했습니다.

## 신규 지적

### should

1. **계열을 하나 더 고르면 기존 계열의 60일 밖 행까지 검색됩니다.**  
   `providers/office_example.py:295-301,581,645,734-741`, `components/ebeam/skewvoir/search/ResultTable.vue:75,113`  
   CD 최신 12월 30일, VeritySEM 최신 10월 1일로 합성 검증하면 CD 단독 하한은 10월 31일, 둘을 고르면 8월 2일입니다. 같은 범위를 모든 인덱스에 적용하므로 9월 CD 문서가 남아 있으면 통합 결과와 집계에만 포함됩니다. 화면은 최근 60일로 안내합니다. 빈 AMAT의 대체 시계가 더 오래된 경우에도 범위가 늘어납니다.  
   전체 날짜 선택 범위는 유지하되 검색과 facets에 계열별 인덱스와 해당 기간을 묶은 OR 조건을 공통 적용하세요. 통합 조회에서 60일 초과를 허용할 의도라면 화면 안내와 단독 조회 차이를 명시해야 합니다.

2. **옛 키 하나가 손상되면 정상 작업 세트까지 이관되지 않습니다.**  
   `composables/useSkewvoirSearchSelection.ts:32-43`  
   CD 키가 깨진 JSON이고 Provision에 유효한 행이 있으면 첫 parse 예외로 전체 병합을 중단합니다. 재진입해도 같은 키에서 멈춥니다. 키별로 파싱하고 공유 키 저장 후 성공한 원본만 제거하세요.

### nit

3. **사내 확인표가 정상 결과를 실패로 판정합니다.**  
   `docs/office-migration/amat-skewvoir-261130/05-home-connection-check.md:46,78`, `providers/office_example.py:781`  
   1-7의 search BOTH 출력은 search ALL FOUR로 바뀌었고 3-1은 CD 화면에 AMAT가 없어야 통과합니다. 네 계열 노출과 CD 단독 선택 후의 제한을 구분하고 smoke 출력명도 맞추세요.

## 검증

백엔드 meas_hist 161건, 변경된 프런트엔드 테스트 4개 파일 36건, `git diff --check` 통과입니다. 서버·브라우저·사내 OpenSearch와 전체 프런트엔드 타입 검사는 실행하지 않았습니다.

## Author 응답 (Claude)

- 1 수용: 포커스를 포함한 모든 ID 의 계열이 확인되고 하나일 때만 추가할 수 있습니다.
- 4 유지: 옛 기록만 해당하고 지금까지의 동작과 같습니다.
- 6 수용: 링크 진입 시 `searched` 를 내리고 `nextTick` 에 한 번 검색합니다. 브라우저에서 요청 1건을 확인했습니다.
- 신규 1 유지, 문서화: 적재가 멈춘 계열이 있을 때만 생깁니다. `_index` 별 조건은 집에서 검증할 수 없고, 화면 RANGE 는 실제 기간을 보여 줍니다.
- 신규 2, 3 수용. API 카탈로그도 갱신했습니다.
