"""Exact, deterministic optimisation for two shared-resource sections."""
from itertools import permutations, product
from time import perf_counter_ns

from .school import BLOCKS, LENGTHS, ORIGINAL, SECTIONS, STAFF, validate
from .verify import verify

BASE = tuple(range(7))


def windows(first, duration):
    pairs = []
    for p in BASE:
        if p == 3:
            first += 20
        pairs.append((first, first + duration))
        first += duration
    return pairs


def as_slots(orders, times):
    rows = []
    for section, order in zip(SECTIONS, orders):
        for pos, old in enumerate(order):
            subject = ORIGINAL[section][old]
            rows.append(dict(section=section, period=pos + 1, lessonId=f"{section}-{old + 1}",
                             subject=subject, teacher=STAFF[subject],
                             room="Lab" if subject == "Lab" else section,
                             startMin=times[pos][0], endMin=times[pos][1]))
    return rows


def candidates(section):
    subjects = ORIGINAL[section]
    free = [i for i in BASE if subjects[i] != "Lab"]
    for perm in permutations(free):
        order = list(BASE)
        for pos, old in zip(free, perm):
            order[pos] = old
        teachers = tuple(STAFF[subjects[old]] for old in order)
        cost = (sum(i != old for i, old in enumerate(order)),
                sum(abs(i - old) for i, old in enumerate(order)))
        yield tuple(order), teachers, cost


OPTIONS = {s: tuple(candidates(s)) for s in SECTIONS}


def solve(params):
    validate(params)
    begin = perf_counter_ns()
    first, cutoff = params["startMin"], params["cutoffMin"]
    blackout = BLOCKS[params["block"]]
    stats = dict(checkedPairs=0, validPairs=0, movedCells=0, displacement=0)
    base = dict(shiftEndMin=first + 300, overrunMin=max(0, first + 300 - cutoff),
                compressedConflicts=[], compressedSlots=[], compressedMin=None)
    result = dict(status="INFEASIBLE", reasonCodes=["DAY_TOO_SHORT"], periodMin=None,
                  deficitMin=max(0, first + 230 - cutoff), slots=[], changes=[],
                  baselines=base, stats=stats)
    for duration in LENGTHS:
        times = windows(first, duration)
        if times[-1][1] > cutoff:
            continue
        forbidden = {i for i, (a, b) in enumerate(times)
                     if blackout and a < blackout[1] and b > blackout[0]}
        standard = as_slots((BASE, BASE), times)
        conflicts = [s["lessonId"] for s in standard
                     if s["teacher"] == "M" and s["period"] - 1 in forbidden]
        base.update(compressedSlots=standard, compressedMin=duration, compressedConflicts=conflicts)
        result["reasonCodes"] = ["RESOURCE_CONFLICT"]
        # Fixed lab positions cannot overlap. All remaining rooms belong to one section.
        pools = [[c for c in OPTIONS[s] if c[1].index("M") not in forbidden] for s in SECTIONS]
        best = None
        for (a, ta, ca), (b, tb, cb) in product(*pools):
            stats["checkedPairs"] += 1
            if any(x == y for x, y in zip(ta, tb)):
                continue
            stats["validPairs"] += 1
            key = (ca[0] + cb[0], ca[1] + cb[1], a, b)
            if best is None or key < best:
                best = key
        if best is None:
            continue
        moved, distance, a, b = best
        stats.update(movedCells=moved, displacement=distance)
        slots = as_slots((a, b), times)
        changes = [dict(section=r["section"], lessonId=r["lessonId"],
                        fromPeriod=int(r["lessonId"][-1]), toPeriod=r["period"])
                   for r in slots if int(r["lessonId"][-1]) != r["period"]]
        result.update(status="OK", reasonCodes=[], periodMin=duration, slots=slots, changes=changes)
        if not verify(params, result):
            raise RuntimeError("Independent verification failed")
        break
    stats["solveMs"] = (perf_counter_ns() - begin) / 1000000
    return result
