"""Build a minimal SAM source directory. Never copy the local DB or editor secrets."""
from pathlib import Path
from shutil import copy2
import tempfile

root = Path(__file__).resolve().parents[1]
src = root / "backend"
if not (src / "static/index.html").is_file():
    raise SystemExit("Build the frontend before staging.")
base = root / ".local"
base.mkdir(exist_ok=True)
tmp = Path(tempfile.mkdtemp(dir=base, prefix="bundle-"))
target = tmp / "backend"
for file in [*src.glob("*.py"), src / "publish.cedar", src / "subjects.hi.json", *src.glob("static/**/*")]:
    if file.is_file() and not file.is_symlink():
        dest = target / file.relative_to(src)
        dest.parent.mkdir(exist_ok=True, parents=True)
        copy2(file, dest)
copy2(src / "requirements.txt", tmp / "requirements.txt")
current = base / "lambda"
if current.exists():
    current.rename(base / ("previous-" + tmp.name))
tmp.rename(current)
print("Staged", current)
