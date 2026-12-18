"""Exact deterministic scheduling with fixed periods and staff restrictions."""
from collections import Counter
from itertools import permutations, product
from time import perf_counter_ns

from .school import LENGTHS, validate
from .verify import verify

BASE = tuple(range(7))


def windows(first, duration):
    return [(first + i * duration + (20 if i >= 3 else 0),
             first + (i + 1) * duration + (20 if i >= 3 else 0)) for i in BASE]


def as_slots(groups, orders, times):
    rows = []
    for (section, lessons), order in zip(groups.items(), orders):
        for pos, old in enumerate(order):
            item = lessons[old]
            rows.append({**item, "period": pos + 1, "lessonId": f"{section}-{old + 1}",
                         "room": "Lab" if item["subject"] == "Lab" else section,
                         "startMin": times[pos][0], "endMin": times[pos][1]})
    return rows


def unavailable(times, away):
    return [{w["teacher"] for w in away if a < w["endMin"] and b > w["startMin"]}
            for a, b in times]


def conflicts(rows, absent):
    counts = Counter((r["period"], r["teacher"]) for r in rows)
    return [r["lessonId"] for r in rows
            if r["teacher"] in absent[r["period"] - 1] or counts[r["period"], r["teacher"]] > 1]


def candidates(lessons, absent):
    free = [i for i in BASE if not lessons[i]["locked"]]
    for perm in permutations(free):
        order = list(BASE)
        for pos, old in zip(free, perm):
            order[pos] = old
        teachers = tuple(lessons[old]["teacher"] for old in order)
        if any(t in absent[i] for i, t in enumerate(teachers)):
            continue
        cost = (sum(i != old for i, old in enumerate(order)),
                sum(abs(i - old) for i, old in enumerate(order)))
        yield tuple(order), teachers, cost


def solve(params):
    groups, away = validate(params)
    begin = perf_counter_ns()
    first, cutoff = params["startMin"], params["cutoffMin"]
    stats = dict(checkedPairs=0, validPairs=0, movedCells=0, displacement=0)
    shifted = windows(first, 40)
    shift_hits = conflicts(as_slots(groups, (BASE, BASE), shifted), unavailable(shifted, away))
    base = dict(shiftEndMin=first + 300, overrunMin=max(0, first + 300 - cutoff),
                shiftConflicts=shift_hits, compressedConflicts=[], compressedSlots=[], compressedMin=None)
    result = dict(status="INFEASIBLE", reasonCodes=["DAY_TOO_SHORT"], periodMin=None,
                  deficitMin=max(0, first + 230 - cutoff), slots=[], changes=[],
                  baselines=base, stats=stats, attempts=[], blockers=[])
    for duration in LENGTHS:
        times = windows(first, duration)
        if times[-1][1] > cutoff:
            continue
        absent = unavailable(times, away)
        standard = as_slots(groups, (BASE, BASE), times)
        hits = conflicts(standard, absent)
        base.update(compressedSlots=standard, compressedMin=duration, compressedConflicts=hits)
        result["reasonCodes"] = ["RESOURCE_CONFLICT"]
        # Shared lab rooms never overlap because their slots are locked at import.
        pools = [list(candidates(lessons, absent)) for lessons in groups.values()]
        best = None
        for (a, ta, ca), (b, tb, cb) in product(*pools):
            stats["checkedPairs"] += 1
            if any(x == y for x, y in zip(ta, tb)):
                continue
            stats["validPairs"] += 1
            key = (ca[0] + cb[0], ca[1] + cb[1], a, b)
            if best is None or key < best:
                best = key
        result["attempts"].append(dict(periodMin=duration, checkedPairs=len(pools[0])*len(pools[1]),
                                       feasible=best is not None))
        if best is None:
            result["blockers"] = [r["lessonId"] for r in standard
                                  if r["locked"] and r["teacher"] in absent[r["period"] - 1]]
            continue
        moved, distance, a, b = best
        stats.update(movedCells=moved, displacement=distance)
        slots = as_slots(groups, (a, b), times)
        changes = [dict(section=r["section"], lessonId=r["lessonId"],
                        fromPeriod=int(r["lessonId"][-1]), toPeriod=r["period"])
                   for r in slots if int(r["lessonId"][-1]) != r["period"]]
        result.update(status="OK", reasonCodes=[], periodMin=duration, slots=slots,
                      changes=changes, blockers=[])
        if not verify(params, result):
            raise RuntimeError("Independent verification failed")
        break
    stats["solveMs"] = (perf_counter_ns() - begin) / 1000000
    return result
