"""Equipment-compare must route its zero-fill bounds through histogram_bounds.

The daily-trend aggregations already did; compare forwarded the raw request
strings, so swapped or malformed dates reached OpenSearch as extended_bounds
and 500'd at the office while the mock answered normally.
"""

import pytest

from backend.ebeam.fail_issue.providers import office_example as fail_issue
from backend.ebeam.recipe_tat.providers import office_example as recipe_tat


def _histogram(aggs):
    return aggs["by_eqp"]["aggs"]["by_day"]["date_histogram"]


@pytest.mark.parametrize("module", [fail_issue, recipe_tat], ids=["fail_issue", "recipe_tat"])
@pytest.mark.parametrize(
    ("start", "end", "expected"),
    [
        ("2026-08-01", "2026-08-02", {"min": "2026-08-01", "max": "2026-08-02"}),
        ("2026-08-02", "2026-08-01", None),  # swapped
        ("2026-13-01", "2026-08-02", None),  # malformed
    ],
)
def test_compare_bounds_are_validated(monkeypatch, module, start, end, expected):
    captured = {}

    def fake_aggregate(_index, aggs, _query):
        captured["aggs"] = aggs
        return {"by_eqp": {"buckets": []}}

    monkeypatch.setattr(module, "_aggregate", fake_aggregate)
    monkeypatch.setattr(module, "_composite_buckets", lambda *_a, **_k: [])

    module.get_equipment_compare("cd-sem", None, start, end, ("CD01",))

    assert _histogram(captured["aggs"]).get("extended_bounds") == expected
