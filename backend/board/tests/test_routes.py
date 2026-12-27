"""게시판, tested at the HTTP API and nowhere else (seam agreed 2026-12-27).

The real identity middleware is installed, because who may read or write is
decided from where the caller's identity came from: a cookie, a self-declared
number, or an API token.
"""

import pytest
from flask import Flask

from backend._auth.middleware import install_identity_middleware
from backend._auth.provider import CloudIdentityProvider
from backend._auth.routes import bp as auth_bp
from backend.api_tokens.providers import mock as tokens
from backend.board import store
from backend.board.routes import bp

AUTHOR = "1234567"
READER = "7654321"
ADMIN = "2067928"

POST = {"category": "issue", "title": "표가 느립니다", "body": "첫 줄\n둘째 줄"}


@pytest.fixture
def app(monkeypatch, tmp_path):
    monkeypatch.setenv("SKEWNONO_BOARD_DB", str(tmp_path / "board.db"))
    monkeypatch.setenv("SKEWNONO_DATA_PROVIDER", "mock")
    monkeypatch.setenv("SKEWNONO_ADMIN_USERS", ADMIN)
    tokens.reset_for_tests()
    app = Flask(__name__)
    app.secret_key = "test"
    install_identity_middleware(app, CloudIdentityProvider())
    app.register_blueprint(auth_bp, url_prefix="/api")
    app.register_blueprint(bp, url_prefix="/api")
    yield app
    tokens.reset_for_tests()


@pytest.fixture
def as_(app):
    """A browser per person: each keeps its own cookies."""

    def browser(user_id=None):
        client = app.test_client()
        if user_id:
            client.set_cookie("LASTUSER", user_id)
        return client

    return browser


def _write(client, **changes):
    response = client.post("/api/board/posts", json={**POST, **changes})
    assert response.status_code == 201, response.get_json()
    return response.get_json()


def _titles(client):
    return [p["title"] for p in client.get("/api/board/posts").get_json()["posts"]]


def test_a_post_is_public_by_default_and_carries_its_authors_name(as_):
    _write(as_(AUTHOR))

    listed = as_(READER).get("/api/board/posts").get_json()
    assert listed["can_write"] is True
    [post] = listed["posts"]
    assert (post["title"], post["body"], post["category"]) == (
        POST["title"], POST["body"], "issue",
    )
    assert post["private_by"] is None
    assert post["mine"] is False
    assert post["author_name"] == as_(AUTHOR).get("/api/me").get_json()["member"]["emp_nm"]
    # The name is enough to read a post; the employee number stays on the server.
    assert "author_id" not in post


def _declared(as_, empno):
    client = as_()
    assert client.post(
        "/api/identify", json={"empno": empno, "emp_nm": "이름"}
    ).status_code == 200
    return client


def _with_token(app, empno):
    _, secret = tokens.create_token(empno, "script")
    client = app.test_client()
    client.environ_base["HTTP_AUTHORIZATION"] = f"Bearer {secret}"
    return client


def test_only_a_cookie_identity_may_write(app, as_):
    # Typing a number proves nothing, and a token may have been minted by
    # someone who only typed one.
    for client in (_declared(as_, AUTHOR), _with_token(app, AUTHOR)):
        assert client.post("/api/board/posts", json=POST).status_code == 403
        assert client.get("/api/board/posts").get_json() == {"posts": [], "can_write": False}
    assert as_().post("/api/board/posts", json=POST).status_code == 401


def test_every_write_refuses_an_unconfirmed_author(app, as_):
    """Walks the url_map, so the next write route is covered the day it is added."""
    author = as_(AUTHOR)
    post_id = _write(author)["id"]
    comment_id = _comment(author, post_id)
    before = author.get(f"/api/board/posts/{post_id}").get_json()

    writes = [
        (method, rule.rule.replace("<post_id>", post_id).replace("<comment_id>", comment_id))
        for rule in app.url_map.iter_rules() if rule.rule.startswith("/api/board")
        for method in rule.methods & {"POST", "PUT", "PATCH", "DELETE"}
    ]
    assert len(writes) == 8
    for client in (_declared(as_, AUTHOR), _with_token(app, AUTHOR)):
        for method, path in writes:
            answer = client.open(path, method=method, json={**POST, "private": True})
            assert answer.status_code == 403, (method, path)
        post = client.get(f"/api/board/posts/{post_id}").get_json()["post"]
        assert not (post["mine"] or post["can_delete"] or post["can_toggle_private"])
    assert author.get(f"/api/board/posts/{post_id}").get_json() == before


def test_a_private_post_reaches_its_author_and_the_admin_only(app, as_):
    post_id = _write(as_(AUTHOR), private=True)["id"]
    url = f"/api/board/posts/{post_id}"

    for client in (as_(AUTHOR), as_(ADMIN)):
        assert _titles(client) == [POST["title"]]
        assert client.get(url).status_code == 200

    # The author's own number is not enough when nobody confirmed it.
    outsiders = (as_(READER), _declared(as_, AUTHOR), _with_token(app, AUTHOR),
                 _declared(as_, ADMIN), _with_token(app, ADMIN))
    for client in outsiders:
        assert _titles(client) == []
        # The same answer as a post that never existed.
        hidden, missing = client.get(url), client.get("/api/board/posts/nope")
        assert (hidden.status_code, hidden.get_json()) == (404, missing.get_json())


def _set_private(client, post_id, private):
    return client.put(f"/api/board/posts/{post_id}/private", json={"private": private}).status_code


def test_the_author_may_hide_and_reopen_their_own_post(as_):
    author, reader = as_(AUTHOR), as_(READER)
    post_id = _write(author)["id"]

    assert _set_private(reader, post_id, True) == 403
    assert _set_private(author, post_id, True) == 200
    assert _titles(reader) == []
    # Written for the operator's eyes; the operator cannot make it public.
    assert _set_private(as_(ADMIN), post_id, False) == 403
    assert _set_private(author, post_id, False) == 200
    assert _titles(reader) == [POST["title"]]


def test_a_post_the_admin_hid_stays_hidden_from_everyone_but_its_author(as_):
    author, admin, reader = as_(AUTHOR), as_(ADMIN), as_(READER)
    post_id = _write(author)["id"]

    assert _set_private(admin, post_id, True) == 200
    assert _titles(reader) == []
    assert _titles(author) == [POST["title"]]
    # Neither reopening it nor hiding it again puts it back in the author's hands.
    for private in (False, True, False):
        assert _set_private(author, post_id, private) == 403
    assert _set_private(admin, post_id, False) == 200
    assert _titles(reader) == [POST["title"]]


def test_no_reader_receives_the_author_id(app, as_):
    post_id = _write(as_(AUTHOR))["id"]
    for client in (as_(READER), as_(ADMIN), _declared(as_, READER), _with_token(app, READER)):
        [post] = client.get("/api/board/posts").get_json()["posts"]
        detail = client.get(f"/api/board/posts/{post_id}").get_json()["post"]
        assert "author_id" not in post
        assert "author_id" not in detail


def test_only_the_author_edits_and_the_author_or_admin_deletes(as_):
    author, admin, reader = as_(AUTHOR), as_(ADMIN), as_(READER)
    edit = {"category": "info", "title": "고친 제목", "body": "고친 내용"}
    first, second = _write(author)["id"], _write(author)["id"]

    for client in (reader, admin):
        assert client.patch(f"/api/board/posts/{first}", json=edit).status_code == 403
    assert author.patch(f"/api/board/posts/{first}", json=edit).status_code == 200
    post = reader.get(f"/api/board/posts/{first}").get_json()["post"]
    assert {k: post[k] for k in edit} == edit
    assert post["updated_at"] is not None

    assert reader.delete(f"/api/board/posts/{first}").status_code == 403
    assert author.delete(f"/api/board/posts/{first}").status_code == 200
    assert admin.delete(f"/api/board/posts/{second}").status_code == 200
    assert _titles(reader) == []


def _likes(client, post_id):
    post = client.get(f"/api/board/posts/{post_id}").get_json()["post"]
    return post["like_count"], post["liked"]


def test_one_person_is_one_thumbs_up(as_):
    author, reader = as_(AUTHOR), as_(READER)
    post_id = _write(author)["id"]
    like = f"/api/board/posts/{post_id}/like"
    assert _likes(reader, post_id) == (0, False)

    for _ in range(2):
        assert reader.put(like).get_json() == {"like_count": 1, "liked": True}
    author.put(like)
    assert _likes(reader, post_id) == (2, True)

    for _ in range(2):
        assert reader.delete(like).get_json() == {"like_count": 1, "liked": False}
    assert _likes(author, post_id) == (1, True)


def _comment(client, post_id, body="확인했습니다"):
    response = client.post(f"/api/board/posts/{post_id}/comments", json={"body": body})
    assert response.status_code == 201, response.get_json()
    return response.get_json()["id"]


def _comments(client, post_id):
    return client.get(f"/api/board/posts/{post_id}").get_json()["comments"]


def test_comments_read_oldest_first_and_go_with_their_writer_or_the_admin(as_):
    author, admin, reader = as_(AUTHOR), as_(ADMIN), as_(READER)
    post_id = _write(author)["id"]
    first, second = _comment(admin, post_id, "고치겠습니다"), _comment(reader, post_id, "저도요")

    comments = _comments(reader, post_id)
    assert [(c["body"], c["mine"], c["can_delete"]) for c in comments] == [
        ("고치겠습니다", False, False), ("저도요", True, True),
    ]
    assert all("author_id" not in c for c in comments)
    assert author.get("/api/board/posts").get_json()["posts"][0]["comment_count"] == 2

    # Writing the post does not make other people's words yours to remove.
    assert author.delete(f"/api/board/comments/{second}").status_code == 403
    assert reader.delete(f"/api/board/comments/{second}").status_code == 200
    assert admin.delete(f"/api/board/comments/{first}").status_code == 200
    assert _comments(author, post_id) == []


def test_a_hidden_post_answers_like_one_that_never_existed(as_):
    author, reader = as_(AUTHOR), as_(READER)
    post_id = _write(author)["id"]
    comment_id = _comment(reader, post_id)
    assert _set_private(author, post_id, True) == 200

    def answers(post_id, comment_id):
        url = f"/api/board/posts/{post_id}"
        return [(r.status_code, r.get_json()) for r in (
            reader.get(url),
            reader.patch(url, json=POST),
            reader.delete(url),
            reader.put(f"{url}/private", json={"private": False}),
            reader.put(f"{url}/like"),
            reader.delete(f"{url}/like"),
            reader.post(f"{url}/comments", json={"body": "보이나요"}),
            # Their own comment, but it now sits under a post they may not know about.
            reader.delete(f"/api/board/comments/{comment_id}"),
        )]

    hidden = answers(post_id, comment_id)
    assert {status for status, _ in hidden} == {404}
    assert hidden == answers("nope", "nope")
    assert len(_comments(author, post_id)) == 1


@pytest.mark.parametrize("bad", [
    {"title": "   "}, {"title": "가" * 101}, {"title": 7}, {"body": ""},
    {"body": "가" * 5001}, {"category": "etc"}, {"private": "false"},
])
def test_an_invalid_post_is_refused_and_changes_nothing(as_, bad):
    author = as_(AUTHOR)
    assert author.post("/api/board/posts", json={**POST, **bad}).status_code == 400
    assert _titles(author) == []

    post_id = _write(author, title="그대로")["id"]
    if "private" in bad:
        assert _set_private(author, post_id, bad["private"]) == 400
    else:
        assert author.patch(f"/api/board/posts/{post_id}", json={**POST, **bad}).status_code == 400
    assert _titles(as_(READER)) == ["그대로"]


def test_the_longest_allowed_text_is_kept_whole(as_):
    author = as_(AUTHOR)
    post_id = _write(author, title="가" * 100, body="가" * 5000)["id"]
    _comment(author, post_id, "가" * 1000)
    detail = author.get(f"/api/board/posts/{post_id}").get_json()
    assert (len(detail["post"]["title"]), len(detail["post"]["body"])) == (100, 5000)
    assert len(detail["comments"][0]["body"]) == 1000

    for body in ("", "  \n ", "가" * 1001, None):
        url = f"/api/board/posts/{post_id}/comments"
        assert author.post(url, json={"body": body}).status_code == 400


def test_a_form_or_plain_text_body_writes_nothing(as_):
    # The two bodies a cross-site page can send without asking the browser first.
    # JSON, PUT, PATCH and DELETE all need a preflight this app does not grant.
    author = as_(AUTHOR)
    post_id = _write(author)["id"]
    text = '{"category":"info","title":"t","body":"b"}'
    for path in ("/api/board/posts", f"/api/board/posts/{post_id}/comments"):
        assert author.post(path, data=POST).status_code == 400
        assert author.post(path, data=text, content_type="text/plain").status_code == 400
    assert _titles(author) == [POST["title"]]
    assert _comments(author, post_id) == []


def test_every_answer_is_marked_no_store(as_):
    author = as_(AUTHOR)
    post_id = _write(author, private=True)["id"]
    for path in ("posts", f"posts/{post_id}", "posts/nope"):
        assert author.get(f"/api/board/{path}").headers["Cache-Control"] == "no-store"


def test_a_store_that_cannot_be_opened_is_a_503_not_an_empty_board(as_, monkeypatch, tmp_path):
    blocked = tmp_path / "a-file"
    blocked.write_text("")
    reader = as_(AUTHOR)

    monkeypatch.setenv("SKEWNONO_BOARD_DB", str(blocked / "board.db"))
    answers = [reader.get("/api/board/posts")]
    # On the cloud the folder is made on first use, and that can fail as well.
    monkeypatch.delenv("SKEWNONO_BOARD_DB")
    monkeypatch.setattr(store, "is_cloud", lambda: True)
    monkeypatch.setattr(store, "CLOUD_BOARD_DB", blocked / "board_data" / "board.db")
    answers.append(reader.get("/api/board/posts"))

    for answer in answers:
        assert answer.status_code == 503
        assert "a-file" not in str(answer.get_json())


def test_the_operators_words_are_marked_as_theirs(as_):
    admin, author = as_(ADMIN), as_(AUTHOR)
    post_id = _write(author)["id"]
    _comment(admin, post_id)
    _comment(author, post_id)
    detail = author.get(f"/api/board/posts/{post_id}").get_json()
    assert detail["post"]["by_admin"] is False
    assert [c["by_admin"] for c in detail["comments"]] == [True, False]
