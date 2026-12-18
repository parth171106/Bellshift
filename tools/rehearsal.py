"""Export a self-contained rehearsal with explicit recorded results and simulated saves."""
import base64
import json
import re
import sys
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(root), str(root / ".local/lib")]
from backend.school import STARTS, CUTOFFS, BLOCKS
from backend.service import Service, digest
from backend.store import SQLiteStore


def data_uri(path, mime):
    return "data:" + mime + ";base64," + base64.b64encode(path.read_bytes()).decode()


def export(target):
    static = root / "backend/static"
    doc = (static / "index.html").read_text(encoding="utf8")
    with TemporaryDirectory() as temp:
        app = Service(SQLiteStore(Path(temp) / "demo.db"), digest("offline"), True)
        rows = {}
        for a, b, c in product(STARTS, CUTOFFS, BLOCKS):
            _, result = app.handle("POST /api/preview", dict(startMin=a, cutoffMin=b, block=c))
            rows[f"{a}-{b}-{c}"] = result
    js = (static / re.search(r'src="/([^"]+\.js)"', doc)[1]).read_text(encoding="utf8")
    css = (static / re.search(r'href="/([^"]+\.css)"', doc)[1]).read_text(encoding="utf8")
    for path in (static / "assets").glob("*.woff2"):
        css = css.replace("/assets/" + path.name, data_uri(path, "font/woff2"))
    doc = re.sub(r'<script type="module".*?</script>', "", doc)
    doc = re.sub(r'<link rel="stylesheet".*?>', lambda _: "<style>" + css + "</style>", doc)
    doc = doc.replace("/bell.svg", data_uri(static / "bell.svg", "image/svg+xml"))
    dataset = json.dumps(rows, separators=(",", ":")).replace("<", r"\u003c")
    credits = "\n".join(f.read_text(encoding="utf8") for f in (root / "licenses").glob("*.txt"))
    doc = doc.replace("</body>", '<script id="rehearsal" type="application/json">' + dataset
                      + '</script><script type="module">' + js.replace("</script", r"<\/script")
                      + "</script><!--\n" + credits.replace("--", "- -") + "\n--></body>")
    target.write_text(doc, encoding="utf8")
    print(target, len(rows), "recorded scenarios")


if __name__ == "__main__":
    export(Path(sys.argv[1]) if len(sys.argv) == 2 else root / ".local" / "BellShift_Preview.html")
