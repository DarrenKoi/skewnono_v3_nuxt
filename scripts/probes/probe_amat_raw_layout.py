"""VeritySEM / Provision 측정 원시 파일의 위치와 모양을 찾습니다 (읽기 전용).

절차와 답안지: docs/office-migration/amat-skewvoir-261130/02-raw-data-search.md

    python -m scripts.probes.probe_amat_raw_layout            # 목록만
    python -m scripts.probes.probe_amat_raw_layout --save 3   # 최신 파일 3개씩 var/ 에 저장

FTP 에는 LIST 와 RETR 만 보냅니다. 계정 · data host 는 FTP 접속 화면(tool_files)과 같은
조회를 쓰므로 .env 의 계열 계정이 그대로 쓰입니다. 저장 위치 var/ 는 gitignore 대상이며
사내 원시 파일이므로 커밋하지 않습니다.
"""

from __future__ import annotations

import argparse
from pathlib import Path, PurePosixPath

from backend._runtime.office_redis import load_env_file

load_env_file("REDIS_HOST")

from backend.ebeam._tool_specs import model_to_tool_type  # noqa: E402
from backend.ebeam.tool_files.data import open_client  # noqa: E402
from backend.ebeam.tool_files.resolve import resolve_tool  # noqa: E402
from backend.msr_image.config import load_config  # noqa: E402
from backend.sem_list.data import get_sem_list  # noqa: E402

OUT = Path("var/amat_skewvoir_samples")
MAX_BYTES = 20 * 1024 * 1024
# (계열, host 역할, 시작 경로). None 은 명부 행의 spreadsheet_path 입니다.
TARGETS = [
    ("veritysem", "tool", "/D_Drive/Output"),
    ("veritysem", "tool", "/C_Drive/Veridity/Reports"),
    ("provision", "data", None),
    ("provision", "data", "/I_Drive"),
    ("provision", "data", "/D_drive"),
    ("provision", "tool", "/I_Drive"),
    ("provision", "tool", "/D_drive"),
]


def _newest(infos, n):
    return sorted(infos, key=lambda i: (i.modified is None, i.modified), reverse=True)[:n] if n else []


def _walk(ftp, path, depth, width, save, tag):
    try:
        infos = [i for i in ftp.list_details(path, max_entries=5000) if not i.is_link]
    except Exception as exc:  # noqa: BLE001 — 실패도 답의 일부입니다
        print(f"{'  ' * (3 - depth)}{path} FAIL {str(exc)[:60]}")
        return
    dirs = [i for i in infos if i.is_dir]
    files = [i for i in infos if not i.is_dir]
    exts = sorted({PurePosixPath(i.name).suffix.lower() or "(none)" for i in files})
    print(f"{'  ' * (3 - depth)}{path} dirs={len(dirs)} files={len(files)} ext={exts[:8]}")
    for f in _newest(files, save):
        if (f.size or 0) > MAX_BYTES:
            print(f"{'  ' * (4 - depth)}skip {f.name} size={f.size}")
            continue
        dest = OUT / tag / f.name
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(ftp.download(f.path, max_bytes=MAX_BYTES))
        print(f"{'  ' * (4 - depth)}saved {dest} size={f.size}")
    if depth > 0:
        for d in _newest(dirs, width):
            _walk(ftp, d.path, depth - 1, width, save, tag)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--save", type=int, default=0, help="폴더마다 저장할 최신 파일 수")
    ap.add_argument("--depth", type=int, default=3)
    ap.add_argument("--width", type=int, default=2, help="폴더마다 내려갈 최신 하위 폴더 수")
    args = ap.parse_args()

    rows, cfg = get_sem_list(), load_config()
    for slug, role, start in TARGETS:
        row = next(
            (r for r in rows if model_to_tool_type(r["eqp_model_cd"]) == slug and r.get("data_available") == "On"),
            None,
        )
        if row is None:
            print(f"{slug} {role} no reachable tool")
            continue
        path = start or row.get("spreadsheet_path") or ""
        print(f"== {slug} {role} {row['eqp_id']} {row['eqp_model_cd']} {path}")
        try:
            tool = resolve_tool(rows, slug, row["fab_name"], row["eqp_id"], cfg, role)
            with open_client(tool) as ftp:
                _walk(ftp, path, args.depth, args.width, args.save, f"{slug}_{role}_{row['eqp_id']}")
        except Exception as exc:  # noqa: BLE001
            print(f"  FAIL {str(exc)[:60]}")


if __name__ == "__main__":
    main()
