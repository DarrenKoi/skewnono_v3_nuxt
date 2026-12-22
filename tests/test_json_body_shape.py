"""Every body-reading /api route answers a non-object JSON body with a 4xx.

`request.get_json(silent=True) or {}` followed by `payload.get(...)` raises on a
JSON array, string or number, and the caller gets a 500 for its own mistake. The
guard is two lines per handler, so it is easy to leave out of the next one; this
sweep is what notices. It walks the url_map, so a new POST/PUT/PATCH route is
covered the day it is added.
"""

import re

import pytest

import backend
from backend import create_app


# Takes no body and acts on the call alone, so sweeping it would do the thing.
_NO_BODY = {
    "chat.chat_create_thread",  # opens a thread in the caller's chat store
}


def _body_routes() -> list[tuple[str, str]]:
    app = create_app()
    routes = []
    for rule in app.url_map.iter_rules():
        if not rule.rule.startswith("/api/") or rule.endpoint in _NO_BODY:
            continue
        # A real tool slug, or the handler rejects the path before the body.
        path = re.sub(r"<[^>]+>", "x", rule.rule.replace("<tool_slug>", "cdsem"))
        routes += [(method, path) for method in sorted(rule.methods & {"POST", "PUT", "PATCH"})]
    return sorted(routes)


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(backend, "load_dotenv", lambda *a, **k: None)
    monkeypatch.setenv("SKEWNONO_DATA_PROVIDER", "mock")
    # A fresh app per route: its own rate-limit window. TESTING stays off so an
    # unhandled exception is the 500 a real caller would get, not a raise.
    test_client = create_app().test_client()
    test_client.set_cookie("LASTUSER", "local-dev")
    return test_client


@pytest.mark.parametrize("method, path", _body_routes())
def test_a_non_object_json_body_is_the_callers_error(client, method, path):
    for body in ([1], "text", 7):
        response = client.open(path, method=method, json=body)
        assert 400 <= response.status_code < 500, (body, response.status_code)
