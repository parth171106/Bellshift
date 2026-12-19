"""Independent exhaustive oracle over all locked arrangements for the 36 presets."""
import itertools
import unittest

from backend.school import STARTS, CUTOFFS, BLOCKS, ORIGINAL
from backend.solver import solve


def arrangements(name):
    # Use one-based ids, independent of the solver's template generation.
    subjects = ORIGINAL[name]
    for ids in itertools.permutations(range(1, 8)):
        if any(subject == "Lab" and ids[pos] != pos + 1 for pos, subject in enumerate(subjects)):
            continue
        yield ids, tuple(subjects[n - 1] for n in ids)


class Optimality(unittest.TestCase):
    def test_matches_exhaustive_oracle_for_all_presets(self):
        left, right = list(arrangements("9A")), list(arrangements("9B"))
        self.assertEqual(len(left) * len(right), 14400)
        baseline = tuple(range(1, 8)) * 2
        ranking = []
        for (a, x), (b, y) in itertools.product(left, right):
            # In the fixture, each subject maps to exactly one unique teacher.
            if set(enumerate(x)).intersection(enumerate(y)):
                continue
            ids = a + b
            changes = [abs(i - j) for i, j in zip(ids, baseline)]
            ranking.append((sum(d != 0 for d in changes), sum(changes), ids,
                            x.index("Maths"), y.index("Maths")))
        ranking.sort()
        for start, end, block in itertools.product(STARTS, CUTOFFS, BLOCKS):
            expected = None
            for length in (40, 35, 30):
                if length * 7 + 20 > end - start:
                    continue
                busy = set(range(*BLOCKS[block])) if BLOCKS[block] else set()
                available = set()
                moment = start
                for period in range(7):
                    if period == 3:
                        moment += 20
                    if busy.isdisjoint(range(moment, moment + length)):
                        available.add(period)
                    moment += length
                best = next((r for r in ranking if set(r[3:]) <= available), None)
                if best is not None:
                    expected = (length, *best[:3])
                    break
            answer = solve(dict(startMin=start, cutoffMin=end, block=block), explain=True)
            actual = None
            if answer["status"] == "OK":
                actual = (answer["periodMin"], answer["stats"]["movedCells"],
                          answer["stats"]["displacement"],
                          tuple(int(s["lessonId"].split("-")[1]) for s in answer["slots"]))
            self.assertEqual(actual, expected, (start, end, block))
            if expected is None:
                self.assertEqual(answer["placements"], [])
                continue
            # Use the independently sorted set of complete schedules to check
            # every feasible destination and its exact two-class set of moves.
            clashes = [lesson for lesson, pos in (("9A-1", 0), ("9B-2", 1)) if pos not in available]
            self.assertEqual([row["lessonId"] for row in answer["placements"]], clashes)
            valid = [r for r in ranking if set(r[3:]) <= available]
            for row in answer["placements"]:
                pos = 3 if row["lessonId"] == "9A-1" else 4
                for i, option in enumerate(row["periods"]):
                    self.assertEqual(option["period"], i + 1)
                    choice = next((r for r in valid if r[pos] == i), None)
                    if choice is None:
                        self.assertIsNotNone(option["reason"])
                        self.assertIsNone(option["movedCells"])
                        self.assertIsNone(option["displacement"])
                        self.assertFalse(option["changes"])
                        continue
                    self.assertIsNone(option["reason"])
                    self.assertEqual((option["movedCells"], option["displacement"]), choice[:2])
                    ids = list(baseline)
                    for move in option["changes"]:
                        offset = 0 if move["section"] == "9A" else 7
                        ids[offset + move["toPeriod"] - 1] = move["fromPeriod"]
                    self.assertEqual(tuple(ids), choice[2])
