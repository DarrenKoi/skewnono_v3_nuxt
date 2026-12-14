"""사내 데이터 접근.

import 시점에는 아무 연결도 열지 않습니다. import 가 실패하면 이 패키지가
통째로 빠져 모든 엔드포인트가 404 가 됩니다. 연결은 함수 안에서 엽니다.
"""


def load_items(limit: int) -> list[dict]:
    # 여기를 사내 OpenSearch/Redis 조회로 바꿉니다. 읽지 못하면
    # raise RuntimeError("...") 를 그대로 던집니다. 서브클래스가 아닌
    # RuntimeError 만 503 응답으로 바뀝니다.
    return [{"id": i, "name": f"sample-{i}"} for i in range(1, limit + 1)]
