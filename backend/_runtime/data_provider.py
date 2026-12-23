"""Resolve the data adapter used by a backend feature.

Two decisions, deliberately kept independent:

* **mode** — a property of the machine. Are we at the office? Comes from
  ``SKEWNONO_DATA_PROVIDER`` when set, else from ``site.detect_site()``.
* **readiness** — a property of the filesystem. Does this feature have a
  ``providers/office.py``? Comes from ``office_registry``.

A feature serves office data when both are true. Resolution order:

1. ``SKEWNONO_<FEATURE>_PROVIDER`` — explicit per-feature override, wins always.
2. Office mode AND an office adapter exists -> ``office``.
3. ``mock``.

Note that ``SKEWNONO_DATA_PROVIDER=office`` no longer FORCES office on every
feature — it selects the mode, and the filesystem decides per feature. The old
meaning was unusable in practice: it 500s every feature whose adapter is not
written yet, which is exactly why a tracked OFFICE_READY set used to be
necessary. Setting it to ``mock`` is now a whole-instance kill switch.
"""

import os
from typing import Literal, NamedTuple, cast

from backend._runtime.office_registry import (
    features,
    office_ready,
    repo_path,
)
from backend._runtime.site import detect_site


DataProvider = Literal["mock", "office"]

_GLOBAL_ENV = "SKEWNONO_DATA_PROVIDER"
_PREFIX = "SKEWNONO_"
_SUFFIX = "_PROVIDER"
_VALID_PROVIDERS = frozenset({"mock", "office"})

# Features whose OFFICE adapter reads another feature's data through that
# feature's own dispatcher — so the two must resolve to the same provider.
#
# storage joins every row against the live ``sem_list`` by ``eqp_ip``, because
# the storage collection pipeline writes fac-level fab names (``M16``) that the
# sidebar's fab_name filter (``M16A``) never matches. With storage=office and
# sem_list=mock the two sides of that join come from different universes: no IP
# matches, every row falls back, and the 스토리지 table renders EMPTY behind a
# 200 with nothing in the log.
#
# pm_planning and tttm take their ROSTER from sem_list (``sem_list/roster.py``'s
# ``fleet_rows``) and then look every tool up in meas_hist by ``eqp_id``. On a
# mock roster those ids are fabricated, so no run is ever found: both pages
# answer 200 with an empty fleet. Worse than storage's case, in fact — the
# pm-planning screen JOINS the two payloads by ``eqp_id``, so a mock roster on one
# side and a real one on the other intersects to nothing while each response
# looks individually fine.
#
# Declared here rather than checked inside the adapters because office.py is a
# gitignored copy — a rule that lives only there is a rule that ships to
# exactly one machine.
_OFFICE_DEPENDENCIES: dict[str, tuple[str, ...]] = {
    # device_statistics' rule-less family tables pick each family's tools from
    # the sem_list roster (eqp_model_cd) and look them up in ebeam_tas_lot_hist.
    # A mock roster's eqp_ids match no office document: table A's M fab steps
    # and table D answer 200 empty.
    "device_statistics": ("sem_list",),
    # AMAT images: the tool's family, folders and data IP come from sem_list,
    # Provision's image names from msr_file. On a mock either way every real
    # AMAT image is a 404 or 503 that looks like a tool problem.
    "msr_image": ("msr_file", "sem_list"),
    "pm_planning": ("sem_list",),
    # recipe_usage keeps a key row only when its eqp_id is in the sem_list
    # roster, and takes each tool's fab from there. A mock roster matches no
    # office eqp_id: every row is dropped and both AMAT pages answer 200 with
    # the fabricated tools at zero.
    "recipe_usage": ("sem_list",),
    "storage": ("sem_list",),
    # tool_files resolves every tool's IP and FTP account from sem_list; a mock
    # roster would send real credentials to fabricated addresses.
    "tool_files": ("sem_list",),
    "tttm": ("sem_list",),
}


# Features whose office adapter leans on process-wide office state that its own
# provider choice does not control, so forcing just the feature to office
# cannot be honored.
#
# tool_files decides access with the member directory, which follows
# get_mode() rather than the feature's provider: forced to office on a mock
# mode it browses real tools while every team verdict reads
# directory_unavailable. The directory and the person-grant store are Redis,
# and with no REDIS_HOST every non-admin request would 503 instead of the boot
# naming the missing line.
_OFFICE_NEEDS_OFFICE_MODE_AND_REDIS = frozenset({"tool_files"})


class FeatureResolution(NamedTuple):
    """One row of the boot log and of /api/health/providers."""

    feature: str
    provider: DataProvider
    reason: str


def _slug(feature: str) -> str:
    """Canonical feature key: the providers/ parent directory name.

    Directory names use underscores, so a hyphenated caller ("sem-list") must
    normalize the same way the env var does — otherwise the env lookup and the
    registry lookup would disagree about the same feature.
    """
    return feature.strip().lower().replace("-", "_")


def _feature_env_name(feature: str) -> str:
    return f"{_PREFIX}{_slug(feature).upper()}{_SUFFIX}"


def _validated(raw: str, env_name: str) -> DataProvider:
    provider = raw.strip().lower()
    if provider not in _VALID_PROVIDERS:
        raise RuntimeError(
            f"Invalid data provider {raw!r} from {env_name}. "
            f"Expected 'mock' or 'office'."
        )
    return cast(DataProvider, provider)


def get_mode() -> DataProvider:
    """Is this process serving office data at all?

    Read fresh, never cached — tests monkeypatch these variables, and env
    reads are free.
    """
    raw = os.environ.get(_GLOBAL_ENV)
    if raw is not None:
        return _validated(raw, _GLOBAL_ENV)
    return "office" if detect_site() == "office" else "mock"


def _unhonorable(slug: str, env_name: str) -> RuntimeError:
    """The one message for "=office cannot be served".

    Shared by the request path and the boot check so the two can never
    disagree about what went wrong or how to fix it.
    """
    known = features()
    if slug not in known:
        return RuntimeError(
            f"{env_name}=office names an unknown feature {slug!r}. "
            f"Known features: {', '.join(sorted(known))}."
        )
    directory = repo_path(known[slug])
    return RuntimeError(
        f"{env_name}=office, but {directory}/providers/office.py does not "
        f"exist on this machine. Create it with:\n"
        f"  cp {directory}/providers/office_example.py "
        f"{directory}/providers/office.py\n"
        f"Or remove {env_name} to let this feature stay on mock."
    )


def _resolve(feature: str, mode: DataProvider | None = None) -> FeatureResolution:
    """The resolution cascade, written once.

    ``mode`` is passed in by ``resolve_all`` so a 20-feature table does not
    re-read the environment and re-run hostname detection per row.
    """
    slug = _slug(feature)
    env_name = _feature_env_name(slug)

    raw = os.environ.get(env_name)
    if raw is not None:
        provider = _validated(raw, env_name)
        if provider == "office" and slug not in office_ready():
            # Checked here, not only at boot: the contract-test command in
            # every MIGRATION.md runs pytest without an app factory, so this
            # is the path most likely to hit a missing adapter. Raising the
            # cp-command error beats a bare ModuleNotFoundError from data.py.
            raise _unhonorable(slug, env_name)
        return FeatureResolution(slug, provider, f"forced by {env_name}={provider}")

    mode = get_mode() if mode is None else mode
    if mode != "office":
        return FeatureResolution(slug, "mock", f"mode={mode}")
    if slug in office_ready():
        return FeatureResolution(slug, "office", "providers/office.py found")
    return FeatureResolution(slug, "mock", "no providers/office.py")


def get_data_provider(feature: str) -> DataProvider:
    """The adapter this feature should use right now."""
    return _resolve(feature).provider


def resolve_all() -> list[FeatureResolution]:
    """Every feature's provider AND why — the whole point of the boot log.

    With presence detection there is no .env line and no tracked set to read,
    so a feature quietly serving mock at the office would otherwise be
    invisible. The reason string is what makes it visible.
    """
    mode = get_mode()
    return [_resolve(slug, mode) for slug in sorted(features())]


def _mismatched_office_dependency(
    resolved: dict[str, DataProvider],
) -> RuntimeError | None:
    """The first office feature whose declared dependency is still on mock.

    Checked against what actually RESOLVED, not against the environment: the
    dangerous pairing is reachable with no env var at all. At the office,
    ``cp``ing storage's adapter without sem_list's gives storage=office (its
    office.py exists) and sem_list=mock (its office.py does not) — presence
    detection resolves each independently, exactly as designed, and the join
    silently empties.
    """
    for feature, dependencies in sorted(_OFFICE_DEPENDENCIES.items()):
        if resolved.get(feature) != "office":
            continue
        for dependency in dependencies:
            if resolved.get(dependency) == "office":
                continue
            known = features()
            if dependency not in known:
                # A declared dependency that is not a feature is a typo in the
                # table above, not a deployment mistake — say so plainly rather
                # than printing a cp command for a directory that isn't there.
                return RuntimeError(
                    f"_OFFICE_DEPENDENCIES names {dependency!r} as a "
                    f"dependency of {feature}, but no such feature exists. "
                    f"Known features: {', '.join(sorted(known))}."
                )
            directory = repo_path(known[dependency])
            return RuntimeError(
                f"{feature} resolves to 'office' but {dependency} resolves to "
                f"'{resolved.get(dependency)}'. {feature}'s office adapter "
                f"joins against {dependency}'s live data, so this pairing "
                f"serves an EMPTY table behind a 200 rather than an error.\n"
                f"Put {dependency} on office too:\n"
                f"  cp {directory}/providers/office_example.py "
                f"{directory}/providers/office.py\n"
                f"Or put {feature} back on mock with "
                f"{_feature_env_name(feature)}=mock."
            )
    return None


def validate_env() -> None:
    """Refuse to start when an explicit ``=office`` cannot be honored.

    An explicit, deliberate request for real fab data must never be silently
    answered with fabricated numbers — the same principle as the ``exc.name``
    guard in hardware's per-tab dispatcher, applied to configuration instead
    of imports. Called by the app factory right after load_dotenv.

    ``_resolve`` enforces the same rule per feature; this sweeps every
    variable up front so a misconfigured feature fails at boot rather than
    when someone first opens its page.

    Then the same principle one step out: a feature can be perfectly
    configured on its own and still be unable to answer honestly because a
    feature it JOINS AGAINST is on mock. Those pairings
    (``_OFFICE_DEPENDENCIES``) are checked against the resolved table, after
    the per-variable sweep, so the more specific error wins when both apply.
    """
    ready = office_ready()
    for name in sorted(os.environ):
        if not (name.startswith(_PREFIX) and name.endswith(_SUFFIX)):
            continue
        if name == _GLOBAL_ENV:
            continue  # mode selector names no generic feature
        if _validated(os.environ[name], name) != "office":
            continue
        slug = name[len(_PREFIX):-len(_SUFFIX)].lower()
        if slug not in ready:
            raise _unhonorable(slug, name)

    resolved = {row.feature: row.provider for row in resolve_all()}
    mismatch = _mismatched_office_dependency(resolved)
    if mismatch is not None:
        raise mismatch

    for feature in sorted(_OFFICE_NEEDS_OFFICE_MODE_AND_REDIS):
        if resolved.get(feature) != "office":
            continue
        mode = get_mode()
        if mode != "office":
            raise RuntimeError(
                f"{feature} resolves to 'office' but the mode is '{mode}'. Its "
                f"office adapter reads the member directory, which follows the "
                f"mode, so every team verdict would be directory_unavailable. "
                f"Set SKEWNONO_DATA_PROVIDER=office or drop the override."
            )
        if not os.environ.get("REDIS_HOST"):
            raise RuntimeError(
                f"{feature} resolves to 'office' but REDIS_HOST is not set. Its "
                f"grant store is Redis; add REDIS_HOST to backend/.env."
            )
