"""Nightly retention for the VeritySEM / Provision measurement pickles.

Deletes ``amat_sem/{veritysem,provision}/dict_pkl/YYYY/MM/DD/`` folders once
they are past the 60-day window ``meas_hist`` serves. Hitachi's pickles are NOT
handled here: the Airflow DAG ``minio_purge_old_pickles`` in flask_modules
sweeps ``hitachi_sem/`` and knows nothing about ``amat_sem/``.

These objects are source data, not a cache -- recovery means running the office
loader again. Hence:

* ``raw_msr`` is never listed. The originals are kept (03-loader-spec.md), and
  VeritySEM's image lookup still reads the KLA header from there;
* the window is counted back from the newest folder when loading has stalled,
  because meas_hist anchors its 60 days on the family's latest timestamp and
  not on today;
* a retention below 61 days is raised to 61, and 0 or less disables the job.
"""

import logging
import os
from datetime import datetime
from zoneinfo import ZoneInfo

from backend._runtime.data_provider import get_data_provider

logger = logging.getLogger("skewnono.scheduler")

# meas_hist's 60-day window plus one day.
MIN_RETENTION_DAYS = 61
# Relative to minio_config.PREFIX, like the minio_pkl values themselves.
PICKLE_FOLDERS = ("amat_sem/veritysem/dict_pkl", "amat_sem/provision/dict_pkl")


def retention_days() -> int:
    """Days to keep; 0 means the job is off."""
    try:
        days = int(os.environ.get("SKEWNONO_AMAT_PICKLE_RETENTION_DAYS", "").strip())
    except ValueError:
        return MIN_RETENTION_DAYS
    if days <= 0:
        return 0
    if days < MIN_RETENTION_DAYS:
        logger.warning(
            "SKEWNONO_AMAT_PICKLE_RETENTION_DAYS=%d would delete pickles meas_hist "
            "still serves; using %d", days, MIN_RETENTION_DAYS,
        )
        return MIN_RETENTION_DAYS
    return days


def purge_amat_pickles(store=None) -> int:
    """Delete expired day folders in both families; returns how many."""
    days = retention_days()
    if not days:
        logger.warning("amat_pickle_purge disabled by its retention setting")
        return 0
    if store is None:
        if get_data_provider("msr_file") != "office":
            logger.info("amat_pickle_purge: msr_file is on mock; nothing to sweep")
            return 0
        from minio_handler import MinioObject  # office-only dependency

        store = MinioObject()

    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    removed = 0
    failures: list[str] = []
    for base in PICKLE_FOLDERS:
        # One family failing must not keep the other from being swept.
        try:
            folders = store.list_date_folders(base)
            if not folders:
                logger.info("amat_pickle_purge: no date folders under %s", base)
                continue
            lag = max(0, (today - folders[-1].date).days)
            result = store.delete_older_than(days + lag, base)
        except Exception as exc:  # noqa: BLE001 -- re-raised below
            logger.exception("amat_pickle_purge failed under %s", base)
            failures.append(f"{base}: {exc!r}")
            continue
        if result.errors:
            failures.append(f"{base}: {len(result.errors)} object(s) not deleted")
            logger.error("amat_pickle_purge errors under %s: %s", base, result.errors[:5])
            continue
        removed += len(result.folders)
        logger.info(
            "amat_pickle_purge removed %d day folder(s) under %s (keep %dd, load lag %dd): %s",
            len(result.folders), base, days, lag, [f.path for f in result.folders],
        )
    if failures:
        # Raised so /api/health/jobs shows an error, not a clean end.
        raise RuntimeError("amat_pickle_purge: " + "; ".join(failures))
    return removed
