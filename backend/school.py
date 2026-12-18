"""Fictional school and validation for anonymous two-section timetables."""
import csv
from io import StringIO
import re

SECTIONS = ("9A", "9B")
ORIGINAL = {
    "9A": ("Maths", "Hindi", "Art", "Lab", "Lab", "English", "PE"),
    "9B": ("English", "Maths", "History", "Geography", "Hindi", "Lab", "Lab"),
}
STAFF = dict(Maths="M", Hindi="H", Art="A", Lab="L", English="E", PE="P",
             History="T", Geography="G")
BLOCKS = {"M1": (590, 610), "M2": (610, 640), "NONE": None}
STARTS = (580, 590, 600)
CUTOFFS = (810, 830, 845, 880)
LENGTHS = (40, 35, 30)
DAY_ID = "DAY#DEMO#2026-12-18"
DEFAULT = {"startMin": 580, "cutoffMin": 810, "block": "M1"}
COLUMNS = ("section", "period", "subject", "teacher", "locked")


def example():
    return [dict(section=s, period=i, subject=name, teacher=STAFF[name], locked=name == "Lab")
            for s in SECTIONS for i, name in enumerate(ORIGINAL[s], 1)]


def timetable(rows):
    if type(rows) is not list or len(rows) != 14:
        raise ValueError("Provide 14 rows, seven periods for each of two classes.")
    grouped = {}
    lab_periods = set()
    for pos, row in enumerate(rows, 2):
        if type(row) is not dict or row.keys() != set(COLUMNS):
            raise ValueError(f"Row {pos} needs exactly five fields.")
        s, i, name, teacher, locked = (row[k] for k in COLUMNS)
        if type(s) is not str or not re.fullmatch(r"[A-Z0-9]{1,6}", s):
            raise ValueError(f"Row {pos} needs a class code of 1–6 uppercase letters or digits.")
        if type(teacher) is not str or not re.fullmatch(r"[A-Z][A-Z0-9]{0,7}", teacher):
            raise ValueError(f"Row {pos} needs a staff code like Q or T12.")
        if type(name) is not str or not re.fullmatch(r"[A-Za-z][A-Za-z0-9 &.-]{0,19}", name):
            raise ValueError(f"Row {pos} needs a short subject in English, up to 20 characters.")
        if name != name.strip() or (name.lower() == "lab" and name != "Lab"):
            raise ValueError(f"Row {pos} needs a trimmed subject. Spell the shared laboratory Lab.")
        if type(i) is not int or not 1 <= i <= 7 or type(locked) is not bool:
            raise ValueError(f"Row {pos} needs period 1–7 and a true or false lock.")
        if i in grouped.setdefault(s, {}):
            raise ValueError(f"{s} has two lessons in period {i}.")
        grouped[s][i] = row
        if name == "Lab":
            if not locked:
                raise ValueError(f"Lock the shared lab in {s} period {i}.")
            if i in lab_periods:
                raise ValueError(f"Both classes occupy the shared lab in period {i}.")
            lab_periods.add(i)
    if len(grouped) != 2 or any(len(items) != 7 for items in grouped.values()):
        raise ValueError("Use exactly two classes, each with periods 1–7.")
    for s, items in grouped.items():
        labs = sorted(i for i, r in items.items() if r["subject"] == "Lab")
        if len(labs) != 2 or labs[1] != labs[0] + 1 or labs[0] == 3:
            raise ValueError(f"{s} needs two consecutive Lab periods without the break between them.")
    return {s: [items[i] for i in range(1, 8)] for s, items in grouped.items()}


def parse_csv(text):
    if type(text) is not str or len(text.encode("utf8")) > 3000:
        raise ValueError("Choose a UTF-8 CSV of at most 3,000 bytes.")
    try:
        reader = csv.reader(StringIO(text.lstrip("\ufeff"), newline=""), strict=True)
        header = next(reader, [])
        if [v.strip().lower() for v in header] != list(COLUMNS):
            raise ValueError("Use the header section,period,subject,teacher,locked.")
        rows = []
        for cells in reader:
            if not cells:
                continue
            if len(cells) != 5:
                raise ValueError(f"CSV line {reader.line_num} needs five columns.")
            s, i, name, teacher, locked = [v.strip() for v in cells]
            if i not in list("1234567") or locked.lower() not in ("true", "false", "0", "1"):
                raise ValueError(f"CSV line {reader.line_num} needs period 1–7 and locked true or false.")
            rows.append(dict(section=s.upper(), period=int(i), subject=name, teacher=teacher.upper(),
                             locked=locked.lower() in ("true", "1")))
    except csv.Error as exc:
        raise ValueError("Check CSV quotes and commas against the sample file.") from exc
    return [r for group in timetable(rows).values() for r in group]


def validate(params):
    if (type(params) is not dict or not DEFAULT.keys() <= params.keys()
            or params.keys() - DEFAULT.keys() - {"lessons", "away"}):
        raise ValueError("Expected school times, block, optional lessons and staff absences.")
    if (type(params["startMin"]) is not int or not 570 < params["startMin"] <= 630
            or type(params["cutoffMin"]) is not int or not 780 <= params["cutoffMin"] <= 930
            or type(params["block"]) is not str or params["block"] not in BLOCKS):
        raise ValueError("Invalid school constraints.")
    groups = timetable(params.get("lessons", example()))
    codes = {r["teacher"] for rows in groups.values() for r in rows}
    windows = params.get("away", [])
    if type(windows) is not list or len(windows) > 6:
        raise ValueError("Allow at most six staff absences.")
    preset = BLOCKS[params["block"]]
    if preset:
        if "M" not in codes or windows:
            raise ValueError("Use the custom staff editor for this timetable.")
        windows = [dict(teacher="M", startMin=preset[0], endMin=preset[1])]
    for item in windows:
        if type(item) is not dict or item.keys() != {"teacher", "startMin", "endMin"}:
            raise ValueError("Each absence needs a teacher, start and end.")
        code, start, end = item["teacher"], item["startMin"], item["endMin"]
        if (type(code) is not str or code not in codes or type(start) is not int
                or type(end) is not int or not 0 <= start < end <= 1440):
            raise ValueError("Choose a listed teacher and a same-day end after the start.")
    return groups, windows
