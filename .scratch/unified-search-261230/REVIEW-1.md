# 통합 검색 1차 검토

프런트엔드는 HEAD `9c2051f3`의 설계 영향, 백엔드는 `git diff -- backend` 7개 파일 기준입니다. 아래 경로는 각각 `frontend/app`, `backend` 기준입니다.

## blocker

1. **기존 혼합 링크에서 새 혼합 세트를 만들 수 있습니다.**  
   `composables/useSkewvoirAnalysis.ts:102-111,153-161,538-548`, `components/ebeam/skewvoir/workspace/SelectionDetailModal.vue:86-95,112-114`  
   CD 경로의 CD A + HV B 링크를 열면 MSR 조회로 찾은 B가 otherSemFamily 삭제 후에도 allRows에 남습니다. 후보는 msr_check만 검사합니다. 후보를 CD로 걸러도 B가 포커스라면 CD C 추가 시 ensureFocus가 B를 유지합니다. 반대로 MSR 조회까지 CD로 좁히면 기존 링크에서 B가 빠집니다.  
   기존 링크 해석에는 Hitachi 쌍 조회를 유지하고 후보만 계열로 제한합니다. 혼합 여부를 확인할 때까지 편집을 막고 기존 혼합 세트는 읽기 전용으로 열거나 변경 후 전체 구성원을 검증합니다.

2. **전체 facets 기준 날짜가 단일 계열 검색을 0건으로 만듭니다.**  
   `composables/useMeasHistSearch.ts:67,104-107,193-200,225-226`, `utils/measHistQuery.ts:200-204`, `meas_hist/providers/office_example.py:327-340`  
   전체 최신일이 12월 30일이면 기본 from은 10월 31일입니다. 최신일이 10월 1일인 VeritySEM만 선택해도 이 from을 보내면 유효한 최신 행까지 out_of_retention으로 사라집니다. 며칠 차이만 나도 앞부분이 잘립니다. 전체 facets에서 빠진 장비는 옵션과 EQ 자동 인식에서도 누락됩니다.  
   날짜를 지정하지 않은 경계는 전송하지 않고, 기간 표시와 모델·EQ 옵션은 선택 범위의 facets에 맞춥니다. 네 카테고리 목록은 유지합니다.

3. **빈 AMAT 인덱스가 선택하지 않은 Hitachi 시계를 끌어옵니다.**  
   `meas_hist/providers/office_example.py:266-270,285-297,729-730`  
   VeritySEM 최신 10월 1일, Provision 빈 인덱스, Hitachi 최신 12월 30일로 합성 검증했습니다. AMAT 둘만 요청해도 하한이 10월 31일이 되어 VeritySEM 단독으로 보이던 행이 검색과 facets 양쪽에서 사라집니다. 날짜 인자를 생략해도 발생합니다.  
   여러 계열의 최댓값을 구하기 전에 빈 계열을 제외하고 전부 비었을 때만 대체 시계를 적용합니다.

## should

4. **최근 기록의 계열과 레시피가 재진입 경로에 따라 달라집니다.**  
   `components/ebeam/skewvoir/SearchLanding.vue:163-204`, `composables/useSkewvoirRecentlyViewed.ts:68-85`, `utils/skewvoirRecent.ts:6-19,54-58`  
   CD 화면에서 Provision의 A/B를 다시 열면 현재 화면 기준으로 B만 남고 CD로 재기록됩니다. 계열이 ID에 포함돼 같은 측정이 중복됩니다. 기존 CD 화면에서 연 HV 기록도 저장된 계열은 CD이고 측정별 계열이 없습니다.  
   신규 기록·재열기·경로·레시피 변환에 실제 대상 계열을 함께 전달합니다. 옛 Hitachi 기록은 MSR로 계열을 확인하고 혼합 기록에 기존 링크 정책을 적용합니다. 공유 목록의 전체 삭제도 현재 계열만 지우는 clear를 함께 바꿉니다.

5. **공유 시계로 최근 기록을 만료 처리하면 오판합니다.**  
   `components/ebeam/skewvoir/SearchLanding.vue:161`, `composables/useSkewvoirRecentlyViewed.ts:43-63`  
   2번 사례에서 10월 1일 VeritySEM 측정은 해당 계열에서 아직 최신인데 전체 기준으로 만료 표시됩니다. 항목의 조회 계열 기준으로 판단하고 시계를 모르면 만료로 단정하지 않습니다.

6. **딥링크에 없는 조건이 직전 검색에서 넘어옵니다.**  
   `utils/skewvoirLinks.ts:30-38`, `components/ebeam/skewvoir/SearchLanding.vue:139-151`, `composables/useMeasHistSearch.ts:371-378`  
   R3와 특정 날짜로 검색한 뒤 다른 계열의 q=eq:TP001 링크를 열면 이전 FAB와 기간이 남습니다. fab만 주면 이전 검색어가 남습니다. 필터 교체 시 이미 검색한 세션은 watcher와 명시 호출이 각각 검색합니다.  
   링크에 없는 q·FAB·기간은 빈 값으로 초기화하고 facets 준비 후 한 번만 실행합니다.

7. **옛 작업 세트의 중복과 삭제 후 복원을 막아야 합니다.**  
   `composables/useSkewvoirSearchSelection.ts:11-35,53-55`, `composables/usePersistedState.ts:46,64-67`  
   CD와 HV 화면 양쪽에서 담은 같은 MSR을 단순 병합하면 두 번 들어갑니다. 새 키 부재로 최초 실행을 판정하고 옛 키를 남기면 전체 삭제 시 새 키가 제거되어 새로고침 때 다시 살아납니다. MSR로 중복을 제거하고 새 저장 성공 후에만 옛 키를 정리하거나 완료 여부를 별도로 남깁니다.

8. **Hitachi가 가장 최신이면 소수 초가 있는 마지막 행을 놓칩니다.**  
   `meas_hist/providers/office_example.py:271-275,289-292,349-358`, `ebeam/_office_meas_hist.py:622-625`  
   기존 Hitachi 경계 문제가 다중 검색에도 이어집니다. 합성 CD + VeritySEM에서 CD 최신 12:00:00.123의 lte가 12:00:00으로 잘렸습니다. AMAT에만 적용한 올림 처리를 공통 상한에 적용하거나 소수 초를 보존하고 실제 전송 범위를 테스트합니다.

## 검증 범위

기존 인접 가상환경으로 현재 작업 트리의 `backend/meas_hist` 테스트 160개 통과, `git diff --check -- backend` 통과입니다. 3번과 8번은 office_example 함수에 합성 시계를 넣어 범위를 확인했습니다. 브라우저·서버·사내 OpenSearch는 실행하지 않았습니다.

## Author 응답 (Claude)

- 1 수용: `editableRows` 를 추가했습니다. 섞인 옛 링크는 열리고 줄일 수만 있습니다.
- 2, 3 수용: 여러 계열의 기간은 가장 오래된 계열의 60일 시작부터 가장 최신 시계까지입니다. facets 에 `floor` 를 추가해 화면의 기본 시작일로 씁니다. 빈 계열이 Hitachi 시계로 대체돼도 시작일이 밀리지 않습니다.
- 4 수용: 기록과 재열기에 대상 계열을 넘깁니다. 옛 HV 기록이 CD 로 남은 것은 예전처럼 CD 화면에서 열리게 두었습니다.
- 5 수용: 만료는 `floor` 로 판단합니다.
- 6 수용: 링크에 없는 검색어, FAB, 기간을 비웁니다. 이중 검색은 기존 동작이고 token 이 막으므로 두었습니다.
- 7 이미 반영: MSR 로 중복 제거, 새 key 저장 뒤 옛 key 삭제.
- 8 수용: `_whole_second` 를 공통으로 씁니다.
