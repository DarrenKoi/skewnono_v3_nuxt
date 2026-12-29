import pytest

from backend import create_app


@pytest.fixture
def client():
    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as c:
        c.set_cookie("LASTUSER", "local-dev")
        yield c


@pytest.mark.parametrize("path", [
    "/api/meas-hist",
    "/api/meas-hist/search",
    "/api/meas-hist/facets",
])
def test_unknown_tool_type_is_rejected_not_widened(client, path):
    """미지 값이 조용히 '전체'로 떨어지면 필터가 무시된 결과가 나온다."""
    response = client.get(f"{path}?tool_type=zz-sem")
    assert response.status_code == 400
    assert "tool_type" in response.get_json()["error"]


@pytest.mark.parametrize("path", [
    "/api/meas-hist",
    "/api/meas-hist/search",
    "/api/meas-hist/facets",
])
def test_absent_tool_type_still_means_everything(client, path):
    """미지정은 '전체'가 맞다. 파싱 실패와 구분되어야 한다."""
    assert client.get(path).status_code == 200


@pytest.mark.parametrize("path", [
    "/api/meas-hist",
    "/api/meas-hist/search",
    "/api/meas-hist/facets",
])
def test_empty_tool_type_still_means_everything(client, path):
    """`tool_type=` (파라미터는 있으나 값이 빈 문자열)도 미지정과 같은 '전체'다."""
    assert client.get(f"{path}?tool_type=").status_code == 200


def test_known_tool_types_are_accepted(client):
    for value in ("cd-sem", "hv-sem"):
        assert client.get(f"/api/meas-hist?tool_type={value}").status_code == 200


@pytest.mark.parametrize("wrong", ["lot_id", "lot_cd", "eqp_id", "fab_name", "recipe_name"])
def test_search_rejects_an_unknown_parameter_and_names_the_allowed_ones(client, wrong):
    """응답 row 의 필드 이름(lot_id)을 인자로 쓰면 필터가 조용히 무시되어
    전체가 돌아온다. 400 으로 거절하고 받는 이름(lot)을 알려 준다."""
    response = client.get(f"/api/meas-hist/search?{wrong}=5KP240395")
    assert response.status_code == 400
    message = response.get_json()["error"]
    assert wrong in message
    assert "lot" in message.split("expected one of", 1)[1]


def test_search_accepts_every_parameter_the_screen_sends(client):
    """화면(useMeasHistApi.searchMeasHist)이 보내는 인자 전부 — 깨지면 안 된다."""
    response = client.get(
        "/api/meas-hist/search?tool_type=cd-sem&fab=M11&model=CG6300&eq=ECDX285"
        "&recipe=RCP&lot=5KP240395&msr=X&q=abc&from=2026-04-01&to=2026-04-07"
        "&offset=0&limit=10"
    )
    assert response.status_code == 200


@pytest.mark.parametrize("query, named", [
    ("from=2026-13-45", "from"),             # 달력에 없는 날짜
    ("to=20260407", "to"),                   # 구분자 없는 형식
    ("from=2026-04-01T00:00:00Z", "from"),   # 시각까지 붙인 형식
])
def test_search_rejects_a_malformed_date_instead_of_reporting_out_of_retention(
    client, query, named
):
    """형식을 틀렸는데 200 + out_of_retention 이 오면 '보관 기간이 지났다'로 읽힌다."""
    response = client.get(f"/api/meas-hist/search?{query}")
    assert response.status_code == 400
    message = response.get_json()["error"]
    assert named in message and "YYYY-MM-DD" in message


def test_search_rejects_a_range_whose_from_is_after_its_to(client):
    response = client.get("/api/meas-hist/search?from=2026-04-07&to=2026-04-01")
    assert response.status_code == 400
    assert "from" in response.get_json()["error"]


def test_search_still_answers_200_for_a_well_formed_range_outside_retention(client):
    """화면의 '보존 기간 밖입니다' 안내가 이 200 + 플래그에 기댄다."""
    response = client.get("/api/meas-hist/search?from=2020-01-01&to=2020-01-07")
    assert response.status_code == 200
    assert response.get_json()["out_of_retention"] is True


def test_search_accepts_a_single_day_range(client):
    """기준일 하루. 날짜를 고정하지 않는 이유: 사무실에서는 기준일이 오늘이라
    고정한 날짜가 보관 기간 밖으로 밀려난다."""
    anchor = client.get("/api/meas-hist/facets").get_json()["anchor"]
    page = client.get(f"/api/meas-hist/search?from={anchor}&to={anchor}").get_json()
    assert page["out_of_retention"] is False
    assert (page["range"]["from"], page["range"]["to"]) == (anchor, anchor)


def test_search_reads_empty_bounds_as_absent(client):
    default = client.get("/api/meas-hist/search?limit=1").get_json()["range"]
    response = client.get("/api/meas-hist/search?from=&to=%20&limit=1")
    assert response.status_code == 200
    assert response.get_json()["range"] == default


def test_search_keeps_accepting_a_date_without_zero_padding(client):
    """adapter 의 %Y-%m-%d 가 지금까지 받던 값. 거절하면 돌던 스크립트가 멈춘다."""
    assert client.get("/api/meas-hist/search?from=2026-4-1").status_code == 200


@pytest.mark.parametrize("query, named", [
    ("from=2026-04-01&from=bad", "from"),
    ("to=&to=2026-04-01", "to"),
    ("limit=10&limit=500", "limit"),
])
def test_search_rejects_a_repeated_single_valued_parameter(client, query, named):
    """fab·eq 등은 반복이 OR 이지만 이 인자들은 첫 값만 읽혔다 — 조용히 무시된다."""
    response = client.get(f"/api/meas-hist/search?{query}")
    assert response.status_code == 400
    assert named in response.get_json()["error"]


def test_repeated_tool_type_searches_those_families_together(client):
    def total(query):
        return client.get(f"/api/meas-hist/search?limit=1&{query}").get_json()["total"]

    both = total("tool_type=provision&tool_type=cd-sem")
    assert both == total("tool_type=provision") + total("tool_type=cd-sem")
    models = client.get("/api/meas-hist/facets?tool_type=provision&tool_type=veritysem").get_json()["model"]
    assert {m["value"].split("_")[0] for m in models} == {"PROVISION", "VERITYSEM"}


@pytest.mark.parametrize("path", ["search", "facets"])
def test_one_unknown_family_among_several_is_rejected(client, path):
    response = client.get(f"/api/meas-hist/{path}?tool_type=cd-sem&tool_type=zz-sem")
    assert response.status_code == 400
    assert "zz-sem" in response.get_json()["error"]


def test_search_still_ors_repeated_filter_values(client):
    assert client.get("/api/meas-hist/search?fab=M11&fab=R3&eq=A&eq=B").status_code == 200
