# TEMPLATE — copy to office.py at the office, then implement the function body.
# office.py is gitignored; this file (office_example.py) is the tracked skeleton.
"""Phase 2/3 adapter for the office SEM equipment source (Redis).

The office Redis stores the SEM fleet across four keys, each a
``pandas.DataFrame`` serialized to **parquet** (``df.to_parquet()``):

* ``v3_df_sem_list``    — the FULL company roster — every tool, all tool types.
* ``v3_df_sem_registered`` — the roster BOTH functions read first, falling back
  to ``v3_df_sem_list`` only while it does not exist; same 8 columns.
  ``v3_df_sem_list`` missed some unconnected tools. IP and fab are validated by
  the job that fills the key, so nothing is re-checked here (user-confirmed
  2026-12-16).
* ``v3_df_sem_avail``    — the fleet skewnono can actually reach: a DERIVED
  subset of the roster, WITHOUT a ``version`` column.
* ``v3_df_sem_version`` — columns ``[eqp_ip, version]``; ``version`` is a
  free-form string (digits + letters, e.g. ``"1A"``).

``get_sem_list()`` fetches ``v3_df_sem_avail`` and ``v3_df_sem_version``,
LEFT-merges the version onto the fleet by ``eqp_ip`` (keeping every fleet row
exactly once — rows with no matching version get ``""``), and normalizes to
``SemListRow``. ``get_pending_tools()`` diffs that roster against
``v3_df_sem_avail`` on ``eqp_id`` to surface the roster tools skewnono cannot
reach yet, normalized to ``PendingToolRow``. Callers and routes must not need
to know the source format.

PROVISION is the exception to both (user-confirmed 2026-10-23). Its data sits
on a separate data host, so whether skewnono can use a Provision is decided by
``v3_df_provision_hosts`` (eqp_id -> data_ip, ip_note, available, checked_at),
not by ``v3_df_sem_avail``. Provision rows are dropped from the
``v3_df_sem_avail`` path and rebuilt from the roster:
``ip_note == "data-ip confirmed"`` goes to the fleet, everything else (including
a tool missing from the hosts key) to pending. ``v3_df_provision_version``
(eqp_ip -> version, available; the tool-IP probe) supplies the version and
``tool_available``. ``available`` on a Provision fleet row is the DATA host's.

VeritySEM follows the same shape with ``v3_df_verity_hosts`` (eqp_id ->
available for /D_Drive/Output, veridity, checked_at; tool IP == data IP) and
``v3_df_verity_version`` (eqp_ip -> version, available). Its rule is simpler:
in the hosts key -> fleet, missing -> pending (user-confirmed 2026-10-23).

Connection settings come from ``REDIS_HOST`` / ``REDIS_PORT`` /
``REDIS_PASSWORD`` in ``backend/.env`` (same vars the health feature
uses). At the office: fill in .env, then `cp office_example.py office.py` — that
file's existence is the switch, no env var needed — and run the Verify
command in MIGRATION.md.
"""

import logging

import pandas as pd
import redis

from backend._runtime.office_redis import (
    read_dataframe as _deserialize_dataframe,
    redis_client as _redis_client,
)
from backend.ebeam._tool_specs import model_to_tool_type
from backend.sem_list.contracts import HostProbeFields, PendingToolRow, SemListRow

logger = logging.getLogger("skewnono.sem_list")

_REDIS_KEY = "v3_df_sem_avail"
_VERSION_KEY = "v3_df_sem_version"
_MERGE_KEY = "eqp_ip"

_REQUIRED_COLUMNS = frozenset(
    {
        "fac_id",
        "eqp_id",
        "eqp_model_cd",
        "eqp_grp_id",
        "vendor_nm",
        "eqp_ip",
        "fab_name",
        "updt_dt",
        "available",
        "version",
    }
)

_VALID_VENDORS = {"HITACHI", "AMAT"}
_AVAILABLE_MAP = {"on": "On", "off": "Off", "true": "On", "false": "Off", "1": "On", "0": "Off"}


def _to_text(value) -> str:
    """Coerce a cell to str, decoding raw bytes as UTF-8.

    Parquet returns text as str, but a bytes/binary column would otherwise
    stringify to "b'...'"; decode it as UTF-8 so Korean and other non-ASCII
    values survive intact.
    """
    if isinstance(value, (bytes, bytearray)):
        return bytes(value).decode("utf-8")
    return str(value)


def _as_iso_string(value) -> str:
    if hasattr(value, "isoformat"):  # pandas Timestamp / datetime
        return value.isoformat()
    return _to_text(value)


def _text_or_blank(value) -> str:
    """Cell as stripped text; "" when missing, never the string "nan".

    A parquet-backed DataFrame stores an unassigned cell as NaN/None, and
    `_to_text` would otherwise stringify it to the literal "nan" — invisible
    at home, where the mock can only ever emit "". This also covers the
    `_normalize` LEFT-merge case: a fleet row with no matching version row
    carries NaN, which must become an empty string too.
    """
    if pd.isna(value):
        return ""
    return _to_text(value).strip()


def _require_columns(df: pd.DataFrame, columns: set[str], key: str) -> None:
    missing = columns - set(df.columns)
    if missing:
        raise ValueError(
            f"Redis key {key!r} DataFrame is missing columns: "
            f"{sorted(missing)} (got {sorted(df.columns)})"
        )


def _normalize(df: pd.DataFrame) -> list[SemListRow]:
    _require_columns(df, set(_REQUIRED_COLUMNS), _REDIS_KEY)

    rows: list[SemListRow] = []
    for rec in df.to_dict(orient="records"):
        vendor = _to_text(rec["vendor_nm"]).strip().upper()
        if vendor not in _VALID_VENDORS:
            raise ValueError(
                f"Unexpected vendor_nm {rec['vendor_nm']!r} for eqp_id "
                f"{rec['eqp_id']!r}; contract allows {sorted(_VALID_VENDORS)}"
            )
        available = _AVAILABLE_MAP.get(_to_text(rec["available"]).strip().lower())
        if available is None:
            raise ValueError(
                f"Unexpected available {rec['available']!r} for eqp_id "
                f"{rec['eqp_id']!r}; contract allows On/Off"
            )
        rows.append(
            SemListRow(
                # _text_or_blank, not _to_text: an unassigned parquet cell is
                # NaN, which bare str() turns into the literal "nan". The mock
                # can only ever emit "", so the difference is invisible at home
                # while a phantom "nan" fab reaches roster.build_index and a
                # fleet entry gets keyed under IP "nan" downstream. This is the
                # same guard _normalize_pending already applies field by field.
                fac_id=_text_or_blank(rec["fac_id"]),
                eqp_id=_text_or_blank(rec["eqp_id"]),
                eqp_model_cd=_text_or_blank(rec["eqp_model_cd"]),
                eqp_grp_id=_text_or_blank(rec["eqp_grp_id"]),
                vendor_nm=vendor,
                eqp_ip=_text_or_blank(rec["eqp_ip"]),
                fab_name=_text_or_blank(rec["fab_name"]),
                updt_dt=_iso_or_blank(rec["updt_dt"]),
                available=available,
                version=_text_or_blank(rec["version"]),
            )
        )
    return rows


def _load_dataframes(client: redis.Redis, *keys: str) -> list[pd.DataFrame]:
    """Every key in one MGET round trip; a missing key raises naming it.

    Except an AMAT host key: /api/sem-list is the fleet identity source for
    every feature, so a missing Provision/VeritySEM key must not take the
    Hitachi fleet down with it. It loads as an empty frame instead -- a missing
    hosts key sends that family to 미연결, a missing version key blanks its
    version and tool probe -- and is logged.
    """
    frames = []
    for key, raw in zip(keys, client.mget(keys), strict=True):
        if raw is None and key in _HOST_KEY_COLUMNS:
            logger.warning("Redis key %r not found; serving that family without it", key)
            frames.append(pd.DataFrame(columns=sorted(_HOST_KEY_COLUMNS[key])))
            continue
        if raw is None:
            raise LookupError(
                f"Redis key {key!r} not found — check REDIS_HOST/REDIS_PORT/"
                "REDIS_PASSWORD in backend/.env and that the fleet job has "
                "populated the key."
            )
        frames.append(_deserialize_dataframe(raw, key))
    return frames


def _attach_version(fleet: pd.DataFrame, versions: pd.DataFrame) -> pd.DataFrame:
    """LEFT-merge the version string onto the fleet by ``eqp_ip``.

    ``how="left"`` with the fleet on the left keeps every fleet row and never
    drops one. To also stop a fleet row from being *duplicated* when the
    version table has more than one row for the same ``eqp_ip``, collapse the
    version table to one row per ``eqp_ip`` first (keep the last).
    """
    if "version" in fleet.columns:
        return fleet  # already present — nothing to merge
    if _MERGE_KEY not in fleet.columns:
        raise ValueError(
            f"Cannot attach version: {_REDIS_KEY!r} has no {_MERGE_KEY!r} "
            f"column to merge on (got {sorted(fleet.columns)})."
        )
    if not {_MERGE_KEY, "version"} <= set(versions.columns):
        raise ValueError(
            f"{_VERSION_KEY!r} must have columns [{_MERGE_KEY!r}, 'version'], "
            f"got {sorted(versions.columns)}."
        )
    right = versions[[_MERGE_KEY, "version"]].drop_duplicates(
        subset=[_MERGE_KEY], keep="last"
    )
    return fleet.merge(right, on=_MERGE_KEY, how="left")


_ROSTER_KEY = "v3_df_sem_list"
_REGISTERED_KEY = "v3_df_sem_registered"
_PROVISION_HOSTS_KEY = "v3_df_provision_hosts"
_PROVISION_VERSION_KEY = "v3_df_provision_version"
_VERITY_HOSTS_KEY = "v3_df_verity_hosts"
_VERITY_VERSION_KEY = "v3_df_verity_version"
# The order _host_key_rows unpacks them in.
_HOST_KEYS = (
    _PROVISION_HOSTS_KEY, _PROVISION_VERSION_KEY, _VERITY_HOSTS_KEY, _VERITY_VERSION_KEY
)
# Columns each host key must carry; also the shape of its empty stand-in.
_HOST_KEY_COLUMNS = {
    _PROVISION_HOSTS_KEY: {
        "eqp_id", "data_ip", "spreadsheet_path", "ip_note", "available", "checked_at"
    },
    _PROVISION_VERSION_KEY: {"eqp_ip", "version", "available"},
    _VERITY_HOSTS_KEY: {"eqp_id", "output_path", "available", "veridity", "checked_at"},
    _VERITY_VERSION_KEY: {"eqp_ip", "version", "available"},
}
_DATA_IP_CONFIRMED = "data-ip confirmed"

# Families whose reachability comes from their own host keys rather than
# v3_df_sem_avail (user-confirmed 2026-10-23).
_HOST_KEY_FAMILIES = frozenset({"provision", "veritysem"})


def _family_of(df: pd.DataFrame) -> pd.Series:
    # Classify each distinct model once, not every row: the roster repeats a
    # handful of models across the whole fleet.
    models = df["eqp_model_cd"]
    families = {model: model_to_tool_type(_text_or_blank(model)) for model in models.unique()}
    return models.map(families)


def _is_host_key_family(df: pd.DataFrame) -> pd.Series:
    return _family_of(df).isin(_HOST_KEY_FAMILIES).astype(bool)


def _on_off_or_blank(value, field: str, eqp_id) -> str:
    """"" for a tool the key does not hold (not probed is not Off)."""
    if pd.isna(value):
        return ""
    mapped = _AVAILABLE_MAP.get(_to_text(value).strip().lower())
    if mapped is None:
        raise ValueError(f"Unexpected {field} {value!r} for eqp_id {eqp_id!r}")
    return mapped


def _family_rows(roster: pd.DataFrame, family: str) -> pd.DataFrame:
    _require_columns(roster, set(_PENDING_REQUIRED_COLUMNS), _ROSTER_KEY)
    return roster[_family_of(roster).eq(family).astype(bool)]


def _provision_frame(
    roster: pd.DataFrame, hosts: pd.DataFrame, versions: pd.DataFrame
) -> tuple[pd.DataFrame, pd.Series]:
    """Roster PROVISION rows with both Provision keys merged on, and which are usable.

    Both keys name their probe column ``available``; it is renamed here to
    ``data_available`` / ``tool_available`` before anything else sees it.
    ``v3_df_provision_version`` carries no eqp_id, so it joins on the TOOL ip
    from the roster (unique there, user-confirmed) -- never on ``data_ip``.
    Usable = the data IP is confirmed.
    """
    _require_columns(hosts, _HOST_KEY_COLUMNS[_PROVISION_HOSTS_KEY], _PROVISION_HOSTS_KEY)
    _require_columns(versions, _HOST_KEY_COLUMNS[_PROVISION_VERSION_KEY], _PROVISION_VERSION_KEY)
    hosts = hosts[
        ["eqp_id", "data_ip", "spreadsheet_path", "ip_note", "available", "checked_at"]
    ].rename(
        columns={"available": "data_available"}
    ).drop_duplicates(subset=["eqp_id"], keep="last")
    versions = versions[["eqp_ip", "version", "available"]].rename(
        columns={"available": "tool_available"}
    ).drop_duplicates(subset=["eqp_ip"], keep="last")
    frame = _family_rows(roster, "provision").merge(hosts, on="eqp_id", how="left").merge(
        versions, on="eqp_ip", how="left"
    )
    return frame, frame["ip_note"].map(_text_or_blank).eq(_DATA_IP_CONFIRMED).astype(bool)


def _verity_frame(
    roster: pd.DataFrame, hosts: pd.DataFrame, versions: pd.DataFrame
) -> tuple[pd.DataFrame, pd.Series]:
    """Roster VeritySEM rows with both VeritySEM keys merged on, and which are usable.

    Tool IP == data IP, so there is no data_ip / ip_note. Like Provision's,
    the version key has no eqp_id and joins on the roster's tool ip (unique
    there, user-confirmed 2026-10-23). Usable = the hosts key holds the tool
    at all -- today all 54 roster VeritySEMs, so 미연결 is normally empty.
    """
    _require_columns(hosts, _HOST_KEY_COLUMNS[_VERITY_HOSTS_KEY], _VERITY_HOSTS_KEY)
    _require_columns(versions, _HOST_KEY_COLUMNS[_VERITY_VERSION_KEY], _VERITY_VERSION_KEY)
    hosts = hosts[["eqp_id", "output_path", "available", "veridity", "checked_at"]].rename(
        columns={"available": "data_available"}
    ).drop_duplicates(subset=["eqp_id"], keep="last")
    versions = versions[["eqp_ip", "version", "available"]].rename(
        columns={"available": "tool_available"}
    ).drop_duplicates(subset=["eqp_ip"], keep="last")
    frame = _family_rows(roster, "veritysem").merge(
        hosts, on="eqp_id", how="left", indicator="_hosts"
    ).merge(versions, on="eqp_ip", how="left")
    return frame, frame["_hosts"].eq("both").astype(bool)


def _host_fields(rec: dict) -> HostProbeFields:
    eqp_id = rec["eqp_id"]
    fields = HostProbeFields(
        data_available=_on_off_or_blank(rec["data_available"], "data available", eqp_id),
        tool_available=_on_off_or_blank(rec["tool_available"], "tool available", eqp_id),
        checked_at=_iso_or_blank(rec["checked_at"]),
    )
    if "ip_note" in rec:  # Provision
        fields["data_ip"] = _text_or_blank(rec["data_ip"])
        fields["ip_note"] = _text_or_blank(rec["ip_note"])
        # Verbatim (/P_Drive/Export/Spreadsheet, /p_drive, ...): never normalized.
        fields["spreadsheet_path"] = _text_or_blank(rec["spreadsheet_path"])
    if "veridity" in rec:  # VeritySEM
        fields["output_path"] = _text_or_blank(rec["output_path"])  # verbatim
        # "-" = the tool has no Veridity suite (empty veridity_path), by design
        # (office 확인 2026-10-23). Not Off: it gets no pill, like "not probed".
        veridity = rec["veridity"]
        fields["veridity"] = (
            "" if _text_or_blank(veridity) == "-"
            else _on_off_or_blank(veridity, "veridity", eqp_id)
        )
    return fields


def _fleet_rows(frame: pd.DataFrame, usable: pd.Series) -> list[SemListRow]:
    frame = frame[usable]
    if frame.empty:
        return []
    # The fleet's `available` is the DATA folder's: a tool whose data listing
    # failed is not usable, whatever its version probe says.
    # A NaN here is "not probed" (_on_off_or_blank keeps it blank on the probe
    # fields), but the contract's `available` is On/Off only and _normalize
    # raises on anything else -- one unprobed host would 500 the whole roster.
    # Not probed is not known usable, so it is Off.
    frame = frame.assign(available=frame["data_available"].fillna("Off"))
    records = frame.to_dict(orient="records")
    return [
        SemListRow(**row, **_host_fields(rec))
        for row, rec in zip(_normalize(frame), records, strict=True)
    ]


def _pending_rows(frame: pd.DataFrame, usable: pd.Series) -> list[PendingToolRow]:
    frame = frame[~usable]
    if frame.empty:
        return []
    records = frame.to_dict(orient="records")
    return [
        PendingToolRow(**row, **_host_fields(rec))
        for row, rec in zip(_normalize_pending(frame), records, strict=True)
    ]


def _host_key_rows(roster: pd.DataFrame, host_keys: list[pd.DataFrame], fleet: bool) -> list:
    """Provision and VeritySEM rows for the fleet (usable) or pending (the rest).

    ``host_keys`` arrive in ``_HOST_KEYS`` order.
    """
    provision_hosts, provision_versions, verity_hosts, verity_versions = host_keys
    split = _fleet_rows if fleet else _pending_rows
    return split(*_provision_frame(roster, provision_hosts, provision_versions)) + split(
        *_verity_frame(roster, verity_hosts, verity_versions)
    )


def _load_roster(client: redis.Redis) -> pd.DataFrame:
    """The one roster both endpoints split, so no AMAT tool can miss both lists.

    Only a missing key falls back; a present but malformed one raises. Decided
    on the GET itself, not EXISTS: a key vanishing between the two calls would
    take the whole fleet down.
    """
    key = _REGISTERED_KEY
    raw = client.get(key)
    if raw is None:
        logger.warning("Redis key %r not found; using roster %r", key, _ROSTER_KEY)
        key = _ROSTER_KEY
        [roster] = _load_dataframes(client, key)
    else:
        roster = _deserialize_dataframe(raw, key)
    _require_columns(roster, set(_PENDING_REQUIRED_COLUMNS), key)
    return roster


def get_sem_list() -> list[SemListRow]:
    client = _redis_client()
    roster = _load_roster(client)
    fleet, versions, *host_keys = _load_dataframes(
        client, _REDIS_KEY, _VERSION_KEY, *_HOST_KEYS
    )
    fleet = _attach_version(fleet, versions)
    # Provision and VeritySEM rows are rebuilt from their own host keys, not
    # taken from v3_df_sem_avail, so the fleet and the pending list can never
    # both hold one. Checked before the family filter, which reads a column.
    _require_columns(fleet, set(_REQUIRED_COLUMNS), _REDIS_KEY)
    rows = [] if fleet.empty else _normalize(fleet[~_is_host_key_family(fleet)])
    return rows + _host_key_rows(roster, host_keys, fleet=True)

# No `available` and no `version`: both live in keys a pending tool is not in.
_PENDING_REQUIRED_COLUMNS = frozenset(
    {
        "fac_id",
        "eqp_id",
        "eqp_model_cd",
        "eqp_grp_id",
        "vendor_nm",
        "eqp_ip",
        "fab_name",
        "updt_dt",
    }
)


def _iso_or_blank(value) -> str:
    """updt_dt as ISO text; "" when missing (NaN/None/NaT).

    `_as_iso_string` alone turns NaT into the literal "NaT" and NaN into "nan".
    """
    if pd.isna(value):
        return ""
    return _as_iso_string(value)


def _normalize_pending(df: pd.DataFrame) -> list[PendingToolRow]:
    """Shape roster rows into the contract.

    Note what this does NOT do, unlike `_normalize`: it does not validate
    `vendor_nm` against a known set, and it does not map `available`. A tool
    we have not onboarded may legitimately carry a vendor we have never seen,
    and rejecting it would empty the one screen meant to reveal it.

    Every field goes through `_text_or_blank` / `_iso_or_blank` so a missing
    office cell becomes "" rather than the literal string "nan" — most
    importantly `fab_name` (bucketed as 미배정 by the UI) and `eqp_ip` (the
    firewall-request deliverable, where a fake "nan" value must never appear).
    """
    return [
        PendingToolRow(
            fac_id=_text_or_blank(rec["fac_id"]),
            eqp_id=_text_or_blank(rec["eqp_id"]),
            eqp_model_cd=_text_or_blank(rec["eqp_model_cd"]),
            eqp_grp_id=_text_or_blank(rec["eqp_grp_id"]),
            vendor_nm=_text_or_blank(rec["vendor_nm"]).upper(),
            eqp_ip=_text_or_blank(rec["eqp_ip"]),
            fab_name=_text_or_blank(rec["fab_name"]),
            updt_dt=_iso_or_blank(rec["updt_dt"]),
        )
        for rec in df.to_dict(orient="records")
    ]


def _select_pending(
    roster: pd.DataFrame, connected: pd.DataFrame
) -> list[PendingToolRow]:
    """Roster minus reachable, diffed on ``eqp_id``.

    ``eqp_id`` and not ``eqp_ip``: the id is the tool's name and every roster
    row has one, whereas an ip can be reassigned. Kept separate from
    :func:`get_pending_tools` so it is testable without a Redis.
    """
    _require_columns(roster, set(_PENDING_REQUIRED_COLUMNS), _ROSTER_KEY)
    # No separate eqp_id guard for the roster: _PENDING_REQUIRED_COLUMNS
    # already contains it, so the check above has covered it.
    if "eqp_id" not in connected.columns:
        raise ValueError(
            f"Redis key {_REDIS_KEY!r} has no 'eqp_id' column to diff against "
            f"(got {sorted(connected.columns)})."
        )

    if roster.empty:
        return []
    # Provision and VeritySEM are decided by their host keys, not the
    # firewall diff: see _host_key_rows.
    pending = roster[
        ~roster["eqp_id"].isin(set(connected["eqp_id"])) & ~_is_host_key_family(roster)
    ]
    if pending.empty:
        return []
    return _normalize_pending(pending)


def get_pending_tools() -> list[PendingToolRow]:
    client = _redis_client()
    roster = _load_roster(client)
    connected, *host_keys = _load_dataframes(client, _REDIS_KEY, *_HOST_KEYS)
    return _select_pending(roster, connected) + _host_key_rows(roster, host_keys, fleet=False)


if __name__ == "__main__":
    # Standalone smoke test — run FROM THE REPO ROOT with:
    #     .venv/bin/python -m backend.sem_list.providers.office
    # (`python path/to/office.py` will NOT work: package imports need -m.)
    # _redis_client loads backend/.env itself if the env isn't set.
    fleet = get_sem_list()
    print(f"{len(fleet)} rows from Redis key {_REDIS_KEY!r}")
    if fleet:
        print("first row:", fleet[0])
