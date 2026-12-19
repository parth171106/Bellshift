import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".local/lib"))
from backend.http_api import dispatch
from backend.school import DEFAULT, example, parse_csv, validate
from backend.solver import solve
from backend.verify import verify
from backend.service import Service, digest
from backend.store import SQLiteStore

CSV = (Path(__file__).resolve().parents[1] / "examples/greenfield.csv").read_text(encoding="utf8")


def custom():
    return {**DEFAULT, "block": "NONE", "lessons": parse_csv(CSV),
            "away": [dict(teacher="Q", startMin=590, endMin=610)]}


class PhaseTwo(unittest.TestCase):
    def test_imported_timetable(self):
        params = custom()
        result = solve(params)
        self.assertTrue(verify(params, result))
        self.assertEqual(result["baselines"]["compressedConflicts"], ["8A-1"])
        self.assertEqual(result["slots"][2]["subject"], "Physics")
        self.assertEqual(result["stats"]["movedCells"], 2)
        self.assertEqual(parse_csv("\ufeff" + CSV.replace("\n", "\r\n")), params["lessons"])

    def test_csv_validation(self):
        for bad in [CSV.replace("locked", "student"), CSV.replace("8A,1", "8A,2"),
                    CSV.replace("8A,1", "7D,1"), CSV.replace("Lab,L,true", "Lab,L,false"),
                    CSV.replace("Physics", "=formula"), CSV.replace(",Q,", ",me@example.com,"),
                    CSV.replace("8A,1,Physics", "8A,1,"), CSV.replace("8A,1", "8A,0"),
                    CSV.replace("8B,6", "8B,4").replace("8B,4,Geography", "8B,6,Geography"),
                    CSV.replace("8A,3,Art,A,false", "8A,3,Lab,L,true").replace("8A,5,Lab,L,true", "8A,5,Art,A,false"),
                    CSV[:100], CSV + " " * 4000, 12]:
            with self.assertRaises(ValueError):
                parse_csv(bad)

    def test_locked_conflict_and_recovery(self):
        params = custom()
        params["lessons"][0]["locked"] = True
        blocked = solve(params)
        self.assertEqual(blocked["reasonCodes"], ["RESOURCE_CONFLICT"])
        self.assertEqual(blocked["blockers"], ["8A-1"])
        self.assertFalse(blocked["slots"])
        params["lessons"][0]["locked"] = False
        params["lessons"][2]["locked"] = True
        fixed = solve(params)
        self.assertTrue(verify(params, fixed))
        self.assertEqual(fixed["slots"][2]["subject"], "Art")
        # Period 6 would move Hindi into 8B's Hindi slot, so PE is the nearest valid swap.
        self.assertEqual(fixed["slots"][6]["subject"], "Physics")
        self.assertEqual(fixed["stats"]["movedCells"], 2)

    def test_try_shorter_when_longer_blocked(self):
        params = custom()
        params["cutoffMin"] = 880
        params["away"] = [dict(teacher="Q", startMin=615, endMin=620)]
        params["lessons"][0]["locked"] = True
        result = solve(params)
        self.assertEqual(result["periodMin"], 35)
        self.assertEqual([a["feasible"] for a in result["attempts"]], [False, True])

    def test_multiple_absences_and_repeated_teacher(self):
        params = custom()
        params["lessons"][6]["teacher"] = "Q"
        params["away"].append(dict(teacher="E", startMin=610, endMin=640))
        result = solve(params)
        self.assertTrue(verify(params, result))
        self.assertEqual(result["baselines"]["compressedConflicts"], ["8A-1", "8A-2"])
        self.assertTrue(all(s["teacher"] != "Q" or s["period"] > 1 for s in result["slots"]))
        result["slots"][0]["locked"] = True
        self.assertFalse(verify(params, result))

    def test_shared_teacher_in_import(self):
        params = custom()
        params["away"] = []
        params["lessons"][7]["teacher"] = "Q"
        result = solve(params)
        self.assertEqual(result["baselines"]["compressedConflicts"], ["8A-1", "8B-1"])
        self.assertTrue(verify(params, result))
        for item in params["lessons"]:
            item["locked"] = True
        self.assertEqual(solve(params)["status"], "INFEASIBLE")

    def test_compare_locked_and_unlocked_sides_of_an_imported_double_booking(self):
        params = custom()
        params["away"] = []
        params["lessons"][7]["teacher"] = "Q"
        params["lessons"][0]["locked"] = True
        plan = solve(params, explain=True)
        fixed, movable = plan["placements"]
        self.assertEqual((fixed["lessonId"], movable["lessonId"]), ("8A-1", "8B-1"))
        self.assertEqual(fixed["periods"][0]["changes"], plan["changes"])
        self.assertTrue(all(o["reason"] == "FIXED_LESSON" for o in fixed["periods"][1:]))
        self.assertEqual(movable["periods"][0]["reason"], "NO_FIT")
        self.assertTrue(any(o["reason"] is None for o in movable["periods"]))
        self.assertTrue(all(o["reason"] == "FIXED_PERIOD" for o in movable["periods"][5:]))

    def test_forged_input(self):
        params = custom()
        for bad in [dict(block="M1"), dict(away=[dict(teacher="S", startMin=530, endMin=540)]),
                    dict(away=[dict(teacher="Q", startMin=530, endMin=530)]),
                    dict(away=params["away"] * 7), dict(lessons=[{}]*14),
                    dict(lessons=example()[:-1]), dict(lessons=None)]:
            with self.assertRaises(ValueError):
                validate({**params, **bad})

    def test_live_import_preview_publish(self):
        with TemporaryDirectory() as temp:
            app = Service(SQLiteStore(Path(temp) / "two.sqlite"), digest("for-test"))
            def post(route, item):
                code, _, data = dispatch(app, "POST", "/api/" + route,
                                         {"content-type": "application/json", "x-editor-key": "for-test"},
                                         json.dumps(item).encode())
                return code, json.loads(data)
            self.assertIn("header", post("import", dict(csv="bad"))[1]["message"])
            status, parsed = post("import", dict(csv=CSV))
            self.assertEqual(status, 200)
            data = {**custom(), **parsed}
            _, preview = post("preview", data)
            self.assertEqual(preview["source"]["lessons"], data["lessons"])
            status, saved = post("publish", dict(input=data, expectedVersion=0, requestId=str(uuid4())))
            self.assertEqual(status, 200)
            self.assertEqual(preview["slots"], saved["published"]["schedule"]["slots"])
            data["lessons"][0]["locked"] = True
            self.assertEqual(post("publish", dict(input=data, expectedVersion=1, requestId=str(uuid4())))[0], 422)
            self.assertEqual(app.store.read()["version"], 1)
