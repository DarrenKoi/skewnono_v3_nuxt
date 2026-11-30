"""office 템플릿의 계열 표 A~D — 가짜 OpenSearch 응답으로 몹니다.

집에서는 사무실 index 에 닿지 않으므로, 원천 응답 모양(회신 기록의 사실)을 가짜로
세우고 어댑터가 그것을 계약 모양으로 정규화하는지만 봅니다.
"""

import pytest

from backend.ebeam.device_statistics.providers import office_example as office

FAMILY_EQPS = ["PCD101", "PCD102"]


def _hit(source):
    return {"latest": {"hits": {"hits": [{"_source": source}]}}}


PLANSTEP_HITS = [
    {"prod_id": "REXA_BASE", "det_fac_id": "R3", "oper_id": "PH-101", "oper_desc": "GATE ETCH HV",
     "oper_seq": 10, "samp_seq": 1, "eqp_id": "PCD101", "recipe_id": "RCP_A", "skip_yn": "d",
     "chg_tm": "2026-11-01T09:00:00"},
    # (prod_id, oper_seq, samp_seq) 가 겹치지만 oper_desc 가 다른 별개 step — 접지 않습니다.
    {"prod_id": "REXA_BASE", "det_fac_id": "R3", "oper_id": "PH-102", "oper_desc": "GATE ETCH CD_HV",
     "oper_seq": 10, "samp_seq": 1, "eqp_id": "PCD101", "recipe_id": "RCP_A", "skip_yn": "N",
     "chg_tm": "2026-11-01T09:00:00"},
    {"prod_id": "R7QA_CAP_BASE", "det_fac_id": "R4", "oper_id": "PH-201", "oper_desc": "CBL HV AVIS",
     "oper_seq": 20, "samp_seq": 1, "eqp_id": "PCD102", "recipe_id": "RCP_B_S", "skip_yn": "Y",
     "chg_tm": None},
]

MFAB_AGG = {"lots": {"sum_other_doc_count": 0, "buckets": [
    {"key": "MZ01", "steps": {"sum_other_doc_count": 0, "buckets": [
        {"key": "WL ETCH HV", **_hit({"recipe_id": "RCP_A", "eqp_id": "PCD102", "oper_id": "WL-1",
                                      "fab_name": "M16A", "event_tm": "2026-11-20T01:00:00"})},
        {"key": "BL PHOTO HV", **_hit({"recipe_id": "RCP_C", "eqp_id": "PCD102", "oper_id": "BL-1",
                                       "fab_name": "M16B", "event_tm": "2026-11-21T01:00:00"})},
    ]}},
]}}

RAW_A = [
    {"Parameter": "Dummy", "Mother_Para": False, "Region": 1},
    {"Parameter": "L_ED", "Mother_Para": True, "Region": 2},
    {"Parameter": "", "Mother_Para": False, "Region": 2},
    {"Parameter": "L_ED", "Mother_Para": "False", "Region": "3"},
    {"Parameter": "P_WF", "Mother_Para": False, "Region": 3},
]


def _fab(fab_name, **doc):
    return {"key": fab_name, **_hit({"fab_name": fab_name, **doc})}


# 표 A: RCP_A 는 R3 와 M16A, RCP_B_S 는 R4, RCP_C 는 M16B.
IDP_AGG = {"by_recipe": {"buckets": [
    {"key": "RCP_A", "by_fab": {"sum_other_doc_count": 0, "buckets": [
        _fab("R3", version=6, modified="2026-10-01T10:00:00",
             parameters={"Dummy": 1, "L_ED": 5, "P_WF": 9}, raw_data=RAW_A),
        # 더 최근인 M16A 문서가 비어도 R3 의 파라미터는 살아 있어야 합니다.
        _fab("M16A", version=7, modified="2026-10-30T10:00:00", parameters={}, raw_data=[]),
        _fab("M16B", version=3, modified="2026-10-02T10:00:00", raw_data="garbled"),
    ]}},
    # 표 A 는 R4 인데 idp 에는 R3 문서만 — R4 로 꾸미지 않습니다.
    {"key": "RCP_B_S", "by_fab": {"sum_other_doc_count": 0, "buckets": [
        _fab("R3", version=1, modified="2026-09-01T00:00:00", parameters={"A": 2}, raw_data=[{"Parameter": "A"}]),
    ]}},
    {"key": "RCP_C", "by_fab": {"sum_other_doc_count": 0, "buckets": [
        _fab("M16B", version=2, modified="2026-09-02T00:00:00", raw_data="garbled"),
    ]}},
]}}

ACTIVITY_AGG = {"fabs": {"sum_other_doc_count": 0, "buckets": [
    {"key": "R3", "lots": {"sum_other_doc_count": 0, "buckets": [
        {"key": "R7QA", "doc_count": 3}, {"key": "REXA", "doc_count": 9}]}},
    {"key": "M16", "lots": {"sum_other_doc_count": 0, "buckets": [{"key": "MZ01", "doc_count": 4}]}},
]}}


@pytest.fixture
def fake(monkeypatch):
    calls = {"fetch": [], "aggregate": []}

    def fake_fetch(index, query, **kwargs):
        calls["fetch"].append((index, query, kwargs))
        wanted = set(query["bool"]["filter"][0]["terms"][office.PROD_ID_KW])
        return [hit for hit in PLANSTEP_HITS if hit["prod_id"] in wanted]

    def fake_aggregate(index, aggs, query):
        calls["aggregate"].append((index, aggs, query))
        if "prod_ids" in aggs:
            return {"prod_ids": {"sum_other_doc_count": 0, "buckets": [
                {"key": "REXA_BASE"}, {"key": "R7QA_CAP_BASE"}]}}
        if "by_recipe" in aggs:
            return IDP_AGG
        if "fabs" in aggs:
            return ACTIVITY_AGG
        return MFAB_AGG

    monkeypatch.setattr(office, "_fetch_hits", fake_fetch)
    monkeypatch.setattr(office, "_aggregate", fake_aggregate)
    monkeypatch.setattr(office, "_family_eqp_ids", lambda tool_type: list(FAMILY_EQPS))
    office.clear_family_caches()
    yield calls
    office.clear_family_caches()   # 가짜 값을 캐시에 남기지 않습니다


def test_r3_steps_come_from_the_family_planstep_index(fake):
    rows = office.get_family_steps("provision")
    r3 = [row for row in rows if row["prod_id"]]
    assert {index for index, _, _ in fake["fetch"]} == {"sknn-planstep-r3-provision"}
    assert [row["lot_cd"] for row in r3] == ["REXA", "REXA", "R7QA"]   # _CAP_BASE 도 뗍니다
    assert [row["fab_name"] for row in r3] == ["R3", "R3", "R4"]       # det_fac_id 그대로
    assert [row["skip_yn"] for row in r3] == ["D", "N", "Y"]
    assert r3[0]["oper_seq"] == 10 and r3[0]["samp_seq"] == 1
    assert r3[2]["chg_tm"] == ""
    assert r3[0]["tool_type"] == "provision"


@pytest.mark.parametrize("tool_type,index", [
    ("hv-sem", "sknn-planstep-r3-hv"),
    ("veritysem", "sknn-planstep-r3-verity"),
])
def test_each_family_reads_its_own_index(fake, tool_type, index):
    office.get_family_steps(tool_type)
    assert {i for i, _, _ in fake["fetch"]} == {index}
    prod_agg = [a for a in fake["aggregate"] if "prod_ids" in a[1]]
    assert prod_agg and prod_agg[0][0] == index


def test_mfab_steps_are_family_tools_in_the_90_day_window_outside_r_fabs(fake):
    rows = office.get_family_steps("hv-sem")
    mfab = [row for row in rows if not row["prod_id"]]
    assert [row["oper_desc"] for row in mfab] == ["BL PHOTO HV", "WL ETCH HV"]   # 공정 접두사 순
    assert {row["fab_name"] for row in mfab} == {"M16A", "M16B"}
    assert all(row["oper_seq"] is None and row["samp_seq"] is None for row in mfab)
    assert all(row["skip_yn"] == "" and row["chg_tm"] == "" for row in mfab)
    index, _, query = next(a for a in fake["aggregate"] if "lots" in a[1])
    assert index == "ebeam_tas_lot_hist"
    text = repr(query)
    assert "'eqp_id.keyword': ['PCD101', 'PCD102']" in text
    assert "'dt.keyword'" in text and office._window_floor() in text
    assert "must_not" in text and "'R'" in text


def test_hv_table_b_keeps_each_docs_own_fab(fake):
    rows = office.get_family_params("hv-sem")
    by_fab = {}
    for row in rows:
        by_fab.setdefault((row["recipe_id"], row["fab_name"]), []).append(row)
    assert set(by_fab) == {("RCP_A", "R3"), ("RCP_B_S", "R3")}
    r3 = by_fab[("RCP_A", "R3")]
    assert [r["param_seq"] for r in r3] == [1, 2, 3, 4, 5]
    assert [r["param_name"] for r in r3] == ["Dummy", "L_ED", "", "L_ED", "P_WF"]   # 빈 이름·중복 그대로
    assert [r["mother"] for r in r3] == [False, True, False, False, False]
    assert [r["region"] for r in r3] == [1, 2, 2, 3, 3]
    # 겹치는 이름과 빈 이름은 point 수를 확정할 수 없습니다 — 0 이 아니라 None.
    assert [r["point_count"] for r in r3] == [1, None, None, None, 9]
    assert r3[1]["param_type"] == "EDGE"
    assert {(r["source_ref"], r["source_tm"]) for r in r3} == {("v6", "2026-10-01T10:00:00")}


def test_hv_table_c_judges_each_fab(fake):
    status = {row["recipe_id"]: row for row in office.get_family_recipe_status("hv-sem")}
    assert set(status) == {"RCP_A", "RCP_B_S", "RCP_C"}
    assert status["RCP_A"]["status"] == "ok"          # M16A 가 비어도 R3 가 확보
    assert status["RCP_A"]["source_ref"] == "v6"
    # fab 마다 판정이 남아, 화면이 빈 fab·실패한 fab 을 "문서 없음" 과 구분합니다.
    assert [(f["fab_name"], f["status"]) for f in status["RCP_A"]["fabs"]] == [
        ("M16A", "empty"), ("M16B", "failed"), ("R3", "ok")]
    # 다른 fab 이 ok 여도 실패한 fab 은 note 에 남습니다.
    assert "M16B" in status["RCP_A"]["note"]
    assert status["RCP_C"]["fabs"][0]["note"]
    assert status["RCP_B_S"]["status"] == "ok"
    assert status["RCP_C"]["status"] == "failed" and "M16B" in status["RCP_C"]["note"]
    assert status["RCP_C"]["source_ref"] == ""
    assert all(row["source_kind"] == "idp" for row in status.values())


def test_by_fab_truncation_fails_loudly(fake, monkeypatch):
    truncated = {"by_recipe": {"buckets": [{"key": "RCP_A", "by_fab": {"sum_other_doc_count": 3, "buckets": []}}]}}
    monkeypatch.setattr(office, "_aggregate", lambda index, aggs, query: truncated if "by_recipe" in aggs else {})
    with pytest.raises(LookupError, match="by_fab|fab_name"):
        office._family_idp_docs(["RCP_A"])


@pytest.mark.parametrize("doc,status,note", [
    ({"modified": "t", "raw_data": [{"Parameter": "A"}, None, {"Parameter": "B"}], "parameters": {"A": 1, "B": 2}},
     "ok", ""),
    ({"modified": "t", "raw_data": None, "parameters": {"EDGE": 5}}, "failed", "raw_data"),
    ({"modified": "t", "raw_data": None, "parameters": None}, "empty", ""),
    ({"modified": None, "raw_data": [{"Parameter": "A"}], "parameters": {"A": 1}}, "failed", "modified"),
    ({"modified": "", "raw_data": [], "parameters": {}}, "failed", "modified"),
    ({"modified": "t", "raw_data": 7}, "failed", "raw_data"),
])
def test_one_idp_doc_is_judged_on_its_own(doc, status, note):
    got_status, got_note, rows = office._hv_doc_rows("RCP", "R3", doc)
    assert got_status == status and note in got_note
    assert bool(rows) == (status == "ok")


def test_a_null_raw_data_row_keeps_its_position():
    _, _, rows = office._hv_doc_rows(
        "RCP", "R3", {"modified": "t", "raw_data": [{"Parameter": "A"}, None, {"Parameter": "B"}],
                      "parameters": {"A": 1, "B": 2}})
    assert [(r["param_seq"], r["param_name"], r["point_count"]) for r in rows] == [
        (1, "A", 1), (2, "", None), (3, "B", 2)]


def test_hv_recipe_missing_from_idp_is_not_found(fake, monkeypatch):
    monkeypatch.setattr(office, "_family_idp_docs", lambda recipe_ids: {})
    status = office.get_family_recipe_status("hv-sem")
    assert {row["status"] for row in status} == {"not_found"}
    assert office.get_family_params("hv-sem") == []


def test_an_idp_outage_does_not_take_down_steps(fake, monkeypatch):
    def broken(recipe_ids):
        raise RuntimeError("hvsem_idp_ver down")
    monkeypatch.setattr(office, "_family_idp_docs", broken)
    assert office.get_family_steps("hv-sem")
    with pytest.raises(RuntimeError):
        office.get_family_recipe_status("hv-sem")


def test_planstep_hits_refuse_partial_responses(fake):
    office.get_family_steps("hv-sem")
    assert all(kwargs.get("require_complete") is True for _, _, kwargs in fake["fetch"])


def test_family_tools_come_from_the_full_roster(monkeypatch):
    from backend.sem_list import data as sem_list_data
    monkeypatch.setattr(sem_list_data, "get_sem_list", lambda: [
        {"eqp_id": "PCD101", "eqp_model_cd": "TP4000"}, {"eqp_id": "VCD1", "eqp_model_cd": "VERITYSEM_4"}])
    # 데이터 IP 확인 대기 장비도 측정 이력은 남습니다.
    monkeypatch.setattr(sem_list_data, "get_pending_tools", lambda: [
        {"eqp_id": "PCD900", "eqp_model_cd": "TP4500"}, {"eqp_id": "PCD101", "eqp_model_cd": "TP4000"}])
    assert office._family_eqp_ids("hv-sem") == ["PCD101", "PCD900"]


@pytest.mark.parametrize("tool_type", ["veritysem", "provision"])
def test_amat_has_no_parameter_source_yet(fake, tool_type):
    assert office.get_family_params(tool_type) == []
    status = office.get_family_recipe_status(tool_type)
    assert status and {row["status"] for row in status} == {"not_found"}
    assert {row["source_kind"] for row in status} == {"measurement"}
    assert not [a for a in fake["aggregate"] if "by_recipe" in a[1]]


def test_activity_counts_family_measurements_by_fab_id(fake):
    rows = office.get_family_activity("veritysem")
    assert [(r["fac_id"], r["lot_cd"], r["meas_count"]) for r in rows] == [
        ("M16", "MZ01", 4), ("R3", "REXA", 9), ("R3", "R7QA", 3)]
    assert {r["window_days"] for r in rows} == {90}
    assert all(len(r["as_of"]) == 19 and "+" not in r["as_of"] for r in rows)
    index, _, query = next(a for a in fake["aggregate"] if "fabs" in a[1])
    assert index == "ebeam_tas_lot_hist" and "PCD101" in repr(query)


def test_no_family_tools_means_no_lot_hist_query(fake, monkeypatch):
    monkeypatch.setattr(office, "_family_eqp_ids", lambda tool_type: [])
    assert office.get_family_activity("hv-sem") == []
    assert all(row["prod_id"] for row in office.get_family_steps("hv-sem"))
    assert not [a for a in fake["aggregate"] if "lots" in a[1] or "fabs" in a[1]]


def test_a_planstep_chunk_at_the_result_window_fails_loudly(fake, monkeypatch):
    monkeypatch.setattr(office, "_fetch_hits", lambda *a, **k: [PLANSTEP_HITS[0]] * office.MAX_STEPS_PER_DEVICE)
    with pytest.raises(LookupError, match="search_after"):
        office.get_family_steps("hv-sem")
