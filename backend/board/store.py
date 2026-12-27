"""Board store: one SQLite file, at home and at the office alike.

The rows are state this app creates, so there is no office source to map and no
``providers/`` seam, the arrangement ``chat/store.py`` already uses.
"""

import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import NamedTuple

from backend._auth.admin import is_admin
from backend._runtime.env import CLOUD_PREFIX, is_cloud

# Beside the bundle folders, not in them: a deploy replaces backend/ wholesale
# and would take every post with it.
CLOUD_BOARD_DB = CLOUD_PREFIX / "board_data" / "board.db"

_SCHEMA = """
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_dept TEXT,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  private_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS likes (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_dept TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_comments_post ON comments(post_id);
-- A picture is sent when it is pasted and has no post until the text is posted.
-- One in a comment carries both ids. data stays last: the other columns are read
-- without touching it.
CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  post_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
  comment_id TEXT REFERENCES comments(id) ON DELETE CASCADE,
  position INTEGER,
  mimetype TEXT NOT NULL,
  created_at TEXT NOT NULL,
  data BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_images_post ON images(post_id);
CREATE INDEX IF NOT EXISTS ix_images_comment ON images(comment_id);
"""

# How long a pasted picture waits for its post.
DRAFT_IMAGE_LIFE = timedelta(days=1)


def _db_path() -> str:
    override = os.environ.get("SKEWNONO_BOARD_DB")
    if override:
        return override
    if is_cloud():
        CLOUD_BOARD_DB.parent.mkdir(parents=True, exist_ok=True)
        return str(CLOUD_BOARD_DB)
    return str(Path(__file__).resolve().parent / "board.db")


class Missing(Exception):
    """No such post or comment, or one this caller may not know about."""


class Forbidden(Exception):
    """The caller sees it but may not do this to it."""


class ImageGone(Exception):
    """A picture that is not this author's to put here, or no longer exists."""


class Viewer(NamedTuple):
    """Who is asking. ``id`` is None for a caller nobody has confirmed."""

    id: str | None
    admin: bool


@contextmanager
def _db(write: bool = False):
    """One transaction per call; rolled back on an exception.

    A write takes the lock BEFORE it reads, so "may they?" and the change it
    allows cannot be split by another worker hiding or deleting the post.
    """
    conn = sqlite3.connect(_db_path(), timeout=5, isolation_level=None)
    try:
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        conn.executescript(_SCHEMA)
        conn.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        try:
            yield conn
        except BaseException:
            conn.execute("ROLLBACK")
            raise
        conn.execute("COMMIT")
    finally:
        conn.close()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _stamp(at: datetime) -> str:
    return at.isoformat(timespec="milliseconds")


def _now() -> str:
    return _stamp(_utcnow())


def _select(conn, viewer: Viewer, where: str = "1", args: dict | None = None) -> list[dict]:
    """Posts this viewer may see. The only query that reads the table, so the
    visibility rule cannot be forgotten by one endpoint."""
    rows = conn.execute(
        "SELECT *,"
        " (SELECT COUNT(*) FROM likes WHERE post_id = posts.id) AS like_count,"
        " (SELECT COUNT(*) FROM comments WHERE post_id = posts.id) AS comment_count,"
        " EXISTS (SELECT 1 FROM likes WHERE post_id = posts.id AND user_id = :viewer) AS liked"
        f" FROM posts WHERE {where}"
        " AND (:admin OR private_by IS NULL OR author_id = :viewer)"
        " ORDER BY created_at DESC, rowid DESC",
        {"admin": viewer.admin, "viewer": viewer.id, **(args or {})},
    )
    return [_with_rights(dict(row), viewer) for row in rows]


def _with_rights(post: dict, viewer: Viewer) -> dict:
    """Whoever hid a post is the one who can show it again: the operator cannot
    publish what was written for them alone, and an author cannot bring back
    what the operator took down."""
    author_id = post.pop("author_id")
    mine = author_id == viewer.id
    post["by_admin"] = is_admin(author_id)
    post["mine"] = mine
    post["liked"] = bool(post["liked"])
    post["can_delete"] = mine or viewer.admin
    post["can_toggle_private"] = {
        None: mine or viewer.admin, "author": mine, "admin": viewer.admin,
    }[post["private_by"]]
    return post


def _find(conn, post_id: str, viewer: Viewer) -> dict:
    found = _select(conn, viewer, "id = :id", {"id": post_id})
    if not found:
        raise Missing
    return found[0]


def list_posts(viewer: Viewer) -> list[dict]:
    with _db() as conn:
        return _select(conn, viewer)


def get_post(post_id: str, viewer: Viewer) -> tuple[dict, list[dict]]:
    with _db() as conn:
        post = _find(conn, post_id, viewer)
        rows = conn.execute(
            "SELECT * FROM comments WHERE post_id = ? ORDER BY created_at, rowid", (post_id,)
        )
        comments = [_comment_with_rights(dict(row), viewer) for row in rows]
        images = conn.execute(
            "SELECT id, comment_id FROM images WHERE post_id = ? ORDER BY position", (post_id,)
        ).fetchall()
        # A post is the holder whose id no comment has: None.
        for holder, comment_id in [(post, None), *((c, c["id"]) for c in comments)]:
            holder["images"] = [i["id"] for i in images if i["comment_id"] == comment_id]
        return post, comments


def _comment_with_rights(comment: dict, viewer: Viewer) -> dict:
    author_id = comment.pop("author_id")
    comment["by_admin"] = is_admin(author_id)
    comment["mine"] = author_id == viewer.id
    comment["can_delete"] = comment["mine"] or viewer.admin
    return comment


def add_image(owner_id: str, mimetype: str, data: bytes) -> str:
    image_id = uuid.uuid4().hex
    with _db(write=True) as conn:
        conn.execute(
            "DELETE FROM images WHERE post_id IS NULL AND created_at < ?",
            (_stamp(_utcnow() - DRAFT_IMAGE_LIFE),),
        )
        conn.execute(
            "INSERT INTO images (id,owner_id,mimetype,created_at,data) VALUES (?,?,?,?,?)",
            (image_id, owner_id, mimetype, _now(), data),
        )
    return image_id


def get_image(image_id: str, viewer: Viewer) -> tuple[str, bytes]:
    with _db() as conn:
        row = conn.execute("SELECT * FROM images WHERE id = ?", (image_id,)).fetchone()
        if row is None:
            raise Missing
        if row["post_id"]:
            _find(conn, row["post_id"], viewer)
        elif row["owner_id"] != viewer.id:
            raise Missing
        return row["mimetype"], row["data"]


def _place_images(
    conn, images: list[str], owner_id: str, post_id: str, comment_id: str | None = None
) -> None:
    """Make ``images`` exactly what this post or comment holds, in this order.

    ``comment_id IS ?`` keeps the two apart: every picture in a comment carries
    the post's id as well, and an edited post must not touch those.
    """
    marks = ",".join("?" for _ in images)
    conn.execute(
        f"DELETE FROM images WHERE post_id = ? AND comment_id IS ? AND id NOT IN ({marks})",
        (post_id, comment_id, *images),
    )
    for position, image_id in enumerate(images):
        placed = conn.execute(
            "UPDATE images SET post_id = ?, comment_id = ?, position = ?"
            " WHERE id = ? AND owner_id = ?"
            " AND (post_id IS NULL OR (post_id = ? AND comment_id IS ?))",
            (post_id, comment_id, position, image_id, owner_id, post_id, comment_id),
        )
        if not placed.rowcount:
            raise ImageGone


def create_post(
    author: dict, category: str, title: str, body: str, images: list[str] | None, private: bool
) -> str:
    post_id = uuid.uuid4().hex
    with _db(write=True) as conn:
        conn.execute(
            "INSERT INTO posts (id,author_id,author_name,author_dept,category,title,"
            "body,private_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
            (post_id, author["id"], author["name"], author["dept"], category, title,
             body, "author" if private else None, _now()),
        )
        _place_images(conn, images or [], author["id"], post_id)
    return post_id


def set_private(post_id: str, viewer: Viewer, private: bool) -> None:
    with _db(write=True) as conn:
        post = _find(conn, post_id, viewer)
        if not post["can_toggle_private"]:
            raise Forbidden
        if private != (post["private_by"] is not None):
            by = ("author" if post["mine"] else "admin") if private else None
            conn.execute("UPDATE posts SET private_by = ? WHERE id = ?", (by, post_id))


def update_post(
    post_id: str, viewer: Viewer, category: str, title: str, body: str, images: list[str] | None
) -> None:
    """``images`` None leaves the pictures as they are."""
    with _db(write=True) as conn:
        if not _find(conn, post_id, viewer)["mine"]:
            raise Forbidden
        conn.execute(
            "UPDATE posts SET category = ?, title = ?, body = ?, updated_at = ? WHERE id = ?",
            (category, title, body, _now(), post_id),
        )
        if images is not None:
            _place_images(conn, images, viewer.id, post_id)


def delete_post(post_id: str, viewer: Viewer) -> None:
    with _db(write=True) as conn:
        if not _find(conn, post_id, viewer)["can_delete"]:
            raise Forbidden
        conn.execute("DELETE FROM posts WHERE id = ?", (post_id,))


def set_like(post_id: str, viewer: Viewer, liked: bool) -> dict:
    with _db(write=True) as conn:
        _find(conn, post_id, viewer)
        conn.execute(
            "INSERT OR IGNORE INTO likes (post_id, user_id) VALUES (?, ?)" if liked
            else "DELETE FROM likes WHERE post_id = ? AND user_id = ?",
            (post_id, viewer.id),
        )
        post = _find(conn, post_id, viewer)
        return {"like_count": post["like_count"], "liked": post["liked"]}


def add_comment(
    post_id: str, viewer: Viewer, author: dict, body: str, images: list[str] | None
) -> str:
    comment_id = uuid.uuid4().hex
    with _db(write=True) as conn:
        _find(conn, post_id, viewer)
        conn.execute(
            "INSERT INTO comments (id,post_id,author_id,author_name,author_dept,body,"
            "created_at) VALUES (?,?,?,?,?,?,?)",
            (comment_id, post_id, author["id"], author["name"], author["dept"], body, _now()),
        )
        _place_images(conn, images or [], author["id"], post_id, comment_id)
    return comment_id


def delete_comment(comment_id: str, viewer: Viewer) -> None:
    with _db(write=True) as conn:
        row = conn.execute("SELECT * FROM comments WHERE id = ?", (comment_id,)).fetchone()
        if row is None:
            raise Missing
        _find(conn, row["post_id"], viewer)
        if not _comment_with_rights(dict(row), viewer)["can_delete"]:
            raise Forbidden
        conn.execute("DELETE FROM comments WHERE id = ?", (comment_id,))
