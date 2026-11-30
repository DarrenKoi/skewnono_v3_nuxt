"""Phase 1 hardware mock provider — dispatch each tab to its subfolder.

One subfolder per hardware tab (`fdc/`, `sharpness/`, `bm_pm/`, `bsm/`,
`reso_center/`, `mdc/`, `sce/`, and the AMAT-only `hw_monitor/`), each
holding `mock.py` plus the office
adapter pair (`office_example.py` template → gitignored `office.py`). This
dispatcher only routes and normalizes; the tab modules build the raw data.
"""

from datetime import datetime

from backend.ebeam.hardware.contracts import (
    HardwarePayload,
    HwMonitorPayload,
    ServiceKey,
)
from backend.ebeam.hardware.normalizers import (
    bm_pm_history_payload,
    docs_payload,
    fleet_payload,
    hw_monitor_payload,
    service_gate,
    settings_payload,
    unavailable_payload,
)
from backend.ebeam.hardware.providers.bm_pm.mock import build_bm_pm_data
from backend.ebeam.hardware.providers.bsm.mock import build_beam_shape_docs
from backend.ebeam.hardware.providers.hw_monitor import mock as hw_monitor_mock
from backend.ebeam.hardware.providers.fdc.mock import build_fdc_docs, build_fdc_fleet
from backend.ebeam.hardware.providers.mdc.mock import (
    build_mdc_history,
    build_mdc_settings,
)
from backend.ebeam.hardware.providers.reso_center.mock import (
    build_reso_center_docs,
)
from backend.ebeam.hardware.providers.sce.mock import (
    build_sce_history,
    build_sce_settings,
)
from backend.ebeam.hardware.providers.sharpness.mock import (
    build_network_sharpness_docs,
)


def get_hardware_service(
    tool_slug: str,
    service: ServiceKey,
    eqp_id: str | None,
    fab_name: str | None,
    start: datetime,
    end: datetime,
) -> HardwarePayload:
    gated = service_gate(tool_slug, service, eqp_id, fab_name)
    if gated is not None:
        return gated

    if service == "bm-pm":
        data = build_bm_pm_data(eqp_id, end)
        return bm_pm_history_payload(
            tool_slug,
            eqp_id,
            fab_name,
            past_rows=data["past"],
            future_rows=data["future"],
            cards=data["cards"],
        )

    if service == "bsm":
        docs = build_beam_shape_docs(eqp_id, fab_name, start, end)
        return docs_payload(
            service, tool_slug, eqp_id, fab_name,
            docs=docs,
            summary="beam_shape(type:total) 원시 문서를 시간순으로 제공합니다. "
                    "filter/축을 선택해 추세와 360° 빔 형상을 확인하세요.",
        )

    if service == "reso-center":
        docs = build_reso_center_docs(eqp_id, fab_name, start, end)
        return docs_payload(
            service, tool_slug, eqp_id, fab_name,
            docs=docs,
            summary="reso_center_log 원시 문서를 시간순으로 제공합니다.",
        )

    if service == "fdc":
        docs = build_fdc_docs(eqp_id, fab_name, start, end)
        return docs_payload(
            service, tool_slug, eqp_id, fab_name,
            docs=docs,
            summary="network_fdc_cdsem 원시 문서(fdc_key별)를 시간순으로 제공합니다.",
        )

    if service == "fdc-fleet":
        if not fab_name:
            return unavailable_payload(
                service, tool_slug, eqp_id, fab_name, "fab 을 알 수 없어 FDC fab 집계를 만들 수 없습니다."
            )
        return fleet_payload(tool_slug, eqp_id, fab_name, fleet=build_fdc_fleet(fab_name, start, end))

    if service == "sharpness":
        docs = build_network_sharpness_docs(eqp_id, fab_name, start, end)
        return docs_payload(
            service, tool_slug, eqp_id, fab_name,
            docs=docs,
            summary="sharpness_monitor_cdsem 원시 문서를 시간순으로 제공합니다.",
        )

    if service == "mdc":
        settings = build_mdc_settings(eqp_id, fab_name, end)
        history = build_mdc_history(eqp_id, start, end)
        return settings_payload(
            service, tool_slug, eqp_id, fab_name,
            settings=settings,
            as_of=end.strftime("%Y-%m-%d"),
            summary="선택 장비의 MDC 보정 이력(시계열)과 동일 fab 장비의 "
                    "스냅샷(as-of) 비교를 제공합니다.",
            docs=history,
        )

    # service == "sce"
    settings = build_sce_settings(eqp_id, fab_name, end)
    history = build_sce_history(eqp_id, fab_name, start, end)
    return settings_payload(
        service, tool_slug, eqp_id, fab_name,
        settings=settings,
        as_of=end.strftime("%Y-%m-%d"),
        summary="선택 장비와 동일 fab 장비의 SCE 설정/계수 스냅샷(최신)과 "
                "격일 수집 이력(시계열)을 제공합니다. SCE는 양산(M-fab)에서 활용됩니다.",
        docs=history,
    )


def get_hw_monitor(
    tool_slug: str,
    eqp_id: str | None,
    fab_name: str | None,
    family: str | None,
    param: str | None,
    start: datetime,
    end: datetime,
) -> HwMonitorPayload:
    return hw_monitor_payload(
        hw_monitor_mock.build_hw_monitor_catalog,
        hw_monitor_mock.build_hw_monitor_series,
        tool_slug, eqp_id, fab_name, family, param, start, end,
    )
