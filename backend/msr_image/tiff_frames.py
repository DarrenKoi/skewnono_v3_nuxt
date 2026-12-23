"""One page out of a multi-page TIFF, reading only the bytes that page needs.

A Provision TIFF holds a whole wafer (840 pages, several GB), so it is never
downloaded or held whole. ``FrameIndex.extract`` walks the page chain with small
range reads, then rebuilds the one requested page as a small standalone TIFF
that Pillow opens like any other. PURE over ``read(offset, length)``: no FTP
here.

Pages are 1-based. A page the file does not have is ``PageMissing``; no other
page is ever returned in its place.
"""

import struct
import threading
from collections.abc import Callable

ReadAt = Callable[[int, int], bytes]

# Page headers are read in blocks this size, so a file that keeps them side by
# side costs one read per few hundred pages.
_BLOCK = 64 * 1024
# A SEM frame is at most 5120 x 5120 x 16 bit = 50 MB uncompressed.
_MAX_FRAME_BYTES = 128 * 1024 * 1024
_MAX_VALUE_BYTES = 8 * 1024 * 1024
_MAX_ENTRIES = 1024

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


class FrameIndex:
    """Where each page of one TIFF starts. Thread-safe; learns as it is used.

    The page chain can only be walked from the front, so the offsets already
    found are kept: a second frame of the same wafer costs no walk.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._layout: _Layout | None = None
        # Offsets of the pages found so far, plus the next one (0 = no more).
        self._offsets: list[int] = []

    def extract(self, read: ReadAt, page: int) -> bytes:
        """Page ``page`` (1-based) as a standalone single-page TIFF."""
        if page < 1:
            raise PageMissing(f"page {page}")
        try:
            with self._lock:
                layout, offset = self._locate(read, page)
            entries, _ = _read_page(_block_reader(read), layout, offset)
            return _standalone(read, layout, entries)
        except TiffError:
            # The file may have been replaced or still be growing. Forget it so
            # the next request looks again.
            with self._lock:
                self._layout, self._offsets = None, []
            raise

    def _locate(self, read: ReadAt, page: int) -> tuple[_Layout, int]:
        block = _block_reader(read)
        if self._layout is None:
            self._layout = _Layout(block(0, 16))
            self._offsets = [self._layout.first_page]
        seen = set(self._offsets)
        while len(self._offsets) < page and self._offsets[-1]:
            _, following = _read_page(block, self._layout, self._offsets[-1])
            if following in seen:
                raise TiffError("page chain loops")
            seen.add(following)
            self._offsets.append(following)
        offset = self._offsets[page - 1] if len(self._offsets) >= page else 0
        if not offset:
            raise PageMissing(f"page {page}")
        return self._layout, offset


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


def _pixel_data(read: ReadAt, spans: list[tuple[int, int]]) -> list[bytes]:
    """The strips or tiles, in one read when they sit together (they usually do)."""
    total = sum(size for _, size in spans)
    if not 0 < total <= _MAX_FRAME_BYTES:
        raise TiffError(f"implausible frame size ({total} bytes)")
    start = min(offset for offset, _ in spans)
    length = max(offset + size for offset, size in spans) - start
    if length <= total + _BLOCK:
        data = _exactly(read, start, length)
        return [data[offset - start : offset - start + size] for offset, size in spans]
    return [_exactly(read, offset, size) if size else b"" for offset, size in spans]


def _standalone(read: ReadAt, layout: _Layout, entries: dict) -> bytes:
    """The page as a classic single-page TIFF, whatever the source variant."""
    offsets_tag, sizes_tag = _TILES if _TILES[0] in entries else _STRIPS
    if offsets_tag not in entries or sizes_tag not in entries:
        raise TiffError("page has no pixel data table")
    offsets = _ints(read, layout, entries[offsets_tag])
    sizes = _ints(read, layout, entries[sizes_tag])
    if len(offsets) != len(sizes):
        raise TiffError("pixel data table is inconsistent")
    pieces = _pixel_data(read, list(zip(offsets, sizes, strict=True)))

    values: dict[int, tuple[int, int, bytes]] = {}
    for tag in _KEEP_TAGS & entries.keys():
        kind, n = entries[tag][:2]
        if kind in (16, 18):  # 8-byte integers exist only in BigTIFF
            ints = _ints(read, layout, entries[tag])
            values[tag] = (4, n, struct.pack(f"{layout.order}{n}I", *ints))
        elif kind in _TYPE_SIZE and kind != 17:
            values[tag] = (kind, n, _value(read, entries[tag]))

    n = len(pieces)
    values[sizes_tag] = (4, n, struct.pack(f"{layout.order}{n}I", *sizes))
    values[offsets_tag] = (4, n, b"\0" * (4 * n))  # filled in below
    header_size = 8 + 2 + 12 * len(values) + 4

    # Values longer than 4 bytes go after the page header, pixels after those.
    at, places = header_size, {}
    for tag, (_, _, data) in values.items():
        if len(data) > 4:
            places[tag] = at
            at += len(data) + len(data) % 2
    piece_offsets = []
    for piece in pieces:
        piece_offsets.append(at)
        at += len(piece)
    values[offsets_tag] = (4, n, struct.pack(f"{layout.order}{n}I", *piece_offsets))

    out = bytearray(b"II" if layout.order == "<" else b"MM")
    out += struct.pack(f"{layout.order}HIH", 42, 8, len(values))
    for tag in sorted(values):
        kind, count, data = values[tag]
        out += struct.pack(f"{layout.order}HHI", tag, kind, count)
        out += struct.pack(f"{layout.order}I", places[tag]) if tag in places else data.ljust(4, b"\0")
    out += b"\0" * 4  # no next page
    for tag in places:
        data = values[tag][2]
        out += data + b"\0" * (len(data) % 2)
    return bytes(out) + b"".join(pieces)
