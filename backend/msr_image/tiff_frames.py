"""One page out of a multi-page TIFF, reading only the bytes that page needs.

A Provision TIFF holds a whole wafer (840 pages, several GB), so it is never
downloaded or held whole. ``FrameIndex.extract`` walks the page chain with small
range reads, then rebuilds the one requested page as a small standalone TIFF
that Pillow opens like any other. (Pillow cannot be pointed at the big file
itself: for a compressed page it reads everything up to the end.) PURE over ``read(offset, length)``: no FTP
here.

Pages are 1-based. A page the file does not have is ``PageMissing``; no other
page is ever returned in its place.
"""

import struct
import threading
import time
from collections.abc import Callable

ReadAt = Callable[[int, int], bytes]

# Page headers are read in blocks this size, so a file that keeps them side by
# side costs one read per few hundred pages.
_BLOCK = 64 * 1024
# A SEM frame is at most 5120 x 5120 x 16 bit = 50 MB uncompressed.
_MAX_FRAME_BYTES = 128 * 1024 * 1024
_MAX_VALUE_BYTES = 1024 * 1024
_MAX_ENTRIES = 1024
_MAX_SEGMENTS = 64 * 1024  # strips or tiles; one row per strip needs 5120
_KEEP_SECONDS = 300.0
_BROKEN_SECONDS = 30.0

_TYPE_SIZE = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8,
              13: 4, 16: 8, 17: 8, 18: 8}
_INT_FORMAT = {1: "B", 3: "H", 4: "I", 13: "I", 16: "Q", 18: "Q"}

# What decoding the pixels needs. Vendor tags and sub-IFD pointers are dropped:
# their offsets point back into the original file.
_KEEP_TAGS = frozenset({
    256, 257, 258, 259, 262, 266, 274, 277, 278, 284, 292, 293, 317, 320, 322, 323,
    338, 339, 347, 530, 531, 532,
})
_STRIPS = (273, 279)
_TILES = (324, 325)


class TiffError(Exception):
    """The file is not a TIFF this module can read, or a read came up short."""


class PageMissing(TiffError):
    """The file has fewer pages than the requested number."""


class SeveralPages(TiffError):
    """The caller wanted the file's only page, and it has more than one."""


class _Layout:
    """Byte order and the classic/BigTIFF field widths."""

    def __init__(self, head: bytes) -> None:
        self.order = {b"II": "<", b"MM": ">"}.get(head[:2], "")
        if not self.order or len(head) < 8:
            raise TiffError("not a TIFF file")
        magic = self.unpack("H", head[2:4])[0]
        if magic not in (42, 43) or (magic == 43 and len(head) < 16):
            raise TiffError("not a TIFF file")
        self.big = magic == 43
        self.word = "Q" if self.big else "I"
        self.word_size = 8 if self.big else 4
        self.count_size = 8 if self.big else 2
        self.entry_size = 20 if self.big else 12
        first = head[8:16] if self.big else head[4:8]
        self.first_page = self.unpack(self.word, first)[0]

    def unpack(self, fmt: str, data: bytes) -> tuple:
        return struct.unpack(self.order + fmt, data)


class _Pages:
    """What is known about one TIFF: its layout and where its pages start."""

    def __init__(self, layout: _Layout) -> None:
        self.layout = layout
        self.offsets = [layout.first_page]  # the last one may be 0: no more pages
        self.lock = threading.Lock()
        self.expires = time.monotonic() + _KEEP_SECONDS
        self.broken = (0.0, "")  # (until when, why) the walk cannot get further


class FrameIndex:
    """Where each page of one TIFF starts. Thread-safe; learns as it is used.

    The page chain can only be walked from the front, so the offsets already
    found are kept for ``_KEEP_SECONDS``: another frame of the same wafer costs
    no walk. Then everything is learned again, because the same path can be
    written anew.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._pages: _Pages | None = None

    @property
    def known(self) -> bool:
        """Has this file been opened before?"""
        return self._pages is not None

    def extract(
        self, read: ReadAt, page: int, budget: float | None = None, only: bool = False
    ) -> bytes:
        """Page ``page`` (1-based) as a standalone single-page TIFF.

        ``only``: no page may follow it, else ``SeveralPages``.

        ``budget`` bounds the seconds spent walking. What was found by then is
        kept, so asking again goes on from there.
        """
        if page < 1:
            raise PageMissing(f"page {page}")
        block = _block_reader(read)
        with self._lock:
            if self._pages is None or time.monotonic() > self._pages.expires:
                self._pages = _Pages(_Layout(block(0, _BLOCK)))
            pages = self._pages
        self._walk(block, pages, page, budget)
        offset = pages.offsets[page - 1] if len(pages.offsets) >= page else 0
        if not offset:
            raise PageMissing(f"page {page}")
        entries, following = _read_page(block, pages.layout, offset)
        if only and following:
            raise SeveralPages(f"another page follows page {page}")
        with pages.lock:
            if len(pages.offsets) == page and following not in pages.offsets:
                pages.offsets.append(following)  # saves the next page's walk this read
                pages.expires = time.monotonic() + _KEEP_SECONDS  # as in _walk
        return _standalone(block, read, pages.layout, entries)

    @staticmethod
    def _walk(block: ReadAt, pages: _Pages, page: int, budget: float | None) -> None:
        """Extend ``pages.offsets`` up to ``page``. The lock is held for one step
        at a time, so requests for the same TIFF share the walk."""
        started = time.monotonic()
        while (known := len(pages.offsets)) < page and pages.offsets[-1]:
            now = time.monotonic()
            if budget is not None and now - started > budget:
                raise TiffError(f"still locating page {page} (at {known}); ask again")
            with pages.lock:
                if len(pages.offsets) != known:
                    continue  # another request took this step
                until, why = pages.broken
                if now < until:
                    raise TiffError(why)
                try:
                    _, following = _read_page(block, pages.layout, pages.offsets[-1])
                    if following in pages.offsets:
                        raise TiffError("page chain loops")
                except TiffError as exc:
                    # Every later page fails for this same reason; say so without
                    # another read for a while.
                    pages.broken = (now + _BROKEN_SECONDS, str(exc))
                    raise
                pages.offsets.append(following)
                # A slow walk spread over several requests must not expire
                # half way, or it would start over for ever.
                pages.expires = now + _KEEP_SECONDS


def _block_reader(read: ReadAt) -> ReadAt:
    """``read`` with the last block kept. Short only at end of file."""
    start, block = 0, b""

    def cached(offset: int, length: int) -> bytes:
        nonlocal start, block
        if not (start <= offset and offset + length <= start + len(block)):
            start, block = offset, read(offset, max(length, _BLOCK))
        return block[offset - start : offset - start + length]

    return cached


def _exactly(read: ReadAt, offset: int, length: int) -> bytes:
    data = read(offset, length)
    if len(data) != length:
        raise TiffError(f"file ends inside a page ({len(data)} of {length} bytes)")
    return data


def _read_page(read: ReadAt, layout: _Layout, offset: int):
    """``({tag: (type, count, value bytes or None, value offset)}, next page offset)``."""
    raw = _exactly(read, offset, layout.count_size)
    count = layout.unpack("Q" if layout.big else "H", raw)[0]
    if not 0 < count <= _MAX_ENTRIES:
        raise TiffError(f"implausible page header ({count} entries)")
    size = count * layout.entry_size
    raw = _exactly(read, offset + layout.count_size, size + layout.word_size)
    entries = {}
    for at in range(0, size, layout.entry_size):
        tag, kind, n = layout.unpack("HH" + layout.word, raw[at : at + 4 + layout.word_size])
        value = raw[at + 4 + layout.word_size : at + layout.entry_size]
        length = _TYPE_SIZE.get(kind, 0) * n
        if length <= layout.word_size:
            entries[tag] = (kind, n, value[:length], 0)
        else:
            entries[tag] = (kind, n, None, layout.unpack(layout.word, value)[0])
    return entries, layout.unpack(layout.word, raw[size:])[0]


def _value(read: ReadAt, entry) -> bytes:
    kind, n, inline, offset = entry
    if inline is not None:
        return inline
    length = _TYPE_SIZE[kind] * n
    if length > _MAX_VALUE_BYTES:
        raise TiffError(f"implausible tag value ({length} bytes)")
    return _exactly(read, offset, length)


def _ints(read: ReadAt, layout: _Layout, entry) -> list[int]:
    if entry[0] not in _INT_FORMAT:
        raise TiffError(f"tag type {entry[0]} is not an integer")
    return list(layout.unpack(f"{entry[1]}{_INT_FORMAT[entry[0]]}", _value(read, entry)))


def _pixel_data(read: ReadAt, spans: list[tuple[int, int]]) -> list[memoryview]:
    """The strips or tiles, in one read when they sit together (they usually do)."""
    total = sum(size for _, size in spans)
    if not 0 < total <= _MAX_FRAME_BYTES:
        raise TiffError(f"implausible frame size ({total} bytes)")
    start = min(offset for offset, _ in spans)
    length = max(offset + size for offset, size in spans) - start
    if length <= total + _BLOCK:
        data = memoryview(_exactly(read, start, length))
        return [data[offset - start : offset - start + size] for offset, size in spans]
    return [memoryview(_exactly(read, offset, size) if size else b"") for offset, size in spans]


def _standalone(block: ReadAt, read: ReadAt, layout: _Layout, entries: dict) -> bytes:
    """The page as a classic single-page TIFF, whatever the source variant.

    Laid out as file header, pixels, long tag values, page header. ``block``
    serves the tag values, which usually sit in the page header's own block;
    ``read`` the pixels.
    """
    offsets_tag, sizes_tag = _TILES if _TILES[0] in entries else _STRIPS
    if offsets_tag not in entries or sizes_tag not in entries:
        raise TiffError("page has no pixel data table")
    if entries[offsets_tag][1] != entries[sizes_tag][1]:
        raise TiffError("pixel data table is inconsistent")
    if entries[offsets_tag][1] > _MAX_SEGMENTS:
        raise TiffError(f"implausible pixel data table ({entries[offsets_tag][1]} parts)")
    offsets = _ints(block, layout, entries[offsets_tag])
    sizes = _ints(block, layout, entries[sizes_tag])
    pieces = _pixel_data(read, list(zip(offsets, sizes, strict=True)))

    def longs(numbers: list[int]) -> tuple[int, int, bytes]:
        return 4, len(numbers), struct.pack(f"{layout.order}{len(numbers)}I", *numbers)

    at, moved = 8, []
    for size in sizes:
        moved.append(at)
        at += size
    values = {offsets_tag: longs(moved), sizes_tag: longs(sizes)}
    for tag in _KEEP_TAGS & entries.keys():
        kind, count = entries[tag][:2]
        if kind in (16, 18):  # 8-byte integers exist only in BigTIFF
            values[tag] = longs(_ints(block, layout, entries[tag]))
        elif kind in _TYPE_SIZE:
            values[tag] = (kind, count, _value(block, entries[tag]))

    tail = bytearray(at % 2)  # everything after the pixels; offsets must be even
    header = struct.pack(f"{layout.order}H", len(values))
    for tag in sorted(values):
        kind, count, data = values[tag]
        header += struct.pack(f"{layout.order}HHI", tag, kind, count)
        if len(data) <= 4:
            header += data.ljust(4, b"\0")
        else:
            header += struct.pack(f"{layout.order}I", at + len(tail))
            tail += data + b"\0" * (len(data) % 2)
    start = (b"II" if layout.order == "<" else b"MM") + struct.pack(
        f"{layout.order}HI", 42, at + len(tail)
    )
    return b"".join([start, *pieces, tail, header, b"\0" * 4])
