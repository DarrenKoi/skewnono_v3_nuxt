"""VeritySEM / Provision 측정 원시 파일의 위치와 모양을 찾습니다 (읽기 전용).

절차와 답안지: docs/office-migration/amat-skewvoir-261130/02-raw-data-search.md

    python -m scripts.probes.probe_amat_raw_layout            # 목록만
    python -m scripts.probes.probe_amat_raw_layout --save 3   # 최신 파일 3개씩 var/ 에 저장

FTP 에는 LIST 와 RETR 만 보냅니다. 계정 · data host 는 FTP 접속 화면(tool_files)과 같은
조회를 쓰므로 .env 의 계열 계정이 그대로 쓰입니다. 저장 위치 var/ 는 gitignore 대상이며
사내 원시 파일이므로 커밋하지 않습니다.

출력은 시작 경로 아래를 상대 경로로 찍고, 숫자가 든 조각은 자리표시자로 바꿉니다
(--raw 로 끕니다). 그래도 회신 전에 lot · recipe 같은 가변 조각이 남았는지 확인합니다.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path, PurePosixPath

_REPO_ROOT = Path(__file__).resolve().parents[2]
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from backend._runtime.office_redis import load_env_file  # noqa: E402

load_env_file("REDIS_HOST")

from backend.ebeam._tool_specs import model_to_tool_type  # noqa: E402
from backend.ebeam.tool_files.data import open_client  # noqa: E402
from backend.ebeam.tool_files.resolve import resolve_tool  # noqa: E402
from backend.msr_image.config import load_config  # noqa: E402
from backend.sem_list.data import get_sem_list  # noqa: E402

OUT = Path("var/amat_skewvoir_samples")
MAX_BYTES = 20 * 1024 * 1024
MAX_TOOLS = 3  # 시작 경로마다 시도할 후보 장비 수
# (계열, host 역할, 시작 경로, 후보 장비가 "On" 이어야 하는 명부 칸).
# 시작 경로 None 은 명부 행의 spreadsheet_path 입니다.
TARGETS = [
    ("veritysem", "tool", "/D_Drive/Output", "data_available"),
    ("veritysem", "tool", "/C_Drive/Veridity/Reports", "veridity"),
    ("provision", "data", None, "data_available"),
    ("provision", "data", "/I_Drive", "data_available"),
    ("provision", "data", "/D_drive", "data_available"),
    ("provision", "tool", "/I_Drive", "tool_available"),
    ("provision", "tool", "/D_drive", "tool_available"),
]
_DIGITS = re.compile(r"[^/]*\d[^/]*")


def _show(path: str, start: str, raw: bool) -> str:
    rel = path[len(start):] if path.startswith(start) else path
    rel = rel or "/"
    return rel if raw else _DIGITS.sub("<n>", rel)


def _newest(infos, n):
    return sorted(infos, key=lambda i: (i.modified is not None, i.modified), reverse=True)[:n]


def _walk(tool, path, start, depth, args, tag) -> bool:
    """한 폴더를 새 연결로 읽습니다. LIST 한도 초과는 연결을 끊으므로 폴더마다 다시 엽니다."""
    pad = "  " * (args.depth - depth + 1)
    try:
        with open_client(tool) as ftp:
            infos = [i for i in ftp.list_details(path, max_entries=5000) if not i.is_link]
            dirs = [i for i in infos if i.is_dir]
            files = [i for i in infos if not i.is_dir]
            exts = sorted({PurePosixPath(i.name).suffix.lower() or "(none)" for i in files})
            print(f"{pad}{_show(path, start, args.raw)} dirs={len(dirs)} files={len(files)} ext={exts[:8]}")
            small = [f for f in files if (f.size or 0) <= MAX_BYTES]
            for f in _newest(small, args.save):
                rel = PurePosixPath(f.path).relative_to(PurePosixPath(start)) if f.path.startswith(start) else PurePosixPath(f.name)
                dest = OUT / tag / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(ftp.download(f.path, max_bytes=MAX_BYTES))
                print(f"{pad}  saved {_show(f.path, start, args.raw)} size={f.size}")
    except Exception as exc:  # noqa: BLE001 - 실패도 답의 일부입니다
        # 550 은 "없음" 과 "권한 없음" 을 구분하지 않습니다.
        msg = str(exc) if args.raw else str(exc).replace(path, "<path>")
        print(f"{pad}{_show(path, start, args.raw)} FAIL {msg[:60]}")
        return False
    if depth > 0:
        for d in _newest(dirs, args.width):
            _walk(tool, d.path, start, depth - 1, args, tag)
    return True


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--save", type=int, default=0, help="폴더마다 저장할 최신 파일 수")
    ap.add_argument("--depth", type=int, default=3)
    ap.add_argument("--width", type=int, default=2, help="폴더마다 내려갈 최신 하위 폴더 수")
    ap.add_argument("--raw", action="store_true", help="경로 조각을 가리지 않습니다 (회신에는 쓰지 않음)")
    args = ap.parse_args()

    rows, cfg = get_sem_list(), load_config()
    for slug, role, start, gate in TARGETS:
        candidates = [r for r in rows if model_to_tool_type(r["eqp_model_cd"]) == slug and r.get(gate) == "On"]
        if not candidates:
            print(f"== {slug} {role} {start or 'spreadsheet_path'}: no tool with {gate}=On")
            continue
        for row in candidates[:MAX_TOOLS]:
            path = start or row.get("spreadsheet_path") or ""
            print(f"== {slug} {role} {row['eqp_model_cd']} {start or 'spreadsheet_path'}")
            try:
                tool = resolve_tool(rows, slug, row["fab_name"], row["eqp_id"], cfg, role)
            except Exception as exc:  # noqa: BLE001
                print(f"  FAIL {str(exc)[:60]}")
                continue
            root = (start or "spreadsheet").strip("/").replace("/", "_") or "root"
            if _walk(tool, path, path, args.depth, args, f"{slug}_{role}_{row['eqp_id']}/{root}"):
                break  # 시작 경로가 열렸으면 다음 후보는 보지 않습니다


if __name__ == "__main__":
    main()
