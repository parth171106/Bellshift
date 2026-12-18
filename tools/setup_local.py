"""Install the pinned binding in .local only. Prefer the verified Windows release wheel."""
import hashlib
import platform
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
target = root / ".local/lib"
sys.path.insert(0, str(target))
try:
    import cedarpy
    from importlib.metadata import version
    if version("cedarpy") == "4.12.2":
        print("Cedar is ready.")
        sys.exit(0)
except ImportError:
    pass

wheel = root / "packages/cedarpy-4.12.2-cp313-cp313-win_amd64.whl"
args = [sys.executable, "-m", "pip", "install", "--target", str(target), "--upgrade", "--no-deps"]
if (wheel.is_file() and sys.version_info[:2] == (3, 13)
        and sys.platform == "win32" and platform.machine().lower() in ("amd64", "x86_64")):
    expected = "82ed87e561db7f468c9262993a41ce20ffcfecdc8c9e98f20619f31d01400ac5"
    if hashlib.sha256(wheel.read_bytes()).hexdigest() != expected:
        raise SystemExit("Wheel digest mismatch. Download the original package again from PyPI.")
    args.extend(["--no-index", str(wheel)])
else:
    args.extend(["--only-binary=:all:", "-r", str(root / "backend/requirements.txt")])
subprocess.run(args, check=True)
