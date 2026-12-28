# TEMPLATE — copy to office.py at the office, then verify against a real tool.
# office.py is gitignored; this file (office_example.py) is the tracked skeleton.
"""Phase 2/3 msr_image adapter: tool FTP -> Flask relay. Pure-FTP, no OpenSearch.

The frontend sends eqp_ip/class_name/msr/name; routes validate the IP and pass a
locator here. This module assembles the /HITACHI path, lists the dir, and fetches
image + cond over ftp_handler's FtpFleetDownloader (vendored, instantiated only).

Transport is platform-selected at import time. The office local PC (Windows)
cannot open FTP connections to tools directly — every call must go through the
HTTP proxy on a firewall-free host. The cloud deploy (Linux) downloads directly.
Both classes expose the same surface and share the same dataclasses, so only
the import line differs. Which half ran is logged at import (``_TRANSPORT``)
and named in every failure message -- the dataclasses are the SAME objects
under both imports, so inspecting HostSpec or ListDir cannot tell them apart.

AMAT (office 확인 2026-12-23; folders in ../amat.py):

* VeritySEM  -- JPEGs on the tool IP. The run folder is found by listing
  ``Images/`` for the KLA file name's ``YYYYMMDD_HHMMSS_`` prefix. Which
  ``Images/``: ``verity_report_dir`` of the document, else its ``class_name``,
  else the header of the original KLA file (MinIO).
* Provision  -- one page of a several-GB TIFF on the DATA IP. Only that page's
  bytes are read (``FtpClient.read_range`` + ../tiff_frames.py) and it is
  served as WebP. Through the Windows proxy this needs a proxy host that has
  ``/read_range_sknn_v3``; an older one answers 404 and the image is a 503.
  A run whose file names no TIFF but has a folder per measured row
  (user-confirmed 2026-12-29) is listed one row at a time, ``list_site_images``.

Neither has a cond sidecar.
"""

import logging
import re
from collections.abc import Callable, Mapping
from ftplib import all_errors, error_perm
from functools import lru_cache
from pathlib import PurePosixPath
from platform import system
from typing import Any

if system() == "Windows":
    # Office local PC: direct FTP egress to tools is blocked; route through the
    # HTTP proxy (location/auth are PROXY_URL/PROXY_TOKEN module constants in
    # ftp_handler/proxy/proxy_downloader.py — edit once per deployment).
    from ftp_handler.proxy import FtpClient, FtpFleetDownloader, HostSpec, ListDir
else:
    # Cloud (Phase 3) and any host with direct reach to the tools.
    from ftp_handler.core import FtpClient
    from ftp_handler.direct_downloader import FtpFleetDownloader, HostSpec, ListDir

from backend._core.image_naming import parse_frame_name, parse_site_tiff, site_tiff_name
from backend.ebeam.tool_files.resolve import resolve_tool
from backend.msr_image import amat
from backend.msr_image.config import ImageConfig, load_config
from backend.msr_image.contracts import FetchedImage, ImageLocator
from backend.msr_image.errors import (
    ImageNotFound,
    InvalidLocator,
    MsrImageError,
    SourceUnavailable,
)
from backend.msr_image.ftp_accounts import ftp_account_lookup
from backend.msr_image.minio_cache import is_not_found
from backend.msr_image.paths import cond_path, image_dir
from backend.msr_image.preview import to_preview
from backend.msr_image.single_flight import single_flight
from backend.msr_image.tiff_frames import FrameIndex, PageMissing, SeveralPages, TiffError
from ftp_handler.core import TransferTimeout

OnFile = Callable[[str, FetchedImage | None, str | None], None]

# Office-confirmed 2026-07-24: tools serve JPEG previews alongside TIFF
# originals, and the minio_pkl's mp_image_name columns reference BOTH — a
# jpeg-only filter makes the TIFFs invisible (13/39 "missing" in the first
# office smoke run).
_IMAGE_EXTS = (".jpeg", ".jpg", ".tif", ".tiff")


def _content_type(name: str) -> str:
    return "image/tiff" if name.lower().endswith((".tif", ".tiff")) else "image/jpeg"


def _test_config() -> ImageConfig:
    # Convenience for the tracked-template tests; real calls load env config.
    return load_config({})


# Per-image budget used to size a download job's host_timeout. Two RETRs per
# image (the image itself and its cond sidecar).
#
# office 확인 2026-08-10 (scripts.probes.measure_msr_image_ftp against a real tool):
# 0.20 s per image inside download_all at the configured concurrency, x2
# headroom. The previous 5.0 was reasoned from "multi-MB TIFFs" and ran 12x
# generous -- the images are small and the link is fast, so nearly the whole
# cost of a cold fetch is the LOGIN, not the transfer (94 ms of 133 ms).
#
# Being generous was never wrong output, only slow failure: this is a backstop,
# so an oversized one merely holds a genuinely stalled connection for minutes
# before giving up. Detecting a dead tool is ftp_timeout's job and was never
# affected by this number.
_SECONDS_PER_IMAGE = 0.4

# Default ceiling on that scaling for the PROXY transport only. The proxy host's
# uWSGI kills a request at harakiri=75s (ftp_handler/proxy/wsgi.ini), and one
# request carries a BATCH of up to request_batch specs -- so a budget above
# harakiri does not buy a longer download, it gets every spec in the batch
# killed at once. Staying under it means a job too big for the proxy degrades
# to ordinary per-host failures, which the frontend already retries per image.
# Raise this together with harakiri (both are office-side), never alone.
#
# What the cap actually costs, now that _SECONDS_PER_IMAGE is measured: at
# 0.4 s/image this ceiling is reached at ~150 images on one connection, where
# the old 5.0 hit it at 12. The cap stopped being the binding constraint on
# real jobs the moment the per-image number became real.
_PROXY_HOST_TIMEOUT_CAP = 60.0
_VIA_PROXY = system() == "Windows"

# The transport this process actually loaded, named so a log line can say it.
# Nothing at runtime can change it -- there is no env override and the branch
# above ran at import -- so the ONLY way to know which half of that branch a
# host took is for the adapter to report it. recipe_search already does (its
# _Transport.label); without this msr_image was the silent half, and a Phase 3
# host wrongly running the proxy looked exactly like one correctly running
# direct.
_TRANSPORT = "proxy (Windows)" if _VIA_PROXY else "direct"

_LOG = logging.getLogger(__name__)

# At import, not per call: this is a property of the HOST, fixed for the life
# of the process, and stating it once costs nothing on a busy gallery fan-out.
# It lands the moment data.py first resolves the office provider, so the
# evidence exists before any FTP is attempted -- which is the case that needed
# it, since a transport question is usually asked when nothing works.
_LOG.info("msr_image: FTP transport = %s (%s)", _TRANSPORT, system())


def _host_timeout(cfg: ImageConfig, images_per_connection: int = 1) -> float:
    """How long one connection may run before the fleet gives up on it.

    Leaving this at the library default was a live bug, not a tuning nit. The
    default is 60s (45s through the proxy) no matter how much work the
    connection was handed, so a warm job big enough to need longer was abandoned
    MID-TRANSFER -- and an abandoned worker keeps running, so its ``on_file``
    went on writing into the job registry and into the pairing state that
    ``download_all`` flushes once ``download()`` has returned. ftp_handler now
    gates the callback shut on abandonment, which stops the corruption; scaling
    the budget here is what stops the abandonment.

    ``ftp_host_timeout`` is the floor -- it covers a single fetch or a listing.
    Past that the budget grows with the files actually queued on the connection.
    Growing it does not weaken dead-tool detection: ``ftp_timeout`` bounds every
    socket op, so an offline tool still fails in seconds either way.

    The growth is capped, because the proxy transport has a hard ceiling its
    uWSGI enforces (see ``_PROXY_HOST_TIMEOUT_CAP``). ``ftp_host_timeout_max``
    overrides the cap on either transport; 0 means uncapped.
    """
    budget = max(cfg.ftp_host_timeout, _SECONDS_PER_IMAGE * max(1, images_per_connection))
    cap = cfg.ftp_host_timeout_max or (_PROXY_HOST_TIMEOUT_CAP if _VIA_PROXY else 0.0)
    # The floor wins over the cap: a cap below it would mean the operator asked
    # for two contradictory things, and shrinking a single fetch's budget is not
    # what a proxy-batch ceiling is for.
    return max(cfg.ftp_host_timeout, min(budget, cap)) if cap else budget


def _downloader(cfg: ImageConfig, images_per_connection: int = 1) -> FtpFleetDownloader:
    return FtpFleetDownloader(
        user=cfg.ftp_user,
        password=cfg.ftp_password,
        port=cfg.ftp_port,
        connect_timeout=cfg.ftp_timeout,
        encoding=cfg.ftp_encoding,
        host_timeout=_host_timeout(cfg, images_per_connection),
    )


# ── VeritySEM: which folder holds this run ──────────────────────────────────


def _verity_doc(msr: str) -> dict[str, Any]:
    """What the measurement's own meas_hist document says about its folder."""
    # Lazy: only AMAT images need OpenSearch; Hitachi stays pure FTP.
    from backend.ebeam._office_meas_hist import AMAT_INDEX, fetch_hits, msr_clause, text

    fields = ("eqp_id", "class_name", "minio_msr", "verity_report_dir")
    query = {"bool": {"filter": [msr_clause([msr])]}}
    docs = fetch_hits(AMAT_INDEX["veritysem"], query, 1, source=list(fields))
    if not docs:
        raise ImageNotFound(f"no VeritySEM measurement: {msr}")
    return {field: text(docs[0].get(field)) for field in fields}


def _list_paths(cfg: ImageConfig, eqp_ip: str, listing: ListDir) -> list[str]:
    account = ftp_account_lookup(cfg)
    report = _downloader(cfg).list_dirs(
        [HostSpec(eqp_ip, listings=[listing], **account(eqp_ip))]
    )
    if report.failures:  # dead host, auth, or the one listing dir failed
        raise SourceUnavailable(
            f"tool listing failed via {_TRANSPORT}: {report.failures[0].error}"
        )
    return [p for found in report.listings for p in found.paths]


# Cached apart from _verity_dir: a run whose folder is not found anywhere asks
# again for every image, and the whole KLA file is read for two header lines.
@lru_cache(maxsize=1024)
def _kla_class(minio_msr: str) -> str:
    from minio_handler import MinioObject

    try:
        kla = MinioObject().get(minio_msr.lstrip("/"))
    except Exception as exc:
        if is_not_found(exc):
            raise ImageNotFound("the measurement's KLA file has expired") from exc
        raise SourceUnavailable(f"the KLA file could not be read: {exc}") from exc
    return amat.kla_class_path(kla)


# Cached because every image of a run asks, and each answer costs a search plus
# an FTP listing. A failure is not cached (lru_cache keeps returns only).
@lru_cache(maxsize=1024)
def _verity_dir(eqp_ip: str, eqp_id: str, output_path: str, msr: str) -> str:
    doc = _verity_doc(msr)
    if doc["eqp_id"] != eqp_id:
        raise ImageNotFound(f"{msr} was not measured on {eqp_id}")
    prefix = amat.verity_run_prefix(doc["minio_msr"])

    def run_dir(images: str) -> str:
        try:
            listed = _list_paths(load_config(), eqp_ip, ListDir(images, f"{prefix}*"))
        except SourceUnavailable as exc:
            if "error_perm: 550" in str(exc):  # the tool answered: no such folder
                raise ImageNotFound(f"no image folder on the tool: {images}") from exc
            raise
        return f"{images}/{amat.pick_run_dir(listed, prefix)}"

    if doc["verity_report_dir"]:
        return run_dir(amat.verity_images_beside(output_path, doc["verity_report_dir"]))
    # A document from before that field. A tool that does not answer is neither
    # of these two errors, so it never sends us to the second folder.
    try:
        return run_dir(amat.verity_images_dir(output_path, doc["class_name"]))
    except (ImageNotFound, InvalidLocator):
        restored = _kla_class(doc["minio_msr"])
        if restored == doc["class_name"]:
            raise
        return run_dir(amat.verity_images_dir(output_path, restored))


def _source(eqp_ip: str, class_name: str, msr: str) -> tuple[str, bool]:
    """``(folder on the tool, whether images there have a cond sidecar)``.

    ``class_name`` is the family name for an AMAT tool (amat.resolve_class).
    """
    if class_name != "veritysem":
        return image_dir(class_name, msr), True
    row = amat.family_row(eqp_ip, "veritysem")
    where = (eqp_ip, row["eqp_id"], row.get("output_path") or "", msr)
    # A gallery's first images arrive together; one of them does the lookup.
    return single_flight(f"verity_dir/{'/'.join(where)}", lambda: _verity_dir(*where)), False


# ── Provision: one page out of a wafer TIFF ─────────────────────────────────

# One range read through the proxy must finish before its uWSGI harakiri (75s).
_RANGE_DEADLINE = 45.0

# A job gives up on the data host after this many images in a row failed on the
# connection. One dropped read is not a dead host: the next one reconnects.
_HOST_FAILURES = 3

# Seconds one image request may spend finding its page in a TIFF nobody has
# opened yet. Past it the answer is a 503 the browser retries, and the retry
# goes on from there. The warm job has no such limit.
_WALK_BUDGET = 20.0


# ponytail: per process, so each uWSGI worker walks a TIFF's page chain once.
# Keep the offsets in the shared cache if that walk proves slow at the office.
@lru_cache(maxsize=64)
def _frame_index(data_ip: str, path: str) -> FrameIndex:
    return FrameIndex()


def _data_client(cfg: ImageConfig, row: Mapping[str, Any]) -> FtpClient:
    amat.provision_data_ip(row)  # confirmed, or a 503
    # The FTP 접속 screen logs in to the same host; one rule picks the account.
    tool = resolve_tool([row], "provision", row["fab_name"], row["eqp_id"], cfg, role="data")
    return FtpClient(
        host=tool.host,
        user=tool.user,
        password=tool.password,
        port=tool.port,
        timeout=tool.timeout,
        encoding=tool.encoding,
    )


_DENIED = (b"denied", b"permission", b"access", b"not allowed", *(
    word.encode(charset) for word in ("거부", "권한") for charset in ("utf-8", "cp949")))


def _says_missing(exc: Exception) -> bool:
    """A 550 that is not about access rights. A refusal in the host's own charset
    arrives as a decode error that still holds the raw reply, or, read as latin-1,
    as the same bytes one character each."""
    raw = getattr(exc, "object", None)
    said = [raw] if isinstance(raw, bytes) else [
        str(exc).encode(), str(exc).encode("latin-1", "replace")]
    return said[0].startswith(b"550") and not any(word in s.lower() for s in said for word in _DENIED)


def list_site_images(
    eqp_ip: str, msr: str, sequence: int, _config: ImageConfig | None = None
) -> list[str]:
    """The TIFFs in the image folder of one measured row (amat.provision_site_dir)."""
    cfg = _config or load_config()
    row = amat.family_row(eqp_ip, "provision")
    folder = amat.provision_site_dir(row, msr, sequence)
    try:
        with _data_client(cfg, row) as ftp:
            found = ftp.list_details(folder, deadline=_RANGE_DEADLINE)
    except (*all_errors, TransferTimeout, UnicodeError) as exc:
        if isinstance(exc, (error_perm, UnicodeError)) and _says_missing(exc):
            raise ImageNotFound(f"no image folder on the data host: {folder}") from exc
        raise SourceUnavailable(f"data host listing failed via {_TRANSPORT}: {exc}") from exc
    tiffs = [
        f.name for f in found
        if not f.is_dir and f.name.lower().endswith((".tif", ".tiff")) and not f.name.startswith(".")
    ]
    # One site held 271 (office 확인 2026-12-29): 2 before 10.
    tiffs.sort(key=lambda name: [int(t) if t.isdecimal() else t.lower() for t in re.split(r"(\d+)", name)])
    return [site_tiff_name(name, sequence, folder) for name in tiffs]


def _fetch_frame(
    ftp: FtpClient, row: Mapping[str, Any], msr: str, name: str, budget: float | None = None
) -> FetchedImage:
    data_ip = amat.provision_data_ip(row)
    site = parse_site_tiff(name)
    if site:
        # The file is the image. Nothing says which page to show if it has several
        # (IMAGELIST is not a page number), so such a file is refused.
        tiff, image_id = site[0], 1
        paths = [amat.provision_site_tiff(row, msr, site)]
    else:
        tiff, image_id = amat.require_frame(name)
        paths = amat.provision_tiff_paths(row, tiff)
    # Always in this order, so one name always means one file. A tool that uses
    # the second folder costs a refused read per image until the office check
    # settles which one it is. Only a plain "no such file" on the first read
    # moves on; any other trouble must not switch to a namesake.
    for path in paths:
        index = _frame_index(data_ip, path)
        opened = index.known

        def read(offset: int, length: int, path: str = path) -> bytes:
            nonlocal opened
            data = ftp.read_range(path, offset, length, deadline=_RANGE_DEADLINE)
            opened = True
            return data

        try:
            page = index.extract(read, image_id, budget, only=site is not None)
        except SeveralPages as exc:
            raise ImageNotFound(f"{tiff} has several pages and nothing says which one to show") from exc
        except PageMissing as exc:
            raise ImageNotFound(f"{tiff} has no image {image_id}") from exc
        except TiffError as exc:
            raise SourceUnavailable(f"{tiff} is unreadable: {exc}") from exc
        except (error_perm, UnicodeError) as exc:
            if not opened and _says_missing(exc):
                continue
            raise SourceUnavailable(f"data host refused a range read: {exc}") from exc
        frame = to_preview(FetchedImage(page, "image/tiff", None))
        if frame.content_type != "image/webp":  # to_preview hands failures back
            raise SourceUnavailable(f"{tiff} image {image_id} could not be converted")
        return frame
    raise ImageNotFound(f"TIFF not found on the data host: {tiff}")


def _provision_download(cfg, row, msr: str, names: list[str], on_file: OnFile) -> None:
    """One connection, pages in file order: the page chain is walked once and
    progress is reported from the first page on."""
    if not names:
        return  # all cached already, or an old pickle: no reason to log in

    def page_order(name: str) -> tuple[str, int]:
        return parse_frame_name(name) or (name, 0)

    ordered = sorted(names, key=page_order)
    in_a_row, dead = 0, ""  # dead: the host, not one image, is the problem
    with _data_client(cfg, row) as ftp:
        for name in ordered:
            fetched, error = None, dead
            if not dead:
                try:
                    fetched = _fetch_frame(ftp, row, msr, name)
                    in_a_row = 0
                except MsrImageError as exc:
                    error = str(exc)
                except (*all_errors, TransferTimeout, UnicodeError) as exc:
                    error = f"connection failed via {_TRANSPORT}: {exc}"
                    in_a_row += 1
                    dead = error if in_a_row >= _HOST_FAILURES else ""
            try:
                on_file(name, fetched, error or None)
            except Exception as exc:  # noqa: BLE001 -- e.g. one refused cache write
                if fetched is None:
                    raise
                on_file(name, None, f"could not be stored: {exc}")


def list_images(eqp_ip, class_name, msr, _config: ImageConfig | None = None) -> list[str]:
    cfg = _config or load_config()
    if class_name == "provision":
        # The TIFF folder is shared by every wafer; only the measurement file
        # says which pages are this run's. A run with a folder per row names none
        # here: it can have 120,000 rows, so each is listed when it is looked at.
        return amat.row_image_names(eqp_ip, msr)
    directory, _ = _source(eqp_ip, class_name, msr)
    # Listing paths are FULL remote paths (ftp_handler normalizes NLST output
    # to paths RETR accepts). The contract here is BASENAMES — the frontend
    # sends the basename back as `name`, and fetch_image rebuilds the full
    # path. So basename them here.
    #
    # The dot check is NOT tidiness (office 확인 2026-08-10). Each image's cond
    # sidecar lives in a hidden DIRECTORY named after it — `foo.jpeg`'s cond is
    # `.foo.jpeg/cond.txt` (see cond_path in ../paths.py). That directory ends
    # in `.jpeg` too, so an extension filter alone hands it back as an image,
    # and the first RETR against it gets a 550 the adapter reports as
    # ImageNotFound. Every image in a real folder has one, so this doubled the
    # listing and made every other entry unfetchable.
    return [
        PurePosixPath(p).name
        for p in _list_paths(cfg, eqp_ip, ListDir(directory))
        if p.lower().endswith(_IMAGE_EXTS) and not PurePosixPath(p).name.startswith(".")
    ]


def _image_error(report, img: str) -> str:
    # Prefer the per-file failure; fall back to the host-level one
    # (connect/login failures carry remote_path=None).
    for f in report.failures:
        if f.remote_path == img:
            return f.error
    for f in report.failures:
        if f.remote_path is None:
            return f.error
    return "unknown"


def fetch_image(locator: ImageLocator, _config: ImageConfig | None = None) -> FetchedImage:
    cfg = _config or load_config()
    if locator.class_name == "provision":
        row = amat.family_row(locator.eqp_ip, "provision")
        try:
            with _data_client(cfg, row) as ftp:
                return _fetch_frame(ftp, row, locator.msr, locator.name, _WALK_BUDGET)
        except (*all_errors, TransferTimeout, UnicodeError) as exc:
            raise SourceUnavailable(f"data host fetch failed via {_TRANSPORT}: {exc}") from exc
    directory, has_cond = _source(locator.eqp_ip, locator.class_name, locator.msr)
    img = f"{directory}/{locator.name}"
    # One image, one tool: the per-run closure has nothing to amortize here,
    # and the roster read behind it is TTL-cached across calls anyway.
    account = ftp_account_lookup(cfg)(locator.eqp_ip)
    report = _downloader(cfg).download(
        [HostSpec(locator.eqp_ip, files=[img, cond_path(img)] if has_cond else [img], **account)]
    )
    data = {f.remote_path: f.data for f in report.files}
    if img not in data:
        err = _image_error(report, img)
        # ftp_handler formats per-file failures as "<ExcName>: <msg>", so a 550
        # from the tool surfaces as "error_perm: ..." -> the file is not there.
        if err.startswith("error_perm"):
            raise ImageNotFound(f"image not found: {locator.name}")
        raise SourceUnavailable(f"tool fetch failed via {_TRANSPORT}: {err}")
    cond_bytes = data.get(cond_path(img))
    cond = cond_bytes.decode("utf-8", errors="replace") if cond_bytes is not None else None
    return FetchedImage(data[img], _content_type(locator.name), cond)


def download_all(eqp_ip, class_name, msr, names, on_file: OnFile, concurrency=6, _config=None) -> None:
    """One fleet call fans the files out over n connections to the one tool:
    ftp_handler runs each HostSpec on its own connection, so n same-host specs
    replace the old bounded ThreadPool of FtpClient logins. Progress is
    reported per image via on_file; the caller (the job worker) writes to
    cache and counts."""
    cfg = _config or load_config()
    if class_name == "provision":
        _provision_download(cfg, amat.family_row(eqp_ip, "provision"), msr, names, on_file)
        return
    directory, has_cond = _source(eqp_ip, class_name, msr)
    n = max(1, min(concurrency, cfg.ftp_concurrency))
    chunks = [c for c in (names[i::n] for i in range(n)) if c]
    # The busiest connection is what the per-host budget has to cover.
    per_connection = max((len(c) for c in chunks), default=1)

    account = ftp_account_lookup(cfg)(eqp_ip)
    specs: list[HostSpec] = []
    name_of_image: dict[str, str] = {}
    image_of_cond: dict[str, str] = {}
    chunk_of: dict[str, int] = {}
    for idx, chunk in enumerate(chunks):
        files: list[str] = []
        for name in chunk:
            img = f"{directory}/{name}"
            files += [img, cond_path(img)] if has_cond else [img]
            name_of_image[img] = name
            image_of_cond[cond_path(img)] = img
            chunk_of[img] = chunk_of[cond_path(img)] = idx
        # One resolver for the whole run: every chunk is the same tool, and the
        # lookup behind it reads the sem_list roster (see ftp_account_lookup).
        specs.append(HostSpec(eqp_ip, files=files, **account))

    # Streamed pairing keeps RAM flat and progress live. Each chunk is one
    # connection fetching [img1, cond1, img2, cond2, ...] in order, so an image
    # is emitted the moment its cond arrives — or, when the cond RETR failed
    # and thus never calls back, the moment the NEXT image on the same
    # connection proves the cond phase is over. Leftovers flush after the call.
    pending: dict[int, tuple[str, bytes]] = {}  # chunk idx -> (image path, bytes)
    done: set[str] = set()  # image paths already reported to on_file

    def emit(img: str, data: bytes, cond_bytes: bytes | None) -> None:
        done.add(img)
        cond = cond_bytes.decode("utf-8", errors="replace") if cond_bytes is not None else None
        name = name_of_image[img]
        on_file(name, FetchedImage(data, _content_type(name), cond), None)

    def stream(_host: str, remote_path: str, data: bytes) -> None:
        idx = chunk_of[remote_path]
        prev = pending.pop(idx, None)
        if remote_path in name_of_image:  # an image arrived
            if prev is not None:
                emit(prev[0], prev[1], None)  # its cond never called back
            pending[idx] = (remote_path, data)
        elif prev is not None:  # a cond arrived
            if prev[0] == image_of_cond[remote_path]:
                emit(prev[0], prev[1], data)
            else:  # cond of a failed image; keep waiting for prev's own cond
                pending[idx] = prev

    report = _downloader(cfg, per_connection).download(specs, on_file=stream)

    for img, data in pending.values():  # last image per chunk, cond missing
        emit(img, data, None)
    errors = {f.remote_path: f.error for f in report.failures if f.remote_path}
    host_error = next((f.error for f in report.failures if f.remote_path is None), None)
    for name in names:
        img = f"{directory}/{name}"
        if img in done:
            continue
        err = errors.get(img)
        on_file(
            name,
            None,
            err or f"connection failed via {_TRANSPORT}: {host_error or 'unknown'}",
        )


if __name__ == "__main__":
    # Standalone smoke test — run FROM THE REPO ROOT with:
    #     .venv/bin/python -m backend.msr_image.providers.office
    # Cross-checks the FTP listing against the minio_pkl ground truth: the
    # pickle's df_result_data carries "mp_image_name NN" columns naming every
    # image the run produced, while list_images() reports what the tool's FTP
    # dir actually serves. The request path stays pure FTP — OpenSearch/MinIO
    # are imported HERE only, to find a real (msr, class, eqp_ip) to probe.
    # AMAT first: up to 3 tools per family, one image each, straight from the
    # tool. Names come from the measurement file, as on the screen.
    from backend.ebeam._office_meas_hist import ALL_INDICES, AMAT_INDEX, search, text
    from minio_handler import MinioObject

    for probe_family, probe_index in AMAT_INDEX.items():
        probe_body = {
            "query": {"exists": {"field": "minio_pkl"}},
            "sort": [{"timestamp": "desc"}],
            "size": 200,
        }
        found = search(probe_index).search_raw(probe_body).get("hits", {}).get("hits", [])
        by_tool = {h["_source"].get("eqp_id"): h["_source"] for h in reversed(found)}
        for doc in list(by_tool.values())[-3:]:
            try:
                probe_ip, probe_msr = text(doc.get("eqp_ip")), text(doc.get("msr"))
                in_file = amat.row_image_names(probe_ip, probe_msr)
                if not in_file and probe_family == "provision":
                    try:
                        run, sites = amat.site_folders(probe_ip, probe_msr)
                    except ImageNotFound:
                        pass  # neither names nor folders; reported below
                    else:
                        probe_seq = min(sites)
                        print(f"provision: {run!r} + {sites[probe_seq]!r}")
                        probe_row = amat.family_row(probe_ip, "provision")
                        print(f"  folder {amat.provision_site_dir(probe_row, probe_msr, probe_seq)}")
                        in_file = list_site_images(probe_ip, probe_msr, probe_seq)
                        print(f"  {len(in_file)} TIFFs {in_file[:3]}")
                if not in_file:
                    print(f"{probe_family}: CHECK -- no image name in the pickle (loaded before the patch?)")
                    continue
                got = fetch_image(ImageLocator(probe_ip, probe_family, probe_msr, in_file[-1]))
                line = f"{len(in_file)} names, last one {len(got.data)} bytes {got.content_type}"
                if probe_family == "veritysem":
                    on_tool = set(list_images(probe_ip, probe_family, probe_msr))
                    line += f", {len(set(in_file) - on_tool)} names not on tool"
                    line += f"\n  folder {_source(probe_ip, probe_family, probe_msr)[0]}"
                    for key in ("verity_report_dir", "class_name", "verity_image_only"):
                        line += f"\n  {key} = {doc.get(key)!r}"
                    try:
                        line += f"\n  KLA header = {_kla_class(text(doc.get('minio_msr')))!r}"
                    except MsrImageError as exc:
                        line += f"\n  KLA header: CHECK -- {exc}"
                print(f"{probe_family}: OK -- {line}")
            except Exception as exc:  # noqa: BLE001 -- one tool must not end the smoke run
                print(f"{probe_family}: FAIL -- {type(exc).__name__}: {exc}")

    body = {
        "query": {"bool": {"filter": [
            {"exists": {"field": "minio_pkl"}},
            {"exists": {"field": "eqp_ip"}},
        ]}},
        "sort": [{"timestamp": "desc"}],
        "size": 1,
    }
    hits = search(ALL_INDICES).search_raw(body).get("hits", {}).get("hits", [])
    if not hits:
        raise SystemExit("no meas_hist doc with minio_pkl + eqp_ip — check ingestion")
    src = hits[0].get("_source", {})
    probe_msr = text(src.get("msr"))
    probe_class = text(src.get("class_name"))
    probe_ip = text(src.get("eqp_ip"))
    print(f"probe msr: {probe_msr!r}  class: {probe_class!r}  eqp_ip: {probe_ip!r}")
    print(f"ftp dir  : {image_dir(probe_class, probe_msr)!r}")

    payload = MinioObject().get_pickle(text(src.get("minio_pkl")).lstrip("/"))
    df = payload.get("df_result_data")
    records = df.to_dict(orient="records") if hasattr(df, "to_dict") else list(df or [])
    expected = {
        str(v).strip()
        for rec in records
        for col, v in rec.items()
        if str(col).lower().startswith("mp_image_name")
        and v is not None and str(v).strip() not in ("", "None", "nan")
    }
    listed = set(list_images(probe_ip, probe_class, probe_msr))
    print(f"pickle names: {len(expected)}   ftp names: {len(listed)}")

    # Tolerate case differences; a pickle name may also omit the extension,
    # so fall back to matching the listed file's stem.
    by_name = {n.lower(): n for n in listed}
    by_stem = {PurePosixPath(n).name.lower().rsplit(".", 1)[0]: n for n in sorted(listed)}
    matched = {by_name.get(e.lower()) or by_stem.get(e.lower()) for e in expected}
    matched.discard(None)
    missing = sorted(e for e in expected if e.lower() not in by_name and e.lower() not in by_stem)
    extra = sorted(listed - matched)
    print(f"matched: {len(matched)}")
    if missing:
        print(f"MISSING on tool ({len(missing)}): {missing[:10]}{' …' if len(missing) > 10 else ''}")
    if extra:
        print(f"extra on tool, not in pickle (usually fine): {len(extra)}")

    probe_name = min(matched, default=None) or min(listed, default=None)
    if probe_name is None:
        raise SystemExit("tool dir has no images to fetch")
    fetched = fetch_image(ImageLocator(probe_ip, probe_class, probe_msr, probe_name))
    print(f"fetch_image({probe_name!r}): {len(fetched.data)} bytes, cond={'yes' if fetched.cond else 'none'}")
    print("smoke:", "OK" if not missing else f"CHECK — {len(missing)} pickle names not on tool FTP")
