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


def assignment(params, groups, times, duration, key):
    """Rebuild and independently check a winner before reporting its cost."""
    moved, distance, a, b = key
    slots = as_slots(groups, (a, b), times)
    changes = [dict(section=r["section"], lessonId=r["lessonId"],
                    fromPeriod=int(r["lessonId"][-1]), toPeriod=r["period"])
               for r in slots if int(r["lessonId"][-1]) != r["period"]]
    plan = dict(status="OK", periodMin=duration, slots=slots, changes=changes,
                stats=dict(movedCells=moved, displacement=distance))
    if not verify(params, plan):
        raise RuntimeError("Independent verification failed")
    return plan


def placement_report(params, groups, times, duration, absent, tracked):
    """Compare full schedules at the chosen duration for each original clash."""
    report = []
    for lesson, _, old, winners in tracked:
        periods = []
        for i, key in enumerate(winners):
            option = dict(period=i + 1, movedCells=None, displacement=None, changes=[], reason=None)
            if key is not None:
                choice = assignment(params, groups, times, duration, key)
                option.update(choice["stats"], changes=choice["changes"])
            elif lesson["teacher"] in absent[i]:
                option["reason"] = "STAFF_AWAY"
            elif i != old and lesson["locked"]:
                option["reason"] = "FIXED_LESSON"
            elif i != old and groups[lesson["section"]][i]["locked"]:
                option["reason"] = "FIXED_PERIOD"
            else:
                option["reason"] = "NO_FIT"
            periods.append(option)
        report.append(dict(lessonId=lesson["lessonId"], periods=periods))
    return report


def solve(params, *, explain=False):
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
    if explain:
        result["placements"] = []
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
        # In the same exhaustive pass, retain the best pair for each possible
        # destination of a clashing lesson. Neither class is held artificially fixed.
        tracked = [(row, j // 7, j % 7, [None] * 7) for j, row in enumerate(standard)
                   if explain and row["lessonId"] in hits]
        best = None
        for (a, ta, ca), (b, tb, cb) in product(*pools):
            stats["checkedPairs"] += 1
            if any(x == y for x, y in zip(ta, tb)):
                continue
            stats["validPairs"] += 1
            key = (ca[0] + cb[0], ca[1] + cb[1], a, b)
            if best is None or key < best:
                best = key
            for _, group, old, winners in tracked:
                destination = (b if group else a).index(old)
                if winners[destination] is None or key < winners[destination]:
                    winners[destination] = key
        result["attempts"].append(dict(periodMin=duration, checkedPairs=len(pools[0])*len(pools[1]),
                                       feasible=best is not None))
        if best is None:
            result["blockers"] = [r["lessonId"] for r in standard
                                  if r["locked"] and r["teacher"] in absent[r["period"] - 1]]
            continue
        winner = assignment(params, groups, times, duration, best)
        stats.update(winner["stats"])
        result.update(status="OK", reasonCodes=[], periodMin=duration, slots=winner["slots"],
                      changes=winner["changes"], blockers=[])
        if tracked:
            result["placements"] = placement_report(params, groups, times, duration, absent, tracked)
        break
    stats["solveMs"] = (perf_counter_ns() - begin) / 1000000
    return result


def recovery_options(params, plan):
    """Find independently verified one-change alternatives for a blocked preview.

    No plan is saved or authorised here. Each suggestion is solved again when
    selected. Keep the times the user entered unless explicitly changing one.
    """
    if plan["status"] == "OK":
        return []
    groups, away = validate(params)
    first, cutoff = params["startMin"], params["cutoffMin"]
    options = []

    def trial(kind, changes, unlock=None):
        draft = {**params, **changes}
        attempt = solve(draft)
        if attempt["status"] == "OK":
            return dict(kind=kind, startMin=draft["startMin"], cutoffMin=draft["cutoffMin"],
                        endMin=attempt["slots"][-1]["endMin"], periodMin=attempt["periodMin"],
                        movedCells=attempt["stats"]["movedCells"], unlock=unlock)

    # Feasibility is not monotone: moving the bell can put a fixed lesson
    # inside an absence. Test distinct overlap patterns in latest-first order.
    seen = set()
    for start in range(min(first - 1, cutoff - 230), 570, -1):
        pattern = tuple(tuple(map(frozenset, unavailable(windows(start, d), away)))
                        for d in LENGTHS if start + 7 * d + 20 <= cutoff)
        if pattern in seen:
            continue
        seen.add(pattern)
        option = trial("earlier", {"startMin": start})
        if option:
            options.append(option)
            break

    # A later bus can only open a new choice when a full period length fits.
    for duration in reversed(LENGTHS):
        end = first + 7 * duration + 20
        if cutoff < end <= 930:
            option = trial("later", {"cutoffMin": end})
            if option:
                options.append(option)
                break

    if not plan["deficitMin"]:
        lessons = [row for group in groups.values() for row in group]
        unlocks = []
        for i, row in enumerate(lessons):
            if row["locked"] and row["subject"] != "Lab":
                edited = lessons.copy()
                edited[i] = {**row, "locked": False}
                option = trial("unlock", {"lessons": edited}, row)
                if option:
                    unlocks.append(option)
        if unlocks:
            # Stable ties follow the timetable's class and period order.
            options.append(min(unlocks, key=lambda o: (-o["periodMin"], o["movedCells"])))
    return options
