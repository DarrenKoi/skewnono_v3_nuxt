# VeritySEM · Provision 측정 이력 index 보존 정책 설정 지시문 (2026-12-30)

수신자는 OpenSearch 를 다룰 수 있는 Office agent 입니다. `meas_hist_veritysem` 과
`meas_hist_provision` 에 CD-SEM · HV-SEM 측정 이력과 같은 수준의 보존 정책(ISM)을 겁니다.

| 항목 | 값 |
| --- | --- |
| rollover | write index 가 만들어진 지 60일이 되면 다음 번호로 넘깁니다 |
| 삭제 | rollover 된 지 365일이 지난 backing index 를 통째로 지웁니다 |
| 정책 이름 | `amat_meas_hist_retention_policy` (두 계열 공용) |

## 먼저 알아야 할 것

**ISM 은 문서가 아니라 index 를 통째로 지웁니다.** 번호 붙은 backing index(`...-000001`)로
나뉘지 않은 단일 index 에 "365일 뒤 삭제"를 걸면 **어제 측정까지 함께 사라집니다.** 그래서 1번에서
구조를 확인하기 전에는 정책을 만들거나 붙이지 않습니다.

지켜야 할 것입니다.

- 두 계열은 따로 판정하고 따로 진행합니다. 구조가 서로 다를 수 있습니다.
- `meas_hist_cdsem`, `meas_hist_hvsem` 과 그 정책 · template 은 건드리지 않습니다.
- 이미 있는 정책이나 template 을 덮어쓰지 않습니다. 있으면 멈추고 회신합니다.
- **기존 index 를 지우는 단계는 4-6 하나뿐입니다. 그 직전에 멈추고 담당자의 승인을 받습니다.**
- 결과가 적힌 기대와 다르면 다음 단계로 가지 않습니다.

아래에서 `<A>` 는 `meas_hist_veritysem` 또는 `meas_hist_provision` 입니다. 요청은 Dev Tools 형식이며
Python client 로 보내도 됩니다.

## 1. 구조 확인 (읽기만 합니다)

```text
GET _alias/<A>
GET _cat/indices/<A>*?v&h=index,health,docs.count,store.size,creation.date.string
GET <A>/_settings
GET <A>/_mapping
GET _plugins/_ism/explain/<A>*
GET _plugins/_ism/policies
GET _index_template
GET _template
```

`GET _alias/<A>` 의 결과로 갈래를 정합니다.

| 갈래 | 결과 | 할 일 |
| --- | --- | --- |
| A | 200 이고, 이름이 `<A>-000001` 같은 번호로 끝나며, 한 index 에 `is_write_index: true` 가 있습니다 | 2번 → 3번 → 5번 |
| B | 404 이고, `_cat/indices` 에 `<A>` 라는 이름의 index 가 그대로 있습니다 | 2번 → 4번 → 3번 → 5번 |
| C | 위 둘이 아닙니다 | 멈추고 무엇이 보이는지 회신합니다 |

아래 중 하나라도 해당하면 설정하지 않고 회신합니다.

- `explain` 에서 이 index 에 이미 정책이 붙어 있습니다(`policy_id` 가 null 이 아닙니다).
- `<A>-000002` 와 이름이 맞는 template(`_index_template`, `_template`)이나 다른 정책의
  `ism_template` 이 이미 있습니다. 예: `meas_hist_*`

## 2. index template 만들기

rollover 로 새로 생기는 index 가 지금과 같은 mapping 을 갖게 합니다. mapping 이 빠지면 다음 index 부터
필드 형식이 자동으로 정해져 지금과 달라질 수 있습니다.

`<기존 값>` 자리에는 1번에서 읽은 것을 그대로 넣습니다. `mappings` 는 `GET <A>/_mapping` 의
`mappings` 객체 전체입니다. 기존 settings 에 `analysis` 나 `mapping` 항목이 있으면 함께 넣습니다.
`uuid`, `creation_date`, `provided_name`, `version` 은 넣지 않습니다.

```text
PUT _index_template/<A>_template
{
  "index_patterns": ["<A>-*"],
  "priority": 100,
  "template": {
    "settings": {
      "number_of_shards": <기존 값>,
      "number_of_replicas": <기존 값>,
      "refresh_interval": "30s",
      "plugins.index_state_management.rollover_alias": "<A>"
    },
    "mappings": <기존 값>
  }
}
```

확인: `POST _index_template/_simulate_index/<A>-000002` 의 mapping 이 지금 index 와 같습니다.

## 3. 정책 만들고 붙이기

**갈래 B 는 4번을 끝낸 뒤에 합니다.**

3-1. 정책을 만듭니다. 정책은 하나이며, 두 계열 중 먼저 하는 쪽에서 한 번만 만듭니다.

```text
PUT _plugins/_ism/policies/amat_meas_hist_retention_policy
{
  "policy": {
    "description": "Roll AMAT measurement history over at 60d; delete 365d after rollover.",
    "default_state": "hot",
    "states": [
      {
        "name": "hot",
        "actions": [{ "rollover": { "min_index_age": "60d" } }],
        "transitions": [
          { "state_name": "delete", "conditions": { "min_rollover_age": "365d" } }
        ]
      },
      { "name": "delete", "actions": [{ "delete": {} }], "transitions": [] }
    ],
    "ism_template": [
      {
        "index_patterns": ["meas_hist_veritysem-*", "meas_hist_provision-*"],
        "priority": 100
      }
    ]
  }
}
```

삭제 조건은 `min_index_age` 가 아니라 **`min_rollover_age`** 입니다. rollover 되지 않은 write index 는
어떤 경우에도 지워지지 않게 하기 위함입니다.

3-2. 이미 있는 index 에 rollover alias 를 적습니다. 1번에서 본 backing index 마다 합니다.

```text
PUT <A>-000001/_settings
{ "plugins.index_state_management.rollover_alias": "<A>" }
```

3-3. 이미 있는 index 에 정책을 붙입니다. `ism_template` 은 앞으로 생기는 index 에만 적용되므로 이 단계를
빼면 지금 index 에는 정책이 걸리지 않습니다.

```text
POST _plugins/_ism/add/<A>-*
{ "policy_id": "amat_meas_hist_retention_policy" }
```

확인: 응답의 `failures` 가 `false` 이고 `updated_indices` 가 backing index 수와 같습니다.

갈래 A 에서 backing index 가 2개 이상이면, write index 가 아닌 것은 rollover 기록이 없어 정책이 실패로
표시되거나 삭제 시점을 계산하지 못할 수 있습니다. 5번에서 그렇게 보이면 고치지 말고 회신합니다.

## 4. 갈래 B 전용: 단일 index 를 rollover 구조로 옮기기

alias 이름이 지금 index 이름과 같아야 SKEWNONO 와 적재기를 고치지 않아도 됩니다. index 와 alias 는 같은
이름을 쓸 수 없으므로 복사한 뒤 한 번에 바꿉니다.

4-1. **적재기를 멈춥니다.** 멈추지 않으면 복사 중에 들어온 측정이 사라집니다.

4-2. 원본의 건수를 적어 둡니다.

```text
POST <A>/_refresh
GET <A>/_count
```

4-3. 새 index 를 만듭니다. 2번의 template 이 적용됩니다. alias 는 아직 붙이지 않습니다.

```text
PUT <A>-000001
GET <A>-000001/_mapping
```

4-4. 복사합니다. `_id` 는 그대로 유지됩니다.

```text
POST _reindex?wait_for_completion=false
{
  "source": { "index": "<A>" },
  "dest": { "index": "<A>-000001", "op_type": "create" }
}

GET _tasks/<위에서 받은 task id>
```

4-5. 검증합니다. **하나라도 다르면 4-6 을 하지 않습니다.** 원본은 그대로이므로 새 index 만 지우고
적재기를 다시 켜면 처음 상태입니다.

- task 가 `completed: true` 이고 `failures` 가 비어 있습니다.
- `POST <A>-000001/_refresh` 뒤 `GET <A>-000001/_count` 가 4-2 와 같습니다.
- `GET <A>/_count` 를 다시 보아 4-2 와 같습니다(그사이 적재가 없었습니다).
- 두 index 의 `timestamp` 최솟값과 최댓값이 같습니다.
- 두 index 의 mapping 이 같습니다.

4-6. **여기서 멈추고 담당자에게 4-5 의 결과를 보이고 승인을 받습니다.** 아래 요청은 원본 index 를 지우며
되돌릴 수 없습니다. 삭제와 alias 연결이 한 번에 이루어져 조회가 끊기지 않습니다.

```text
POST _aliases
{
  "actions": [
    { "remove_index": { "index": "<A>" } },
    { "add": { "index": "<A>-000001", "alias": "<A>", "is_write_index": true } }
  ]
}
```

4-7. 확인합니다.

- `GET _alias/<A>` 가 `<A>-000001` 과 `is_write_index: true` 를 보입니다.
- `GET <A>/_count` 가 4-2 와 같습니다.

4-8. 적재기를 다시 켜고, 다음 적재 뒤 건수가 늘어나는지 봅니다. 적재기는 지금처럼 `<A>` 라는 이름으로 쓰면
됩니다. 적재기가 시작할 때 `<A>` index 를 직접 만드는 코드가 있으면, 이미 alias 가 있을 때 건너뛰는지
확인합니다. 그다음 3번으로 갑니다.

## 5. 마지막 확인

ISM 은 주기적으로 돌므로 붙인 뒤 10분쯤 기다립니다.

```text
GET _plugins/_ism/explain/<A>-*
```

| 번호 | 확인 | 기대 |
| --- | --- | --- |
| 5-1 | `policy_id` | 모든 backing index 가 `amat_meas_hist_retention_policy` 입니다 |
| 5-2 | `state` 와 `info` | write index 가 `hot` 이고 오류 문구가 없습니다 |
| 5-3 | SKEWNONO 측정 이력에서 이 계열을 검색 | 설정 전과 같은 결과가 나옵니다 |
| 5-4 | 적재기가 새 측정을 넣음 | 오류 없이 들어갑니다 |

만들어진 지 60일이 넘은 write index 라면 붙인 직후 `-000002` 로 넘어갈 수 있습니다. 정상입니다.

## 6. Home 이 모르는 사실

| 번호 | 질문 | A | B |
| --- | --- | --- | --- |
| 6-1 | 적재기가 이미 넣은 측정을 같은 `_id` 로 다시 쓰는 일이 있습니까(백필 포함) | 없습니다 | 있습니다(얼마나 오래된 것까지인지 한 줄) |
| 6-2 | `verity_hw_monitor` 에 보존 정책이 있습니까 | 있습니다(며칠인지 한 줄) | 없습니다 |
| 6-3 | `provision_hw_monitor` 에 보존 정책이 있습니까 | 있습니다(며칠인지 한 줄) | 없습니다 |

6-1 을 묻는 이유는, rollover 뒤에 옛 측정을 다시 쓰면 새 index 에 같은 `_id` 의 문서가 하나 더 생겨
검색 결과가 두 줄이 되기 때문입니다. B 이면 다시 쓰기 전에 그 문서가 있는 backing index 를 찾아 거기에
써야 합니다. 6-2 와 6-3 은 확인만 하고 설정하지 않습니다.

## 7. 회신 답안지

A 는 적힌 기대대로, B 는 다름(한 줄로 설명), `?` 는 확인하지 못함입니다. 1-1 과 1-2 만 갈래 글자(A / B / C)를
적습니다. 해당하지 않는 칸은 `-` 로 적습니다. 실제 lot, 장비 ID, 주소는 적지 않습니다.

```text
[1] 1-1 VeritySEM 갈래: _   1-2 Provision 갈래: _
    1-3 이미 있던 정책이나 template: 없음 / 있음(이름)
[2] 2-1 template VeritySEM _   2-2 Provision _
[3] 3-1 정책 생성 _   3-3 붙이기 VeritySEM _   Provision _
[4] 4-5 복사 검증 VeritySEM _   Provision _
    4-7 alias 전환 VeritySEM _   Provision _
[5] VeritySEM 5-1 _  5-2 _  5-3 _  5-4 _
    Provision 5-1 _  5-2 _  5-3 _  5-4 _
[6] 6-1 _  6-2 _  6-3 _
B 로 답한 번호의 한 줄 설명:
```
