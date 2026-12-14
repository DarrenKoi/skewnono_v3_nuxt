"""요청 검증과 응답. 사내 데이터는 data.py 에서만 읽습니다."""

from flask import Blueprint, abort, g, jsonify, request

from .data import load_items

# 폴더 이름이 곧 슬러그입니다. 폴더 이름을 바꾸면 Blueprint 이름과
# /api/<slug>/... 경로가 함께 바뀝니다.
SLUG = __package__.rsplit(".", 1)[-1]

bp = Blueprint(SLUG, __name__)


@bp.get(f"/{SLUG}/items")
def items():
    # request.args.get(..., type=int) 는 숫자가 아닌 값을 기본값으로 바꿔 200 을
    # 돌려주므로 쓰지 않습니다. 잘못된 값은 400 입니다.
    try:
        limit = int(request.args.get("limit", 20))
    except ValueError:
        abort(400)
    if not 1 <= limit <= 100:
        abort(400)
    # 요청한 사용자는 g.user_id 입니다. 권한 검사가 필요하면 여기서 합니다.
    return jsonify({"user_id": g.user_id, "items": load_items(limit)})
