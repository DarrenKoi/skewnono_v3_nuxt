"""One page of a multi-page TIFF by range reads, checked against Pillow's seek."""

import struct
from io import BytesIO

import numpy as np
import pytest
from PIL import Image, ImageSequence

from backend.msr_image import tiff_frames
from backend.msr_image.tiff_frames import FrameIndex, PageMissing, TiffError


def _tiff(pages=7, compression=None, big=False, dtype="uint16", size=(200, 160)) -> bytes:
    rng = np.random.default_rng(1)
    top = 60000 if dtype == "uint16" else 255
    frames = [
        Image.fromarray(np.sort(rng.integers(0, top, size[::-1]), axis=1).astype(dtype))
        for _ in range(pages)
    ]
    out = BytesIO()
    frames[0].save(
        out, "TIFF", save_all=True, append_images=frames[1:], compression=compression, big_tiff=big
    )
    return out.getvalue()


class _File:
    def __init__(self, data):
        self.data, self.reads = data, []

    def __call__(self, offset, length):
        self.reads.append(length)
        return self.data[offset : offset + length]


@pytest.mark.parametrize("big", [False, True])
@pytest.mark.parametrize("dtype", ["uint8", "uint16"])
@pytest.mark.parametrize("compression", [None, "tiff_lzw", "tiff_adobe_deflate", "packbits"])
def test_every_page_equals_pillows_seek(compression, dtype, big):
    data = _tiff(compression=compression, big=big, dtype=dtype)
    index = FrameIndex()
    with Image.open(BytesIO(data)) as whole:
        for image_id in (3, 1, 7, 2):
            whole.seek(image_id - 1)
            with Image.open(BytesIO(index.extract(_File(data), image_id))) as page:
                assert page.n_frames == 1
                assert np.array_equal(np.asarray(page), np.asarray(whole))


def test_rgb_and_big_endian_pages():
    out = BytesIO()
    rgb = Image.effect_noise((64, 48), 90).convert("RGB")
    rgb.save(out, "TIFF")
    with Image.open(BytesIO(FrameIndex().extract(_File(out.getvalue()), 1))) as page:
        assert np.array_equal(np.asarray(page), np.asarray(rgb))
    # MM: header, one IFD (8-bit 4x2 grey, one strip), pixels.
    tags = [(256, 4), (257, 2), (258, 8), (259, 1), (262, 1), (273, 122), (277, 1), (278, 2), (279, 8)]
    mm = b"MM" + struct.pack(">HIH", 42, 8, 9)
    mm += b"".join(struct.pack(">HHIHH", tag, 3, 1, value, 0) for tag, value in tags)
    mm += b"\0" * 4
    assert len(mm) == 122
    mm += bytes(range(8))
    with Image.open(BytesIO(FrameIndex().extract(_File(mm), 1))) as page:
        assert np.asarray(page).tolist() == [[0, 1, 2, 3], [4, 5, 6, 7]]


def test_only_the_page_is_read_and_the_walk_is_remembered():
    data = _tiff(pages=40, size=(512, 512))  # 0.5 MB a page
    index, file = FrameIndex(), _File(data)
    index.extract(file, 40)
    assert sum(file.reads) < len(data) / 4
    again = _File(data)
    index.extract(again, 39)
    assert len(again.reads) <= 4, "the page chain was walked again"


@pytest.mark.parametrize("image_id", [0, -1, 8, 500])
def test_a_page_the_file_does_not_have_is_missing_never_another(image_id):
    with pytest.raises(PageMissing):
        FrameIndex().extract(_File(_tiff()), image_id)


def test_bad_files_are_errors_and_the_index_recovers():
    data, index = _tiff(), FrameIndex()
    with pytest.raises(TiffError):
        index.extract(_File(b"\xff\xd8\xff\xe0 not a tiff, a jpeg"), 1)
    with pytest.raises(TiffError):
        index.extract(_File(data[: len(data) // 2]), 7)
    assert [im.size for im in ImageSequence.Iterator(Image.open(BytesIO(index.extract(_File(data), 7))))]


def test_a_missing_page_or_bad_page_keeps_what_was_learned():
    data, index = _tiff(pages=30, size=(512, 512)), FrameIndex()
    with pytest.raises(PageMissing):
        index.extract(_File(data), 31)
    file = _File(data)
    index.extract(file, 30)
    assert len(file.reads) <= 2


def test_pages_in_order_cost_two_reads_each():
    file, index = _File(_tiff(pages=20, size=(512, 512))), FrameIndex()
    for page in range(1, 21):
        index.extract(file, page)
    assert len(file.reads) <= 2 * 20 + 1


def test_a_replaced_file_is_walked_again(monkeypatch):
    """Codex 2026-12-23: a valid page at a remembered offset is no proof that it
    is still page 2 -- the first block has to be looked at again."""
    data = bytearray(_tiff(pages=3, dtype="uint8"))
    index = FrameIndex()
    before = index.extract(_File(bytes(data)), 2)
    first, _, third = index._offsets[:3]
    count = struct.unpack_from("<H", data, first)[0]
    struct.pack_into("<I", data, first + 2 + 12 * count, third)  # page 1 -> page 3
    monkeypatch.setattr(tiff_frames, "_TRUST_SECONDS", 0.0)
    after = index.extract(_File(bytes(data)), 2)
    assert after == FrameIndex().extract(_File(bytes(data)), 2) != before


def test_an_oversized_strip_table_is_refused_before_it_is_read():
    n = 2_000_000
    page = struct.pack("<H", 2) + struct.pack("<HHII", 273, 4, n, 8) + struct.pack("<HHII", 279, 4, n, 8)
    file = _File(b"II" + struct.pack("<HI", 42, 8) + page + b"\0" * 4 + b"\0" * 100)
    with pytest.raises(TiffError, match="implausible"):
        FrameIndex().extract(file, 1)
    assert max(file.reads) < 1_000_000


def test_a_looping_page_chain_ends():
    page = struct.pack("<HHHII", 1, 256, 3, 1, 1) + struct.pack("<I", 8)
    with pytest.raises(TiffError, match="loops"):
        FrameIndex().extract(_File(b"II" + struct.pack("<HI", 42, 8) + page), 5)
