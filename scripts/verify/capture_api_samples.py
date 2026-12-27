"""API 리스트 페이지(/endpoints)의 "응답 예시"를 다시 만듭니다.

`frontend/app/data/apiCatalog.ts` 의 예시 호출을 전부 집의 mock 앱에 API 토큰으로
실행하고, 줄인 응답을 `frontend/app/data/apiSamples.json` 에 적습니다. 카탈로그의
endpoint 나 예시를 고친 뒤 한 번 실행합니다.

사용법:
    python -m scripts.verify.capture_api_samples

Flask 를 띄울 필요는 없습니다. 카탈로그가 TypeScript 라 `node` 가 필요합니다.

어긋남은 두 테스트가 나눠 잡습니다. `frontend/app/data/apiCatalog.test.ts` 는 이
파일이 카탈로그와 같은 예시를 담고 있는지, `tests/test_api_catalog.py` 는 그 예시가
Flask 에서 아직 같은 모양으로 답하는지 봅니다. 그래서 CI 의 어느 쪽도 node 와
python 을 함께 요구하지 않습니다.
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
from collections.abc import Iterator
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch
from urllib.parse import quote

_REPO_ROOT = Path(__file__).resolve().parents[2]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))
import scripts  # noqa: E402,F401  (applies the stdout UTF-8 fix)

FRONTEND = _REPO_ROOT / "frontend"
SAMPLES_PATH = FRONTEND / "app" / "data" / "apiSamples.json"

_DUMP_CATALOG = """
import { apiGroups } from './app/data/apiCatalog.ts'
import { exampleUrl } from './app/utils/apiSnippets.ts'
console.log(JSON.stringify(apiGroups.flatMap(group => group.endpoints.map(endpoint => ({
  key: `${endpoint.method} ${endpoint.path}`,
  url: exampleUrl(endpoint),
  body: endpoint.example.body
})))))
"""

# Two mocks answer by the clock: AFM lists the files up to today, and some of its
# files carry fewer `information` keys; the alarm board is empty one minute in four.
# Unpinned, the same code passes one day and fails the next.
_PINNED_NOW = datetime(2026, 12, 28, 9, 1, tzinfo=timezone(timedelta(hours=9)))

# The catalog names one AFM file the mock never rolls. It is swapped for a listed one on
# the way in, and back on the way out.
_DOC_AFM_STEM = "#261007#073000#BSOXCMP_CORRELATION_36PT#TT032NC.03#TT032NC#NA#"
_DOC_AFM_POINT = "0001_X000_Y000_0001"

_MAX_STRING = 120


def mint_token(client) -> dict[str, str]:
    """Headers of a caller the page is written for: a script holding a token."""
    created = client.post("/api/account/api-tokens", json={"label": "api-samples"})
    return {"Authorization": f"Bearer {created.get_json()['plaintext']}"}


def live_afm_names(client, headers: dict[str, str]) -> dict[str, str]:
    """Documented AFM name -> one the mock serves today."""
    rows = client.get("/api/afm/files?tool=MAP608", headers=headers).get_json()["data"]
    stem = next(r["filename"] for r in rows if "_36PT" in r["filename"]).removesuffix(".csv")
    detail = client.get(f"/api/afm/files/{quote(stem + '.csv', safe='')}?tool=MAP608", headers=headers)
    return {_DOC_AFM_STEM: stem, _DOC_AFM_POINT: detail.get_json()["data"]["available_points"][0]}


def run_examples(entries: list[dict[str, Any]]) -> Iterator[tuple[dict[str, Any], Any, Any]]:
    """Call every documented example the way a script would.

    Yields (entry, response, payload); payload is None for a non-JSON answer. A new
    app every 30 calls is a new rate-limit window (50 per 5 s per user).
    """
    from backend import create_app

    with (
        patch("backend.afm.providers.mock._today", _PINNED_NOW.date),
        patch("backend.ebeam.live_alarm.providers.mock.time", SimpleNamespace(time=_PINNED_NOW.timestamp)),
    ):
        yield from _run(entries, create_app)


def _run(entries: list[dict[str, Any]], create_app) -> Iterator[tuple[dict[str, Any], Any, Any]]:
    afm: dict[str, str] = {}
    for index, entry in enumerate(entries):
        if index % 30 == 0:
            client = create_app().test_client()
            headers = mint_token(client)
            afm = afm or live_afm_names(client, headers)
        url = entry["url"]
        for documented, live in afm.items():
            url = url.replace(quote(documented, safe=""), quote(live, safe=""))
        method = entry["key"].split(" ", 1)[0]
        body = {"json": entry["body"]} if entry.get("body") is not None else {}
        response = client.open(url, method=method, headers=headers, **body)
        payload = None
        if response.is_json:
            text = json.dumps(response.get_json(), ensure_ascii=False)
            for documented, live in afm.items():
                text = text.replace(quote(live, safe=""), quote(documented, safe=""))
                text = text.replace(live, documented)
            payload = json.loads(text)
        yield entry, response, payload


def _same_kind(values: list[Any]) -> bool:
    """Is this dict a map (date -> bucket) rather than a record?"""
    if len(values) < 3 or not all(isinstance(v, dict) and v for v in values):
        return False
    return len({frozenset(v) for v in values}) == 1


def shorten(value: Any) -> Any:
    """The shape of a payload with the bulk cut out, for people and LLMs to read."""
    if isinstance(value, str):
        return value if len(value) <= _MAX_STRING else value[:_MAX_STRING] + "..."
    if isinstance(value, list):
        keep = 1 if value and isinstance(value[0], (dict, list)) else 3
        rest = len(value) - keep
        return [shorten(v) for v in value[:keep]] + ([f"... 외 {rest}개"] if rest > 0 else [])
    if isinstance(value, dict):
        if _same_kind(list(value.values())):
            first = next(iter(value))
            return {first: shorten(value[first]), "...": f"같은 모양으로 외 {len(value) - 1}개"}
        return {k: shorten(v) for k, v in value.items()}
    return value


def drift(old: Any, new: Any, at: str = "$") -> list[str]:
    """Where two shortened payloads differ in KEYS. Values are not the contract, and
    neither is how many rows the mock rolls today: an empty list or a null on either
    side says nothing about the shape, so it is not a difference. A list that became an
    object is one, and so is an answer that stopped being JSON (None at the root)."""
    if type(old) is not type(new) and (at == "$" or None not in (old, new)):
        if at == "$" or isinstance(old, (dict, list)) or isinstance(new, (dict, list)):
            return [at]
    if isinstance(old, list) and isinstance(new, list):
        return drift(old[0], new[0], f"{at}[]") if old and new else []
    if isinstance(old, dict) and isinstance(new, dict):
        if "..." in old or "..." in new:  # a map: its keys are data
            return drift(next(iter(old.values()), None), next(iter(new.values()), None), f"{at}.*")
        changed = [f"{at}.{key}" for key in sorted(old.keys() ^ new.keys())]
        for key in old.keys() & new.keys():
            changed += drift(old[key], new[key], f"{at}.{key}")
        return changed
    return []


def _catalog() -> list[dict[str, Any]]:
    done = subprocess.run(
        ["node", "--input-type=module", "-e", _DUMP_CATALOG],
        cwd=FRONTEND, capture_output=True, text=True, encoding="utf-8", check=True,
    )
    return json.loads(done.stdout)


def main() -> int:
    os.environ["SKEWNONO_DATA_PROVIDER"] = "mock"
    samples: dict[str, Any] = {}
    failed = 0
    for entry, response, payload in run_examples(_catalog()):
        if response.status_code != 200:
            failed += 1
            print(f"[FAIL] {response.status_code} {entry['key']} {response.get_data(as_text=True)[:200]}")
            continue
        samples[entry["key"]] = {k: v for k, v in entry.items() if k != "key"} | {"sample": shorten(payload)}
        print(f"[ OK ] {entry['key']}")
    if failed:
        print(f"{failed} examples failed; {SAMPLES_PATH.name} was not written")
        return 1
    SAMPLES_PATH.write_text(json.dumps(samples, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(samples)} samples -> {SAMPLES_PATH.relative_to(_REPO_ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
