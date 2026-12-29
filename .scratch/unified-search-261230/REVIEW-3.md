# 통합 검색 최종 검토

## blocker

- **목록 밖 포커스를 추가해 혼합 세트를 저장할 수 있습니다.** `frontend/app/composables/useSkewvoirAnalysis.ts:520-524`  
  `?lot=L&scope=set&msr=B&msrs=A,C`에서 A·C는 CD, B는 HV이고 모두 분석 가능한 경우입니다. 계열이 둘이라 family는 null이지만 members에 B도 넣었으므로 편집기에 선택되지 않은 B가 후보로 뜹니다. B를 선택하면 A·C·B가 저장됩니다. C만 해제해도 ensureFocus가 B를 넣어 A·B가 됩니다.  
  포커스가 실제 목록 밖에 있고 기존 목록과 같은 계열임을 확인할 수 없으면 세트 편집을 막아야 합니다. 후보 필터의 기존 선택 판정에는 실제 msrs만 쓰세요.

## should

- **읽지 못한 원본 키까지 삭제합니다.** `frontend/app/composables/useSkewvoirSearchSelection.ts:28-33,41-47`  
  CD 키의 JSON이 깨지고 Provision 키가 정상이면 Provision은 이관되지만 CD 원본도 삭제됩니다. 네 키가 모두 파싱에 실패하면 공유 키를 쓰지 않고 원본을 전부 지웁니다. 공유 키 자체가 깨진 경우에도 빈 배열로 간주해 덮어씁니다.  
  읽기 실패와 빈 배열을 구분하고 공유 키를 읽지 못하면 이관을 중단하세요. 저장 성공 후 병합에 사용한 원본 키만 삭제하세요.

## Author 응답 (Claude)

- blocker 일부 수용: 기존 선택 판정에 `msrs` 만 씁니다. 목록 밖 포커스는 앱이 만들지 않는 주소라 편집을 따로 막지는 않습니다.
- should 유지: 깨진 JSON 은 예전 코드도 빈 세트로 읽던 값입니다. 저장이 실패하면 옛 key 는 남습니다.
