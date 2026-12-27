import base64
import sqlite3
from functools import wraps

from flask import Blueprint, Response, current_app, g, request

from backend._auth.admin import TRUSTED_SOURCES, is_admin_request
from backend._auth.directory import lookup_member
from backend._auth.errors import error_json
from backend.board import store

bp = Blueprint("board", __name__)

CATEGORIES = ("issue", "info")
MAX_TITLE = 100
MAX_BODY = 5000
MAX_COMMENT = 1000
MAX_IMAGES = 5
MAX_IMAGE_BYTES = 1024 * 1024
# One picture in base64 with room to spare. Checked before the body is parsed.
MAX_REQUEST_BYTES = 2 * 1024 * 1024


@bp.after_request
def _no_store(response):
    """A private post must not outlive its reader in a shared PC's cache."""
    response.headers["Cache-Control"] = "no-store"
    return response


class _Invalid(Exception):
    """The request body is not something this board stores."""


@bp.errorhandler(_Invalid)
def _invalid(err):
    return error_json("invalid_request", str(err), 400)


@bp.errorhandler(store.ImageGone)
def _image_gone(_err):
    return error_json("invalid_request", "올려 둔 사진을 찾을 수 없습니다. 사진을 다시 넣어 주세요", 400)


@bp.errorhandler(sqlite3.OperationalError)
@bp.errorhandler(OSError)
def _unavailable(err):
    # Locked past the timeout, or the file or its folder cannot be made. The path
    # stays in the log.
    current_app.logger.error("board store unavailable: %s", err)
    return error_json("unavailable", "게시판을 잠시 사용할 수 없습니다", 503)


@bp.errorhandler(store.Missing)
def _missing(_err):
    # One answer for "never existed" and "you may not see it": a 403 here would
    # tell the reader that a hidden post exists.
    return error_json("not_found", "글을 찾을 수 없습니다", 404)


@bp.errorhandler(store.Forbidden)
def _forbidden(_err):
    return error_json("forbidden", "이 작업을 할 권한이 없습니다", 403)


def _trusted() -> bool:
    """Is the caller the person their id says they are?

    A declared number is only typed in, and a token may have been minted by a
    declared session, so neither writes here nor counts as a post's author.
    """
    return g.identity_source in TRUSTED_SOURCES


def _viewer() -> store.Viewer:
    return store.Viewer(_user_id() if _trusted() else None, is_admin_request())


def _user_id() -> str:
    """Upper-cased, as the admin allowlist does: one person, one spelling."""
    return g.user_id.strip().upper()


def _body() -> dict:
    """The JSON object sent, or an empty one.

    ``silent`` without ``force`` is what refuses another site's form: a browser
    sends a form or text/plain with the reader's cookie and no preflight, and
    neither parses here, so the required fields below are missing.
    """
    if (request.content_length or 0) > MAX_REQUEST_BYTES:
        raise _Invalid("한 번에 보낼 수 있는 크기를 넘었습니다")
    body = request.get_json(silent=True)
    return body if isinstance(body, dict) else {}


def _text(body: dict, field: str, label: str, limit: int) -> str:
    value = body.get(field)
    if not isinstance(value, str) or not value.strip():
        raise _Invalid(f"{label}을 입력해 주세요")
    if len(value.strip()) > limit:
        raise _Invalid(f"{label}은 {limit}자까지 쓸 수 있습니다")
    return value.strip()


def _flag(body: dict) -> bool:
    value = body.get("private")
    if not isinstance(value, bool):
        raise _Invalid("private 는 true 또는 false 여야 합니다")
    return value


def _images(body: dict) -> list[str] | None:
    images = body.get("images")
    if images is None:
        return None
    if not isinstance(images, list) or not all(isinstance(i, str) for i in images):
        raise _Invalid("images 는 사진 번호 목록이어야 합니다")
    if len(images) > MAX_IMAGES or len(set(images)) < len(images):
        raise _Invalid(f"사진은 서로 다른 {MAX_IMAGES}장까지 넣을 수 있습니다")
    return images


def _mimetype(data: bytes) -> str:
    """What the bytes are, whatever the sender called them. Nothing a browser
    would run as a page (SVG, HTML) is on the list."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    raise _Invalid("PNG, JPEG, WebP 사진만 넣을 수 있습니다")


def _post_fields(body: dict) -> dict:
    if body.get("category") not in CATEGORIES:
        raise _Invalid("분류를 골라 주세요")
    return {
        "category": body["category"],
        "title": _text(body, "title", "제목", MAX_TITLE),
        "body": _text(body, "body", "내용", MAX_BODY),
        "images": _images(body),
    }


def _author() -> dict:
    member = lookup_member(g.user_id)
    return {
        "id": _user_id(),
        "name": member["emp_nm"] or g.user_id,
        "dept": member["dept_nm"],
    }


def _writer(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        if not _trusted():
            return error_json("forbidden", "회사 계정으로 확인된 사용자만 쓸 수 있습니다", 403)
        return view(*args, **kwargs)

    return wrapper


@bp.get("/board/posts")
def list_posts():
    return {"posts": store.list_posts(_viewer()), "can_write": _trusted()}


@bp.get("/board/posts/<post_id>")
def read_post(post_id: str):
    post, comments = store.get_post(post_id, _viewer())
    return {"post": post, "comments": comments, "can_write": _trusted()}


@bp.post("/board/posts")
@_writer
def create_post():
    body = _body()
    private = "private" in body and _flag(body)
    post_id = store.create_post(_author(), **_post_fields(body), private=private)
    return {"id": post_id}, 201


@bp.put("/board/posts/<post_id>/private")
@_writer
def set_private(post_id: str):
    store.set_private(post_id, _viewer(), _flag(_body()))
    return {"id": post_id}


@bp.patch("/board/posts/<post_id>")
@_writer
def update_post(post_id: str):
    store.update_post(post_id, _viewer(), **_post_fields(_body()))
    return {"id": post_id}


@bp.delete("/board/posts/<post_id>")
@_writer
def delete_post(post_id: str):
    store.delete_post(post_id, _viewer())
    return {"id": post_id}


@bp.route("/board/posts/<post_id>/like", methods=["PUT", "DELETE"])
@_writer
def set_like(post_id: str):
    return store.set_like(post_id, _viewer(), request.method == "PUT")


@bp.post("/board/posts/<post_id>/comments")
@_writer
def add_comment(post_id: str):
    body = _body()
    text = _text(body, "body", "댓글", MAX_COMMENT)
    comment_id = store.add_comment(post_id, _viewer(), _author(), text, _images(body))
    return {"id": comment_id}, 201


@bp.delete("/board/comments/<comment_id>")
@_writer
def delete_comment(comment_id: str):
    store.delete_comment(comment_id, _viewer())
    return {"id": comment_id}


@bp.post("/board/images")
@_writer
def add_image():
    """One picture per request, sent the moment it is pasted. JSON and not a
    multipart form, which another site could send with the reader's cookie."""
    sent = _body().get("data")
    try:
        data = base64.b64decode(sent, validate=True) if isinstance(sent, str) else b""
    except ValueError:
        data = b""
    mimetype = _mimetype(data)
    if len(data) > MAX_IMAGE_BYTES:
        raise _Invalid("사진 한 장은 1MB까지 넣을 수 있습니다")
    return {"id": store.add_image(_user_id(), mimetype, data)}, 201


@bp.get("/board/images/<image_id>")
def read_image(image_id: str):
    mimetype, data = store.get_image(image_id, _viewer())
    response = Response(data, mimetype=mimetype)
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response
