"""Where VeritySEM and Provision keep measurement images. No network here.

The request's ``class_name`` never reaches an AMAT path. It contains ``/``
(``DI/S2/CWE``), which ``paths.validate_segment`` rightly refuses, so the folder
is worked out from our own records instead (office 확인 2026-12-23):

    VeritySEM  tool IP   {output_path}/{recipe folder}/Images/{run}/{name}
    Provision  data IP   Images/{TIFF} next to spreadsheet_path; one page of it
                         or, per measured row, a folder of TIFFs (provision_site_dir)

The KLA file name comes from the measurement's own meas_hist document; the IPs
and root folders from the tool's sem_list row. The VeritySEM recipe folder is
``verity_report_dir`` of that document. An older document has no such field:
there it is ``class_name``, and if the run is not in that folder,
``PROCESS_DEVICE``/``LAYER`` of the original KLA header (user-confirmed 2026-12-28).
"""

import logging
import re
import time
from collections.abc import Callable, Iterable, Mapping
from functools import lru_cache
from pathlib import PurePosixPath
from typing import Any

from backend._core.image_naming import folder_tag, parse_frame_name
from backend.ebeam._tool_specs import model_to_tool_type
from backend.msr_image.errors import (
    ImageNotFound,
    InvalidLocator,
    InvalidToolIp,
    SourceUnavailable,
)
from backend.msr_image.ftp_accounts import tool_row
from backend.msr_image.minio_cache import is_not_found
from backend.msr_image.paths import validate_segment, validate_tool_ip
from backend.sem_list.contracts import DATA_IP_CONFIRMED

_LOG = logging.getLogger(__name__)

FAMILIES = frozenset({"veritysem", "provision"})

_RUN_PREFIX = re.compile(r"\d{8}_\d{6}_")


def family_of(row: Mapping[str, Any] | None) -> str | None:
    """``"veritysem"`` / ``"provision"``, or None for every other tool."""
    family = model_to_tool_type(row.get("eqp_model_cd", "")) if row else None
    return family if family in FAMILIES else None


def _validate_class_path(class_name: str) -> str:
    """An AMAT class: one or more segments, each held to the usual rule."""
    for part in class_name.split("/"):
        validate_segment(part, "class_name")
    return class_name


def resolve_class(eqp_ip: str, class_name: str) -> str:
    """What stands in the locator's ``class_name`` slot: one safe segment.

    For an AMAT tool that is the family name, so the cache key becomes
    ``{eqp_ip}/{family}/{msr}/{name}`` and nothing the client typed there is
    used. Every other tool keeps the strict check on the client's value, and
    may not spell a family name there: providers branch on this slot.
    """
    try:
        row = tool_row(eqp_ip)
    except Exception as exc:
        # An unreadable roster must not take cached Hitachi images down with
        # it. Only a class with "/" can be told apart as AMAT without it.
        if "/" in class_name:
            raise SourceUnavailable("tool roster is unavailable") from exc
        _LOG.warning("msr_image: roster unavailable, treating %s as Hitachi", eqp_ip)
        row = None
    family = family_of(row)
    if family:
        return family
    if row is None and "/" in class_name:
        # Only AMAT classes have one, so this is a tool sem_list does not hold
        # right now (미연결), not a malformed request.
        _validate_class_path(class_name)
        raise SourceUnavailable(f"{eqp_ip} is not a connected tool")
    if class_name in FAMILIES:
        raise InvalidLocator(f"{eqp_ip} is not a {class_name} tool")
    return validate_segment(class_name, "class_name")


def family_row(eqp_ip: str, family: str) -> Mapping[str, Any]:
    """The sem_list row of an AMAT tool, refused if it is not that family."""
    row = tool_row(eqp_ip)
    if family_of(row) != family:
        raise InvalidToolIp(f"not a {family} tool: {eqp_ip!r}")
    return row


def _measurement(eqp_ip: str, msr: str) -> Mapping[str, Any]:
    from backend.msr_file.data import get_msr_file

    try:
        payload = get_msr_file(msr)
    except Exception as exc:
        if is_not_found(exc):  # pickles are deleted at 61 days, documents later
            raise ImageNotFound(f"measurement file has expired: {msr}") from exc
        raise SourceUnavailable(f"measurement file could not be read: {exc}") from exc
    if payload is None or payload["eqp_ip"] != eqp_ip:
        raise ImageNotFound(f"no measurement file of {eqp_ip}: {msr}")
    return payload


def row_image_names(eqp_ip: str, msr: str) -> list[str]:
    """Every image the measurement's own file names, in measurement order. A row
    that has a site folder names none; its folder is listed on its own."""
    payload = _measurement(eqp_ip, msr)
    return list(dict.fromkeys(n for row in payload["rows"] for n in row["mp_image_names"]))


def verity_images_dir(output_path: str, class_name: str) -> str:
    """The folder that holds one sub-folder per run. ``class_name`` may have
    several segments; each is checked."""
    if not output_path.startswith("/"):
        raise SourceUnavailable("the tool has no output_path in sem_list")
    return f"{output_path.rstrip('/')}/{_validate_class_path(class_name)}/Images"


def verity_images_beside(output_path: str, report_dir: str) -> str:
    """``Images`` next to the ``Reports`` folder the loader read the KLA from.

    OFFICE-VERIFY how ``verity_report_dir`` is written. From ``output_path`` on
    or with it in front, with or without the closing ``Reports``: all of them
    name one folder, and it is always looked for below ``output_path``.
    """
    inside = report_dir.removeprefix(f"{output_path.rstrip('/')}/").strip("/")
    return verity_images_dir(output_path, inside.removesuffix("/Reports"))


def kla_class_path(kla: bytes) -> str:
    """``PROCESS_DEVICE/LAYER`` from the header of an original KLA file.

    Values are used as they stand. OFFICE-VERIFY their spelling: a value that is
    not the folder's name finds no folder, never another measurement's.
    """
    text = kla.decode("latin-1")
    parts = []
    for field in ("PROCESS_DEVICE", "LAYER"):
        match = re.search(rf'^[ \t]*{field}[ \t:=]+"?([^";\r\n]+)', text, re.MULTILINE)
        if match is None:
            raise ImageNotFound(f"the measurement's KLA header has no {field}")
        parts.append(match[1].strip())
    return "/".join(parts)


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


_KEEP_SECONDS = 300


# Kept because every TIFF of a site asks, and each answer costs the whole pickle. Not
# for longer than _KEEP_SECONDS (the caller passes the period): a run can be loaded
# again. One without site folders raises, so it is asked again at once.
# ponytail: 4 measurements per worker (120,000 rows take about 15 MB).
@lru_cache(maxsize=4)
def _read_site_folders(eqp_ip: str, msr: str, _period: int) -> tuple[str, dict[int, str]]:
    payload = _measurement(eqp_ip, msr)
    run = payload["exe_detail_info"].get("provision_results_image_path", "")
    sites: dict[int, str] = {}
    doubtful = set()  # one number, two folders: neither is certainly the row's
    for row in payload["rows"]:
        path = row.get("image_site_path")
        if path and sites.setdefault(row["sequence"], path) != path:
            doubtful.add(row["sequence"])
    for sequence in doubtful:
        del sites[sequence]
    if not run or not sites:
        raise ImageNotFound(f"no image folder is recorded for {msr}")
    return run, sites


def site_folders(eqp_ip: str, msr: str) -> tuple[str, dict[int, str]]:
    """``(the run's UNC folder, {sequence: folder below it})`` of one measurement."""
    return _read_site_folders(eqp_ip, msr, int(time.monotonic() // _KEEP_SECONDS))


def _segments(path: str) -> list[str]:
    return [part for part in re.split(r"[\\/]+", path) if part]


# The share a run was written to -> the drive on the data host's FTP server
# (office 확인 2026-12-29).
_SHARE = re.compile(r"data\s*([1-4])", re.IGNORECASE)
_SHARE_DRIVES = {"1": "P", "2": "Q", "3": "R", "4": "S"}
_DRIVE_ROOT = re.compile(r"[a-z]_drive", re.IGNORECASE)


def _drive_root(row: Mapping[str, Any], letter: str) -> str:
    """``R_Drive``, in the letter case this tool's sem_list row shows.

    The row shows one drive, that of ``spreadsheet_path`` (``/P_Drive/...`` on one
    tool, ``/p_drive`` on another); the others are taken to be spelled like it
    (OFFICE-VERIFY).
    """
    seen = next(iter(_segments(row.get("spreadsheet_path") or "")), "")
    if not _DRIVE_ROOT.fullmatch(seen):
        raise SourceUnavailable(f"sem_list shows no FTP drive for {row['eqp_id']}")
    return (letter.lower() if seen[0].islower() else letter) + seen[1:]


def unc_folder(run: str, row: Mapping[str, Any]) -> str:
    r"""``\\server\data3\WaferResults\a`` as the FTP path ``/R_Drive/WaferResults/a``.

    The drive comes from the share of this very run: a tool writes to several.
    ``Data2`` and ``data 2`` are ``data2``. The server name is not used, the
    connection always goes to the tool's confirmed data IP (office 확인 2026-12-29).
    """
    if not re.match(r"[\\/]{2}[^\\/]", run):
        raise ImageNotFound(f"the run's image path is not a UNC path: {run!r}")
    _server, *inside = _segments(run)
    share = _SHARE.fullmatch(inside[0].strip()) if inside else None
    if share is None:
        raise ImageNotFound(f"no FTP drive is known for the share of {run!r}")
    for part in inside[1:]:
        validate_segment(part, "image folder")
    return "/" + "/".join([_drive_root(row, _SHARE_DRIVES[share[1]]), *inside[1:]])


def _or_reread(ask: Callable[[], Any]) -> Any:
    """``ask()``, and once more from a fresh measurement file if that finds nothing:
    what is kept here can be from before the run was loaded again, in this worker
    and not in the one that answered the page."""
    try:
        return ask()
    except ImageNotFound:
        _read_site_folders.cache_clear()
        return ask()


def confirm_site_folder(eqp_ip: str, msr: str, sequence: int, run: str, site: str) -> None:
    """Refuse a page that was given another folder for this row than the file has.
    What the page says is only compared, never used as a path."""
    def compare() -> None:
        recorded, sites = site_folders(eqp_ip, msr)
        if (recorded, sites.get(sequence)) != (run, site):
            raise ImageNotFound(f"{msr} was loaded again with other image folders; reload the page")

    _or_reread(compare)


def provision_site_dir(row: Mapping[str, Any], msr: str, sequence: int) -> str:
    """The folder on the data host with the TIFFs of one measured row."""
    run, sites = site_folders(row["eqp_ip"], msr)
    if sequence not in sites:
        raise ImageNotFound(f"no image folder is recorded for sequence {sequence} of {msr}")
    site = _segments(sites[sequence])
    if not site:
        raise ImageNotFound(f"the image folder of sequence {sequence} of {msr} has no name")
    for part in site:
        validate_segment(part, "image folder")
    return "/".join([unc_folder(run, row), *site])


def provision_site_tiff(row: Mapping[str, Any], msr: str, site: tuple[str, int, str]) -> str:
    """The path of a TIFF named by ``parse_site_tiff``, refused if the row's folder
    is not the one the name was made for."""
    tiff, sequence, tag = site
    validate_segment(tiff, "name")

    def folder() -> str:
        found = provision_site_dir(row, msr, sequence)
        if folder_tag(found) != tag:
            raise ImageNotFound(f"sequence {sequence} of {msr} has another image folder now")
        return found

    return f"{_or_reread(folder)}/{tiff}"


def provision_data_ip(row: Mapping[str, Any]) -> str:
    if row.get("ip_note") != DATA_IP_CONFIRMED:
        raise SourceUnavailable(f"no confirmed data IP for {row['eqp_id']}")
    try:
        return validate_tool_ip((row.get("data_ip") or "").strip())
    except InvalidToolIp as exc:
        raise SourceUnavailable(f"bad data IP for {row['eqp_id']} in sem_list") from exc


def require_frame(name: str) -> tuple[str, int]:
    """An image ID without its TIFF name is refused, never completed."""
    parsed = parse_frame_name(name)
    if parsed is None:
        raise InvalidLocator(f"not a Provision image (needs TIFF name and ID): {name!r}")
    return parsed
