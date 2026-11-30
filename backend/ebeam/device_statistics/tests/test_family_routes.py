"""Rule 없는 계열(HV-SEM / VeritySEM / Provision) 표 A~D 라우트."""

import pytest

from backend import create_app
from backend.ebeam.device_statistics.family_rules import (
    is_family_normal_step,
    is_family_sample_recipe,
)
from backend.ebeam.device_statistics.providers import mock

SLUGS = {"hvsem": "hv-sem", "veritysem": "veritysem", "provision": "provision"}


@pytest.fixture
def client():
    app = create_app()
    app.config["TESTING"] = True
    return app.test_client()


@pytest.mark.parametrize("slug", sorted(SLUGS))
def test_steps_are_table_a_plus_bucket_flags(client, slug):
    rows = client.get(f"/api/{slug}/device-statistics/steps").get_json()
    expected = mock.get_family_steps(SLUGS[slug])
    assert len(rows) == len(expected)
    first = rows[0]
    assert {k: first[k] for k in expected[0]} == expected[0]
    assert first["normal"] == is_family_normal_step(
        SLUGS[slug], first["oper_desc"], first["skip_yn"]
    )
    assert any(row["normal"] for row in rows)
    assert any(row["sample"] for row in rows)


def test_image_steps_are_never_sample(client):
    rows = client.get("/api/hvsem/device-statistics/steps").get_json()
    image = [r for r in rows if r["oper_desc"].rstrip().split()[-1] in ("AVIS", "ICANS")]
    assert image and not any(r["sample"] for r in image)
    # 이미지 step 이 아니면 sample 은 recipe 이름 규칙 그대로입니다.
    other = [r for r in rows if r not in image]
    assert all(r["sample"] == is_family_sample_recipe(r["recipe_id"]) for r in other)


def test_params_filter_by_recipe(client):
    rows = mock.get_family_params("hv-sem")
    recipe_id = rows[0]["recipe_id"]
    got = client.get(
        "/api/hvsem/device-statistics/params", query_string={"recipe_id": recipe_id}
    ).get_json()
    assert got and {r["recipe_id"] for r in got} == {recipe_id}
    assert got == [r for r in rows if r["recipe_id"] == recipe_id]


def test_params_require_recipe_id(client):
    # 전체 표 B 는 수만 행이라 화면이 쓸 일이 없습니다.
    assert client.get("/api/hvsem/device-statistics/params").status_code == 400


@pytest.mark.parametrize("table,getter", [
    ("recipe-status", mock.get_family_recipe_status),
    ("activity", mock.get_family_activity),
])
def test_status_and_activity_are_the_contract_rows(client, table, getter):
    got = client.get(f"/api/provision/device-statistics/{table}").get_json()
    assert [{k: v for k, v in row.items() if k != "in_catalog"} for row in got] == getter("provision")


@pytest.mark.parametrize("slug", ["cdsem", "nope"])
def test_non_family_slug_is_400(client, slug):
    assert client.get(f"/api/{slug}/device-statistics/steps").status_code == 400


@pytest.mark.parametrize("table", ["steps", "activity"])
def test_rows_say_whether_the_lot_is_in_the_catalog(client, table):
    rows = client.get(f"/api/hvsem/device-statistics/{table}").get_json()
    catalog = mock.get_catalog_lot_cds()
    assert all(row["in_catalog"] == (row["lot_cd"] in catalog) for row in rows)
    if table == "steps":
        # 카탈로그 밖 device(Q11 B) 는 mock 에서 "RZ.." 입니다 — 목록에서 빠지지 않습니다.
        assert any(not row["in_catalog"] and row["lot_cd"].startswith("RZ") for row in rows)


@pytest.mark.parametrize("family", ["veritysem", "provision"])
def test_amat_default_matches_the_office_all_not_found(client, family):
    rows = client.get(f"/api/{family}/device-statistics/recipe-status").get_json()
    assert rows and {row["status"] for row in rows} == {"not_found"}
    assert mock.get_family_params(family) == []


def test_a_catalog_outage_degrades_to_unknown(client, monkeypatch):
    from backend.ebeam.device_statistics import routes

    def broken():
        raise RuntimeError("Redis unreachable")
    monkeypatch.setattr(routes, "get_catalog_lot_cds", broken)
    for table in ("steps", "activity"):
        response = client.get(f"/api/hvsem/device-statistics/{table}")
        assert response.status_code == 200
        rows = response.get_json()
        assert rows and {row["in_catalog"] for row in rows} == {None}
