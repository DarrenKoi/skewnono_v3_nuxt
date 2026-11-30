"""AMAT H/W monitor (`hw-monitor`) — route + mock, through the dispatcher.

`verity_hw_monitor` / `provision_hw_monitor` hold one doc per (eqp_id,
family, 10-min ts) (user-confirmed 2026-11-30). One request answers the page:
the family/param catalog for the tool plus one param's series, so a page load
is one call, not one per param (the 50 req/5 s limit).
"""

import sys
from datetime import datetime, timedelta, timezone

import pytest

from backend import create_app
from backend._core.contract_check import assert_matches
from backend.ebeam.hardware import data
from backend.ebeam.hardware.contracts import HwMonitorPayload
from backend.ebeam.hardware.normalizers import hw_monitor_payload
from backend.ebeam.hardware.providers import office_example as dispatcher
from backend.ebeam.hardware.providers.hw_monitor import office_example as hw_office


END = datetime(2026, 5, 20, 9, 0)
START = END - timedelta(days=7)

# Real AMAT tools in the sem_list mock roster.
VERITY_EQP = "MCD158"
PROVISION_EQP = "PCD871"

VERITY_FAMILIES = [
    "Mec.GunVacuum", "Mec.Hvps", "Mec.Lcpm", "Mec.Ucpm", "Mec.eChuck",
    "THM.FacilitiesLog",
]


@pytest.fixture(autouse=True)
def mock_provider(monkeypatch):
    # These expectations are the MOCK's fabricated roster and params, so they
    # are pinned to it whatever SKEWNONO_HARDWARE_PROVIDER says. The office
    # path has its own stubbed tests below.
    monkeypatch.setattr(data, "get_data_provider", lambda feature: "mock")


@pytest.fixture()
def client():
    app = create_app()
    app.testing = True
    c = app.test_client()
    c.set_cookie("LASTUSER", "local-dev")
    return c


def _get(client, slug, eqp, **query):
    query.setdefault("start", START.isoformat())
    query.setdefault("end", END.isoformat())
    return client.get(f"/api/{slug}/hardware/{eqp}/hw-monitor", query_string=query)


def test_verity_payload_lists_six_families_and_defaults_to_the_first(client):
    resp = _get(client, "veritysem", VERITY_EQP)
    assert resp.status_code == 200
    body = resp.get_json()
    assert_matches(body, HwMonitorPayload)
    assert [f["family"] for f in body["families"]] == VERITY_FAMILIES
    assert body["available"] is True
    assert body["family"] == "Mec.GunVacuum"
    assert body["param"] == body["families"][0]["params"][0]["name"]


def test_provision_has_one_vdc_status_family_with_21_params(client):
    body = _get(client, "provision", PROVISION_EQP).get_json()
    assert [f["family"] for f in body["families"]] == ["VDC status"]
    assert len(body["families"][0]["params"]) == 21


def test_series_is_an_ascending_10_minute_grid_inside_the_window(client):
    body = _get(client, "veritysem", VERITY_EQP, family="Mec.Hvps").get_json()
    stamps = [datetime.fromisoformat(p["ts"]) for p in body["points"]]
    assert stamps, "a 7-day window must hold points"
    assert stamps == sorted(stamps)
    assert all(START <= ts <= END for ts in stamps)
    assert all(ts.minute % 10 == 0 and ts.second == 0 for ts in stamps)
    # Offset-less KST wall clock, the index's own spelling.
    assert all("+" not in p["ts"] and not p["ts"].endswith("Z") for p in body["points"])
    # 7 days at 10 min is 1008 slots; the mock leaves a few offline gaps.
    assert 900 < len(stamps) <= 1009


def test_numeric_param_carries_avg_min_max_and_some_docs_lack_it(client):
    body = _get(client, "veritysem", VERITY_EQP, family="Mec.Hvps").get_json()
    params = {p["name"]: p["kind"] for p in body["families"][1]["params"]}
    numeric = next(name for name, kind in params.items() if kind == "numeric")
    body = _get(client, "veritysem", VERITY_EQP, family="Mec.Hvps", param=numeric).get_json()
    full = [p for p in body["points"] if p["avg"] is not None]
    assert all(p["min"] <= p["avg"] <= p["max"] for p in full)
    # The real index omits a dynamic field when a slot logged no value for it.
    assert any(p["avg"] is None for p in body["points"])


def test_state_param_carries_last_and_changes(client):
    body = _get(client, "veritysem", VERITY_EQP, family="Mec.GunVacuum").get_json()
    state = next(p["name"] for p in body["families"][0]["params"] if p["kind"] == "state")
    body = _get(client, "veritysem", VERITY_EQP, family="Mec.GunVacuum", param=state).get_json()
    assert body["param"] == state
    assert any(p["last"] for p in body["points"])
    assert all(p["avg"] is None for p in body["points"])


def test_unknown_family_or_param_falls_back_and_says_what_it_served(client):
    body = _get(client, "veritysem", VERITY_EQP, family="nope", param="nope").get_json()
    assert body["family"] == "Mec.GunVacuum"
    assert body["param"] == body["families"][0]["params"][0]["name"]


def test_series_is_deterministic_across_overlapping_windows(client):
    a = _get(client, "veritysem", VERITY_EQP).get_json()["points"]
    later = (START + timedelta(days=2)).isoformat()
    b = _get(client, "veritysem", VERITY_EQP, start=later).get_json()["points"]
    by_ts = {p["ts"]: p for p in a}
    assert b and all(by_ts[p["ts"]] == p for p in b)


def test_hitachi_slug_is_refused(client):
    assert _get(client, "cdsem", "CDX001").status_code == 400


def test_window_longer_than_31_days_is_refused(client):
    resp = _get(client, "veritysem", VERITY_EQP, start=(END - timedelta(days=32)).isoformat())
    assert resp.status_code == 400


def test_no_tool_selected_is_an_empty_unavailable_payload(client):
    body = _get(client, "veritysem", "_").get_json()
    assert_matches(body, HwMonitorPayload)
    assert body["available"] is False
    assert body["families"] == [] and body["points"] == []


def test_tool_of_another_family_has_no_hw_monitor_docs():
    # A Provision tool asked for under the VeritySEM index matches nothing,
    # as the office term query would.
    payload = data.get_hw_monitor("veritysem", PROVISION_EQP, None, None, None, START, END)
    assert payload["available"] is False
    assert payload["families"] == []


def test_catalog_follows_the_window_like_the_office_query(client):
    # 00:01-00:09 holds no 10-minute slot, so no doc matches the office
    # catalog query; the mock must say the same rather than list families.
    body = _get(client, "veritysem", VERITY_EQP,
                start="2026-05-20T00:01:00", end="2026-05-20T00:09:00").get_json()
    assert body["available"] is False
    assert body["families"] == []


def test_doc_counters_do_not_depend_on_the_param(client):
    # n_lines / n_bad belong to the document, not to one of its params.
    def counters(param):
        body = _get(client, "veritysem", VERITY_EQP, family="Mec.Hvps", param=param).get_json()
        return {p["ts"]: (p["n_lines"], p["n_bad"]) for p in body["points"]}

    assert counters("AccVoltage") == counters("EmissionCurrent")


def test_default_window_ends_now_in_kst_not_at_the_hitachi_mock_anchor(client):
    now = datetime.now(timezone(timedelta(hours=9))).replace(tzinfo=None)
    resp = client.get(f"/api/veritysem/hardware/{VERITY_EQP}/hw-monitor")
    assert resp.status_code == 200
    stamps = [datetime.fromisoformat(p["ts"]) for p in resp.get_json()["points"]]
    assert stamps and max(stamps) > now - timedelta(days=1)
    assert min(stamps) >= now - timedelta(days=7, minutes=10)
    # Only a recent start: end defaults to now, so this is a short window.
    recent = (now - timedelta(days=1)).isoformat()
    assert client.get(f"/api/veritysem/hardware/{VERITY_EQP}/hw-monitor?start={recent}").status_code == 200


def test_default_family_is_the_first_with_selectable_params():
    families = [
        {"family": "Mec.GunVacuum", "params": []},
        {"family": "Mec.Hvps", "params": [{"name": "AccVoltage", "kind": "numeric"}]},
    ]
    payload = hw_monitor_payload(
        lambda *a: families, lambda *a: ([], False),
        "veritysem", VERITY_EQP, None, None, None, START, END,
    )
    assert payload["available"] is True
    assert (payload["family"], payload["param"]) == ("Mec.Hvps", "AccVoltage")


# ───────── office HTTP path, stubbed (never a cluster) ─────────

ROOT = "backend.ebeam.hardware.providers.office"
CHILD = "backend.ebeam.hardware.providers.hw_monitor.office"


def test_office_root_copy_without_get_hw_monitor_is_501_naming_the_recopy(client, monkeypatch):
    # An office.py copied before hw-monitor existed lacks the export.
    monkeypatch.setattr(data, "get_data_provider", lambda feature: "office")
    monkeypatch.setitem(sys.modules, ROOT, type(sys)("stale_root_office"))
    resp = _get(client, "veritysem", VERITY_EQP)
    assert resp.status_code == 501
    assert "providers/office.py" in resp.get_data(as_text=True)


def test_office_http_path_serves_the_stubbed_adapter(client, monkeypatch):
    monkeypatch.setattr(data, "get_data_provider", lambda feature: "office")
    monkeypatch.setitem(sys.modules, ROOT, dispatcher)
    monkeypatch.setitem(sys.modules, CHILD, hw_office)
    monkeypatch.setattr(hw_office, "aggregate", lambda index, aggs, q: {"families": {"buckets": [
        {"key": "Mec.Hvps", "recent": {"hits": {"hits": [{"_source": {"AccVoltage_avg": 800.0}}]}}},
    ]}})
    monkeypatch.setattr(hw_office, "fetch_hits", lambda *a, **k: [
        {"ts": "2026-05-20T08:40:00", "n_lines": 60, "n_bad": 0, "AccVoltage_avg": 800.0},
    ])
    body = _get(client, "veritysem", VERITY_EQP).get_json()
    assert_matches(body, HwMonitorPayload)
    assert (body["family"], body["param"], len(body["points"])) == ("Mec.Hvps", "AccVoltage", 1)
