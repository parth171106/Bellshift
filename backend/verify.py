"""Independent postcondition checks. No solver imports or cached candidates."""
from .school import BLOCKS, LENGTHS, ORIGINAL, SECTIONS, STAFF, validate


def verify(params, result):
    validate(params)
    duration = result["periodMin"]
    if result["status"] != "OK" or duration not in LENGTHS or len(result["slots"]) != 14:
        return False
    unavailable = BLOCKS[params["block"]]
    by_id = {section + "-" + str(i): (section, i, subject)
             for section in SECTIONS for i, subject in enumerate(ORIGINAL[section], 1)}
    cells, staff, rooms = set(), set(), set()
    expected_changes = []
    for row in result["slots"]:
        key = row["lessonId"]
        if key not in by_id:
            return False
        section, old, subject = by_id.pop(key)
        period = row["period"]
        if type(period) is not int or not 1 <= period <= 7:
            return False
        if section != row["section"] or row["subject"] != subject:
            return False
        if subject == "Lab" and old != period:
            return False
        teacher, room = STAFF[subject], "Lab" if subject == "Lab" else section
        if row["teacher"] != teacher or row["room"] != room:
            return False
        start = params["startMin"] + (period - 1) * duration + (20 if period >= 4 else 0)
        end = start + duration
        if (row["startMin"], row["endMin"]) != (start, end):
            return False
        if start <= 570 or end > params["cutoffMin"]:
            return False
        if teacher == "M" and unavailable and max(start, unavailable[0]) < min(end, unavailable[1]):
            return False
        for occupied, item in ((cells, section), (staff, teacher), (rooms, room)):
            if (item, period) in occupied:
                return False
            occupied.add((item, period))
        if period != old:
            expected_changes.append(dict(section=section, lessonId=key, fromPeriod=old, toPeriod=period))
    return (not by_id and result["changes"] == expected_changes
            and result["stats"]["movedCells"] == len(expected_changes)
            and result["stats"]["displacement"] ==
            sum(abs(c["fromPeriod"] - c["toPeriod"]) for c in expected_changes))
