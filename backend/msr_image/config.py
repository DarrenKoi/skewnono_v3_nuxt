"""Environment-driven config for msr_image (both phases read the same keys)."""

import logging
import os
from collections.abc import Mapping
from dataclasses import dataclass, field


_LOG = logging.getLogger(__name__)


def _accounts(env: Mapping[str, str], key: str) -> dict[str, tuple[str, str]]:
    """Parse ``KEY=user:password`` pairs into a per-tool credential map.

    ``SKEWNONO_TOOL_FTP_ACCOUNTS=VERITYSEM=user:pw,PROVISION=other:pw2``

    A KEY is an ``eqp_id``, a ``fab_name`` or a family slug (``VERITYSEM``,
    ``PROVISION``) -- the AMAT families each use their own account
    (user-confirmed 2026-10-14). ``KEY@DATA`` is the account of a Provision's
    data host (see ``ftp_accounts.account_for``). Keys are upper-cased on both sides of the match: a case
    slip would otherwise resolve to the fleet default silently, which is the
    same wrong-account-not-an-error failure this whole mechanism exists to stop.

    A password may contain ``:`` (only the first splits); a KEY may not contain
    ``=``. Malformed entries are logged and skipped rather than raising -- a
    typo in one tool's entry must not take the whole feature down at import.
    """
    accounts: dict[str, tuple[str, str]] = {}
    for position, entry in enumerate(env.get(key, "").split(","), start=1):
        entry = entry.strip()
        if not entry:
            continue
        name, sep, credential = entry.partition("=")
        user, colon, password = credential.partition(":")
        if not (sep and colon and name.strip() and user.strip()):
            # The position only: any part of a mistyped entry may be a password.
            _LOG.warning("%s: ignoring malformed entry #%d", key, position)
            continue
        accounts[name.strip().upper()] = (user.strip(), password)
    return accounts


def _int(env: Mapping[str, str], key: str, default: int) -> int:
    try:
        return int(env.get(key, "").strip())
    except ValueError:
        return default


def _float(env: Mapping[str, str], key: str, default: float) -> float:
    try:
        return float(env.get(key, "").strip())
    except ValueError:
        return default


def _encoding(env: Mapping[str, str], key: str) -> str:
    # Rejected at load, not at first FTP call: an unknown codec would surface
    # as a LookupError inside every fetch, reported per tool as if the tools
    # were at fault. str.encode, not codecs.lookup: lookup also accepts
    # bytes-to-bytes codecs (base64_codec, rot_13) ftplib cannot use.
    name = env.get(key, "").strip() or "utf-8"
    try:
        "".encode(name)
    except LookupError:
        _LOG.warning("%s: unknown encoding %r, using utf-8", key, name)
        return "utf-8"
    return name


@dataclass(frozen=True)
class ImageConfig:
    ftp_user: str = "hitachi"
    ftp_password: str = "hid"
    ftp_port: int = 21
    ftp_concurrency: int = 6
    ftp_timeout: float = 8.0
    # Backstop for a tool that connects and then stalls mid-transfer. NOT the
    # dead-tool knob -- ftp_timeout bounds every socket op, so an offline tool
    # still fails in seconds no matter how large this is. It only has to be
    # bigger than a healthy connection's real work, which is why download_all
    # scales it by the number of files on the connection instead of using this
    # value flat (see providers/office_example.py:_host_timeout).
    ftp_host_timeout: float = 60.0
    # Ceiling for that scaling, because the HTTP-proxy transport has a hard one:
    # the proxy host's uWSGI kills a request at harakiri (75s in
    # ftp_handler/proxy/wsgi.ini, whose own comment says to raise it in lockstep
    # with host_timeout). A budget above harakiri gets the whole BATCH of specs
    # killed by uWSGI -- strictly worse than the single-host timeout it was
    # meant to avoid. 0 means uncapped, which is right for the direct transport.
    ftp_host_timeout_max: float = 0.0
    allowed_subnets: list[str] = field(default_factory=list)
    cache_dir: str = "var/image_cache"
    cache_bucket: str | None = None
    cache_prefix: str = "image_cache/"
    ttl_hours: int = 72
    purge_hour: int = 3
    job_ttl: int = 3600
    max_jobs: int = 2
    # fab_name or eqp_id -> (user, password). Empty means one account serves
    # the fleet, which is the state until AMAT tools land; see _accounts().
    ftp_accounts: dict[str, tuple[str, str]] = field(default_factory=dict)
    # The tools' filename charset, for listing AND for the paths sent back in
    # RETR. Under utf-8 one undecodable name fails its whole listing. The
    # non-ASCII names the office found (office 확인 2026-10-14) are corrupted
    # bytes, valid in neither cp949 nor utf-8 -- not Korean, as first assumed
    # -- so the value to set is latin-1: byte-transparent, cannot fail, and a
    # listed name RETRs as the exact bytes. utf-8 stays the default
    # (user-decided) so deploying changes nothing until the office sets
    # SKEWNONO_TOOL_FTP_ENCODING=latin-1.
    ftp_encoding: str = "utf-8"


def load_config(env: Mapping[str, str] | None = None) -> ImageConfig:
    env = os.environ if env is None else env
    subnets_raw = env.get("SKEWNONO_TOOL_SUBNETS", "").strip()
    subnets = [s.strip() for s in subnets_raw.split(",") if s.strip()]
    return ImageConfig(
        ftp_user=env.get("SKEWNONO_TOOL_FTP_USER", "").strip() or "hitachi",
        ftp_password=env.get("SKEWNONO_TOOL_FTP_PASSWORD", "").strip() or "hid",
        ftp_port=_int(env, "SKEWNONO_TOOL_FTP_PORT", 21),
        ftp_concurrency=_int(env, "SKEWNONO_TOOL_FTP_CONCURRENCY", 6),
        ftp_timeout=_float(env, "SKEWNONO_TOOL_FTP_TIMEOUT", 8.0),
        ftp_host_timeout=_float(env, "SKEWNONO_TOOL_FTP_HOST_TIMEOUT", 60.0),
        ftp_host_timeout_max=_float(env, "SKEWNONO_TOOL_FTP_HOST_TIMEOUT_MAX", 0.0),
        allowed_subnets=subnets,
        cache_dir=env.get("IMAGE_CACHE_DIR", "").strip() or "var/image_cache",
        cache_bucket=env.get("SKEWNONO_IMAGE_CACHE_BUCKET", "").strip() or None,
        cache_prefix=env.get("SKEWNONO_IMAGE_CACHE_PREFIX", "").strip() or "image_cache/",
        ttl_hours=_int(env, "IMAGE_CACHE_TTL_HOURS", 72),
        purge_hour=_int(env, "IMAGE_CACHE_PURGE_HOUR", 3),
        job_ttl=_int(env, "SKEWNONO_MSR_IMAGE_JOB_TTL", 3600),
        max_jobs=_int(env, "SKEWNONO_MSR_IMAGE_MAX_JOBS", 2),
        ftp_accounts=_accounts(env, "SKEWNONO_TOOL_FTP_ACCOUNTS"),
        ftp_encoding=_encoding(env, "SKEWNONO_TOOL_FTP_ENCODING"),
    )
