"""Where VeritySEM and Provision keep measurement images. No network here.

The request's ``class_name`` never reaches an AMAT path. It contains ``/``
(``DI/S2/CWE``), which ``paths.validate_segment`` rightly refuses, so the folder
is worked out from our own records instead (office 확인 2026-12-23):

    VeritySEM  tool IP   {output_path}/{class_name}/Images/{run}/{name}
    Provision  data IP   Images/{TIFF} next to spreadsheet_path; one page of it

``class_name`` and the KLA file name come from the measurement's own meas_hist
document; the IPs and root folders from the tool's sem_list row.
"""

import logging
import re
from collections.abc import Iterable, Mapping
from pathlib import PurePosixPath
from typing import Any

from backend.ebeam._tool_specs import model_to_tool_type
from backend.msr_image.errors import ImageNotFound, InvalidLocator, SourceUnavailable
from backend.msr_image.ftp_accounts import tool_row
from backend.msr_image.paths import validate_segment

_LOG = logging.getLogger(__name__)

FAMILIES = frozenset({"veritysem", "provision"})

_RUN_PREFIX = re.compile(r"\d{8}_\d{6}_")


def family_of(row: Mapping[str, Any] | None) -> str | None:
    """``"veritysem"`` / ``"provision"``, or None for every other tool."""
    family = model_to_tool_type(row.get("eqp_model_cd", "")) if row else None
    return family if family in FAMILIES else None


def resolve_class(eqp_ip: str, class_name: str) -> str:
    """What stands in the locator's ``class_name`` slot: one safe segment.

    For an AMAT tool that is the family name, so the cache key becomes
    ``{eqp_ip}/{family}/{msr}/{name}`` and nothing the client typed there is
    used. Every other tool keeps the strict check on the client's value.
    """
    try:
        family = family_of(tool_row(eqp_ip))
    except Exception as exc:
        # An unreadable roster must not take cached Hitachi images down with
        # it. Only a class with "/" can be told apart as AMAT without it.
        if "/" in class_name:
            raise SourceUnavailable("tool roster is unavailable") from exc
        _LOG.warning("msr_image: roster unavailable, treating %s as Hitachi", eqp_ip)
        family = None
    return family or validate_segment(class_name, "class_name")


def row_image_names(msr: str) -> list[str]:
    """Every image the measurement's own file names, in measurement order."""
    from backend.msr_file.data import get_msr_file

    payload = get_msr_file(msr)
    if payload is None:
        raise ImageNotFound(f"no measurement file: {msr}")
    return list(dict.fromkeys(n for row in payload["rows"] for n in row["mp_image_names"]))


def _under(root: str, relative: str) -> str:
    """``root/relative``; ``relative`` may have several segments, all safe."""
    for part in relative.split("/"):
        validate_segment(part, "class_name")
    return f"{root.rstrip('/')}/{relative}"


def verity_images_dir(row: Mapping[str, Any], class_name: str) -> str:
    """The folder that holds one sub-folder per run."""
    root = row.get("output_path") or ""
    if not root.startswith("/"):
        raise SourceUnavailable(f"no output_path for {row['eqp_id']} in sem_list")
    return f"{_under(root, class_name)}/Images"


def verity_run_prefix(minio_msr: str) -> str:
    """``YYYYMMDD_HHMMSS_`` from the ORIGINAL KLA file name.

    Never from the document's timestamp, and the slot suffix of the folder is
    never assembled: the two names differ after this prefix.
    """
    match = _RUN_PREFIX.match(PurePosixPath(minio_msr).name)
    if match is None:
        raise ImageNotFound("the measurement's KLA file name has no run timestamp")
    return match[0]


def pick_run_dir(listed: Iterable[str], prefix: str) -> str:
    """The one run folder that starts with ``prefix``. Two is not a choice."""
    names = {n for n in (PurePosixPath(p).name for p in listed) if n.startswith(prefix)}
    if len(names) != 1:
        raise ImageNotFound(f"{len(names)} image folders match run {prefix}")
    return names.pop()


def provision_tiff_paths(row: Mapping[str, Any], tiff: str) -> list[str]:
    """Where the TIFF may be, in the order to try. The file name is exact, so a
    second place cannot turn up a different wafer.

    OFFICE-VERIFY which one "next to the spreadsheet" is on each tool: beside
    the Spreadsheet folder, or beside the CSV files in it. Tools whose
    spreadsheet_path is the share itself (``/p_drive``) have only the latter.
    """
    validate_segment(tiff, "name")
    root = PurePosixPath(row.get("spreadsheet_path") or "")
    if not root.is_absolute():
        raise SourceUnavailable(f"no spreadsheet_path for {row['eqp_id']} in sem_list")
    folders = [root] if root.parent == PurePosixPath("/") else [root.parent, root]
    return [str(folder / "Images" / tiff) for folder in folders]


def provision_data_ip(row: Mapping[str, Any]) -> str:
    if row.get("ip_note") != "data-ip confirmed" or not row.get("data_ip"):
        raise SourceUnavailable(f"no confirmed data IP for {row['eqp_id']}")
    return row["data_ip"]


def require_frame(parsed: tuple[str, int] | None, name: str) -> tuple[str, int]:
    """An image ID without its TIFF name is refused, never completed."""
    if parsed is None:
        raise InvalidLocator(f"not a Provision image (needs TIFF name and ID): {name!r}")
    return parsed
