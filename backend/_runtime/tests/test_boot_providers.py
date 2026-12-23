"""The startup provider table and its logger."""

import logging
import subprocess
import sys
from pathlib import Path

import pytest

from backend._logging.providers import install_provider_logging, logger
from backend._runtime import boot


_REPO_ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture
def captured():
    """Capture on the logger itself.

    caplog attaches to the ROOT logger, and skewnono.providers deliberately
    sets propagate=False so its table cannot be swallowed by whatever the root
    level happens to be — which also means caplog never sees these records.
    """
    install_provider_logging()
    records: list[str] = []

    class _Sink(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            records.append(record.getMessage())

    sink = _Sink()
    logger.addHandler(sink)
    yield records
    logger.removeHandler(sink)


def test_table_names_every_feature_with_provider_and_reason(
    monkeypatch, wired, captured
):
    monkeypatch.setenv("SKEWNONO_SITE", "office")
    boot.log_provider_table()
    text = "\n".join(captured)

    assert "mode=office" in text
    assert "sem_list" in text and "providers/office.py found" in text
    assert "afm" in text and "no providers/office.py" in text


def test_table_counts_only_the_features_actually_on_office(
    monkeypatch, wired, captured
):
    monkeypatch.setenv("SKEWNONO_SITE", "office")
    boot.log_provider_table()
    assert "2/4 features on office" in captured[0]


def test_stale_office_copy_is_named_at_boot(monkeypatch, wired, captured):
    """The gap the provider table cannot see.

    office.py is gitignored, so `git pull` moves office_example.py forward and
    leaves the running copy behind — the feature still resolves to "office"
    and still answers 200 while executing last week's adapter. Boot has to say
    so, because nothing else will.
    """
    monkeypatch.setenv("SKEWNONO_SITE", "office")
    monkeypatch.setattr(
        boot, "stale_adapters",
        lambda: [(_FakeAdapter("sem_list"), "copy of abc1234 (2026-07-21)")],
    )
    boot.log_provider_table()
    text = "\n".join(captured)

    assert "STALE office.py: sem_list" in text
    assert "copy of abc1234 (2026-07-21)" in text
    assert "sync_office_adapters sem_list" in text


def test_home_instance_does_not_run_the_stale_check(monkeypatch, wired, captured):
    """No feature serves office data at home, so an old copy changes nothing —
    and the check costs git subprocesses to say so."""
    monkeypatch.setenv("SKEWNONO_SITE", "home")
    called = []
    monkeypatch.setattr(
        boot, "stale_adapters", lambda: called.append(1) or [],
    )
    boot.log_provider_table()

    assert called == []
    assert "STALE" not in "\n".join(captured)


def test_a_broken_stale_check_never_stops_boot(monkeypatch, wired, captured):
    monkeypatch.setenv("SKEWNONO_SITE", "office")

    def explode():
        raise RuntimeError("git went missing")

    monkeypatch.setattr(boot, "stale_adapters", explode)
    boot.log_provider_table()  # must not raise

    assert "features on office" in captured[0]


class _FakeAdapter:
    def __init__(self, slug: str) -> None:
        self.slug = slug
        self.name = slug.rsplit("/", 1)[-1]


def test_install_is_idempotent_and_configures_the_logger():
    """The logger must carry its own handler and level like skewnono.activity —
    app.logger defaults to WARNING, which would make the table invisible in
    exactly the deployment where it matters."""
    install_provider_logging()
    before = len(logger.handlers)
    install_provider_logging()

    assert len(logger.handlers) == before  # no duplicate handler, no dupe lines
    assert logger.level == logging.INFO
    assert logger.propagate is False


def test_importing_the_logger_does_not_configure_it():
    """Setup belongs in a function the app factory calls, not an import side
    effect: hardware's office adapter imports this logger, and that import
    must not mutate global logging state.

    Run in a subprocess because this process has already configured it.
    """
    result = subprocess.run(
        [
            sys.executable,
            "-c",
            "from backend._logging.providers import logger;"
            "print(len(logger.handlers), logger.level)",
        ],
        capture_output=True,
        text=True,
        cwd=_REPO_ROOT,
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "0 0"


@pytest.mark.parametrize(
    "accounts,missing",
    [
        ("", "PROVISION, PROVISION@DATA, VERITYSEM"),
        ("VERITYSEM=rtauser:pw", "PROVISION, PROVISION@DATA"),
        ("VERITYSEM=rtauser:pw,PROVISION=amat:pw", "PROVISION@DATA"),
        ("veritysem=rtauser:pw,Provision=amat:pw,provision@data=wf:pw", None),
    ],
)
def test_an_office_ftp_feature_without_amat_accounts_is_warned(
    monkeypatch, captured, accounts, missing
):
    monkeypatch.setenv("SKEWNONO_TOOL_FTP_ACCOUNTS", accounts)
    boot._warn_about_missing_ftp_accounts({"tool_files"})
    warned = [line for line in captured if "SKEWNONO_TOOL_FTP_ACCOUNTS" in line]
    if missing is None:
        assert warned == []
    else:
        assert len(warned) == 1 and missing in warned[0]


def test_no_ftp_account_warning_when_no_ftp_feature_is_on_office(monkeypatch, captured):
    monkeypatch.setenv("SKEWNONO_TOOL_FTP_ACCOUNTS", "")
    boot._warn_about_missing_ftp_accounts({"sem_list", "storage"})
    assert not [line for line in captured if "SKEWNONO_TOOL_FTP_ACCOUNTS" in line]
