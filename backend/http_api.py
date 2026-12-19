"""Shared routing, size limits, safe errors and static-file allowlist."""
import json
import re
from pathlib import Path
from uuid import uuid4

STATIC = Path(__file__).parent / "static"
MAX_BYTES = 4096
MIMES = {".js": "text/javascript", ".css": "text/css", ".html": "text/html",
         ".svg": "image/svg+xml", ".woff2": "font/woff2"}
BASE_HEADERS = {
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store", "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'self'; object-src 'none'; frame-ancestors 'none'; "
                               "base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'"
}


def dispatch(app, method, path, headers, raw, local_key=None):
    rid = uuid4().hex[:12]
    outgoing = {**BASE_HEADERS, "X-Request-Id": rid}

    def response(code, data):
        decision = data.get("receipt") or {}
        print(json.dumps(dict(request=rid, status=code, action=method + " " + path
                              if path in ("/api/publish", "/api/day", "/api/preview", "/api/message") else "other",
                              cedar=decision.get("decision") if path in ("/api/publish", "/api/message") else None,
                              version=data.get("version"))), flush=True)
        return code, {**outgoing, "Content-Type": "application/json"}, json.dumps(data).encode()

    try:
        if method == "GET" and (path in ("/", "/notice", "/bell.svg") or
                                re.fullmatch(r"/assets/[\w.-]+\.(?:js|css|svg|woff2)", path)):
            asset = STATIC / ("index.html" if path in ("/", "/notice") else path[1:])
            if not asset.is_file():
                return response(404, {"error": "BUILD_MISSING"})
            return 200, {**outgoing, "Content-Type": MIMES[asset.suffix]}, asset.read_bytes()
        if len(raw) > MAX_BYTES:
            return response(413, {"error": "TOO_LARGE"})
        if method == "POST" and headers.get("content-type", "").split(";")[0] != "application/json":
            return response(415, {"error": "JSON_REQUIRED"})
        if method == "GET" and local_key and path == "/api/local-session":
            # Only the loopback launcher supplies a key. No CORS or cloud equivalent.
            if headers.get("x-bellshift") != "coordinator":
                return response(403, {"error": "LOCAL_HEADER_REQUIRED"})
            return response(200, {"editorKey": local_key})
        payload = json.loads(raw) if method == "POST" else None
        return response(*app.handle(method + " " + path, payload, headers.get("x-editor-key", "")))
    except (ValueError, RecursionError):
        return response(400, {"error": "INVALID_REQUEST"})
    except Exception as error:
        print("Service failure", rid, type(error).__name__, flush=True)
        return response(503, {"error": "UNAVAILABLE"})
