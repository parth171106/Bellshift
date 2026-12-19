"""Live, repeatable local proof of the server's decisions. Never touch the demo database."""
from pathlib import Path
from tempfile import TemporaryDirectory
import secrets
import sys
from uuid import uuid4

root = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(root), str(root / ".local/lib")]

from backend.auth import POLICY_TEXT
from backend.school import DEFAULT
from backend.service import Service, digest
from backend.store import SQLiteStore


def main():
    with TemporaryDirectory() as folder:
        editor = secrets.token_urlsafe(32)
        app = Service(SQLiteStore(Path(folder) / "proof.sqlite"), digest(editor), local=True)
        print("BellShift  /  live local proof  /  Cedar + SQLite")
        print(POLICY_TEXT)
        status, plan = app.handle("POST /api/preview", DEFAULT)
        stats = plan["stats"]
        print(f'{stats["checkedPairs"]:,} pairs tested | {stats["validPairs"]:,} valid | '
              f'{stats["movedCells"]} moves | {stats["solveMs"]:.2f} ms')
        print("9A:", "  ".join(s["subject"] for s in plan["slots"][:7]))
        print("9A Maths at the selected lesson length:")
        for entry in plan["placements"][0]["periods"]:
            details = entry["reason"] or f'{entry["movedCells"]} moves, {entry["displacement"]} steps'
            print(f'    P{entry["period"]}    {details}')

        def attempt(label, expected_code, key, start=580, version=0):
            body = dict(input={**DEFAULT, "startMin": start}, expectedVersion=version,
                        requestId=str(uuid4()))
            status, data = app.handle("POST /api/publish", body, key)
            print(f'{label:<25} {status}   Cedar {data["receipt"]["decision"]:<6}'
                  f'   stored v{app.store.read()["version"]}')
            if status != expected_code:
                raise RuntimeError("Unexpected policy result")

        attempt("Family reader", 403, "")
        attempt("20 minutes short", 422, editor, 600)
        attempt("Verified coordinator", 200, editor)
        attempt("Outdated second tab", 409, editor)
        for revision, code in [(1, 200), (0, 409)]:
            status, message = app.handle("POST /api/message",
                                         dict(expectedVersion=revision, section="9B", language="hi"))
            receipt = message["receipt"]
            print(f'Family message from v{revision}    {status}   Cedar {receipt["decision"]:<6}'
                  f'   stored v{app.store.read()["version"]}')
            if status != code or ("text" in message) != (code == 200):
                raise RuntimeError("Unexpected family message decision")
        print("No production or demo records were changed.")


if __name__ == "__main__":
    main()
