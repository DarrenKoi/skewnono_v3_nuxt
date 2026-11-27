"""Load backend/.env for every backend test run.

The Flask app factory calls load_dotenv at startup, but pytest imports
feature modules directly without creating an app. Office-mode contract
tests (SKEWNONO_<FEATURE>_PROVIDER=office) need the REDIS_* / connection
vars from .env, so mirror the app factory's loading here.
"""

from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

# The scheduler kill switch used to be set here. It lives in the ROOT
# conftest.py now: this file is not loaded for a focused `pytest tests/...`
# run, which also builds apps.


import time  # noqa: E402

import pytest  # noqa: E402

# IPs the FTP office-template tests dial. msr_image/ftp_accounts.py refuses
# any IP absent from sem_list (the SSRF guard), so those tests seed this roster.
_TEST_TOOL_IPS = ("10.0.0.1", "10.0.0.2", "10.1.2.3")


@pytest.fixture
def ftp_roster():
    from backend.msr_image import ftp_accounts

    rows = [
        {"eqp_ip": ip, "eqp_id": f"T{i}", "fab_name": "R3", "eqp_model_cd": ""}
        for i, ip in enumerate(_TEST_TOOL_IPS)
    ]
    ftp_accounts._ROSTER.clear()
    ftp_accounts._ROSTER.update(rows=rows, at=time.monotonic())
    yield rows
    ftp_accounts._ROSTER.clear()
