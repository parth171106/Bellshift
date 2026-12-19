import json
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier
from unittest.mock import patch
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".local" / "lib"))

from backend.auth import audit
from backend.http_api import dispatch
from backend.school import BLOCKS, CUTOFFS, DEFAULT, LENGTHS, STARTS
from backend.service import Service, digest
from backend.solver import solve
from backend.store import SQLiteStore
from backend.verify import verify


class Timetable(unittest.TestCase):
    def test_default_is_minimal(self):
        plan = solve(DEFAULT)
        self.assertTrue(verify(DEFAULT, plan))
        self.assertEqual(plan["periodMin"], 30)
        self.assertEqual(plan["baselines"]["overrunMin"], 70)
        self.assertEqual(plan["baselines"]["compressedConflicts"], ["9A-1"])
        self.assertEqual([c["lessonId"] for c in plan["changes"]], ["9A-3", "9A-1"])
        self.assertEqual(plan["stats"]["displacement"], 4)
        self.assertEqual(plan["slots"][3]["startMin"] - plan["slots"][2]["endMin"], 20)
        self.assertEqual(plan["slots"][-1]["endMin"], 810)

    def test_period_comparison_counts_moves_in_both_classes(self):
        explained = solve(DEFAULT, explain=True)
        row, = explained["placements"]
        self.assertEqual(row["lessonId"], "9A-1")
        periods = row["periods"]
        self.assertEqual([o["movedCells"] for o in periods], [None, 4, 2, None, None, 3, 2])
        self.assertEqual([o["displacement"] for o in periods], [None, 4, 4, None, None, 10, 12])
        self.assertEqual([o["reason"] for o in periods],
                         ["STAFF_AWAY", None, None, "FIXED_PERIOD", "FIXED_PERIOD", None, None])
        self.assertEqual({r["section"] for r in periods[1]["changes"]}, {"9A", "9B"})
        self.assertEqual(periods[2]["changes"], explained["changes"])
        self.assertNotIn("placements", solve(DEFAULT))
        self.assertFalse(solve({**DEFAULT, "block": "NONE"}, explain=True)["placements"])

    def test_entire_preset_space(self):
        for start, end, block in product(STARTS, CUTOFFS, BLOCKS):
            inp = dict(startMin=start, cutoffMin=end, block=block)
            with self.subTest(**inp):
                out = solve(inp)
                expected = next((length for length in LENGTHS if 7 * length + 20 <= end - start), None)
                self.assertEqual(out["periodMin"], expected)
                if not expected:
                    self.assertEqual(out["status"], "INFEASIBLE")
                    self.assertEqual(out["deficitMin"], start + 230 - end)
                    self.assertFalse(out["slots"] or out["changes"])
                    continue
                self.assertTrue(verify(inp, out))
                self.assertLessEqual(out["stats"]["checkedPairs"], 14400)
                self.assertGreater(out["stats"]["validPairs"], 0)
                if block == "NONE":
                    self.assertEqual(out["changes"], [])
                self.assertEqual(solve(inp)["slots"], out["slots"])

    def test_touching_boundaries_are_allowed(self):
        out = solve({**DEFAULT, "block": "M2"})
        self.assertEqual(out["baselines"]["compressedConflicts"], ["9B-2"])
        self.assertEqual(out["slots"][0]["subject"], "Maths")

    def test_independent_checker_rejects_mutations(self):
        valid = solve(DEFAULT)
        for field, bad in (("startMin", 570), ("endMin", 811), ("period", 2), ("lessonId", "9B-1"),
                           ("subject", "Maths"), ("room", "Lab"), ("teacher", "M")):
            out = deepcopy(valid)
            out["slots"][0][field] = bad
            self.assertFalse(verify(DEFAULT, out), field)
        self.assertFalse(verify(DEFAULT, solve({**DEFAULT, "block": "NONE"})))
        self.assertFalse(verify(DEFAULT, {**valid, "changes": []}))

    def test_bad_constraints(self):
        for change in ({"startMin": 570}, {"block": []}, {"startMin": 580.0},
                       {"cutoffMin": True}, {"extra": 1}):
            with self.assertRaises(ValueError):
                solve({**DEFAULT, **change})


class Publication(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.store = SQLiteStore(Path(temp.name) / "test.sqlite")
        self.key = uuid4().hex
        self.app = Service(self.store, digest(self.key))

    def intent(self, rev=0, **changes):
        return dict(expectedVersion=rev, requestId=str(uuid4()), input={**DEFAULT, **changes})

    def publish(self, body):
        return self.app.handle("POST /api/publish", body, self.key)

    def test_cedar_evaluates_real_policy(self):
        self.assertEqual([c["decision"] for c in audit(True, 1)["cases"]],
                         ["Allow", "Deny", "Deny", "Deny"])
        self.assertFalse(any(c["decision"] == "Allow" for c in audit(False, 1)["cases"]))

    def test_role_and_day_checks(self):
        self.assertEqual(self.app.handle("POST /api/publish", self.intent(), "bad")[0], 403)
        status, msg = self.publish(self.intent(startMin=600))
        self.assertEqual((status, msg["receipt"]["decision"]), (422, "Deny"))
        self.assertEqual(self.store.read()["version"], 0)

    def test_replay_and_stale(self):
        req = self.intent()
        status, first = self.publish(req)
        self.assertEqual((status, first["receipt"]["decision"]), (200, "Allow"))
        self.assertTrue(self.publish(req)[1]["replayed"])
        self.assertEqual(self.store.read()["version"], 1)
        self.assertEqual(self.publish({**req, "input": {**DEFAULT, "block": "NONE"}})[1]["error"], "ID_REUSED")
        status, msg = self.publish(self.intent())
        self.assertEqual((status, msg["receipt"]["decision"]), (409, "Deny"))
        self.assertEqual(self.publish(self.intent(1, block="NONE"))[1]["version"], 2)
        self.assertEqual(self.publish(req)[0], 409)
        public = self.app.handle("GET /api/day")[1]
        self.assertNotIn("lastRequestId", public)
        self.assertNotIn(self.key, json.dumps(public))

    def test_comparison_is_preview_only(self):
        status, preview = self.app.handle("POST /api/preview", DEFAULT)
        self.assertEqual(status, 200)
        self.assertTrue(preview["placements"])
        with self.assertRaises(ValueError):
            self.publish(self.intent(placements=preview["placements"]))
        self.assertEqual(self.store.read()["version"], 0)
        status, saved = self.publish(self.intent())
        self.assertEqual(status, 200)
        self.assertNotIn("placements", saved["published"]["schedule"])
        self.assertEqual(saved["published"]["schedule"]["slots"], preview["slots"])

    def test_two_coordinators_finish_same_revision(self):
        barrier = Barrier(2, timeout=5)
        replace = self.store.replace

        def simultaneous(version, row):
            barrier.wait()
            return replace(version, row)

        with patch.object(self.store, "replace", simultaneous), ThreadPoolExecutor(2) as pool:
            results = list(pool.map(self.publish, [self.intent(), self.intent(block="NONE")]))
        self.assertEqual(sorted(r[0] for r in results), [200, 409])
        self.assertEqual(self.store.read()["version"], 1)

    def test_http_contract(self):
        headers = {"content-type": "application/json"}
        for path, body, expected in [("preview", b"{", 400), ("preview", b"x" * 4097, 413),
                                     ("preview", json.dumps(DEFAULT).encode(), 200),
                                     ("publish", json.dumps({**self.intent(), "slots": []}).encode(), 400)]:
            status, out, _ = dispatch(self.app, "POST", "/api/" + path, headers, body)
            self.assertEqual(status, expected)
            self.assertEqual(out["Cache-Control"], "no-store")
        for path in ("/api/local-session", "/../run.py", "/assets/../.env"):
            self.assertEqual(dispatch(self.app, "GET", path, {}, b"")[0], 404)

    def test_storage_failure_does_not_look_infeasible(self):
        with patch.object(self.store, "read", side_effect=RuntimeError("private")):
            status, _, body = dispatch(self.app, "GET", "/api/day", {}, b"")
        self.assertEqual(status, 503)
        self.assertNotIn(b"private", body)
