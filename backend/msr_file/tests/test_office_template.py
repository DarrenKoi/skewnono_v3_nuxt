"""Template pin for the msr_file OFFICE adapter (providers/office_example.py).

``build_response`` is pure (no OpenSearch/MinIO — the fetchers are thin and
separate), so the pickle->contract normalization is pinned AT HOME: the
spaced-column renames ("mp_image_name 01" -> mp_image_name_01, "object" ->
object_type), the "None"-string coercions, and the office-gated metadata
derivations all run against a synthetic payload shaped exactly like
docs/datatables/hitachi/msr_file_pickle.txt. The office copies office.py from this
template, so what passes here is what runs there.

Run from repo root:  .venv/bin/python -m pytest backend/msr_file
"""

import json
import logging
import pickle
import subprocess
import sys
from pathlib import Path

import pandas as pd
import pytest

from backend._core.contract_check import assert_matches
from backend.meas_hist.providers import mock as meas_hist_mock
from backend.msr_file.contracts import MsrFileResponse
from backend.msr_file.providers import mock, office_example
from backend.msr_file.providers.mock import DYNAMIC_FDC_SPECS

_MSR = "20260701_ADI_CD_BIAS_001_RAEA240031_ECXDX123"


def test_adapter_imports_on_its_own():
    """``python -m backend.msr_file.providers.office`` is how the office tries it.

    In a fresh interpreter, because msr_file and meas_hist read each other: the
    app and the full suite load meas_hist first, which hides a cycle that fails
    every other order.
    """
    run = subprocess.run(
        [sys.executable, "-c", "import backend.msr_file.providers.office_example"],
        cwd=Path(__file__).resolve().parents[3], capture_output=True, text=True, check=False,
    )
    assert run.returncode == 0, run.stderr


def _df(rows: list[dict]) -> pd.DataFrame:
    return pd.DataFrame(rows)


def _result_rows() -> list[dict]:
    # Column spellings COPIED from docs/datatables/hitachi/msr_file_pickle.txt —
    # spaces and all. Sequence 2 is the degenerate "no point data" case.
    base = {
        "chip_number": "1,1",
        "stage_coordinate": "161395915,169086859",
        "dnum_group": "2,-1",
        "mp_number": 1,
        "no_of_mp_image": 1,
        "mp_image_name 01": f"{_MSR}_001_CD_TOP_1234.tif",
        "meas_condition mag": 250030,
        "meas_condition vac": 500,
        "meas_condition pixel": "512,512",
        "addressing1_score": "868",
        "addressing2_score": "646",
        "measurement_score": "165",
        "meas_method": "Score",
        "object": "MP",
        "meas_kind": "Multi Point",
    }
    return [
        {**base, "sequence": 1, "parameter": "CD_TOP", "cd_value": 43.14},
        {
            **base,
            "sequence": 2,
            "parameter": "CD_TOP",
            "cd_value": None,
            "chip_number": "-5,0",
            "dnum_group": "-1,-1",
            "mp_number": -1,
            "no_of_mp_image": 0,
            # An imageless row's name cell arrives as the string "None"
            # (docs §값 타입) — it must fold to "" / an empty list, not "None".
            "mp_image_name 01": "None",
            "addressing1_score": "None",
            "addressing2_score": "None",
            "measurement_score": "None",
            "meas_kind": "None",
        },
        # Sequence 3 is the HV-SEM shape: several images per targeting point,
        # numbered "mp_image_name 01..NN", stem-suffixed -U/-M/-L, one of them
        # tif-only (user-confirmed 2026-08-08). The other rows' frames get NaN
        # in the extra columns — text() must fold NaN to "" (dropped), which is
        # exactly what a real mixed CD/HV pickle produces.
        {
            **base,
            "sequence": 3,
            "parameter": "CD_BOTTOM",
            "cd_value": 41.02,
            "chip_number": "0,-5",
            "no_of_mp_image": 3,
            "mp_image_name 01": "S04_M0004-01MP-U.jpeg",
            "mp_image_name 02": "S04_M0004-01MP-M.jpeg",
            "mp_image_name 03": "S04_M0004-01MP-L.tif",
        },
    ]


def _payload(result_rows: list[dict] | None = None) -> dict:
    return {
        "df_result_data": _df(result_rows or _result_rows()),
        "exe_detail_info": {
            "class": "ADI",
            "recipe_name": "ADI_CD_BIAS_001",
            "idp_name": "/Recipe/ADI/ADI_CD_BIAS_001.idp",
            "lot_id": "RAEA240031",
            "process": "PHOTO",
            "wafer_id": "RAEA240031_07",
            "idw_name": "/Recipe/ADI/ADI_CD_BIAS_001.idw",
            # Office-confirmed formats (2026-07-24): all strings; wafer_size in
            # nm; map_origin is the array index of the origin die.
            "chip_array": "26,33",
            "chip_pitch": "12520000,10340000",
            "wafer_size": "300000000",
            "map_offset": "0,4610000",
            "map_origin": "12,15",
        },
        "alignment": {
            "image_file": {"1": "align_1.jpg", "2": "align_2.jpeg"},
            "offset": {"1": ["OM", "365", "3525"], "2": ["SEM", "3535", "3535"]},
            "score": {"1": "896", "2": "899"},
        },
        # Mixed catalog-known and unknown params; values arrive as float OR str.
        # One entry per row, INCLUDING sequence 2 (the degenerate "no point
        # data" row): the tool still went there and recorded its state, so it
        # IS a measurement -- len(dynamic_fdc) must equal len(rows)
        # (office-confirmed 2026-07-27, docs/datatables/hitachi/msr_file_pickle.txt).
        # A golden fixture that itself violated this would make build_response
        # warn on every test run instead of only the one that means to.
        "fixed_fdc": {"SEMCondVsup": 1502.0, "ESCD": "23.44", "MysteryFixed": "7.5"},
        "dynamic_fdc": {
            "1": {"Brightness": 130.0, "StigmaX": 0.1, "MysteryDyn": 3.3},
            "2": {"Brightness": 130.8, "StigmaX": 0.15, "MysteryDyn": 3.35},
            "3": {"Brightness": 131.5, "StigmaX": "0.2", "MysteryDyn": 3.4},
        },
        "spm_dict": {"vave": [1.2], "Vol": [1.55, -0.43], "wf_len": [-148.0, 144.19]},
    }


def _parent() -> dict:
    return {
        "msr": _MSR,
        "class_name": "ADI",
        "recipe_name": "ADI_CD_BIAS_001",
        "idp_name": "/Recipe/ADI/ADI_CD_BIAS_001.idp",
        "idw_name": "/Recipe/ADI/ADI_CD_BIAS_001.idw",
        "lot_id": "RAEA240031",
        "total_images": 40.0,
        "start_time": "2026-07-01T09:00:00",
        "timestamp": "2026-07-01T09:03:20",
        "minio_pkl": "user/msr_pkl/20260701/x.pkl",
    }


@pytest.fixture(scope="module")
def response() -> MsrFileResponse:
    return office_example.build_response(_MSR, _parent(), _payload())


def test_matches_contract(response):
    assert_matches(response, MsrFileResponse)


def test_row_key_renames(response):
    row = response["rows"][0]
    assert row["object_type"] == "MP"
    assert row["mp_image_name_01"].endswith(".tif")
    assert row["meas_condition_mag"] == 250030
    assert row["meas_condition_vac"] == 500
    assert row["msr"] == _MSR
    # No chip_coordinate column office-side -> "" (documented contract gap).
    assert row["chip_coordinate"] == ""


def test_all_mp_image_columns_are_collected(response):
    """mp_image_names carries every "mp_image_name NN" column, in NN order.

    Until 2026-08-08 the row builder normalized all the columns and then read
    only _01, so HV-SEM rows (several images per targeting point) reached the
    screen with one image. The 01 column stays as the representative."""
    single, empty, multi = response["rows"][0], response["rows"][1], response["rows"][2]

    assert multi["mp_image_names"] == [
        "S04_M0004-01MP-U.jpeg",
        "S04_M0004-01MP-M.jpeg",
        "S04_M0004-01MP-L.tif",
    ]
    assert multi["mp_image_name_01"] == multi["mp_image_names"][0]
    assert multi["no_of_mp_image"] == 3

    # The single-image (CD-SEM shape) row still carries exactly its one name...
    assert single["mp_image_names"] == [single["mp_image_name_01"]]
    # ...and the imageless row folds the NaN cells to an empty list, not ["nan"].
    assert empty["mp_image_names"] == []


def test_mp_image_columns_sort_numerically_not_lexically():
    """"mp_image_name 10" must follow 09, not land between 01 and 02."""
    rec = {f"mp_image_name_{i:02d}": f"IMG-{i:02d}.jpeg" for i in (10, 2, 1, 9)}
    assert office_example._mp_image_names(rec) == [
        "IMG-01.jpeg", "IMG-02.jpeg", "IMG-09.jpeg", "IMG-10.jpeg",
    ]


def test_none_string_coercions(response):
    empty = response["rows"][1]
    assert empty["mp_number"] == -1
    assert empty["cd_value"] is None
    assert empty["addressing1_score"] is None
    assert empty["measurement_score"] is None
    assert empty["meas_kind"] is None
    measured = response["rows"][0]
    assert measured["addressing1_score"] == 868
    assert measured["meas_kind"] == "Multi Point"


def test_office_gated_metadata_is_emitted_and_real(response):
    exe = response["exe_detail_info"]
    for key in ("site_layout_hash", "recipe_revision",
                "coordinate_transform_version", "sequence_timestamp"):
        assert exe.get(key), f"office template must emit {key}"
    # start_time (real acquisition start), never a wall-clock fabrication.
    assert exe["sequence_timestamp"] == "2026-07-01T09:00:00"
    assert exe["coordinate_transform_version"] == "minio-pkl-v1"
    assert exe["class_name"] == "ADI"


def test_site_layout_hash_is_stable_identity():
    """Equal across MSRs sharing one layout; different when the site set moves."""
    a = office_example.build_response("MSR-A", _parent(), _payload())
    b = office_example.build_response("MSR-B", _parent(), _payload())
    assert a["exe_detail_info"]["site_layout_hash"] == b["exe_detail_info"]["site_layout_hash"]

    moved_rows = _result_rows()
    moved_rows[0]["chip_number"] = "2,2"
    c = office_example.build_response("MSR-C", _parent(), _payload(moved_rows))
    assert c["exe_detail_info"]["site_layout_hash"] != a["exe_detail_info"]["site_layout_hash"]


def test_fdc_raw_passthrough_but_catalog_only_summaries(response):
    # Every numeric value survives into the raw dicts (str values coerced) ...
    assert response["fixed_fdc"]["MysteryFixed"] == 7.5
    assert response["fixed_fdc"]["ESCD"] == 23.44
    assert response["dynamic_fdc"]["3"]["StigmaX"] == 0.2
    assert response["dynamic_fdc"]["1"]["MysteryDyn"] == 3.3
    # ... but summary verdicts exist only for cataloged params: no baseline,
    # no fabricated nominal.
    names = {s["name"] for s in response["fdc_params"]}
    assert "Brightness" in names and "StigmaX" in names
    assert "MysteryDyn" not in names


def test_zero_sigma_param_summarizes_without_dividing_by_zero():
    """VT and ESCdV are constant set-point channels (sigma 0.0 in the catalog).

    The golden fixture never mentions them, so this is the one place the
    zero-sigma branch is exercised end-to-end. A real office pickle DOES carry
    them -- unguarded, build_response raises ZeroDivisionError for the whole
    MSR, not just that one summary row.
    """
    payload = _payload()
    payload["dynamic_fdc"] = {
        "1": {"VT": 1200.0, "ESCdV": 2500.0},
        "2": {"VT": 1200.0, "ESCdV": 2499.0},
        "3": {"VT": 1201.0, "ESCdV": 2500.0},
    }
    response = office_example.build_response(_MSR, _parent(), payload)

    by_name = {s["name"]: s for s in response["fdc_params"]}
    assert by_name["VT"]["drift_sigma"] == 0.0
    assert by_name["ESCdV"]["drift_sigma"] == 0.0
    assert by_name["VT"]["status"] == "ok"


def test_drift_sigma_is_single_sourced_from_the_catalog():
    """Both providers must derive drift_sigma from FdcSpec, not hand-roll it.

    The ZeroDivisionError above existed because mock.py grew the zero-sigma
    guard and office_example.py's copy of the formula did not. Pinning the
    shared method here means the next edit cannot desync the two again.
    """
    spec = DYNAMIC_FDC_SPECS["Brightness"]  # nominal 128.0, sigma 3.0
    assert spec.drift_sigma(134.0) == 2.0
    assert spec.drift_sigma(122.0) == 2.0  # symmetric: direction does not matter
    assert not spec.is_constant

    constant = DYNAMIC_FDC_SPECS["VT"]
    assert constant.is_constant
    assert constant.drift_sigma(9999.0) == 0.0


def test_health_is_derived_from_worst_drift(response):
    assert 0.0 <= response["health"] <= 1.0
    worst = max(s["drift_sigma"] for s in response["fdc_params"])
    assert response["health"] == round(min(1.0, worst / 3.5), 3)


def test_parameter_summaries_use_measured_rows_only(response):
    by_param = {s["parameter"]: s for s in response["parameters"]}
    assert by_param["CD_TOP"]["count"] == 1  # the mp_number -1 row is excluded
    assert by_param["CD_TOP"]["unit"] == "nm"


def test_golden_payload_satisfies_row_fdc_invariant(caplog):
    """The golden fixture itself must honor len(rows) == len(dynamic_fdc)
    (office-confirmed 2026-07-27, docs/datatables/hitachi/msr_file_pickle.txt) -- a
    fixture that violated the rule it exists to demonstrate would fire the
    mismatch warning on every test run, not just the one below that means to,
    turning a diagnosable-fault signal into routine noise."""
    with caplog.at_level(logging.WARNING):
        result = office_example.build_response(_MSR, _parent(), _payload())
    assert len(result["rows"]) == len(result["dynamic_fdc"])
    assert not any("dynamic_fdc entries" in r.message for r in caplog.records)


def test_mismatched_row_and_fdc_counts_warn_without_raising(caplog):
    """The office guarantees the SET of row sequences equals the SET of
    dynamic_fdc keys (not just their counts — see
    test_disjoint_keys_same_count_still_warn below). A mismatch is a data
    fault worth naming in the log — but serving flagged data beats serving
    nothing, so it must not raise."""
    payload = {
        "df_result_data": [
            {"sequence": 1, "parameter": "CD_TOP", "cd_value": 10.0},
            {"sequence": 2, "parameter": "SPACE", "cd_value": 20.0},
        ],
        "dynamic_fdc": {"1": {"StigmaX": 0.1}},
        "exe_detail_info": {},
    }
    with caplog.at_level(logging.WARNING):
        response = office_example.build_response("MSR-X", {}, payload)
    assert response["total"] == 2
    assert len(response["dynamic_fdc"]) == 1
    assert any("2 rows" in r.message and "1 dynamic_fdc" in r.message for r in caplog.records)


def test_disjoint_keys_same_count_still_warn(caplog):
    """The case a COUNT-only check misses: rows {1, 2} and dynamic_fdc keys
    {"1", "3"} have the SAME COUNT (2 each) but a DIFFERENT SET — e.g. an
    off-by-one keying or a re-indexed pipeline that still emits one entry per
    row, just under the wrong sequence. The frontend's scoped FDC axis
    (utils/skewvoirAnalysis/sequence.ts) is KEYED, not counted, so a
    same-count/disjoint-keys payload must still warn, and build_response must
    still return normally rather than raising."""
    payload = {
        "df_result_data": [
            {"sequence": 1, "parameter": "CD_TOP", "cd_value": 10.0},
            {"sequence": 2, "parameter": "SPACE", "cd_value": 20.0},
        ],
        "dynamic_fdc": {"1": {"StigmaX": 0.1}, "3": {"StigmaX": 0.2}},
        "exe_detail_info": {},
    }
    with caplog.at_level(logging.WARNING):
        response = office_example.build_response("MSR-Y", {}, payload)
    assert response["total"] == 2
    assert len(response["dynamic_fdc"]) == 2
    assert any("do not match the row sequences" in r.message for r in caplog.records)


def test_office_copy_stays_in_sync_with_template():
    """office.py exists only at the office (cp office_example.py office.py).

    There it must expose the same entry points as this template; at home the
    module is absent and this check skips instead of failing the suite.
    """
    office = pytest.importorskip(
        "backend.msr_file.providers.office",
        reason="office.py is created at the office from office_example.py",
    )
    assert callable(office.get_msr_file)


def test_caller_supplied_total_images_wins_over_the_parent_row():
    """호출자 인자가 이기고 부모 행이 fallback — mock 의 우선순위입니다.

    반대로 돼 있어서, skewvoir UI 가 선택한 행의 total_images 를 넘겨도 부모
    조회가 조용히 덮어썼습니다. 인자를 받는 함수가 그 인자를 무시하면
    사무실에서만 장식이 됩니다.
    """
    parent = {**_parent(), "total_images": 40.0}

    assert office_example.build_response(
        _MSR, parent, _payload(), total_images=7
    )["total_images"] == 7
    # 인자가 없으면 부모 행이 답입니다.
    assert office_example.build_response(
        _MSR, parent, _payload()
    )["total_images"] == 40


def test_health_scales_by_the_shared_bad_threshold():
    """office 의 health 는 _fdc_status 의 bad 임계값으로 나눕니다.

    복제된 리터럴이던 3.5 를 상수로 올렸습니다 — 임계값을 조정하면 health 가
    조용히 어긋나던 자리입니다.
    """
    from backend.msr_file.providers.mock import FDC_BAD_SIGMA, _fdc_status

    assert _fdc_status(FDC_BAD_SIGMA) == "bad"
    assert _fdc_status(FDC_BAD_SIGMA - 0.01) != "bad"

    response = office_example.build_response(_MSR, _parent(), _payload())
    worst = max(s["drift_sigma"] for s in response["fdc_params"])
    assert response["health"] == round(min(1.0, worst / FDC_BAD_SIGMA), 3)


def _hvsem_raw(**overrides) -> dict:
    """HV-SEM 한 점의 여러 이미지 — pickle 이 주는 그대로의 **공백형** 컬럼.

    ``"mp_image_name 01"`` 은 underscore 가 아니라 공백입니다
    (docs/datatables/hitachi/msr_file_pickle.txt "컬럼 이름 정규화"). ``_records()``
    가 소문자+공백→underscore 로 바꾸는 경계 위쪽이므로, build_response 를
    거치는 테스트는 공백형으로 넣어야 그 정규화까지 함께 밟습니다 — 골든
    픽스처 ``_payload()`` 도 같은 이유로 공백형입니다.
    """
    rec = {
        "sequence": 1,
        "chip_number": "12",
        "dnum_group": "1",
        "mp_number": 1,
        "parameter": "CD_TOP",
        "cd_value": 42.0,
        "no_of_mp_image": 4,
        "mp_image_name 01": "S04_M0004-01MP-U.jpeg",
        "mp_image_name 02": "S04_M0004-01MP-T.jpeg",
        "mp_image_name 03": "S04_M0004-01MP-M.jpeg",
        "mp_image_name 04": "S04_M0004-01MP-L.jpeg",
    }
    rec.update(overrides)
    return rec


def _hvsem_rec(**overrides) -> dict:
    """``_hvsem_raw`` 를 ``_records()`` 로 정규화한 것 — ``_row()`` 가 받는 형태."""
    raw = _hvsem_raw()
    normalized = office_example._records([raw])[0]
    normalized.update(overrides)
    return normalized


def test_image_trio_stays_self_consistent_when_the_first_column_is_blank():
    """빈 mp_image_name 01 옆에 3장짜리 목록이 놓이던 자리입니다.

    OFFICE-VERIFY (2026-08-10): 이 형태는 관측된 적이 없으나 예외 상황으로
    가능하다고 봅니다. 세 필드를 한 목록에서 파생시켜 어긋날 수 없게 합니다.
    """
    row = office_example._row("MSR-X", _hvsem_rec(mp_image_name_01=""))

    assert row["mp_image_names"] == [
        "S04_M0004-01MP-T.jpeg",
        "S04_M0004-01MP-M.jpeg",
        "S04_M0004-01MP-L.jpeg",
    ]
    # 대표 이미지는 목록의 첫 원소입니다 — "" 를 내보내면 화면은 이미지를
    # 들고 있으면서 "대표 이미지 없음" 을 보여 줍니다.
    assert row["mp_image_name_01"] == "S04_M0004-01MP-T.jpeg"
    # 개수는 실제로 보여 줄 수 있는 장수와 같습니다 (원시 컬럼은 4 였습니다).
    assert row["no_of_mp_image"] == len(row["mp_image_names"]) == 3


def test_image_trio_is_unchanged_for_a_well_formed_row():
    row = office_example._row("MSR-X", _hvsem_rec())
    assert row["no_of_mp_image"] == 4
    assert row["mp_image_name_01"] == "S04_M0004-01MP-U.jpeg"
    assert len(row["mp_image_names"]) == 4


def test_disagreeing_image_columns_are_named_in_the_log(caplog):
    """원시 값을 조용히 버리지 않습니다 — 응답당 한 줄로 남깁니다."""
    payload = _payload()
    payload["df_result_data"] = [_hvsem_raw(**{"mp_image_name 01": ""})]

    with caplog.at_level(logging.WARNING):
        response = office_example.build_response(_MSR, _parent(), payload)

    assert response["rows"][0]["no_of_mp_image"] == 3
    assert any("mp_image columns that disagree" in r.message for r in caplog.records)


def test_a_well_formed_payload_logs_no_image_warning(caplog):
    payload = _payload()
    payload["df_result_data"] = [_hvsem_raw()]

    with caplog.at_level(logging.WARNING):
        office_example.build_response(_MSR, _parent(), payload)

    assert not any("mp_image columns that disagree" in r.message for r in caplog.records)


# ── Provision: names come from provision_image_refs only (office 확인 2026-12-23)


def _provision_rows(*records):
    parent = {"eqp_model_cd": "PROVISION_10", "class_name": "P1A/P1A_GT", "eqp_ip": "10.0.0.8"}
    payload = {"df_result_data": pd.DataFrame(list(records)), "exe_detail_info": {}}
    return office_example.build_response("M1", parent, payload)["rows"]


def test_provision_rows_name_their_tiff_and_image_id():
    rows = _provision_rows(
        {"sequence": 1, "mp_image_name 01": "1", "provision_image_refs": (("w.tif", 1), ("w.tif", 2))},
        {"sequence": 2, "mp_image_name 01": "3", "provision_image_refs": (("w.tif", 3),)},
        {"sequence": 3, "mp_image_name 01": "", "provision_image_refs": ()},
        {"sequence": 4, "mp_image_name 01": "4", "provision_image_refs": (("", 4), ("w.tif", 0), (None, 5))},
        {"sequence": 5, "mp_image_name 01": "5"},
        {"sequence": 6, "provision_image_refs": (("w.tif", 1.9), ("w.tif", float("inf")), ("w.tif", "2"), ("w.tif", True))},
    )
    assert [r["mp_image_names"] for r in rows] == [["w.tif#1.webp", "w.tif#2.webp"], ["w.tif#3.webp"], [], [], [], []]
    assert [r["no_of_mp_image"] for r in rows] == [2, 1, 0, 0, 0, 0]
    assert rows[0]["mp_image_name_01"] == "w.tif#1.webp"


# ── Provision: what DM000 is, and what is not a value (user-confirmed 2026-12-29)
#
# The fixture is the exe_detail_info the loader is asked to write, from the CSV's
# Labels Legend. Names and the non-Dimension type are made up (OFFICE-VERIFY).

_LEGEND_EXE = json.loads((Path(__file__).parent / "fixtures/provision_labels.json").read_text("utf-8"))


def _provision_file(records, exe):
    parent = {"eqp_model_cd": "PROVISION_10", "class_name": "P1A/P1A_GT", "eqp_ip": "10.0.0.8"}
    return office_example.build_response(
        "M1", parent, {"df_result_data": pd.DataFrame(records), "exe_detail_info": exe})


def _dm_rows(*columns, values=(40.0, 42.0)):
    return [
        {"sequence": i, "mp_number": 0, "parameter": dm, "cd_value": value, "stage_coordinate": "1,1"}
        for i, (dm, value) in enumerate(((dm, v) for dm in columns for v in values), start=1)
    ]


def test_only_a_dimension_is_summarized_as_cd():
    response = _provision_file(_dm_rows("DM000", "DM001", "DM002", "DM003", "DM004"), _LEGEND_EXE)
    assert response["parameter_labels"]["DM000"] == {
        "measurement_name": "LINE_CD", "attribute_name": "Average",
        "measurement_type": "Dimension", "is_cd": True,
    }
    # DM003 has no type and DM004 is not in the legend: not known, so not dropped.
    assert {dm: la["is_cd"] for dm, la in response["parameter_labels"].items()} == {
        "DM000": True, "DM001": False, "DM002": True, "DM003": None, "DM004": None,
    }
    assert {p["parameter"]: p["mean"] for p in response["parameters"]} == dict.fromkeys(
        ("DM000", "DM002", "DM003", "DM004"), 41.0)
    # No consumer of the rows can count it either.
    assert [r["cd_value"] for r in response["rows"] if r["parameter"] == "DM001"] == [None, None]
    assert response["total"] == 10


@pytest.mark.parametrize("exe", [{}, {"provision_dm_labels": None}, {"provision_dm_labels": {}}])
def test_without_a_legend_nobody_knows_whether_it_is_a_cd(exe):
    response = _provision_file(_dm_rows("DM000"), exe)
    assert response["parameter_labels"]["DM000"]["is_cd"] is None
    assert [(p["parameter"], p["count"], p["mean"]) for p in response["parameters"]] == [("DM000", 2, 41.0)]


@pytest.mark.parametrize("no_value", [-999, -999.0, "-999", "-999.000"])
def test_minus_999_is_no_value_in_a_provision_file(no_value):
    response = _provision_file(_dm_rows("DM000", values=(40.0, no_value, 42.0, -99.9)), {})
    assert [r["cd_value"] for r in response["rows"]] == [40.0, None, 42.0, -99.9]
    [summary] = response["parameters"]
    assert (summary["count"], summary["min"]) == (3, -99.9)
    only_missing = _provision_file(_dm_rows("DM000", values=(no_value,)), {})
    assert only_missing["parameters"] == [] and only_missing["total"] == 1


def test_minus_999_stays_a_value_elsewhere():
    parent = {"eqp_model_cd": "CG6300", "class_name": "OVL", "eqp_ip": "10.0.0.1"}
    response = office_example.build_response(
        "M1", parent, {"df_result_data": _dm_rows("OVERLAY_X", values=(-999,)), "exe_detail_info": {}})
    assert response["rows"][0]["cd_value"] == -999 and response["parameter_labels"] == {}


def test_a_row_without_refs_points_at_its_folder_and_never_at_a_page(caplog):
    site = {"parameter": "DM000", "cd_value": 1.0, "mp_image_name 01": "7", "no_of_mp_image": 1}
    records = [
        {**site, "sequence": 1, "provision_image_refs": (), "provision_image_site_path": "Site0001"},
        {**site, "sequence": 2, "provision_image_refs": None, "provision_image_site_path": "Site0002"},
        {**site, "sequence": 3, "provision_image_refs": (("w.tif", 3),), "provision_image_site_path": "Site0003"},
        {**site, "sequence": 4, "provision_image_refs": (), "provision_image_site_path": None},
    ]
    response = _provision_file(records, _LEGEND_EXE)
    assert [r.get("image_site_path") for r in response["rows"]] == ["Site0001", "Site0002", None, None]
    assert [r["mp_image_names"] for r in response["rows"]] == [[], [], ["w.tif#3.webp"], []]
    assert response["exe_detail_info"]["provision_results_image_path"] == "\\\\PROV-DATA\\data3\\WaferResults\\RUN_0001\\Images"
    # Without the run's folder the row's own half leads nowhere.
    alone = _provision_file(records[:1], {})
    assert "image_site_path" not in alone["rows"][0]
    assert "provision_results_image_path" not in alone["exe_detail_info"]


def test_a_file_that_only_has_folders_is_not_called_old(caplog):
    record = {"sequence": 1, "parameter": "DM000", "cd_value": 1.0, "provision_image_site_path": "Site0001"}
    _provision_file([record], _LEGEND_EXE)
    assert "predates" not in caplog.text


def test_the_office_adapter_reads_a_home_provision_file_the_way_home_does():
    """mock.py and the adapter say the same about one file, of every kind home has."""
    kinds = {}
    for parent in meas_hist_mock.search_meas_hist(tool_type="provision", limit=200)["rows"]:
        home = mock.get_msr_file(parent["msr"])
        is_cd = {label["is_cd"] for label in home["parameter_labels"].values()}
        folders = any("image_site_path" in row for row in home["rows"])
        kinds.setdefault((folders, False in is_cd, None in is_cd), parent)
    assert {(folders, unknown) for folders, _, unknown in kinds} == {
        (True, True), (True, False), (False, True), (False, False)}
    assert any(not_cd for _, not_cd, _ in kinds)
    for parent in kinds.values():
        home = mock.get_msr_file(parent["msr"])
        document = pickle.loads(mock.get_msr_artifact(parent["msr"], "pkl")["data"])
        office = office_example.build_response(parent["msr"], parent, document)
        for key in ("parameters", "parameter_labels", "rows"):
            assert office[key] == home[key], (parent["msr"], key)
        assert office["exe_detail_info"].get("provision_results_image_path") == \
            home["exe_detail_info"].get("provision_results_image_path")
        if None in {label["is_cd"] for label in home["parameter_labels"].values()}:
            assert -999 in set(document["df_result_data"]["cd_value"])


def test_an_old_provision_pickle_shows_no_image_and_says_why(caplog):
    [row] = _provision_rows({"sequence": 1, "no_of_mp_image": 1, "mp_image_name 01": "12"})
    assert row["mp_image_names"] == [] and row["mp_image_name_01"] == ""
    assert "provision_image_refs" in caplog.text


# ── VeritySEM image-only runs: the parent document says so (2026-12-28)


def _verity(**parent):
    parent = {"eqp_model_cd": "VERITYSEM_5", "class_name": "DI/S2/CWE", "eqp_ip": "10.0.0.7", **parent}
    record = {
        "sequence": 1, "mp_number": 0, "parameter": "CD_TOP", "cd_value": 41.5,
        "chip_number": "3,-2", "stage_coordinate": "150000000,98000000", "mp_image_name 01": "a.jpg",
    }
    return office_example.build_response("M1", parent, {"df_result_data": [record], "exe_detail_info": {}})


@pytest.mark.parametrize("stored", [True, "true"])
def test_an_image_only_run_has_places_and_images_but_no_cd(stored):
    response = _verity(verity_image_only=stored)
    [row] = response["rows"]
    assert response["image_only"] is True
    assert response["parameters"] == [] and row["cd_value"] is None
    assert (row["chip_number"], row["stage_coordinate"], row["mp_image_names"]) == (
        "3,-2", "150000000,98000000", ["a.jpg"])


@pytest.mark.parametrize("parent, expected", [
    ({"verity_image_only": False}, False), ({}, None), ({"verity_image_only": None}, None),
    ({"verity_image_only": "unknown"}, None),
])
def test_without_a_true_flag_the_cd_stays(parent, expected):
    response = _verity(**parent)
    assert response["image_only"] is expected
    assert response["rows"][0]["cd_value"] == 41.5
    assert [(p["parameter"], p["mean"]) for p in response["parameters"]] == [("CD_TOP", 41.5)]


@pytest.mark.parametrize("model, warns", [("VERITYSEM_5", False), ("PROVISION_10", False), ("CG6300", True)])
def test_a_missing_fdc_is_a_fault_on_hitachi_only(caplog, model, warns):
    """AMAT pickles carry no FDC, so an empty one there is not worth a log line."""
    payload = {**_payload(), "dynamic_fdc": {}}
    with caplog.at_level(logging.WARNING):
        office_example.build_response(_MSR, {**_parent(), "eqp_model_cd": model}, payload)
    assert any("do not match the row sequences" in r.message for r in caplog.records) is warns
