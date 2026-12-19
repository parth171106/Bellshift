"""Build a static, single-class family message from a saved school day."""
import json
from pathlib import Path

from .auth import check
from .verify import verify

HINDI = json.loads(Path(__file__).with_name("subjects.hi.json").read_text(encoding="utf8"))


def clock(minutes):
    return f"{minutes // 60:02}:{minutes % 60:02}"


def family_message(body, current):
    if type(body) is not dict or set(body) != {"expectedVersion", "section", "language"}:
        raise ValueError("Expected a revision, class and language.")
    expected, section, language = body["expectedVersion"], body["section"], body["language"]
    if (type(expected) is not int or not 0 <= expected <= 2147483647
            or type(section) is not str or language not in ("en", "hi")):
        raise ValueError("Invalid revision, class or language.")

    version, publication = current["version"], current.get("published")
    verified = bool(publication and verify(publication["input"], publication["schedule"]))
    receipt = check(False, verified, expected, version, action="prepareMessage")
    if receipt["decision"] != "Allow":
        if not publication:
            return 404, dict(error="NO_NOTICE", receipt=receipt)
        if expected != version:
            return 409, dict(error="STALE", receipt=receipt)
        return 403, dict(error="MESSAGE_DENIED", receipt=receipt)

    rows = sorted((r for r in publication["schedule"]["slots"] if r["section"] == section),
                  key=lambda r: r["period"])
    if not rows:
        raise ValueError("Choose a published class.")
    first, last = clock(rows[0]["startMin"]), clock(rows[-1]["endMin"])
    hi = language == "hi"
    lines = [
        f"BellShift · कक्षा {section} · संस्करण {version}" if hi else
        f"BellShift · Class {section} · v{version}",
        "शुक्रवार, 18 दिसंबर 2026 · लखनऊ · भारतीय समय" if hi else
        "Friday, 18 December 2026 · Lucknow · IST",
        f"पहली घंटी {first} · छुट्टी {last}" if hi else f"First bell {first} · Dismissal {last}",
    ]
    for row in rows:
        start, end = row["startMin"], row["endMin"]
        if row["period"] == 4:
            lines.append(f"{clock(start - 20)}–{clock(start)}  " + ("अवकाश" if hi else "Break"))
        subject = row["subject"]
        lines.append(f"{clock(start)}–{clock(end)}  " + (HINDI.get(subject, subject) if hi else subject))
    lines.extend(["", "काल्पनिक विद्यालय · बदलाव के लिए नई सूचना देखें।" if hi else
                  "Demo school · Check the latest notice for changes."])
    return 200, dict(text="\n".join(lines), receipt=receipt)
