"""Run against the real MinioObject date-folder code over an in-memory bucket."""

from datetime import datetime, timedelta
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import pytest

from backend._scheduler.tasks.amat_pickles import purge_amat_pickles, retention_days
from minio_handler import object as minio_object

ENV = "SKEWNONO_AMAT_PICKLE_RETENTION_DAYS"
NS = "2067928/"
VERITY = "amat_sem/veritysem/dict_pkl"
PROVISION = "amat_sem/provision/dict_pkl"


class FakeClient:
    def __init__(self, keys):
        self.keys = set(keys)
        self.fail_under = None
        self.refuse = False

    def list_objects(self, bucket_name, prefix, recursive):
        if self.fail_under and self.fail_under in prefix:
            raise ConnectionError("minio down")
        names = {k for k in self.keys if k.startswith(prefix)}
        if not recursive:
            names = {
                prefix + rest.split("/")[0] + ("/" if "/" in rest else "")
                for rest in (k[len(prefix):] for k in names)
            }
        return [SimpleNamespace(object_name=n) for n in sorted(names)]

    def remove_objects(self, bucket_name, targets):
        if self.refuse:
            return ["AccessDenied"]
        self.keys -= set(targets)
        return []


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.delenv(ENV, raising=False)
    monkeypatch.setattr(minio_object, "_delete_object_class", lambda: str)


def _key(base, days_ago):
    day = datetime.now(ZoneInfo("Asia/Seoul")).date() - timedelta(days=days_ago)
    return f"{NS}{base}/{day:%Y/%m/%d}/M.pkl"


def _store(*keys):
    client = FakeClient(keys)
    return minio_object.MinioObject(client=client, bucket="user", prefix=NS), client


def test_both_families_lose_only_folders_past_the_window():
    kept = {_key(base, n) for base in (VERITY, PROVISION) for n in (0, 60, 61)}
    old = {_key(VERITY, 62), _key(PROVISION, 200)}
    store, client = _store(*kept, *old)
    assert purge_amat_pickles(store) == 2
    assert client.keys == kept


def test_originals_and_hitachi_are_never_touched():
    others = {
        _key("amat_sem/veritysem/raw_msr", 400),
        _key("amat_sem/provision/raw_msr", 400),
        _key("hitachi_sem/cdsem/dict_pkl", 400),
    }
    store, client = _store(*others, _key(VERITY, 0))
    assert purge_amat_pickles(store) == 0
    assert others <= client.keys


def test_a_stalled_loader_does_not_shrink_the_served_window():
    # Newest load 30 days ago: meas_hist still serves back to day 90.
    kept = {_key(VERITY, 30), _key(VERITY, 90)}
    store, client = _store(*kept, _key(VERITY, 92))
    assert purge_amat_pickles(store) == 1
    assert client.keys == kept


def test_one_family_failing_still_sweeps_the_other_and_reports():
    store, client = _store(_key(PROVISION, 0), _key(PROVISION, 90))
    client.fail_under = "veritysem"
    with pytest.raises(RuntimeError, match="veritysem"):
        purge_amat_pickles(store)
    assert client.keys == {_key(PROVISION, 0)}


def test_refused_deletes_are_an_error_not_a_success():
    store, client = _store(_key(VERITY, 0), _key(VERITY, 90))
    client.refuse = True
    with pytest.raises(RuntimeError, match="not deleted"):
        purge_amat_pickles(store)


@pytest.mark.parametrize(
    "raw,expected", [("", 61), ("soon", 61), ("90", 90), ("30", 61), ("0", 0), ("-1", 0)]
)
def test_retention_setting(monkeypatch, raw, expected):
    monkeypatch.setenv(ENV, raw)
    assert retention_days() == expected


def test_zero_retention_deletes_nothing(monkeypatch):
    monkeypatch.setenv(ENV, "0")
    store, client = _store(_key(VERITY, 0), _key(VERITY, 400))
    assert purge_amat_pickles(store) == 0
    assert len(client.keys) == 2


def test_mock_mode_never_reaches_minio(monkeypatch):
    monkeypatch.setenv("SKEWNONO_MSR_FILE_PROVIDER", "mock")

    def boom(*_a, **_k):
        raise AssertionError("opened MinIO on mock")

    monkeypatch.setattr("minio_handler.MinioObject", boom)
    assert purge_amat_pickles() == 0
