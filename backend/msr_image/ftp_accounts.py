"""Which FTP account reaches which tool.

One fleet is not one account. Hitachi tools share ``hitachi``/``hid``; the AMAT
families each have their own -- VeritySEM one account, Provision another
(user-confirmed 2026-10-14, superseding the 2026-08-28 "by fab and by tool,
never by family"). Provision has a second one for its separate data host: a key
with ``@DATA`` appended (user-confirmed 2026-12-23).
``SKEWNONO_TOOL_FTP_ACCOUNTS`` names the exceptions by eqp_id, fab_name or
family slug, and everything else keeps the fleet pair; the parse lives in
``config._accounts``.

The resolved account rides on the ``HostSpec``, not on the downloader, because
the credential is a property of the HOST: one run can span two accounts, which
neither the downloader's single pair nor the FTP proxy host's single
``FTP_PROXY_FTP_USER`` pair can express.

``account_for`` is PURE over rows, the same shape as ``sem_list/roster.py`` and
``ebeam/live_alarm/roster.py``, and for the same reason that file gives: mock
providers import ``sem_list.providers.mock`` directly while office adapters go
through ``sem_list.data``, so a helper that picked its own source would break
that split. ``ftp_account_lookup`` is the office-side loader that supplies the
rows.
"""

import logging
import threading
import time
from collections.abc import Callable, Iterable, Mapping
from typing import Any

from backend.ebeam._tool_specs import model_to_tool_type
from backend.msr_image.config import ImageConfig
from backend.msr_image.errors import InvalidToolIp, SourceUnavailable

__all__ = ["account_for", "ftp_account_lookup", "tool_row"]

_LOG = logging.getLogger(__name__)

# The roster is re-read at most this often. A plain cache would leave a newly
# installed tool resolving to the fleet account until the next restart -- the
# silent wrong-account login this whole mechanism exists to prevent -- and no
# cache would cost a roster read per thumbnail (see ftp_account_lookup).
_ROSTER_TTL_SECONDS = 300.0
_ROSTER: dict[str, Any] = {}
# While the first load keeps failing, the next try waits this long: every image
# request asks for the roster, cached images included, and an unreachable Redis
# takes seconds to say so.
_RETRY_SECONDS = 15.0
_FAILED: dict[str, Any] = {}
# One request refreshes; the others go on with the old rows (or, before the
# first load, wait for it).
_REFRESH = threading.Lock()


def account_for(
    rows: Iterable[Mapping[str, Any]],
    accounts: Mapping[str, tuple[str, str]],
    eqp_ip: str,
    role: str = "tool",
) -> dict[str, str]:
    """The ``HostSpec`` credential kwargs for one tool. PURE.

    ``{}`` means the downloader's own account already covers this tool, which
    is the answer for every tool no entry names. An IP with no sem_list row
    raises ``InvalidToolIp``.

    ``role="data"`` is Provision's data host: every ``<key>@DATA`` entry is tried
    first, then the plain keys. ``eqp_ip`` still identifies the tool either way.

    The tool is identified through its ``sem_list`` row, never by parsing the
    id: ``ebeam/_tool_specs.py`` is explicit that an ``eqp_id`` is a lookup key
    and not a description, and the same holds for a ``fab_name``.
    """
    row = next((r for r in rows if r["eqp_ip"] == eqp_ip), None)
    if row is None:
        # Refused, never "fall back to the fleet account". The IP reaches here
        # from the client (msr_image routes take it as a query arg), and
        # validate_tool_ip only checks it is IPv4 -- so a fallback handed the
        # fleet USER/PASS, in cleartext, to any FTP listener a user pointed it
        # at, their own PC included. A subnet allowlist cannot close that:
        # user PCs sit inside the tool subnets. The roster is the allowlist.
        raise InvalidToolIp(f"not a sem_list tool: {eqp_ip!r}")
    # Most specific first: a tool entry is the exception to its fab's, and a
    # fab entry the exception to its family's. The family comes from the model
    # code like everywhere else, never from the id.
    family = model_to_tool_type(row.get("eqp_model_cd", "")) or ""
    keys = [key.strip().upper() for key in (row["eqp_id"], row["fab_name"], family) if key]
    if role == "data":
        keys = [f"{key}@DATA" for key in keys] + keys
    for key in keys:
        found = accounts.get(key)
        if found is not None:
            return {"user": found[0], "password": found[1]}
    return {}


def _roster() -> list[Mapping[str, Any]]:
    """The sem_list rows, re-read at most every ``_ROSTER_TTL_SECONDS``.

    A refresh failure serves the previous rows rather than blanking accounts
    that worked a minute ago; the FIRST load raises, because falling back to
    the fleet account for a tool that has its own is precisely the wrong-login
    failure being prevented. Same bargain ``ebeam/_office_search.ttl_cache``
    strikes, restated here so ``msr_image`` need not import the OpenSearch
    module to get it.
    """
    if _ROSTER and time.monotonic() - _ROSTER["at"] < _ROSTER_TTL_SECONDS:
        return _ROSTER["rows"]
    if not _REFRESH.acquire(blocking=not _ROSTER):
        return _ROSTER["rows"]
    try:
        return _load_roster()
    finally:
        _REFRESH.release()


def _load_roster() -> list[Mapping[str, Any]]:
    now = time.monotonic()
    if _ROSTER and now - _ROSTER["at"] < _ROSTER_TTL_SECONDS:
        return _ROSTER["rows"]  # loaded while this request waited
    # Imported here, not at module scope: this module is imported by office
    # adapters that must not pull the sem_list provider chain at import time.
    from backend.sem_list.data import get_sem_list

    if not _ROSTER and _FAILED and now - _FAILED["at"] < _RETRY_SECONDS:
        raise SourceUnavailable("tool roster is unavailable") from _FAILED["error"]
    try:
        rows = get_sem_list()
    except Exception as exc:
        if not _ROSTER:
            _FAILED.update(at=now, error=exc)
            raise
        _LOG.exception("sem_list refresh failed; serving the previous roster")
        _ROSTER["at"] = now  # back off a full TTL before retrying
        return _ROSTER["rows"]
    _ROSTER.update(rows=rows, at=now)
    return rows


def tool_row(eqp_ip: str) -> Mapping[str, Any] | None:
    """The sem_list row of one tool, from the TTL-cached roster."""
    return next((r for r in _roster() if r["eqp_ip"] == eqp_ip), None)


def ftp_account_lookup(cfg: ImageConfig) -> Callable[[str], dict[str, str]]:
    """``eqp_ip -> HostSpec credential kwargs``, for spreading into a spec.

    Raises ``InvalidToolIp`` for an IP that is not in sem_list. The roster is
    read even when no accounts are declared: it is the SSRF allowlist as well
    as the account map, and it is TTL-cached (``_ROSTER_TTL_SECONDS``).
    """
    accounts = cfg.ftp_accounts
    return lambda eqp_ip: account_for(_roster(), accounts, eqp_ip)
