"""Loopback-only synthetic demo. No external listener, credentials or AWS account."""
import os
import secrets
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
LOCAL = ROOT / ".local"
LOCAL.mkdir(exist_ok=True)
sys.path.insert(0, str(LOCAL / "lib"))

from backend.http_api import MAX_BYTES, dispatch
from backend.service import Service, digest
from backend.store import SQLiteStore


def make_handler(service, token, port):
    hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
    origins = {"http://" + host for host in hosts}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def handle_request(self):
            headers = {k.lower(): v for k, v in self.headers.items()}
            if headers.get("host") not in hosts or ("origin" in headers and headers["origin"] not in origins):
                return self.send_error(403)
            size = headers.get("content-length", "0")
            if not size.isascii() or not size.isdigit() or len(size) > 6 or int(size) > MAX_BYTES:
                return self.send_error(413)
            path = urlsplit(self.path).path
            code, out, data = dispatch(service, self.command, path, headers,
                                       self.rfile.read(int(size)), token)
            self.send_response(code)
            for key, value in out.items():
                self.send_header(key, value)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        do_GET = do_POST = handle_request

    return Handler


def serve():
    port = int(os.environ.get("BELLSHIFT_PORT", 8741))
    token = secrets.token_urlsafe(32)
    service = Service(SQLiteStore(LOCAL / f"school-{port}.sqlite"), digest(token), local=True)
    with ThreadingHTTPServer(("127.0.0.1", port), make_handler(service, token, port)) as httpd:
        print(f"BellShift | Cedar + SQLite | http://127.0.0.1:{port}", flush=True)
        if "--open" in sys.argv:
            import webbrowser
            webbrowser.open(f"http://127.0.0.1:{port}/")
        httpd.serve_forever()


if __name__ == "__main__":
    serve()
