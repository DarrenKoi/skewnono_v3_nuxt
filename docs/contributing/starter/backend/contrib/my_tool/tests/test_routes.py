from backend import create_app
from .. import routes

URL = f"/api/{routes.SLUG}/items"


def _client():
    return create_app().test_client()


def test_items_shape():
    res = _client().get(f"{URL}?limit=3")
    assert res.status_code == 200
    body = res.get_json()
    assert set(body) == {"user_id", "items"}
    assert [set(item) for item in body["items"]] == [{"id", "name"}] * 3


def test_limit_defaults_when_omitted():
    assert len(_client().get(URL).get_json()["items"]) == 20


def test_bad_limit_is_400():
    for bad in ("0", "101", "abc", ""):
        assert _client().get(f"{URL}?limit={bad}").status_code == 400


def test_unreadable_source_is_503(monkeypatch):
    def unreadable(limit):
        raise RuntimeError("source unavailable")

    monkeypatch.setattr(routes, "load_items", unreadable)
    assert _client().get(URL).status_code == 503
