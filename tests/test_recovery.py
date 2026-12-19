"""Regression tests for constraint-preserving alternatives on blocked days."""
import unittest
from copy import deepcopy
from pathlib import Path

from backend.school import DEFAULT, example, parse_csv
from backend.solver import recovery_options, solve
from backend.verify import verify


class Recovery(unittest.TestCase):
    def options(self, params):
        original = deepcopy(params)
        plan = solve(params)
        options = recovery_options(params, plan)
        self.assertEqual(params, original)
        self.assertEqual(len({o["kind"] for o in options}), len(options))
        for option in options:
            draft = {**params, "startMin": option["startMin"], "cutoffMin": option["cutoffMin"]}
            if option["unlock"]:
                row = option["unlock"]
                self.assertTrue(row["locked"])
                self.assertNotEqual(row["subject"], "Lab")
                draft["lessons"] = [{**r, "locked": False} if r == row else r for r in params["lessons"]]
            self.assertEqual(sum(draft[k] != params[k] for k in draft), 1)
            applied = solve(draft)
            self.assertTrue(verify(draft, applied))
            self.assertEqual(applied["periodMin"], option["periodMin"])
            self.assertEqual(applied["slots"][-1]["endMin"], option["endMin"])
            self.assertEqual(len(applied["changes"]), option["movedCells"])
        return {o["kind"]: o for o in options}

    def test_keep_either_deadline(self):
        self.assertFalse(self.options(DEFAULT))
        options = self.options({**DEFAULT, "startMin": 600})
        self.assertEqual(set(options), {"earlier", "later"})
        self.assertEqual(options["earlier"]["startMin"], 580)
        self.assertEqual(options["later"]["cutoffMin"], 830)

    def test_no_earlier_than_order_and_exact_minute(self):
        options = self.options({**DEFAULT, "startMin": 571, "cutoffMin": 800})
        self.assertEqual(list(options), ["later"])
        self.assertEqual(options["later"]["endMin"], 801)

    def test_bus_solution_can_require_more_than_the_time_deficit(self):
        lessons = example()
        lessons[0]["locked"] = True
        params = dict(startMin=600, cutoffMin=810, lessons=lessons, block="NONE",
                      away=[dict(teacher="M", startMin=608, endMin=614)])
        options = self.options(params)
        self.assertEqual(list(options), ["earlier"])
        self.assertEqual(options["earlier"]["startMin"], 578)
        for start in range(579, 600):
            self.assertEqual(solve({**params, "startMin": start})["status"], "INFEASIBLE")

    def test_minimum_duration_does_not_solve_a_locked_absence(self):
        lessons = example()
        lessons[1]["locked"] = True
        params = dict(startMin=600, cutoffMin=810, lessons=lessons, block="NONE",
                      away=[dict(teacher="H", startMin=630, endMin=635)])
        options = self.options(params)
        self.assertEqual(options["later"]["cutoffMin"], 865)
        self.assertEqual(solve({**params, "cutoffMin": 864})["status"], "INFEASIBLE")

    def test_keep_other_locks_on_import(self):
        csv = Path(__file__).resolve().parents[1] / "examples" / "greenfield.csv"
        rows = parse_csv(csv.read_text(encoding="utf8"))
        rows[0]["locked"] = rows[2]["locked"] = True
        params = dict(startMin=580, cutoffMin=810, lessons=rows, block="NONE",
                      away=[dict(teacher="Q", startMin=590, endMin=610)])
        options = self.options(params)
        self.assertEqual(list(options), ["unlock"])
        self.assertEqual(options["unlock"]["unlock"], rows[0])
        self.assertEqual(options["unlock"]["movedCells"], 2)

    def test_no_suggestions_when_staff_unavailable_all_day(self):
        self.assertFalse(self.options({**DEFAULT, "block": "NONE",
                                       "away": [dict(teacher="L", startMin=0, endMin=1440)]}))
