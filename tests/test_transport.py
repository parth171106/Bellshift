"""Test HTTP parsing from wire bytes without requiring OS socket privileges."""
from base64 import b64decode, b64encode
from io import BytesIO
from http.client import HTTPResponse
from pathlib import Path
import json
import re
import secrets
import unittest
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

from run import make_handler
from backend import lambda_app
from backend.service import Service, digest
from backend.store import SQLiteStore, DynamoStore
from backend.school import DEFAULT


class Wire:
    def __init__(self, data):
        self.buf = BytesIO(data)
        self.result = bytearray()

    def makefile(self, *args):
        return self.buf

    def sendall(self, raw):
        self.result.extend(raw)


class Transport(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.token = secrets.token_urlsafe(32)
        self.app = Service(SQLiteStore(Path(tmp.name) / "school.db"), digest(self.token), local=True)
        self.handler = make_handler(self.app, self.token, 8741)

    def http(self, path, payload=None, **headers):
        method = "GET" if payload is None else "POST"
        body = b"" if payload is None else json.dumps(payload).encode()
        request = f"{method} {path} HTTP/1.1\r\n"
        for name, value in {"Host": "127.0.0.1:8741", "Content-Type": "application/json",
                            "Content-Length": len(body), **headers}.items():
            request += f"{name}: {value}\r\n"
        wire = Wire((request + "\r\n").encode() + body)
        self.handler(wire, ("127.0.0.1", 9090), None)
        response = HTTPResponse(Wire(wire.result))
        response.begin()
        return response.status, response.read()

    def test_editor_session_is_loopback_only(self):
        self.assertEqual(self.http("/api/local-session")[0], 403)
        for bad in ({"Origin": "https://example.org"}, {"Host": "example.org"}):
            self.assertEqual(self.http("/api/local-session", **{"X-BellShift": "coordinator", **bad})[0], 403)

    def test_http_request_sequence(self):
        status, day = self.http("/api/day")
        self.assertEqual((status, json.loads(day)["version"]), (200, 0))
        self.assertEqual(self.http("/api/preview", DEFAULT)[0], 200)
        data = dict(input=DEFAULT, expectedVersion=0, requestId=str(uuid4()))
        self.assertEqual(self.http("/api/publish", data)[0], 403)
        status, credentials = self.http("/api/local-session", **{"X-BellShift": "coordinator"})
        secret = json.loads(credentials)["editorKey"]
        headers = {"X-Editor-Key": secret}
        self.assertEqual(self.http("/api/publish", data, **headers)[0], 200)
        self.assertEqual(self.http("/api/publish", {**data, "requestId": str(uuid4())}, **headers)[0], 409)
        _, latest = self.http("/api/day")
        self.assertEqual(json.loads(latest)["published"]["schedule"]["changes"][0]["lessonId"], "9A-3")
        self.assertNotIn(secret.encode(), latest)
        body = dict(expectedVersion=1, language="hi", section="9B")
        status, message = self.http("/api/message", body)
        self.assertEqual(status, 200)
        self.assertIn("कक्षा 9B", json.loads(message)["text"])
        self.assertEqual(self.http("/api/message", {**body, "text": "forged"})[0], 400)
        self.assertEqual(self.http("/api/message", {**body, "expectedVersion": 0})[0], 409)

    @unittest.skipUnless((Path(__file__).resolve().parents[1] / "backend/static/index.html").exists(), "Build web first")
    def test_assets(self):
        status, doc = self.http("/")
        self.assertEqual(status, 200)
        self.assertEqual(self.http("/notice?v=1"), (status, doc))
        for url in re.findall(r'(?:src|href)="(/[^"]+)"', doc.decode()):
            code, asset = self.http(url)
            self.assertEqual(code, 200)
            self.assertTrue(asset)
            if url.endswith(".css"):
                for font in re.findall(r'/assets/[\w.-]+\.woff2', asset.decode()):
                    self.assertEqual(self.http(font)[0], 200)

    def test_custom_clock_boundaries(self):
        for first, end, expected in [(571, 801, 30), (571, 800, None), (630, 930, 40), (609, 874, 35)]:
            status, preview = self.http("/api/preview", {**DEFAULT, "startMin": first, "cutoffMin": end})
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(preview)["periodMin"], expected)
        self.assertEqual(self.http("/api/preview", {**DEFAULT, "startMin": 631})[0], 400)

    def test_lambda_shape_and_dynamo_contract_with_fake_table(self):
        class FailedCondition(Exception):
            pass

        class Table:
            meta = SimpleNamespace(client=SimpleNamespace(exceptions=SimpleNamespace(
                ConditionalCheckFailedException=FailedCondition)))
            item = None

            def get_item(self, Key, ConsistentRead):
                if not ConsistentRead:
                    raise AssertionError("strong reads required")
                return {"Item": self.item} if self.item else {}

            def put_item(self, Item, ConditionExpression, **options):
                if ConditionExpression == "attribute_not_exists(pk)":
                    if self.item:
                        raise FailedCondition
                elif self.item["version"] != options["ExpressionAttributeValues"][":v"]:
                    raise FailedCondition
                self.item = Item

        db = DynamoStore(Table())
        app = Service(db, digest(self.token))
        with patch.object(lambda_app, "application", return_value=app):
            for v in [0, 1]:
                req = dict(input=DEFAULT, expectedVersion=v, requestId=str(uuid4()))
                event = dict(requestContext={"http": {"method": "POST"}}, rawPath="/api/publish",
                             headers={"X-Editor-Key": self.token, "Content-Type": "application/json"},
                             isBase64Encoded=True, body=b64encode(json.dumps(req).encode()).decode())
                result = lambda_app.handler(event, None)
                self.assertEqual(result["statusCode"], 200)
                saved = json.loads(b64decode(result["body"]))
                self.assertEqual(saved["version"], v + 1)
                self.assertFalse(saved["local"])
                self.assertFalse(db.replace(v, {"version": 99}))
            self.assertEqual(db.read()["version"], 2)
            event = dict(requestContext={"http": {"method": "GET"}}, rawPath="/api/local-session")
            self.assertEqual(lambda_app.handler(event, None)["statusCode"], 404)
