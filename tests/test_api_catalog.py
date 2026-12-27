"""API 리스트 페이지가 적은 대로 서버가 답하는지 확인합니다.

페이지의 카탈로그는 손으로 쓴 문서라, 여기서 보지 않으면 어긋나도 아무도 모릅니다.
2026-12-28 에 처음 실행했을 때 예시 52개 중 14개가 404·502·403 이었고, 토큰으로 부를 수
있는데 문서에 없는 endpoint 가 25개였습니다.

카탈로그는 TypeScript 이므로 여기서는 그것을 옮긴 `apiSamples.json` 을 읽습니다. 둘이 같은
내용인지는 `frontend/app/data/apiCatalog.test.ts` 가 봅니다.
"""

import json
import re

import pytest

import backend
from backend import create_app
from scripts.verify.capture_api_samples import SAMPLES_PATH, drift, run_examples, shorten

SAMPLES = json.loads(SAMPLES_PATH.read_text(encoding="utf-8"))
RECAPTURE = "카탈로그를 고친 뒤 `python -m scripts.verify.capture_api_samples` 를 실행하십시오"

# 토큰 사용자에게 안내하지 않는 경로와 그 이유. 경로의 앞부분으로 맞춥니다. 새 route 가
# 카탈로그에도 여기에도 없으면 아래 테스트가 실패합니다.
_NOT_DOCUMENTED = {
    "/api/account/api-tokens": "발급과 폐기는 사람 세션 전용입니다 (토큰은 403)",
    "/api/activity/": "관리자 화면의 데이터이거나 화면 전용 집계입니다",
    "/api/admin/": "관리자 전용입니다 (토큰은 403)",
    "/api/afm-files": "/api/afm/files 의 옛 이름입니다",
    "/api/afm/files/{filename}/image-file/": "images/{image_type} 가 대신합니다",
    "/api/afm/files/{filename}/image/": "images/{image_type} 가 대신합니다",
    "/api/board/": "사람이 쓰는 게시판입니다",
    "/api/chat/": "사람이 쓰는 대화 화면입니다",
    "/api/health/": "배포 상태 점검용이고 관리자 전용입니다",
    "/api/identify": "브라우저의 본인 확인입니다",
    "/api/msr-images": "names 를 비우면 장비 폴더 전체를 받는 작업이 시작됩니다",
    "/api/page-view": "화면이 보내는 방문 기록입니다",
    "/api/short-links": "화면 주소를 줄이는 기능입니다",
    "/api/tool-files/": "장비 FTP 는 토큰으로 열리지 않습니다 (403)",
    "/api/{tool_slug}/tool-files/": "장비 FTP 는 토큰으로 열리지 않습니다 (403)",
}


@pytest.fixture(autouse=True)
def _home_mock(monkeypatch):
    monkeypatch.setattr(backend, "load_dotenv", lambda *a, **k: None)
    monkeypatch.setenv("SKEWNONO_DATA_PROVIDER", "mock")


def _documented_form(rule: str) -> str:
    """Flask's `<path:filename>` as the page writes it: `{filename}`."""
    return re.sub(r"<(?:[^:>]+:)?([^>]+)>", r"{\1}", rule)


def _routes() -> set[str]:
    app = create_app()
    return {
        f"{method} {_documented_form(rule.rule)}"
        for rule in app.url_map.iter_rules()
        for method in rule.methods - {"HEAD", "OPTIONS"}
        if rule.rule.startswith("/api/")
        # A teammate's package documents itself; it must not fail this suite.
        and not app.view_functions[rule.endpoint].__module__.startswith("backend.contrib.")
    }


def test_every_documented_endpoint_is_a_route():
    assert set(SAMPLES) - _routes() == set()


def test_every_route_is_documented_or_left_out_on_purpose():
    undocumented = _routes() - set(SAMPLES)
    forgotten = {r for r in undocumented if not r.split(" ", 1)[1].startswith(tuple(_NOT_DOCUMENTED))}
    assert forgotten == set(), "apiCatalog.ts 에 추가하거나 _NOT_DOCUMENTED 에 이유를 적으십시오"
    unused = {p for p in _NOT_DOCUMENTED if not any(r.split(" ", 1)[1].startswith(p) for r in undocumented)}
    assert unused == set(), "더는 맞는 route 가 없는 줄입니다"


def test_every_example_works_with_a_token_and_still_answers_its_sample():
    problems = []
    for entry, response, payload in run_examples([{"key": k, **v} for k, v in SAMPLES.items()]):
        if response.status_code != 200:
            problems.append(f"{entry['key']}: {response.status_code} {response.get_data(as_text=True)[:200]}")
        elif changed := drift(entry["sample"], shorten(payload)):
            problems.append(f"{entry['key']}: 응답 필드가 바뀌었습니다 {changed[:8]}")
    assert problems == [], RECAPTURE


def test_drift_sees_a_renamed_key_but_not_a_changed_value():
    old = {"rows": [{"a": 1, "b": {"2026-01-01": {"n": 1}, "...": "외 2개"}}], "note": None}
    assert drift(old, {"rows": [{"a": 9, "b": {"2026-02-02": {"n": 5}, "...": "외 7개"}}], "note": {"x": 1}}) == []
    assert drift(old, {"rows": [], "note": None}) == []
    assert drift(old, {"rows": [{"a": 1, "c": 2}], "note": None}) == ["$.rows[].b", "$.rows[].c"]
    assert drift(old, {"rows": {"a": 1}, "note": None}) == ["$.rows"]
    assert drift(old, None) == ["$"]  # a file or an HTML page where JSON was
