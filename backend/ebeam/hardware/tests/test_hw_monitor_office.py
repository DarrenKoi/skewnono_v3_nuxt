"""Office hw_monitor adapter tests — the TRACKED template, never a cluster.

`aggregate` / `fetch_hits` are monkeypatched on the template module, so these
run identically at home and at the office. They pin what fails silently
there: the bare keyword fields (`eqp_id`, `family` are keyword, not
text+.keyword like network_fdc_cdsem), offset-less window bounds (the index
stores KST naive; a `Z` would slide the window 9h), the inner top_hits cap,
and "None"/NaN coercion.
"""

from datetime import datetime, timedelta
from pathlib import Path

import pytest

from backend._core.contract_check import assert_matches
from backend.ebeam._adapters import AdapterNotWired
from backend.ebeam._office_search import MAX_INNER_RESULT_WINDOW
from backend.ebeam.hardware.contracts import HwMonitorPayload
from backend.ebeam.hardware.normalizers import hw_monitor_payload
from backend.ebeam.hardware.providers import office_example as dispatcher
from backend.ebeam.hardware.providers.hw_monitor import office_example as office


END = datetime(2026, 5, 20, 9, 0)
START = END - timedelta(days=7)


def _bucket(family, *sources):
    return {"key": family, "recent": {"hits": {"hits": [{"_source": s} for s in sources]}}}


@pytest.fixture()
def fake_aggregate(monkeypatch):
    calls = []

    def fake(index, aggs, query_body):
        calls.append((index, aggs, query_body))
        return {"families": {"buckets": [
            _bucket(
                "Mec.Hvps",
                {"AccVoltage_avg": 800.1, "AccVoltage_min": 799.0, "HvpsState_last": "ON"},
                {"AccVoltage_max": 801.0, "EmissionCurrent_avg": 180.0, "HvpsState_changes": 0},
            ),
            _bucket("", {"X_avg": 1.0}),
            _bucket("VDC status", {"Vdc_P5V_avg": 5.0}),
        ]}}

    monkeypatch.setattr(office, "aggregate", fake)
    return calls


@pytest.fixture()
def fake_hits(monkeypatch):
    state = {"docs": [], "calls": []}

    def fake(index, query_body, size, sort=None, source=None, require_complete=False):
        state["calls"].append({"index": index, "query": query_body, "size": size, "sort": sort,
                               "source": source, "require_complete": require_complete})
        return state["docs"]

    monkeypatch.setattr(office, "fetch_hits", fake)
    return state


def _clauses(query_body):
    return query_body["bool"]["filter"]


# ───────────────────────────── catalog ─────────────────────────────

@pytest.mark.parametrize("slug, index", [
    ("veritysem", "verity_hw_monitor"), ("provision", "provision_hw_monitor"),
])
def test_catalog_queries_the_family_index_with_bare_keyword_and_naive_bounds(fake_aggregate, slug, index):
    office.build_hw_monitor_catalog(slug, "MCD158", START, END)
    got_index, aggs, query_body = fake_aggregate[0]
    assert got_index == index
    clauses = _clauses(query_body)
    assert {"term": {"eqp_id": "MCD158"}} in clauses
    assert {"range": {"ts": {"gte": "2026-05-13T09:00:00", "lte": "2026-05-20T09:00:00"}}} in clauses
    assert aggs["families"]["terms"]["field"] == "family"
    assert aggs["families"]["aggs"]["recent"]["top_hits"]["size"] <= MAX_INNER_RESULT_WINDOW


def test_catalog_derives_params_and_kinds_from_suffixed_keys(fake_aggregate):
    families = office.build_hw_monitor_catalog("veritysem", "MCD158", START, END)
    assert families == [
        {"family": "Mec.Hvps", "params": [
            {"name": "AccVoltage", "kind": "numeric"},
            {"name": "EmissionCurrent", "kind": "numeric"},
            {"name": "HvpsState", "kind": "state"},
        ]},
        {"family": "VDC status", "params": [{"name": "Vdc_P5V", "kind": "numeric"}]},
    ]


# ───────────────────────────── series ─────────────────────────────

def test_series_query_shape(fake_hits):
    office.build_hw_monitor_series("provision", "PCD871", "VDC status", "Vdc_P5V", START, END)
    call = fake_hits["calls"][0]
    assert call["index"] == "provision_hw_monitor"
    clauses = _clauses(call["query"])
    assert {"term": {"eqp_id": "PCD871"}} in clauses
    assert {"term": {"family": "VDC status"}} in clauses
    assert {"range": {"ts": {"gte": "2026-05-13T09:00:00", "lte": "2026-05-20T09:00:00"}}} in clauses
    assert call["sort"] == [{"ts": {"order": "asc"}}]
    assert call["size"] == office.MAX_POINTS + 1
    # A partial (timed-out / failed-shard) answer must raise, not chart.
    assert call["require_complete"] is True
    assert set(call["source"]) == {
        "ts", "n_lines", "n_bad",
        "Vdc_P5V_avg", "Vdc_P5V_min", "Vdc_P5V_max", "Vdc_P5V_last", "Vdc_P5V_changes",
    }


def test_series_coerces_missing_values_and_drops_duplicate_slots(fake_hits):
    fake_hits["docs"] = [
        {"ts": "2026-05-20T08:40:00", "n_lines": 60, "n_bad": 0,
         "P_avg": 1.5, "P_min": "1.25", "P_max": 2, "P_last": "None", "P_changes": None},
        # Rollover alias copy of the same slot.
        {"ts": "2026-05-20T08:40:00", "n_lines": 60, "n_bad": 0, "P_avg": 1.5},
        {"ts": "2026-05-20T08:50:00", "n_lines": "61", "n_bad": float("nan"),
         "P_avg": float("nan"), "P_last": " ON ", "P_changes": 2},
        {"ts": None, "P_avg": 9.9},
    ]
    points, truncated = office.build_hw_monitor_series("veritysem", "MCD158", "Mec.Hvps", "P", START, END)
    assert truncated is False
    assert points == [
        {"ts": "2026-05-20T08:40:00", "avg": 1.5, "min": 1.25, "max": 2.0,
         "last": None, "changes": None, "n_lines": 60, "n_bad": 0},
        {"ts": "2026-05-20T08:50:00", "avg": None, "min": None, "max": None,
         "last": "ON", "changes": 2, "n_lines": 61, "n_bad": None},
    ]


def test_series_flags_truncation_past_the_cap(fake_hits, monkeypatch):
    monkeypatch.setattr(office, "MAX_POINTS", 2)
    fake_hits["docs"] = [{"ts": f"2026-05-20T08:{m}0:00", "P_avg": 1.0} for m in range(3)]
    points, truncated = office.build_hw_monitor_series("veritysem", "MCD158", "F", "P", START, END)
    assert truncated is True
    assert len(points) == 2


@pytest.mark.parametrize("stamp", ["2026-05-20T08:40:00Z", "2026-05-20T08:40:00+09:00"])
def test_series_refuses_an_offset_bearing_ts(fake_hits, stamp):
    # The index is KST naive (user-confirmed 2026-11-30). An offset means the
    # writer changed; passing it on would shift every chart point 9h.
    fake_hits["docs"] = [{"ts": stamp, "P_avg": 1.0}]
    with pytest.raises(ValueError, match="offset"):
        office.build_hw_monitor_series("veritysem", "MCD158", "F", "P", START, END)


# ───────────────────────────── dispatcher ─────────────────────────────

def test_unwired_hw_monitor_is_501_not_mock():
    if (Path(dispatcher.__file__).parent / "hw_monitor" / "office.py").exists():
        pytest.skip("hw_monitor has an office.py — nothing unwired to observe")
    with pytest.raises(AdapterNotWired) as exc:
        dispatcher.get_hw_monitor("veritysem", "MCD158", None, None, None, START, END)
    assert exc.value.code == 501
    assert "hw_monitor" in exc.value.description


def test_template_payload_matches_contract(fake_aggregate, fake_hits):
    fake_hits["docs"] = [{"ts": "2026-05-20T08:40:00", "n_lines": 60, "n_bad": 0, "AccVoltage_avg": 800.0}]
    payload = hw_monitor_payload(
        office.build_hw_monitor_catalog, office.build_hw_monitor_series,
        "veritysem", "MCD158", "R3", "Mec.Hvps", None, START, END,
    )
    assert_matches(payload, HwMonitorPayload)
    assert (payload["family"], payload["param"]) == ("Mec.Hvps", "AccVoltage")
    assert len(payload["points"]) == 1


@pytest.mark.parametrize("meta", [
    {"timed_out": True, "_shards": {"failed": 0}},
    {"timed_out": False, "_shards": {"failed": 1}},
    # Missing or malformed metadata fails closed, exactly as aggregate() does.
    {"_shards": {"failed": 0}},
    {"timed_out": False},
    {"timed_out": False, "_shards": []},
    {"timed_out": False, "_shards": {}},
    {"timed_out": False, "_shards": {"failed": False}},
    {"timed_out": "false", "_shards": {"failed": 0}},
])
def test_fetch_hits_require_complete_checks_what_aggregate_checks(monkeypatch, meta):
    from backend.ebeam import _office_search

    class FakeSearch:
        def search_raw(self, body):
            return {**meta, "hits": {"hits": [{"_source": {"ts": "2026-05-20T08:40:00"}}]}}

    monkeypatch.setattr(_office_search, "search", lambda index: FakeSearch())
    # Exact RuntimeError: the app factory maps it to a JSON 503, the same
    # answer aggregate()'s refusal gives.
    with pytest.raises(RuntimeError) as exc:
        _office_search.fetch_hits("verity_hw_monitor", None, 10, require_complete=True)
    assert type(exc.value) is RuntimeError
    assert "verity_hw_monitor" in str(exc.value)
    # Default stays lenient for the existing callers.
    assert _office_search.fetch_hits("verity_hw_monitor", None, 10) == [{"ts": "2026-05-20T08:40:00"}]


def test_fetch_hits_require_complete_passes_a_complete_answer(monkeypatch):
    from backend.ebeam import _office_search

    class FakeSearch:
        def search_raw(self, body):
            return {"timed_out": False, "_shards": {"failed": 0},
                    "hits": {"hits": [{"_source": {"ts": "x"}}]}}

    monkeypatch.setattr(_office_search, "search", lambda index: FakeSearch())
    assert _office_search.fetch_hits("i", None, 10, require_complete=True) == [{"ts": "x"}]


@pytest.mark.parametrize("meta", [
    {"timed_out": True, "_shards": {"failed": 0}},
    {"timed_out": False, "_shards": {"failed": 1}},
])
def test_catalog_refuses_a_partial_aggregation(monkeypatch, meta):
    # Through the REAL aggregate(), only the client is faked. aggregate()
    # already refuses partial answers with RuntimeError (503) — a convention
    # pinned by backend/ebeam/tests/test_office_search.py for every feature —
    # so the catalog inherits that rather than getting its own error type.
    from backend.ebeam import _office_search

    class FakeSearch:
        def aggregate(self, aggs, query=None):
            return {**meta, "aggregations": {"families": {"buckets": [
                {"key": "Mec.Hvps", "recent": {"hits": {"hits": [{"_source": {"AccVoltage_avg": 1.0}}]}}},
            ]}}}

    monkeypatch.setattr(_office_search, "search", lambda index: FakeSearch())
    with pytest.raises(RuntimeError, match="timed_out|partial"):
        office.build_hw_monitor_catalog("veritysem", "MCD158", START, END)
