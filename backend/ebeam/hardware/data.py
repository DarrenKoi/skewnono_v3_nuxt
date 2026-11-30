"""SWAP SURFACE for hardware-page provider selection.

Routes import only this module. Phase-specific source wiring belongs in
`providers/mock.py` or `providers/office.py`, then both paths normalize to the
canonical contract in `contracts.py`.
"""

from datetime import datetime
from importlib import import_module

from backend._runtime.data_provider import get_data_provider
from backend.ebeam._adapters import AdapterNotWired
from backend.ebeam.hardware.contracts import (
    HardwarePayload,
    HwMonitorPayload,
    ServiceKey,
)


def get_hardware_service(
    tool_slug: str,
    service: ServiceKey,
    eqp_id: str | None,
    fab_name: str | None,
    start: datetime,
    end: datetime,
) -> HardwarePayload:
    if get_data_provider("hardware") == "office":
        from backend.ebeam.hardware.providers.office import (
            get_hardware_service as load_hardware_service,
        )
    else:
        from backend.ebeam.hardware.providers.mock import (
            get_hardware_service as load_hardware_service,
        )

    return load_hardware_service(
        tool_slug, service, eqp_id, fab_name, start, end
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
    if get_data_provider("hardware") == "office":
        # Imported as a module, not `from ... import get_hw_monitor`: a root
        # office.py copied before hw-monitor existed lacks the export, and that
        # is "unwired" (501 naming the re-copy), not a 500. A real import error
        # inside office.py still propagates from import_module.
        office = import_module("backend.ebeam.hardware.providers.office")
        load_hw_monitor = getattr(office, "get_hw_monitor", None)
        if load_hw_monitor is None:
            raise AdapterNotWired(
                "hardware", "hw_monitor",
                missing="providers/office.py 에 get_hw_monitor 가 없습니다 — "
                        "office_example.py 를 다시 cp 하세요",
            )
    else:
        from backend.ebeam.hardware.providers.mock import (
            get_hw_monitor as load_hw_monitor,
        )

    return load_hw_monitor(tool_slug, eqp_id, fab_name, family, param, start, end)
