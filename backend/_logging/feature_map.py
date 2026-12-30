"""Route → feature-slug classifier for usage analytics.

This is the *only* place that decides what counts as a distinct feature.
When a route moves between path hierarchies, update the mapping here so both
old and new paths resolve to the same slug — that preserves continuity in the
OpenSearch usage_events index and the Redis HINCRBY hashes.

Never rename an existing slug after it has been written; that splits the
historical series. Add aliases instead (multiple paths → same slug).

Tool family is a SECOND axis, decided here too (``page_to_family``). It is
never folded into the slug: ``storage`` is one feature whether it was opened
under CD-SEM or VeritySEM, and the family says which. That is what lets the
families grow their own UI without splitting — or merging — the page series.
The family is not a log field: a page open is reported to
/api/page-view/<family>, so it travels in the row's existing ``path``
(see ``policy.page_view_path``).
"""

from __future__ import annotations

import re

from backend.ebeam._tool_specs import SLUG_TO_TOOL_TYPE


# Ordered list of (path_prefix, slug). Longest prefix wins, so put more
# specific rules first. Trailing slashes in the prefix are stripped at lookup.
#
# Granularity is PAGE-LEVEL on purpose: one slug per Nuxt page/tab, not per
# endpoint. CD-SEM and HV-SEM share page slugs (recipe_search covers both
# /api/cdsem/recipe-search and /api/hvsem/recipe-search) because the ranking
# should answer "which page is popular", not "which tool family".
#
# Every registered family, not a hand-written pair: with ("cdsem", "hvsem")
# spelled out, the first /api/veritysem/<page> would have missed these rules
# and taken the first-segment fallback — a phantom feature named `veritysem`.
_TOOL_SLUGS = tuple(SLUG_TO_TOOL_TYPE)

# The family vocabulary. The e-beam families come from the registry
# (backend/ebeam/_tool_specs.py); AFM is not an e-beam tool and has no entry
# there, so it is named here, where the logging vocabulary lives. Registry
# slugs, never the dashed page segment: `cdsem`, not `cd-sem` — these are the
# values that appear in the beacon URL and in /api/activity/families.
AFM_FAMILY = "afm"
TOOL_FAMILIES: tuple[str, ...] = (*_TOOL_SLUGS, AFM_FAMILY)

# /ebeam/<this segment>/… → family. The page segment is the tool TYPE
# ("cd-sem"), the API segment is the tool SLUG ("cdsem"); the registry is the
# only place that knows they are the same family.
_PAGE_SEGMENT_TO_FAMILY = {
    tool_type: slug for slug, tool_type in SLUG_TO_TOOL_TYPE.items()
}

# Shared Hitachi e-beam pages mounted at /api/<tool_slug>/<page>.
_TOOL_PAGE_RULES: tuple[tuple[str, str], ...] = (
    ("device-statistics", "device_statistics"),
    ("recipe-search",     "recipe_search"),
    ("recipe-tat",        "recipe_tat"),
    ("fail-issue",        "fail_issue"),
    ("storage",           "storage"),
    ("ppid-unavailable",  "storage"),   # StorageView side panel
    ("hardware",          "hardware"),
    ("live-alarm",        "live_alarm"),
    # The page was renamed skew-check → tttm on 2026-08-16, but the SLUG stays
    # `skew_check` per this module's rule: renaming a written slug splits the
    # historical series, and both paths must resolve to the same one. Rename it
    # only after confirming at the office that the series is in fact empty —
    # the page has been hidden from the nav, so it probably is.
    ("tttm",              "skew_check"),
    ("skew",              "skew_check"),   # pre-rename API path
    ("pm-planning",       "pm_planning"),
    ("tool-files",        "tool_files"),
    # AMAT only (VeritySEM / Provision). The API has its own slug because it is
    # its own backend feature; the PAGES that call it are the same
    # recipe-search / recipe-status pages the Hitachi families have, so they
    # keep those page slugs below and the family axis tells them apart.
    ("recipe-usage",      "recipe_usage"),
)

_FEATURE_RULES: tuple[tuple[str, str], ...] = tuple(
    (f"/api/{tool}/{page}", slug)
    for tool in _TOOL_SLUGS
    for page, slug in _TOOL_PAGE_RULES
) + (
    # Skewvoir workspace (MSR file/image APIs).
    ("/api/msr-file",           "skewvoir"),
    ("/api/msr-files",          "skewvoir"),
    ("/api/msr-image",          "skewvoir"),
    # Plural, and NOT a subtree of the singular rule above: the lookup only
    # matches an exact path or a `prefix + "/"` child, so /api/msr-images
    # needs its own line. Without it the fallback emitted the slug
    # "msr-images" — dashed, which the index field and Redis hash key
    # convention forbid, and a phantom feature beside skewvoir's own.
    ("/api/msr-images",         "skewvoir"),
    # Standalone pages.
    ("/api/sem-list",           "sem_list"),
    ("/api/meas-hist",          "meas_hist"),
    ("/api/afm",                "afm"),
    ("/api/afm-files",          "afm"),
    ("/api/announcements",      "announcements"),
    ("/api/health",             "health"),
    ("/api/account/api-tokens", "api_tokens"),
    ("/api/activity",           "activity"),
    ("/api/admin/logs",         "admin_logs"),
    ("/api/admin/announcements", "announcements"),
    # Its own slug rather than "skewvoir", even though the share button there is
    # the only caller today: the endpoint is not skewvoir-specific, and folding
    # it in would make skewvoir's activity counts include traffic from whatever
    # page adopts short links next. Required rather than optional — the fallback
    # would emit the dashed "short-links".
    ("/api/short-links",        "short_links"),
    # The access request is not tool-scoped; without this line the fallback
    # would emit the dashed "tool-files".
    ("/api/tool-files",         "tool_files"),
)


def route_to_feature(path: str) -> str:
    """Map a request path to a stable feature slug.

    Unknown /api/* paths fall back to the first path segment after /api/ so
    new endpoints get reasonable grouping until they're added explicitly.
    Non-API paths return "(non-api)" — useful for filtering them out.
    """
    if not path:
        return "(empty)"
    for prefix, slug in _FEATURE_RULES:
        if path == prefix or path.startswith(prefix + "/"):
            return slug
    if not path.startswith("/api/"):
        return "(non-api)"
    parts = [p for p in path.split("/") if p]
    return parts[1] if len(parts) >= 2 else "(root)"


# ---------------------------------------------------------------------------
# Frontend page paths → the SAME slugs as above.
#
# This is a second map rather than a rewrite of route_to_feature because the
# two vocabularies are genuinely different shapes: /ebeam/<tool>/<fab>/
# recipe-status is ONE route carrying TWO features (?tab=), which has no
# counterpart on the API side. Slug constants are shared, so the historical
# series stays continuous.
#
# Paths arrive query-inclusive. Only recipe-status and /status read the query.
_OPS_PAGE_PREFIXES = (
    "/activity",
    "/admin",
    "/settings",
    "/endpoints",
    "/identify",
    "/intro",
    "/notices",
    "/board",
)

# Page segment (after /ebeam/<tool>/<fab>/) → slug. Longest match wins, so the
# nested recipe-search children are listed before their parent.
_PAGE_RULES: tuple[tuple[str, str], ...] = (
    ("recipe-search/meas-hist", "meas_hist"),
    ("recipe-search",           "recipe_search"),
    ("device-statistics",       "device_statistics"),
    ("skewvoir",                "skewvoir"),
    ("storage",                 "storage"),
    ("hardware",                "hardware"),
    ("live-alarm",              "live_alarm"),
    ("tttm",                    "skew_check"),   # renamed 2026-08-16; slug kept
    ("skew-check",              "skew_check"),   # pre-rename page path
    ("pm-planning",             "pm_planning"),
    ("pm-tune",                 "pm_planning"),  # interim page path 2026-08-17..27, kept as alias
    ("tool-files",              "tool_files"),
    # Legacy routes; middleware redirects them to recipe-status, but a beacon
    # that beats the redirect must still land on the right slug.
    ("recipe-tat",              "recipe_tat"),
    ("fail-issue",              "fail_issue"),
)

_STANDALONE_PAGE_RULES: tuple[tuple[str, str], ...] = (
    ("/tool-roster", "sem_list"),
    ("/mag-pixel",   "mag_pixel"),
    ("/chat",        "chat"),
    ("/afm",         "afm"),
)

# /afm/<tool>/<this segment> → slug. The tool sits between /afm and the page,
# so a prefix rule cannot express it. Split out 2026-10-08 so the ranking can
# tell AFM's tabs apart; everything else under /afm (측정 결과, a measurement's
# detail, 시계열 비교) keeps the original `afm` slug, whose series therefore
# covers ALL AFM pages before that date and 측정 결과 alone after it.
_AFM_PAGE_RULES = {
    "tips":    "afm_tips",
    "usage":   "afm_usage",
    "recipes": "afm_recipes",
}

# Fab segments are [fab] route params. Same shape the frontend uses in
# plugins/persist-fab.client.ts, so the two stay in agreement about what a fab
# looks like.
#
# A COMMA-SEPARATED LIST is a fab segment too: utils/fab.ts's buildFabSegment
# joins the selected fabs, so every page reached with two or more fabs picked
# arrives here as /ebeam/<tool>/m14,r3/<page>. Matching one code only meant the
# segment was not recognised as a fab, so it stayed in `rest`, no page rule
# matched "m14,r3/storage", and the tool fallback filed the visit under `cdsem`
# — the whole reason CD-SEM came back to the ranking after the tool_inventory
# fix. It also collapsed every multi-fab page onto one beacon identity, so the
# second and later page opens in a session were deduped away entirely.
_FAB_CODE = r"[RM]\d{1,2}[A-C]?"
_FAB_SEGMENT = re.compile(rf"^{_FAB_CODE}(,{_FAB_CODE})*$", re.IGNORECASE)

# ?tab= on recipe-status is the real identity. align and meas are two views of
# one feature: /api/<tool>/fail-issue returns align_fail_* and meas_fail_*
# together.
#
# fail and equipment are the AMAT view's tabs (tat / fail / equipment). They
# take the slug of the Hitachi tab that answers the same question -- the
# failure ranking, and 장비별 which is part of recipe_tat -- so one page keeps
# one series across families, as `storage` does. The table stays
# family-agnostic: a tab a family's view does not have never arrives.
_RECIPE_STATUS_TABS = {
    "tat":       "recipe_tat",
    "align":     "fail_issue",
    "meas":      "fail_issue",
    "fail":      "fail_issue",
    "equipment": "recipe_tat",
}


def _split_query(path: str) -> tuple[str, str]:
    head, _, query = path.partition("?")
    return head.rstrip("/") or "/", query


def _query_value(query: str, key: str) -> str | None:
    for pair in query.split("&"):
        name, _, value = pair.partition("=")
        if name == key and value:
            return value
    return None


def page_to_feature(path: str) -> str | None:
    """Map a FRONTEND route path to a feature slug for page-view ranking.

    ``path`` includes the query string. Returns None for ops pages (logged but
    never ranked, matching _OPERATION_PREFIXES) and for a page whose identity
    is not yet resolvable — the caller must not record a page view for None.
    """
    if not path:
        return None
    clean, query = _split_query(path)
    if any(
        clean == prefix or clean.startswith(prefix + "/")
        for prefix in _OPS_PAGE_PREFIXES
    ):
        return None
    if clean == "/":
        # The hub everyone passes through on the way somewhere else. A real
        # page, but not a rankable one: its count is "who opened the app",
        # which DAU/WAU/MAU already report, and leaving it in pushes a genuine
        # feature out of the Top 10.
        #
        # Not in _OPS_PAGE_PREFIXES because it is product surface, not an ops
        # screen — the exclusion is for a different reason and says so here.
        return None
    afm_parts = clean.split("/")  # ["", "afm", <tool>, <page>, ...]
    if len(afm_parts) >= 4 and afm_parts[1] == AFM_FAMILY:
        afm_slug = _AFM_PAGE_RULES.get(afm_parts[3])
        if afm_slug:
            return afm_slug
    if clean == "/status":
        # 시스템 상태 is about the app, so it is not ranked. Its roster tab is
        # the page that was /tool-roster until 2026-12-31 and keeps that series.
        return "sem_list" if _query_value(query, "tab") == "pending" else None
    for prefix, slug in _STANDALONE_PAGE_RULES:
        if clean == prefix or clean.startswith(prefix + "/"):
            return slug

    parts = [part for part in clean.split("/") if part]
    if parts and parts[0] == "ebeam":
        # /ebeam/<tool>/[<fab>/]<page...> — the fab is a [fab] route param,
        # present on most pages and absent on the fabless ones
        # (device-statistics, skewvoir). Drop it FIRST so both shapes reduce to
        # the same page segment; checking for a page before dropping the fab
        # would compare "M14" against the page rules and never match.
        rest = parts[2:]
        if rest and _FAB_SEGMENT.match(rest[0]):
            rest = rest[1:]
        # Nothing left after the fab: /ebeam/<tool> and /ebeam/<tool>/<fab> are
        # both [fab]/index.vue, which renders EbeamToolInventoryView (장비 상태)
        # for all four tool families. One page, so one slug.
        #
        # This slug only ever sees CHOSEN visits: picking a tool on home lands
        # here, so the frontend's createPageViewTracker (utils/pageIdentity.ts)
        # sends no beacon unless a ranked page came right before it.
        #
        # `len(parts) >= 2` because a bare /ebeam names no tool and is not that
        # page; it falls through to None below, as the frontend does.
        if len(parts) >= 2 and not rest:
            return "tool_inventory"
        if rest and rest[0] == "recipe-status":
            tab = _query_value(query, "tab")
            # No tab yet: RecipeStatusView's mount-time router.replace supplies
            # one within a tick. Waiting is what stops one visit counting twice.
            return _RECIPE_STATUS_TABS.get(tab) if tab else None
        joined = "/".join(rest)
        for prefix, slug in _PAGE_RULES:
            if joined == prefix or joined.startswith(prefix + "/"):
                return slug
        # Unmapped ebeam page: NOT ranked. This used to fall back to the tool
        # segment (cdsem/hvsem/…), and every path that reached it put "CD-SEM"
        # in a ranking that is supposed to answer "which page is popular", not
        # "which tool family" — three separate fixes (live-alarm, the fab hub,
        # multi-fab segments) each closed one such path. A tool family is
        # never a feature, so there is no fallback to fall back to: a new
        # e-beam page ranks once it has a _PAGE_RULES entry, and until then it
        # is treated like recipe-status without a tab — not yet resolvable.
        return None

    # Unmapped top-level page: NOT ranked either, for the e-beam reason above.
    # A page path is whatever reached the router, so the old first-segment
    # fallback ranked 404s — /Endpoints에씜, typed with the Korean IME on.
    return None


def page_to_family(path: str) -> str | None:
    """The tool family a FRONTEND page belongs to, or None for a shared page.

    ``/ebeam/<tool>/…`` belongs to that tool and ``/afm…`` to AFM; everything
    else (the hub, 장비 목록, chat, ops pages) belongs to no family. Independent
    of ``page_to_feature``: a page can have a family before it has a rankable
    slug, and the family is only ever recorded alongside one.

    The beacon route uses this to check the URL a page open was posted to:
    /api/page-view/<family> must name the family of the page in its body.

    Segment matches, like the slug rules above — ``/afm-other`` is not AFM.
    """
    clean, _query = _split_query(path or "")
    parts = [part for part in clean.split("/") if part]
    if not parts:
        return None
    if parts[0] == AFM_FAMILY:
        return AFM_FAMILY
    if parts[0] == "ebeam" and len(parts) >= 2:
        return _PAGE_SEGMENT_TO_FAMILY.get(parts[1].lower())
    return None

