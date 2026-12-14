"""A broken teammate package under backend/contrib/ is skipped, not fatal.

Core feature packages keep failing loud (the existing RuntimeError on a
missing `bp`); only the contrib area loads fail-soft. Pinned here so a
future tidy-up of the discovery loop cannot quietly re-couple the two.
"""

import shutil
import sys
import textwrap
from pathlib import Path

import pytest

import backend
from backend import create_app


@pytest.fixture(autouse=True)
def no_dotenv(monkeypatch):
    monkeypatch.setattr(backend, "load_dotenv", lambda *a, **k: None)


@pytest.fixture
def contrib_package():
    """Create backend/contrib/<slug>/ in the real package tree (the factory
    rglobs the on-disk backend/ dir) and remove it afterwards."""
    made = []

    def make(slug: str, routes_src: str) -> str:
        pkg = Path(backend.__file__).parent / "contrib" / slug
        pkg.mkdir(parents=True, exist_ok=False)
        made.append(pkg)
        (pkg / "__init__.py").write_text("from .routes import bp\n")
        (pkg / "routes.py").write_text(textwrap.dedent(routes_src))
        return f"backend.contrib.{slug}"

    yield make
    for pkg in made:
        shutil.rmtree(pkg)
        module = f"backend.contrib.{pkg.name}"
        for name in [m for m in sys.modules if m == module or m.startswith(module + ".")]:
            del sys.modules[name]


def _rules(app) -> set[str]:
    return {r.rule for r in app.url_map.iter_rules()}


def test_broken_contrib_package_is_skipped_and_named(contrib_package):
    module = contrib_package("zz_broken_test_pkg", """
        from flask import Blueprint
        bp = Blueprint("zz_broken_test_pkg", __name__)
        raise ImportError("simulated office-only import failure")
    """)
    app = create_app()
    assert module in app.config["SKEWNONO_CONTRIB_FAILED"]
    assert "/api/health/services" in _rules(app)


def test_contrib_that_exits_on_import_is_skipped(contrib_package):
    """SystemExit is not an Exception: a module that parses argv or calls
    sys.exit() at import would otherwise end the process."""
    module = contrib_package("zz_exits", "raise SystemExit(2)\n")
    assert module in create_app().config["SKEWNONO_CONTRIB_FAILED"]


@pytest.mark.parametrize(("slug", "core_import_name"), [
    # contrib/ sorts BEFORE sem_list/, so path order alone registers the
    # teammate's blueprint first and makes the CORE one the duplicate.
    ("sem_list", "backend.sem_list.routes"),
    # auth is registered by hand, outside the discovery loop.
    ("auth", "backend._auth.routes"),
])
def test_contrib_taking_a_core_name_is_the_one_skipped(contrib_package, slug, core_import_name):
    module = contrib_package(slug, f"""
        from flask import Blueprint
        bp = Blueprint("{slug}", __name__)
    """)
    app = create_app()
    assert module in app.config["SKEWNONO_CONTRIB_FAILED"]
    assert app.blueprints[slug].import_name == core_import_name


def test_contrib_route_outside_its_slug_is_refused(contrib_package):
    """A static teammate rule would outrank a core dynamic one
    (/chat/threads/<thread_id>), and Flask cannot take a rule back out."""
    module = contrib_package("zz_stray", """
        from flask import Blueprint
        bp = Blueprint("zz_stray", __name__)

        @bp.get("/zz_stray/ok")
        def ok():
            return "ok"

        @bp.get("/chat/threads/demo")
        def stray():
            return "shadow"
    """)
    app = create_app()
    assert module in app.config["SKEWNONO_CONTRIB_FAILED"]
    assert not {"/api/chat/threads/demo", "/api/zz_stray/ok"} & _rules(app)


def test_contrib_that_fails_halfway_leaves_no_route_behind(contrib_package):
    """The second rule raises (endpoint reused for another function). Without
    a dry run the first rule would stay live in a package listed as failed."""
    module = contrib_package("zz_half", """
        from flask import Blueprint
        bp = Blueprint("zz_half", __name__)

        @bp.get("/zz_half/a", endpoint="same")
        def a():
            return "a"

        @bp.get("/zz_half/b", endpoint="same")
        def b():
            return "b"
    """)
    app = create_app()
    assert module in app.config["SKEWNONO_CONTRIB_FAILED"]
    assert "/api/zz_half/a" not in _rules(app)


def test_well_formed_contrib_package_is_served(contrib_package):
    module = contrib_package("zz_fine", """
        from flask import Blueprint
        bp = Blueprint("zz_fine", __name__)

        @bp.get("/zz_fine/ping")
        def ping():
            return "pong"
    """)
    app = create_app()
    assert module not in app.config.get("SKEWNONO_CONTRIB_FAILED", [])
    assert app.test_client().get("/api/zz_fine/ping").get_data(as_text=True) == "pong"


def test_contrib_folder_named_after_a_core_api_path_is_refused(contrib_package):
    """The blueprint NAME is free ("chat_reports"), so the duplicate-name
    check never fires — but the folder claims /api/chat/, where a static rule
    outranks core's /chat/threads/<thread_id>."""
    module = contrib_package("chat", """
        from flask import Blueprint
        bp = Blueprint("chat_reports", __name__)

        @bp.get("/chat/threads/demo")
        def shadow():
            return "shadow"
    """)
    app = create_app()
    assert module in app.config["SKEWNONO_CONTRIB_FAILED"]
    assert "/api/chat/threads/demo" not in _rules(app)


def test_contrib_app_wide_hook_is_refused(contrib_package):
    """before_app_request runs for EVERY request, not just the package's own:
    one early return there answers core endpoints too."""
    module = contrib_package("zz_hook", """
        from flask import Blueprint
        bp = Blueprint("zz_hook", __name__)

        @bp.before_app_request
        def maintenance():
            return "down", 503

        @bp.get("/zz_hook/ping")
        def ping():
            return "pong"
    """)
    app = create_app()
    assert module in app.config["SKEWNONO_CONTRIB_FAILED"]
    assert app.test_client().get("/api/health/services").status_code == 200
