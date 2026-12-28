"""VeritySEM / Provision images: address rules, office wiring, home routes."""

import time
from ftplib import error_perm
from io import BytesIO
from types import SimpleNamespace
from urllib.parse import quote

import numpy as np
import pytest
from flask import Flask
from PIL import Image

from backend._core.image_naming import folder_tag, frame_name, parse_frame_name, parse_site_tiff, site_tiff_name
from backend.meas_hist.providers import mock as meas_mock
from backend.msr_file.providers import mock as msr_mock
from backend.msr_image import amat, ftp_accounts
from backend.msr_image.contracts import ImageLocator
from backend.msr_image.errors import ImageNotFound, InvalidLocator, SourceUnavailable
from backend.msr_image.providers import office_example as office
from backend.msr_image.routes import bp

VERITY = {
    "eqp_ip": "10.0.0.7", "eqp_id": "VS1", "fab_name": "M14", "eqp_model_cd": "VERITYSEM_5",
    "output_path": "/D_Drive/Output",
}
PROVISION = {
    "eqp_ip": "10.0.0.8", "eqp_id": "PV1", "fab_name": "M14", "eqp_model_cd": "PROVISION_10",
    "data_ip": "10.9.9.9", "ip_note": "data-ip confirmed",
    "spreadsheet_path": "/P_Drive/Export/Spreadsheet",
}
HITACHI = {"eqp_ip": "10.0.0.1", "eqp_id": "CD1", "fab_name": "M14", "eqp_model_cd": "CG6300"}
KLA = "20261102_093339_LOT_1.KLA"
RUN = "20261102_093339_LOT_12_1"
ENV = {"SKEWNONO_TOOL_FTP_ACCOUNTS": "VERITYSEM=vuser:vpw,PROVISION=puser:ppw"}


@pytest.fixture(autouse=True)
def roster():
    ftp_accounts._ROSTER.clear()
    ftp_accounts._FAILED.clear()
    ftp_accounts._ROSTER.update(rows=[VERITY, PROVISION, HITACHI], at=time.monotonic())
    office._verity_dir.cache_clear()
    office._frame_index.cache_clear()
    amat._read_site_folders.cache_clear()
    yield
    ftp_accounts._ROSTER.clear()


# ── names and folders ───────────────────────────────────────────────────────


def test_frame_names_round_trip_and_bare_ids_are_not_frames():
    assert parse_frame_name(frame_name("lot#1 a.TIF", 12)) == ("lot#1 a.TIF", 12)
    for name in ("12", "#12.webp", "wafer.tif", "wafer.tif#0.webp", "wafer.tif#12", "wafer.jpeg#1.webp"):
        assert parse_frame_name(name) is None, name


def test_the_run_folder_is_the_one_sharing_the_kla_timestamp():
    prefix = amat.verity_run_prefix(f"amat_sem/veritysem/raw_msr/2026/11/02/M1/{KLA}")
    assert prefix == "20261102_093339_"
    images = amat.verity_images_dir("/D_Drive/Output", "DI/S2/CWE")
    assert images == "/D_Drive/Output/DI/S2/CWE/Images"
    other = f"{images}/20261102_093340_LOT_12_1"
    assert amat.pick_run_dir([f"{images}/{RUN}", other], prefix) == RUN
    for listed in ([other], [f"{images}/{RUN}", f"{images}/{prefix}x"]):
        with pytest.raises(ImageNotFound):
            amat.pick_run_dir(listed, prefix)
    with pytest.raises(ImageNotFound):
        amat.verity_run_prefix("a/M1.zip")


@pytest.mark.parametrize("bad", ["", "DI/../..", "/DI", "DI//S2", "DI/S2/"])
def test_a_class_name_cannot_leave_the_output_folder(bad):
    with pytest.raises(InvalidLocator):
        amat.verity_images_dir("/D_Drive/Output", bad)


@pytest.mark.parametrize("report_dir", [
    "DI/S2/CWD/Reports", "/D_Drive/Output/DI/S2/CWD/Reports/", "DI/S2/CWD",
])
def test_images_stand_beside_the_recorded_reports_folder(report_dir):
    assert amat.verity_images_beside("/D_Drive/Output", report_dir) == "/D_Drive/Output/DI/S2/CWD/Images"


@pytest.mark.parametrize("bad", ["../Other/Reports", "DI/../../Reports", "DI//Reports"])
def test_a_reports_folder_cannot_leave_the_output_folder(bad):
    with pytest.raises(InvalidLocator):
        amat.verity_images_beside("/D_Drive/Output", bad)


@pytest.mark.parametrize("header", [
    b'FileVersion 1 2;\r\nPROCESS_DEVICE "DI/S2";\r\nLAYER_COUNT 3;\r\nLAYER "CWD";\r\n',
    b"PROCESS_DEVICE DI/S2;\nLAYER CWD;\n",
    b"PROCESS_DEVICE = DI/S2\nLAYER = CWD\n",
])
def test_the_kla_header_names_the_folder(header):
    assert amat.kla_class_path(header) == "DI/S2/CWD"


def test_a_kla_header_without_both_fields_names_no_folder():
    for header in (b"", b"LAYER CWD;", b"PROCESS_DEVICE DI/S2;\nLAYER_COUNT 3;"):
        with pytest.raises(ImageNotFound):
            amat.kla_class_path(header)


def test_provision_tiff_places():
    assert amat.provision_tiff_paths(PROVISION, "w.tif") == [
        "/P_Drive/Export/Images/w.tif", "/P_Drive/Export/Spreadsheet/Images/w.tif",
    ]
    assert amat.provision_tiff_paths({**PROVISION, "spreadsheet_path": "/p_drive"}, "w.tif") == [
        "/p_drive/Images/w.tif"
    ]
    for bad in ({"ip_note": "tool-ip fallback (no data share)"}, {"data_ip": "host.example"}):
        with pytest.raises(SourceUnavailable):
            amat.provision_data_ip({**PROVISION, **bad})


def test_site_tiff_names_round_trip_and_are_not_pages():
    name = site_tiff_name("top#2 a@b.TIF", 12, "/R_Drive/a")
    assert parse_site_tiff(name) == ("top#2 a@b.TIF", 12, folder_tag("/R_Drive/a"))
    assert parse_frame_name(name) is None
    assert name != site_tiff_name("top#2 a@b.TIF", 12, "/R_Drive/b"), "another folder, another image"
    for other in ("w.tif#12.webp", "w.tif@12.webp", "w.tif@x-00000000.webp", "w.tif", "w.jpeg@1-00000000.webp"):
        assert parse_site_tiff(other) is None, other


@pytest.mark.parametrize("share, drive", [
    ("data1", "P"), ("data2", "Q"), ("Data2", "Q"), ("data 2", "Q"), ("DATA3", "R"), ("data4", "S"),
])
def test_the_share_of_the_run_picks_the_drive_and_the_tool_its_spelling(share, drive):
    run = rf"\\10.1.2.3\{share}\WaferResults\RUN 1\Images"  # never where we connect
    inside = "WaferResults/RUN 1/Images"
    assert amat.unc_folder(run, PROVISION) == f"/{drive}_Drive/{inside}"
    lower = {**PROVISION, "spreadsheet_path": "/p_drive"}
    assert amat.unc_folder(run, lower) == f"/{drive.lower()}_drive/{inside}"
    assert amat.unc_folder(run.replace("\\", "/") + "/", PROVISION) == f"/{drive}_Drive/{inside}"


@pytest.mark.parametrize("run, error", [
    (r"\\srv\data5\WaferResults", ImageNotFound), (r"\\srv\I_Drive\WaferResults", ImageNotFound),
    (r"\\srv\d a t a 3\Images", ImageNotFound), (r"\\srv\data31\Images", ImageNotFound),
    (r"\\srv", ImageNotFound), (r"R:\WaferResults\Images", ImageNotFound), ("/R_Drive/Images", ImageNotFound),
    (r"\\srv\data3\..\secret", InvalidLocator),
])
def test_a_path_the_rule_does_not_cover_is_refused_not_guessed(run, error):
    with pytest.raises(error):
        amat.unc_folder(run, PROVISION)


@pytest.mark.parametrize("shown", ["", "/export/Spreadsheet"])
def test_a_drive_the_roster_does_not_spell_is_not_made_up(shown):
    with pytest.raises(SourceUnavailable):
        amat.unc_folder(r"\\srv\data3\Images", {**PROVISION, "spreadsheet_path": shown})


def test_only_amat_tools_escape_the_class_name_check(monkeypatch):
    assert amat.resolve_class("10.0.0.7", "DI/S2/CWE") == "veritysem"
    assert amat.resolve_class("10.0.0.8", "../x") == "provision"
    assert amat.resolve_class("10.0.0.1", "ADI") == "ADI"
    with pytest.raises(InvalidLocator):
        amat.resolve_class("10.0.0.1", "provision")
    with pytest.raises(InvalidLocator):
        amat.resolve_class("10.0.0.1", "DI/S2/CWE")
    with pytest.raises(SourceUnavailable):  # 미연결 장비
        amat.resolve_class("10.0.0.99", "DI/S2/CWE")

    def down(_ip):
        raise OSError("redis")

    monkeypatch.setattr(amat, "tool_row", down)
    assert amat.resolve_class("10.0.0.1", "ADI") == "ADI"
    with pytest.raises(SourceUnavailable):
        amat.resolve_class("10.0.0.7", "DI/S2/CWE")


def test_an_unreachable_roster_is_asked_once_not_per_image(monkeypatch):
    asked = []

    def down():
        asked.append(1)
        raise OSError("redis")

    ftp_accounts._ROSTER.clear()
    monkeypatch.setattr("backend.sem_list.data.get_sem_list", down)
    for _ in range(5):
        assert amat.resolve_class("10.0.0.1", "ADI") == "ADI"
    assert len(asked) == 1
    ftp_accounts._FAILED.clear()


def test_one_request_refreshes_an_old_roster_the_rest_do_not_wait(monkeypatch):
    import threading

    release, loads = threading.Event(), []

    def slow():
        loads.append(1)
        release.wait(5)
        return [HITACHI]

    monkeypatch.setattr("backend.sem_list.data.get_sem_list", slow)
    ftp_accounts._ROSTER["at"] -= ftp_accounts._ROSTER_TTL_SECONDS + 1
    refresher = threading.Thread(target=ftp_accounts.tool_row, args=("10.0.0.1",))
    refresher.start()
    while not loads:
        time.sleep(0.01)
    assert ftp_accounts.tool_row("10.0.0.8") == PROVISION  # the old rows, at once
    release.set()
    refresher.join()
    assert len(loads) == 1 and ftp_accounts.tool_row("10.0.0.8") is None


def test_an_expired_measurement_file_is_not_found(monkeypatch):
    class Gone(Exception):
        code = "NoSuchKey"

    for error, expected in ((Gone(), ImageNotFound), (OSError("minio"), SourceUnavailable)):
        def read(msr, error=error):
            raise error

        monkeypatch.setattr("backend.msr_file.data.get_msr_file", read)
        with pytest.raises(expected):
            amat.row_image_names("10.0.0.8", "M1")


# ── office adapter: VeritySEM ───────────────────────────────────────────────


class _Fleet:
    specs: list = []
    folder = ""  # the only Images folder the tool has; "" = whichever is asked
    down = False

    def __init__(self, **kw):
        pass

    def list_dirs(self, specs):
        _Fleet.specs += specs
        [listing] = specs[0].listings
        if _Fleet.down:
            return SimpleNamespace(listings=[], failures=[
                SimpleNamespace(error="TimeoutError: timed out", remote_path=None)])
        if _Fleet.folder and not listing.remote_dir.startswith(_Fleet.folder):
            return SimpleNamespace(listings=[SimpleNamespace(paths=[])], failures=[SimpleNamespace(
                error=f"list {listing.remote_dir} failed: error_perm: 550 not found",
                remote_path=listing.remote_dir)])
        if listing.pattern:
            paths = [f"{listing.remote_dir}/{RUN}"]
        else:
            paths = [f"{listing.remote_dir}/{n}" for n in ("a.jpg", "b.jpeg", "log.txt")]
        return SimpleNamespace(listings=[SimpleNamespace(paths=paths)], failures=[])

    def download(self, specs, *, on_file=None):
        _Fleet.specs += specs
        files = []
        for spec in specs:
            for path in spec.files:
                files.append(SimpleNamespace(remote_path=path, data=path.encode()))
                if on_file:
                    on_file(spec.host, path, path.encode())
        return SimpleNamespace(files=files, failures=[])


@pytest.fixture
def verity(monkeypatch):
    doc = {
        "eqp_id": "VS1", "class_name": "DI/S2/CWE", "minio_msr": f"amat_sem/x/M1/{KLA}",
        "verity_report_dir": "",
    }
    lookups, headers = [], []

    def parent(msr):
        lookups.append(msr)
        return doc

    class Store:
        def get(self, key):
            headers.append(key)
            return b'PROCESS_DEVICE "DI/S2";\nLAYER "CWD";\n'

    _Fleet.specs, _Fleet.folder, _Fleet.down = [], "", False
    office._kla_class.cache_clear()
    monkeypatch.setattr(office, "FtpFleetDownloader", _Fleet)
    monkeypatch.setattr(office, "_verity_doc", parent)
    monkeypatch.setattr("minio_handler.MinioObject", Store)
    return SimpleNamespace(doc=doc, lookups=lookups, headers=headers, cfg=office.load_config(ENV))


def test_verity_images_come_from_the_run_folder_without_cond(verity):
    folder = f"/D_Drive/Output/DI/S2/CWE/Images/{RUN}"
    got = office.fetch_image(ImageLocator("10.0.0.7", "veritysem", "M1", "a.jpg"), _config=verity.cfg)
    assert (got.data.decode(), got.content_type, got.cond) == (f"{folder}/a.jpg", "image/jpeg", None)
    assert office.list_images("10.0.0.7", "veritysem", "M1", _config=verity.cfg) == ["a.jpg", "b.jpeg"]
    seen = {}
    office.download_all(
        "10.0.0.7", "veritysem", "M1", ["a.jpg", "b.jpeg", "c.jpg"],
        lambda name, fetched, error: seen.update({name: (fetched.data.decode(), error)}),
        concurrency=2, _config=verity.cfg,
    )
    assert seen == {n: (f"{folder}/{n}", None) for n in ("a.jpg", "b.jpeg", "c.jpg")}
    assert verity.lookups == ["M1"], "one search per run, not per image"
    assert {(s.host, s.user) for s in _Fleet.specs if s.user} == {("10.0.0.7", "vuser")}


def _served_from(verity, name="a.jpg"):
    got = office.fetch_image(ImageLocator("10.0.0.7", "veritysem", "M1", name), _config=verity.cfg)
    return got.data.decode()


def test_a_recorded_report_dir_decides_the_folder_alone(verity):
    verity.doc["verity_report_dir"] = "DI/S2/CWD/Reports"
    _Fleet.folder = "/D_Drive/Output/DI/S2/CWD/Images"
    assert _served_from(verity) == f"{_Fleet.folder}/{RUN}/a.jpg"
    assert office.list_images("10.0.0.7", "veritysem", "M1", _config=verity.cfg) == ["a.jpg", "b.jpeg"]
    # Its folder is gone: the older rules must not answer in its place.
    office._verity_dir.cache_clear()
    _Fleet.folder = "/D_Drive/Output/DI/S2/CWE/Images"
    with pytest.raises(ImageNotFound):
        _served_from(verity)
    assert verity.headers == []


def test_an_older_document_falls_back_to_the_kla_header(verity):
    _Fleet.folder = "/D_Drive/Output/DI/S2/CWD/Images"  # class_name says CWE
    assert _served_from(verity) == f"{_Fleet.folder}/{RUN}/a.jpg"
    assert _served_from(verity, "b.jpeg") == f"{_Fleet.folder}/{RUN}/b.jpeg"
    assert verity.headers == [f"amat_sem/x/M1/{KLA}"], "one header read per run, not per image"


def test_the_kla_header_is_not_read_while_class_name_works(verity):
    _Fleet.folder = "/D_Drive/Output/DI/S2/CWE/Images"
    assert _served_from(verity) == f"{_Fleet.folder}/{RUN}/a.jpg"
    assert verity.headers == []


def test_a_tool_that_does_not_answer_is_unavailable_not_missing(verity):
    _Fleet.down = True
    with pytest.raises(SourceUnavailable):
        _served_from(verity)
    assert verity.headers == [], "a dead tool says nothing about the folder"


def test_an_expired_kla_file_leaves_the_image_not_found(verity, monkeypatch):
    class Gone(Exception):
        code = "NoSuchKey"

    _Fleet.folder = "/D_Drive/Output/DI/S2/CWD/Images"
    for error, expected in ((Gone(), ImageNotFound), (OSError("minio"), SourceUnavailable)):
        def read(self, key, error=error):
            raise error

        monkeypatch.setattr("minio_handler.MinioObject.get", read)
        with pytest.raises(expected):
            _served_from(verity)


def test_verity_refuses_a_measurement_of_another_tool(verity):
    verity.doc["eqp_id"] = "VS2"
    with pytest.raises(ImageNotFound):
        office.list_images("10.0.0.7", "veritysem", "M1", _config=verity.cfg)


# ── office adapter: Provision ───────────────────────────────────────────────


def _wafer(levels):
    frames = [Image.new("L", (64, 64), level) for level in levels]
    out = BytesIO()
    frames[0].save(out, "TIFF", save_all=True, append_images=frames[1:])
    return out.getvalue()


@pytest.fixture
def provision(monkeypatch):
    state = SimpleNamespace(
        files={"/P_Drive/Export/Spreadsheet/Images/w.tif": _wafer([10, 90, 170])},
        clients=[], error=None, cfg=office.load_config(ENV),
    )

    class Client:
        def __init__(self, **kw):
            state.clients.append(kw)

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            pass

        def read_range(self, path, offset, length, *, deadline=None):
            if state.error:
                raise state.error
            if path not in state.files:
                raise error_perm("550 not found")
            return state.files[path][offset : offset + length]

    monkeypatch.setattr(office, "FtpClient", Client)
    return state


def _level(webp: bytes) -> int:
    with Image.open(BytesIO(webp)) as im:
        assert im.format == "WEBP"
        return round(float(np.asarray(im.convert("L")).mean()))


def test_provision_serves_exactly_the_page_of_the_id(provision):
    for image_id, level in ((3, 170), (1, 10), (2, 90)):
        got = office.fetch_image(
            ImageLocator("10.0.0.8", "provision", "M1", f"w.tif#{image_id}.webp"), _config=provision.cfg
        )
        assert got.content_type == "image/webp" and abs(_level(got.data) - level) <= 2
    assert {(c["host"], c["user"], c["password"]) for c in provision.clients} == {
        ("10.9.9.9", "puser", "ppw")
    }


@pytest.mark.parametrize("name, error", [
    ("w.tif#4.webp", ImageNotFound), ("other.tif#1.webp", ImageNotFound),
    ("2", InvalidLocator), ("w.tif", InvalidLocator),
])
def test_provision_never_substitutes_another_image(provision, name, error):
    with pytest.raises(error):
        office.fetch_image(ImageLocator("10.0.0.8", "provision", "M1", name), _config=provision.cfg)


def test_provision_host_trouble_is_unavailable_not_missing(provision):
    for error in (OSError("proxy answered HTTP 404"), error_perm("502 no REST"), office.TransferTimeout("slow"),
                  UnicodeDecodeError("utf-8", b"\xc6", 0, 1, "cp949 reply")):
        provision.error = error
        with pytest.raises(SourceUnavailable):
            office.fetch_image(
                ImageLocator("10.0.0.8", "provision", "M1", "w.tif#1.webp"), _config=provision.cfg
            )


def test_a_job_survives_one_dropped_read_and_one_refused_cache_write(provision, monkeypatch):
    real, reads = office.FtpClient.read_range, []

    def flaky(self, path, offset, length, *, deadline=None):
        reads.append(path)
        if len(reads) == 4:
            raise office.TransferTimeout("one slow read")
        return real(self, path, offset, length, deadline=deadline)

    monkeypatch.setattr(office.FtpClient, "read_range", flaky)
    provision.files["/P_Drive/Export/Images/w.tif"] = _wafer(range(10, 210, 20))
    seen, refused = {}, []

    def on_file(name, fetched, error):
        if fetched and name == "w.tif#6.webp" and not refused:
            refused.append(name)
            raise OSError("minio said no")
        seen[name] = bool(fetched)

    names = [f"w.tif#{i}.webp" for i in range(1, 11)]
    office.download_all("10.0.0.8", "provision", "M1", names, on_file, _config=provision.cfg)
    assert set(seen) == set(names)
    assert sum(seen.values()) == 8 and seen["w.tif#6.webp"] is False


def test_a_550_on_a_file_already_opened_never_reaches_its_namesake(provision, monkeypatch):
    first, second = "/P_Drive/Export/Images/w.tif", "/P_Drive/Export/Spreadsheet/Images/w.tif"
    provision.files[first], provision.files[second] = _wafer([30, 30]), _wafer([220, 220])

    def fetch(image_id):
        locator = ImageLocator("10.0.0.8", "provision", "M1", f"w.tif#{image_id}.webp")
        return office.fetch_image(locator, _config=provision.cfg)

    assert abs(_level(fetch(1).data) - 30) <= 2
    kept = provision.files.pop(first)  # "550 ... used by another process"
    with pytest.raises(SourceUnavailable):
        fetch(2)
    provision.files[first] = kept
    assert abs(_level(fetch(2).data) - 30) <= 2


def test_only_a_missing_file_moves_on_to_the_second_folder(provision, monkeypatch):
    first = "/P_Drive/Export/Images/w.tif"
    locator = ImageLocator("10.0.0.8", "provision", "M1", "w.tif#1.webp")
    real = office.FtpClient.read_range
    fail_at, error = 1, None

    def read_range(self, path, offset, length, *, deadline=None):
        nonlocal fail_at
        if path == first:
            fail_at -= 1
            if fail_at < 0:
                raise error
        return real(self, path, offset, length, deadline=deadline)

    monkeypatch.setattr(office.FtpClient, "read_range", read_range)
    korean = "550 없음".encode("cp949")
    # Refused at once, in the host's own charset: not in this folder.
    fail_at, error = 0, UnicodeDecodeError("utf-8", korean, 4, 5, "invalid")
    assert abs(_level(office.fetch_image(locator, _config=provision.cfg).data) - 10) <= 2
    # Trouble half way through a file that IS there: never its namesake.
    provision.files[first] = _wafer([200])
    office._frame_index.cache_clear()
    for trouble in (error, error_perm("550 gone")):
        fail_at, error = 1, trouble
        with pytest.raises(SourceUnavailable):
            office.fetch_image(locator, _config=provision.cfg)


def test_a_denied_read_does_not_move_on_to_a_namesake(provision):
    provision.error = error_perm("550 Access is denied.")
    with pytest.raises(SourceUnavailable):
        office.fetch_image(ImageLocator("10.0.0.8", "provision", "M1", "w.tif#1.webp"), _config=provision.cfg)


def test_provision_job_reports_every_name_once(provision):
    def run():
        seen = []
        office.download_all(
            "10.0.0.8", "provision", "M1", ["w.tif#3.webp", "7", "w.tif#9.webp", "w.tif#1.webp"],
            lambda name, fetched, error: seen.append((name, bool(fetched), bool(error))),
            _config=provision.cfg,
        )
        return seen

    assert sorted(run()) == [
        ("7", False, True), ("w.tif#1.webp", True, False), ("w.tif#3.webp", True, False), ("w.tif#9.webp", False, True),
    ]
    logins = len(provision.clients)
    office.download_all("10.0.0.8", "provision", "M1", [], print, _config=provision.cfg)
    assert len(provision.clients) == logins, "nothing to fetch, no login"
    provision.error = OSError("down")
    assert len(run()) == 4 and not any(ok for _, ok, _ in run())


# ── office adapter: a Provision run with one folder of TIFFs per row ────────


@pytest.fixture
def sites(provision, monkeypatch):
    """Sequences 1 and 2 have a folder each, both with a top.tif; 3 has none."""
    run = "/R_Drive/WaferResults/RUN1/Images"
    provision.files = {
        f"{run}/Site1/top.tif": _wafer([10]), f"{run}/Site2/top.tif": _wafer([200]),
        f"{run}/Site1/stack.TIFF": _wafer([30, 60]), f"{run}/Site1/run.csv": b"x",
    }
    provision.listed, provision.reads = [], []
    provision.payload = payload = {
        "eqp_ip": "10.0.0.8",
        "exe_detail_info": {"provision_results_image_path": r"\\10.1.2.3\data3\WaferResults\RUN1\Images"},
        "rows": [
            {"sequence": 1, "mp_image_names": [], "image_site_path": "Site1"},
            {"sequence": 2, "mp_image_names": [], "image_site_path": "\\Site2\\"},
            {"sequence": 3, "mp_image_names": []},
            {"sequence": 4, "mp_image_names": [], "image_site_path": "Site9"},
            {"sequence": 5, "mp_image_names": [], "image_site_path": "..\\Site1"},
        ],
    }

    def list_details(self, folder, pattern=None, *, deadline=None):
        provision.listed.append(folder)
        if provision.error:
            raise provision.error
        found = [p.rsplit("/", 1)[1] for p in provision.files if p.startswith(f"{folder}/")]
        if not found:
            raise error_perm("550 not found")
        return [SimpleNamespace(name=n, is_dir=False) for n in found] + [
            SimpleNamespace(name="old.tif", is_dir=True), SimpleNamespace(name=".hidden.tif", is_dir=False)]

    def read_file(msr):
        provision.reads.append(msr)
        return payload

    monkeypatch.setattr(office.FtpClient, "list_details", list_details, raising=False)
    monkeypatch.setattr("backend.msr_file.data.get_msr_file", read_file)
    return provision


RUN1 = "/R_Drive/WaferResults/RUN1/Images"


def _site_name(tiff, sequence, folder):
    return site_tiff_name(tiff, sequence, f"{RUN1}/{folder}")


def _site_level(sites, name):
    locator = ImageLocator("10.0.0.8", "provision", "M1", name)
    return _level(office.fetch_image(locator, _config=sites.cfg).data)


def test_a_site_lists_the_tiffs_of_its_own_folder(sites):
    listed = office.list_site_images("10.0.0.8", "M1", 1, _config=sites.cfg)
    assert listed == [_site_name("stack.TIFF", 1, "Site1"), _site_name("top.tif", 1, "Site1")]
    assert office.list_site_images("10.0.0.8", "M1", 2, _config=sites.cfg) == [_site_name("top.tif", 2, "Site2")]
    assert sites.listed == [f"{RUN1}/Site1", f"{RUN1}/Site2"]
    assert {(c["host"], c["user"]) for c in sites.clients} == {("10.9.9.9", "puser")}
    assert sites.reads == ["M1"], "the measurement file is read once, not per site"


def test_the_tiffs_of_a_big_site_are_listed_in_counting_order(sites):
    sites.files = {f"{RUN1}/Site2/img_{n}.tif": b"" for n in range(271, 0, -1)}
    listed = office.list_site_images("10.0.0.8", "M1", 2, _config=sites.cfg)
    assert [parse_site_tiff(n)[0] for n in listed] == [f"img_{n}.tif" for n in range(1, 272)]


def test_a_site_tiff_is_read_from_its_own_folder(sites):
    assert abs(_site_level(sites, _site_name("top.tif", 1, "Site1")) - 10) <= 2
    assert abs(_site_level(sites, _site_name("top.tif", 2, "Site2")) - 200) <= 2
    one, stack = _site_name("top.tif", 1, "Site1"), _site_name("stack.TIFF", 1, "Site1")
    seen = {}
    office.download_all(
        "10.0.0.8", "provision", "M1", [one, stack],
        lambda name, fetched, error: seen.update({name: error}), _config=sites.cfg)
    assert seen[one] is None
    # Two pages, and no number we hold says which one is meant.
    assert "several pages" in seen[stack]


def test_a_run_loaded_again_with_another_folder_never_shows_the_old_picture(sites, monkeypatch):
    [_, old] = office.list_site_images("10.0.0.8", "M1", 1, _config=sites.cfg)
    assert abs(_site_level(sites, old) - 10) <= 2
    sites.payload["rows"][0]["image_site_path"] = "Site2"
    now = time.monotonic() + amat._KEEP_SECONDS
    monkeypatch.setattr(amat, "time", SimpleNamespace(monotonic=lambda: now))
    [new] = office.list_site_images("10.0.0.8", "M1", 1, _config=sites.cfg)
    assert new != old, "the name is the key of every cache, in the app and in the browser"
    assert abs(_site_level(sites, new) - 200) <= 2
    with pytest.raises(ImageNotFound):
        _site_level(sites, old)


def test_a_worker_that_kept_the_old_folder_still_serves_the_new_picture(sites):
    office.list_site_images("10.0.0.8", "M1", 1, _config=sites.cfg)
    sites.payload["rows"][0]["image_site_path"] = "Site2"  # listed by another worker
    assert abs(_site_level(sites, _site_name("top.tif", 1, "Site2")) - 200) <= 2


def test_a_page_with_the_new_folder_gets_the_new_folder_at_once(sites):
    run = sites.payload["exe_detail_info"]["provision_results_image_path"]
    office.list_site_images("10.0.0.8", "M1", 1, _config=sites.cfg)
    amat.confirm_site_folder("10.0.0.8", "M1", 1, run, "Site1")
    assert sites.reads == ["M1"], "nothing changed, nothing read"
    sites.payload["rows"][0]["image_site_path"] = "Site2"
    amat.confirm_site_folder("10.0.0.8", "M1", 1, run, "Site2")
    assert office.list_site_images("10.0.0.8", "M1", 1, _config=sites.cfg) == [_site_name("top.tif", 1, "Site2")]
    for stale in ((run, "Site1"), (run + "2", "Site2")):  # a page opened before the reload
        with pytest.raises(ImageNotFound):
            amat.confirm_site_folder("10.0.0.8", "M1", 1, *stale)


def test_one_number_with_two_folders_has_no_folder(sites):
    sites.payload["rows"].append({"sequence": 1, "mp_image_names": [], "image_site_path": "Site2"})
    sites.payload["rows"].append({"sequence": 2, "mp_image_names": [], "image_site_path": "\\Site2\\"})
    with pytest.raises(ImageNotFound):
        office.list_site_images("10.0.0.8", "M1", 1, _config=sites.cfg)
    assert office.list_site_images("10.0.0.8", "M1", 2, _config=sites.cfg)


@pytest.mark.parametrize("sequence, error", [(3, ImageNotFound), (4, ImageNotFound), (5, InvalidLocator), (99, ImageNotFound)])
def test_a_site_without_a_usable_folder_lists_nothing(sites, sequence, error):
    with pytest.raises(error):
        office.list_site_images("10.0.0.8", "M1", sequence, _config=sites.cfg)


def test_a_data_host_that_does_not_answer_is_not_an_empty_site(sites):
    korean = UnicodeDecodeError("utf-8", "550 없음".encode("cp949"), 4, 5, "invalid")
    for trouble, error in (
        (OSError("down"), SourceUnavailable), (office.TransferTimeout("slow"), SourceUnavailable),
        (error_perm("530 login"), SourceUnavailable), (korean, ImageNotFound),
        (error_perm("550 Permission denied"), SourceUnavailable),
        (error_perm("550 Access not allowed"), SourceUnavailable),
        (error_perm("550 접근 권한이 없습니다"), SourceUnavailable),
        (error_perm("550 The system cannot find the file specified."), ImageNotFound),
        (error_perm("550 /Images/Access01: No such file or directory"), ImageNotFound),
        (UnicodeDecodeError("utf-8", "550 액세스 거부".encode("cp949"), 4, 5, "invalid"), SourceUnavailable),
        (error_perm("550 액세스 거부".encode("cp949").decode("latin-1")), SourceUnavailable),
    ):
        sites.error = trouble
        with pytest.raises(error):
            office.list_site_images("10.0.0.8", "M1", 1, _config=sites.cfg)


# ── routes, at home ─────────────────────────────────────────────────────────


@pytest.fixture
def client(tmp_path, monkeypatch):
    ftp_accounts._ROSTER.clear()
    monkeypatch.setenv("SKEWNONO_DATA_PROVIDER", "mock")
    monkeypatch.setenv("IMAGE_CACHE_DIR", str(tmp_path))
    app = Flask(__name__)
    app.register_blueprint(bp, url_prefix="/api")
    return app.test_client()


@pytest.mark.parametrize("family, kind, ext", [
    ("veritysem", "image/svg+xml", ".jpeg"), ("provision", "image/webp", ".webp"),
])
def test_an_amat_measurement_lists_and_serves(client, tmp_path, family, kind, ext):
    row = meas_mock.search_meas_hist(tool_type=family, limit=1)["rows"][0]
    q = f"eqp_ip={row['eqp_ip']}&class_name={quote(row['class_name'])}&msr={quote(row['msr'])}"
    names = client.get(f"/api/msr-images?{q}").get_json()["images"]
    assert names and len(set(names)) == len(names)
    r = client.get(f"/api/msr-image?{q}&name={quote(names[0])}&preview=1")
    assert (r.status_code, r.mimetype) == (200, kind)
    assert ext in r.headers["Content-Disposition"]
    # MSR + file (+ ID) make the key; the client's class_name does not.
    assert (tmp_path / row["eqp_ip"] / family / row["msr"] / names[0]).is_file()


def test_a_cached_frame_outlives_the_tools_sem_list_row(client):
    row = meas_mock.search_meas_hist(tool_type="provision", limit=1)["rows"][0]
    query = {"eqp_ip": row["eqp_ip"], "class_name": row["class_name"], "msr": row["msr"]}
    names = client.get("/api/msr-images", query_string=query).get_json()["images"]
    assert client.get("/api/msr-image", query_string={**query, "name": names[0]}).status_code == 200
    ftp_accounts._ROSTER.update(rows=[], at=time.monotonic())
    assert client.get("/api/msr-image", query_string={**query, "name": names[0]}).status_code == 200
    assert client.get("/api/msr-image", query_string={**query, "name": names[1]}).status_code == 503


def test_provision_names_belong_to_the_tool_that_measured(client):
    rows = meas_mock.search_meas_hist(tool_type="provision", limit=200)["rows"]
    other = next(r for r in rows if r["eqp_ip"] != rows[0]["eqp_ip"])
    r = client.get("/api/msr-images", query_string={
        "eqp_ip": other["eqp_ip"], "class_name": "x", "msr": rows[0]["msr"],
    })
    assert r.status_code == 404


def test_a_provision_name_without_its_tiff_is_a_400(client):
    row = meas_mock.search_meas_hist(tool_type="provision", limit=1)["rows"][0]
    r = client.get("/api/msr-image", query_string={
        "eqp_ip": row["eqp_ip"], "class_name": row["class_name"], "msr": row["msr"], "name": "12",
    })
    assert (r.status_code, r.get_json()["code"]) == (400, "invalid_locator")


def test_the_72_hour_sweep_reaches_amat_images(tmp_path):
    import os

    from backend.msr_image.cache import DiskImageCache
    from backend.msr_image.config import load_config
    from backend.msr_image.contracts import FetchedImage

    cache = DiskImageCache(str(tmp_path))
    old = ImageLocator("10.0.0.8", "provision", "M1", "w.tif#1.webp")
    new = ImageLocator("10.0.0.7", "veritysem", "M1", "a.jpg")
    for locator in (old, new):
        cache.put(locator, FetchedImage(b"x", "image/webp", None))
    stale = time.time() - 73 * 3600
    os.utime(tmp_path / "10.0.0.8" / "provision" / "M1" / "w.tif#1.webp", (stale, stale))
    assert load_config({}).ttl_hours == 72
    assert cache.purge(72) == 1
    assert cache.get(old) is None and cache.get(new) is not None


def test_a_site_of_a_provision_run_lists_and_serves_its_tiffs(client):
    rows = meas_mock.search_meas_hist(tool_type="provision", limit=200)["rows"]
    row = next(r for r in rows if r["recipe_name"] == msr_mock._SITE_FOLDER_RECIPE)
    file = msr_mock.get_msr_file(row["msr"])
    site = next(r for r in file["rows"] if r.get("image_site_path"))
    query = {"eqp_ip": row["eqp_ip"], "class_name": row["class_name"], "msr": row["msr"]}

    def get(**extra):
        return client.get("/api/msr-images", query_string={**query, **extra})

    assert get().get_json()["images"] == []  # nothing is named for the whole run
    names = get(sequence=site["sequence"]).get_json()["images"]
    assert names and all(parse_site_tiff(n)[1] == site["sequence"] for n in names)
    r = client.get("/api/msr-image", query_string={**query, "name": names[0], "preview": 1})
    assert (r.status_code, r.mimetype) == (200, "image/webp")
    folder = {"run_path": file["exe_detail_info"]["provision_results_image_path"], "site_path": site["image_site_path"]}
    assert get(sequence=site["sequence"], **folder).get_json()["images"] == names
    assert get(sequence=site["sequence"], **{**folder, "site_path": "Elsewhere"}).status_code == 404
    for wrong in (f"absent.tif@{site['sequence']}-00000000.webp", names[0].replace(f"@{site['sequence']}-", "@999999-")):
        assert client.get("/api/msr-image", query_string={**query, "name": wrong}).status_code == 404
    assert get(sequence="x").status_code == 400 and get(sequence=10**9).status_code == 404
    verity = meas_mock.search_meas_hist(tool_type="veritysem", limit=1)["rows"][0]
    other = {"eqp_ip": verity["eqp_ip"], "class_name": verity["class_name"], "msr": verity["msr"], "sequence": 1}
    assert client.get("/api/msr-images", query_string=other).status_code == 400
