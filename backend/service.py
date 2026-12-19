"""Application layer shared by the local HTTP server and AWS Lambda."""
import hashlib
import hmac
import json
from datetime import datetime, timezone
from uuid import UUID

from .auth import audit, check
from .message import family_message
from .school import parse_csv, validate
from .solver import recovery_options, solve


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


class Service:
    def __init__(self, store, editor_hash, local=False):
        if len(editor_hash) != 64:
            raise ValueError("Editor secret hash must be configured")
        self.store, self.editor_hash, self.local = store, editor_hash, local

    def public(self, row):
        return dict(version=row["version"], publishedAt=row.get("publishedAt"),
                    published=row.get("published"), receipt=row.get("receipt"),
                    local=self.local, storage=self.store.name)

    def handle(self, route, body=None, key=""):
        if route == "GET /api/day":
            return 200, self.public(self.store.read())
        if route == "POST /api/message":
            return family_message(body, self.store.read())
        if route == "POST /api/import":
            if type(body) is not dict or set(body) != {"csv"}:
                raise ValueError("Expected one CSV.")
            try:
                return 200, dict(lessons=parse_csv(body["csv"]))
            except ValueError as exc:
                return 400, dict(error="INVALID_CSV", message=str(exc))
        if route == "POST /api/preview":
            groups, windows = validate(body)
            result = solve(body, explain=True)
            result["recovery"] = recovery_options(body, result)
            result["source"] = dict(lessons=[r for rows in groups.values() for r in rows], away=windows)
            result["authorization"] = audit(result["status"] == "OK", self.store.read()["version"])
            return 200, result
        if route != "POST /api/publish":
            return 404, dict(error="NOT_FOUND")
        if type(body) is not dict or set(body) != {"input", "expectedVersion", "requestId"}:
            raise ValueError("Invalid publication")
        params, expected, req = body["input"], body["expectedVersion"], body["requestId"]
        if (type(expected) is not int or not 0 <= expected <= 2147483647
                or type(req) is not str or str(UUID(req)) != req):
            raise ValueError("Invalid revision or id")
        validate(params)
        current = self.store.read()
        editor = hmac.compare_digest(digest(key), self.editor_hash)
        # Use Cedar on the actual command, including denied roles. Never accept browser slots.
        if not editor:
            return 403, dict(error="EDITOR_REQUIRED",
                             receipt=check(False, False, expected, current["version"]))
        intent = digest(json.dumps(body, sort_keys=True, separators=(",", ":")))

        def conflict(latest):
            if req == latest.get("lastRequestId"):
                if latest["lastHash"] == intent:
                    return 200, {**self.public(latest), "replayed": True}
                return 409, dict(error="ID_REUSED", day=self.public(latest))
            return 409, dict(error="STALE", day=self.public(latest),
                             receipt=check(True, True, expected, latest["version"]))

        if req == current.get("lastRequestId"):
            return conflict(current)
        schedule = solve(params)
        verified = schedule["status"] == "OK"
        receipt = check(editor, verified, expected, current["version"])
        if receipt["decision"] != "Allow":
            if not verified:
                return 422, dict(error="INFEASIBLE", receipt=receipt)
            if current["version"] != expected:
                return conflict(current)
            return 403, dict(error="POLICY_DENIED", receipt=receipt)
        row = dict(version=expected + 1,
                   publishedAt=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                   published=dict(input=params, schedule=schedule), rulesVersion=2,
                   lastRequestId=req, lastHash=intent, receipt=receipt)
        if self.store.replace(expected, row):
            return 200, self.public(row)
        return conflict(self.store.read())
