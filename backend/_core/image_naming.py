"""Image-name facts that more than one feature has to agree on.

A PROTOCOL fact lives here, not a preference: these are things the tools do,
so every backend that reads tool filenames must read them the same way. Three
features had their own copy of the suffix tuple until 2026-08-09 — msr_file's
``_MP_IMAGE_SUFFIXES``, msr_image's ``_STEM_SUFFIXES`` and recipe_search's
``KNOWN_STEM_SUFFIXES``. Nothing breaks when copies disagree; they just
disagree, and recipe_search starts discovering images the other two refuse to
name.
"""

from __future__ import annotations

import hashlib
import re

# The stem suffixes HV-SEM tools append when ONE targeting point is shot as
# several images: IMMS0001-U.jpeg / -T / -M / -L, and the same on MSR result
# images (S04_M0004-01MP-U.jpeg). user-confirmed 2026-08-08.
#
# ORDER IS PART OF THE FACT. The pickle's mp_image_name 01..NN columns list
# them in this order, and consumers rank by it.
#
# The list is OPEN, not a filter: matching code accepts any "-{suffix}" after
# the stem and ranks unknown letters after these, so a fifth suffix appearing
# on a tool is still discovered. Add it here — in one place — once the office
# confirms one, and the mocks and the reader learn it together.
HV_SEM_STEM_SUFFIXES: tuple[str, ...] = ("U", "T", "M", "L")


# Provision keeps every image of a wafer as pages of ONE TIFF, so a file name
# alone does not name an image. The pickle carries (TIFF 파일명, 이미지 ID) pairs
# and the app passes them around as one opaque name, "wafer.tif#12.webp" -- WebP
# because that is what a frame is served as. The ID is the 1-BASED page number (office 확인 2026-12-23: three TIFFs of 840/640/640
# pages, CSV ids exactly 1..N, no id tag inside the file).
_FRAME_NAME = re.compile(r"(?P<tiff>.*\.tiff?)#(?P<id>[1-9][0-9]*)\.webp", re.IGNORECASE)


def frame_name(tiff: str, image_id: int) -> str:
    return f"{tiff}#{image_id}.webp"


def parse_frame_name(name: str) -> tuple[str, int] | None:
    """``(TIFF 파일명, 1-based page)``, or None when ``name`` is not a frame."""
    match = _FRAME_NAME.fullmatch(name)
    return (match["tiff"], int(match["id"])) if match else None


# A Provision run may instead keep one folder of TIFFs per measured row. The pickle
# then names the folder, not the files, and equal file names can sit in several
# folders, so the app's name carries the row and a tag of the folder:
# "top.tif@12-3f9a1c2b.webp" is top.tif in the folder of sequence 12. The number is
# NOT a page. The tag is there because a run can be loaded again with another folder
# for the same row: every cache keys on the name, so the old pictures must not
# answer to the new one.
_SITE_TIFF = re.compile(
    r"(?P<tiff>.*\.tiff?)@(?P<sequence>[0-9]+)-(?P<tag>[0-9a-f]{8})\.webp", re.IGNORECASE)


def folder_tag(folder: str) -> str:
    return hashlib.sha1(folder.encode()).hexdigest()[:8]


def site_tiff_name(tiff: str, sequence: int, folder: str) -> str:
    return f"{tiff}@{sequence}-{folder_tag(folder)}.webp"


def parse_site_tiff(name: str) -> tuple[str, int, str] | None:
    """``(TIFF 파일명, sequence, folder tag)``, or None when ``name`` is not a site TIFF."""
    match = _SITE_TIFF.fullmatch(name)
    return (match["tiff"], int(match["sequence"]), match["tag"].lower()) if match else None
