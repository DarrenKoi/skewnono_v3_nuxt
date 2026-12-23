import pytest


@pytest.fixture(autouse=True)
def _forget_roster_failure():
    """A test that breaks the roster must not make the next one fail fast."""
    from backend.msr_image import ftp_accounts

    ftp_accounts._FAILED.clear()
    yield
    ftp_accounts._FAILED.clear()
