"""run_app.bat 이 부르는 도우미. 화면(React) 빌드가 필요하면 종료코드 1, 최신이면 0.

frontend/src 등 화면 소스가 frontend/dist/index.html 보다 나중에 바뀌었으면 다시 빌드해야 한다.
"""
import sys
from pathlib import Path

FRONTEND = Path(__file__).resolve().parents[1] / "frontend"
BUILT = FRONTEND / "dist" / "index.html"
SOURCES = [FRONTEND / "src", FRONTEND / "index.html", FRONTEND / "package.json", FRONTEND / "vite.config.js"]


def newest_source_time():
    newest = 0.0
    for path in SOURCES:
        files = path.rglob("*") if path.is_dir() else [path]
        for f in files:
            if f.is_file():
                newest = max(newest, f.stat().st_mtime)
    return newest


if __name__ == "__main__":
    if not BUILT.exists():
        sys.exit(1)
    sys.exit(1 if newest_source_time() > BUILT.stat().st_mtime else 0)
