# 동료 작업 공간 연결 — 사무실 회신 (Office → Home, 2026-12-14)

- 질문 문서: `to-office-workspace-contrib-261214.md`입니다.
- 회신자: 사용자가 Office에서 확인한 내용을 2026-12-14에 전달했습니다.
- 이 문서는 회신 원문, 해석, 틀렸던 Home 가정, Home에 반영한 내용을 함께 기록합니다.
- 답안지([0]~[5]) 회신은 아직 오지 않았습니다. 오면 이 문서에 이어서 적습니다.

## 1. 회신 원문 (1차, 답안지 이전)

```text
workspace.json은 UTF-8 BOM 없이 저장.  office에서 windows powershell에서 만든 정상 json이 BOM 때문에 [office] skipping으로 제외되었습니다.
```

## 2. 해석

| 대상 문항 | 해석 |
| --- | --- |
| 1번 준비 단계 (`workspace.json`을 UTF-8로 만듭니다) | Windows PowerShell로 만든 파일 앞에 UTF-8 BOM이 붙었습니다. 내용은 올바른 JSON이었지만 등록에서 빠졌습니다 |
| 1-7 (`[office] Skipping` 로그) | 로그는 나왔지만 사유가 없어 BOM이 원인인지 로그만으로는 알 수 없었습니다 |

## 3. 틀렸던 Home 가정

- "UTF-8로 만듭니다"라는 안내로 충분하다고 가정했습니다. Windows PowerShell 5.1의 UTF-8 저장은
  BOM을 붙입니다. macOS에서는 BOM이 붙는 경로가 없어 Home 확인에서 드러나지 않았습니다.
- `JSON.parse`는 BOM을 거부합니다. 읽는 쪽이 BOM을 걸러내지 않았습니다.
- 건너뛴 사유를 로그에 남기지 않았습니다.

## 4. Home에 반영한 내용

- `parseWorkspace`가 맨 앞의 UTF-8 BOM을 무시합니다. BOM이 붙은 등록 파일을 읽는 테스트를 추가했습니다.
- `[office] Skipping` 로그가 건너뛴 사유(JSON 오류, 경로 충돌, 빌드 결과 없음 등)를 함께 출력합니다.
  줄의 시작 문구는 그대로이므로 1-7의 기대는 바뀌지 않습니다. JSON 오류는 `Invalid JSON`으로만
  적습니다. 파서의 원래 오류 문구는 파일 내용 일부를 인용하므로 사내 주소가 로그에 남을 수 있습니다.
- `docs/contributing/file-structure.md`와 질문 문서의 저장 안내를 "BOM 없는 UTF-8"로 고쳤습니다.

## 5. Office에서 남은 일

- 받은 뒤에는 BOM이 붙은 파일도 등록됩니다. 다시 만들 필요는 없습니다.
- PowerShell 5.1의 `>`로 만든 파일은 UTF-16이며 여전히 읽지 못합니다. OFFICE-VERIFY: 이 경우는
  Office에서 실제로 확인하지 않았습니다.
