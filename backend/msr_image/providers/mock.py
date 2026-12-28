"""Offline byte source: deterministic SVG placeholders + synthetic listing/cond.

Seeded from the locator so the same MSR always yields the same gallery. Lets the
whole flow (list → serve → cond → download-all → cache → purge) run with no tool,
no OpenSearch, no MinIO.

Office counterpart — schema of record: `docs/datatables/hitachi/msr_image_ftp.txt`.
Measurement images are NOT in any database: they live only on the TOOL'S OWN FTP
server, and the backend opens a session to it per request.

    dir   /HITACHI/DEVICE/HD/{class_name}/images/{msr}
    image {dir}/{name}
    cond  {dir}/.{name}/cond.txt      ← hidden per-image sidecar, a DOT-PREFIXED
                                        FOLDER containing cond.txt, not a file

Names here are ASCII only. The real tools also hold a few filenames made of
corrupted bytes, valid in neither utf-8 nor cp949 (office 확인 2026-10-14);
under the default utf-8 one of them fails the whole listing, which is what
SKEWNONO_TOOL_FTP_ENCODING=latin-1 is for. That lives in ftplib's decoding, a
layer this mock never reaches, so the loopback-FTP suite in flask_modules
(tests/test_ftp_encoding.py) covers it instead.

`class_name` and `msr` come from the parent meas_hist doc. Extensions are
.jpeg/.jpg/.tif/.tiff — tools serve JPEG previews alongside TIFF originals and
the pickle's mp_image_name columns reference BOTH, so a jpeg-only filter makes
every TIFF invisible (13 of 39 "missing" on the first office run). `list_images`
below keeps that split alive at home for the same reason.

Transport is chosen at import time by platform: the office Windows PC cannot
open FTP to tools directly and routes through an HTTP proxy, while the Linux
cloud deploy downloads directly. Both expose the same surface, so only the
import line differs.

AMAT images live elsewhere (office 확인 2026-12-23; ../amat.py and
docs/datatables/{veritysem,provision}/): VeritySEM JPEGs in a per-run folder on
the tool, Provision frames as pages of a several-GB wafer TIFF on the data host.
The VeritySEM folder is `Images` beside the document's `verity_report_dir`; only
newly collected documents have that field, and the rest go by `class_name`, then by
the original KLA header (user-confirmed 2026-12-28).
Here both list exactly the names msr_file's mock put in the rows, no folder
search or TIFF read happens, and every image is found.

A Provision row with an ``image_site_path`` names no image; its folder on the data
host is listed when the row is looked at (user-confirmed 2026-12-29). One real site
held 271 TIFFs (office 확인 2026-12-29), so every fifth one here does. Fabricated
(OFFICE-VERIFY): the other counts, the names, and that each TIFF holds one page.

SECURITY, and the reason `paths.validate_*` exists: the backend connects to
whatever IP the client sends, making the eqp_ip check an SSRF guard, and
class_name/msr/name are interpolated into both an FTP path and a filesystem
cache key — so a `/` or `..` escapes both. That validation is phase-independent
and runs at home too.
"""

import hashlib
from collections.abc import Callable

from backend._core.cond_cursor import FRAME, format_cursor_info
from backend._core.image_naming import HV_SEM_STEM_SUFFIXES, parse_site_tiff, site_tiff_name
from backend.msr_image import amat
from backend.msr_image.contracts import FetchedImage, ImageLocator
from backend.msr_image.errors import ImageNotFound

OnFile = Callable[[str, FetchedImage | None, str | None], None]


def _seed(*parts: str) -> int:
    return int(hashlib.md5("|".join(parts).encode()).hexdigest(), 16)


# Tools shoot one targeting point as several files, e.g.
# S04_M0004-01MP-U.jpeg / -T / -M / -L. The set is a protocol fact shared with
# msr_file and recipe_search — see _core/image_naming.py.
_STEM_SUFFIXES = HV_SEM_STEM_SUFFIXES


def list_images(eqp_ip: str, class_name: str, msr: str) -> list[str]:
    if class_name in amat.FAMILIES:  # what the route sends for an AMAT tool
        return amat.row_image_names(eqp_ip, msr)
    count = 3 + _seed(eqp_ip, class_name, msr) % 6  # 3..8 shots
    # Office tools serve JPEG previews alongside TIFF originals (confirmed
    # 2026-07-24) — every 4th shot is a .tif so the frontend's no-preview
    # fallback stays exercised at home. Every 3rd shot expands to an HV-SEM
    # suffixed pair (2026-08-08) so suffixed names exist in the home listing;
    # the request path treats names as opaque either way.
    #
    # Deliberately absent: the hidden `.{name}` cond sidecar DIRECTORIES that a
    # real tool's listing carries (office 확인 2026-08-10). This function stands
    # in for the whole provider, so it returns POST-filter names — what
    # list_images promises its caller — and the office adapter is the only place
    # that ever sees a raw listing. The filter those entries defeat is pinned
    # instead by tests/test_office_template.py, whose fake listing does carry
    # them; it has to, because they end in `.jpeg` and an extension-only filter
    # hands them back as images that then 550 on RETR.
    names: list[str] = []
    for i in range(1, count + 1):
        ext = "tif" if i % 4 == 0 else "jpeg"
        if i % 3 == 0:
            names += [f"{msr}_shot{i:02d}-{s}.{ext}" for s in _STEM_SUFFIXES[:2]]
            # One sub-position under BOTH renditions, uppercase .TIF spelling —
            # a jpeg-suffixed shot also lists its TIFF original (user-confirmed
            # 2026-08-24 via the pickle's 4-image U/U/L/L row; presence in the
            # FTP listing follows, since the pickle references what the tool
            # serves). Keeps the frontend's extension-disambiguated variant
            # labels exercised at home.
            if ext == "jpeg":
                names.append(f"{msr}_shot{i:02d}-{_STEM_SUFFIXES[0]}.TIF")
        else:
            names.append(f"{msr}_shot{i:02d}.{ext}")
    return names


def list_site_images(eqp_ip: str, msr: str, sequence: int) -> list[str]:
    folder = amat.provision_site_dir(amat.family_row(eqp_ip, "provision"), msr, sequence)
    seed = _seed(folder)
    count = 271 if seed % 5 == 0 else 1 + seed % 4
    site = folder.rsplit("/", 1)[-1]
    return [site_tiff_name(f"{site}_{n}.tif", sequence, folder) for n in range(1, count + 1)]


def _svg(locator: ImageLocator) -> bytes:
    hue = _seed(locator.name) % 360
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240">'
        f'<rect width="240" height="240" fill="hsl({hue},60%,45%)"/>'
        f'<text x="12" y="128" fill="white" font-size="14">{locator.msr}</text>'
        f'<text x="12" y="150" fill="white" font-size="12">{locator.name}</text>'
        f"</svg>"
    ).encode()


def _cond(locator: ImageLocator) -> str:
    """A cond.txt body in the tool's own shape: a ``#`` header, then one
    ``key<TAB>value`` line each, units INSIDE the value ("500 V") — the layout
    of the office sample (docs/datatables/hitachi/recipe_idp.txt, office 확인
    2026-06-08) and the key vocabulary of recipe_search/providers/mock.py's
    ``_COND_KEYS_SEM``.

    Pixel and !Cursor_info are user-confirmed (2026-09-03). A measurement
    sidecar has NO ``Scope`` line (user-confirmed 2026-06-08, the
    auto_recipe_creator align work infers OM/SEM from the other keys), so
    none is written. OFFICE-VERIFY: which beam keys a MEASUREMENT sidecar
    carries, and in what order — the confirmed sample is a recipe align image.
    """
    s = _seed(locator.name)
    centre = FRAME // 2
    crosshair = (centre + s % 400 - 200, centre + (s // 7) % 400 - 200)
    # Both sizes: at 512 px the old Pixel x 10 divisor and the real 5120 frame
    # agree, which is how the half-scale bug hid until 2026-10-29.
    pixel = 1024 if s % 2 else 512
    return "\n".join((
        "# Observation condition",
        f"Accelerating_voltage\t{500 + (s % 5) * 100} V",
        f"Probe_current\t{8 + s % 5} pA",
        f"Magnification\t{30000 + s % 40000}",
        f"Pixel\t{pixel},{pixel}",
        f"!Cursor_info\t{format_cursor_info(crosshair, None)}",
    ))


def _frame_webp(locator: ImageLocator, caption: str) -> bytes:
    """A real WebP: a Provision page is WebP by the time the adapter returns it."""
    from io import BytesIO

    from PIL import Image, ImageDraw

    im = Image.new("L", (240, 240), 60 + _seed(locator.name) % 120)
    ImageDraw.Draw(im).text((12, 112), f"{locator.msr}\n{caption}", fill=255)
    out = BytesIO()
    im.save(out, "WEBP")
    return out.getvalue()


def fetch_image(locator: ImageLocator) -> FetchedImage:
    if locator.class_name in amat.FAMILIES:  # neither family has a cond sidecar
        if locator.class_name == "provision":
            site = parse_site_tiff(locator.name)
            if site and locator.name not in list_site_images(locator.eqp_ip, locator.msr, site[1]):
                raise ImageNotFound(f"no such TIFF at sequence {site[1]}: {site[0]}")
            caption = site[0] if site else f"ID {amat.require_frame(locator.name)[1]}"
            return FetchedImage(_frame_webp(locator, caption), "image/webp", None)
        return FetchedImage(_svg(locator), "image/svg+xml", None)
    # Bytes are always the SVG placeholder, but .tif names carry image/tiff so
    # the frontend's TIFF download-fallback path is reachable offline.
    if locator.name.lower().endswith((".tif", ".tiff")):
        return FetchedImage(_svg(locator), "image/tiff", _cond(locator))
    return FetchedImage(_svg(locator), "image/svg+xml", _cond(locator))


def download_all(
    eqp_ip: str,
    class_name: str,
    msr: str,
    names: list[str],
    on_file: OnFile,
    concurrency: int = 6,
) -> None:
    # Mock is CPU-only; no need for a pool. Match the office callback contract.
    for name in names:
        loc = ImageLocator(eqp_ip, class_name, msr, name)
        on_file(name, fetch_image(loc), None)
