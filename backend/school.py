"""Fictional school data. All times are minutes after midnight in Lucknow."""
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


def validate(params):
    if type(params) is not dict or params.keys() != DEFAULT.keys():
        raise ValueError("Expected startMin, cutoffMin and block")
    if (type(params["startMin"]) is not int or not 570 < params["startMin"] <= 630
            or type(params["cutoffMin"]) is not int or not 780 <= params["cutoffMin"] <= 930
            or type(params["block"]) is not str or params["block"] not in BLOCKS):
        raise ValueError("Invalid school constraints")
