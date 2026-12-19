"""Check the offline TypeScript implementation against the live Python solver."""
from pathlib import Path
import itertools
import json
import random
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.school import STARTS, CUTOFFS, BLOCKS, example, parse_csv
from backend.solver import recovery_options, solve


def scenarios():
    for a, b, block in itertools.product(STARTS, CUTOFFS, BLOCKS):
        yield dict(startMin=a, cutoffMin=b, block=block)
    sample = (ROOT / "examples/greenfield.csv").read_text(encoding="utf8")
    rng = random.Random(20261218)
    for i in range(64):
        lessons = parse_csv(sample)
        for row in lessons:
            if row["subject"] != "Lab":
                row["locked"] = rng.random() < 0.17
        lessons[1]["subject"] = "Space science"
        if i % 3 == 0:
            lessons[8]["teacher"] = "E"
        first = rng.randint(571,630)
        absence = []
        for _ in range(rng.randint(0,5)):
            start = rng.randint(571,840)
            absence.append(dict(teacher=rng.choice(lessons)["teacher"], startMin=start,
                                endMin=start+rng.randint(1,70)))
        yield dict(lessons=lessons,startMin=first, cutoffMin=first+rng.randint(215,300),
                   block="NONE", away=absence)

    # Recovery boundaries: a locked absence can rule out the shortest change.
    for index, teacher, begin, end in [(0, "M", 608, 614), (1, "H", 630, 635)]:
        lessons = example()
        lessons[index]["locked"] = True
        yield dict(lessons=lessons, startMin=600, cutoffMin=810, block="NONE",
                   away=[dict(teacher=teacher, startMin=begin, endMin=end)])
    lessons = parse_csv(sample)
    lessons[0]["locked"] = lessons[2]["locked"] = True
    yield dict(lessons=lessons, startMin=580, cutoffMin=810, block="NONE",
               away=[dict(teacher="Q", startMin=590, endMin=610)])
    yield dict(startMin=580, cutoffMin=810, block="NONE",
               away=[dict(teacher="L", startMin=0, endMin=1440)])
    lessons = parse_csv(sample)
    lessons[0]["locked"] = True
    lessons[7]["teacher"] = "Q"
    yield dict(lessons=lessons, startMin=580, cutoffMin=810, block="NONE", away=[])


def main():
    seed = dict(source=dict(lessons=example(), away=[]), authorization=dict(policy="",cases=[]))
    cases = []
    for params in scenarios():
        plan = solve(params, explain=True)
        placements = plan.pop("placements")
        cases.append(dict(params=params, plan=plan, placements=placements,
                          recovery=recovery_options(params, plan)))
    data = dict(seed=seed,cases=cases,sample=parse_csv((ROOT / "examples/greenfield.csv").read_text(encoding="utf8")))
    subprocess.run(["node","check-ui.cjs"], cwd=ROOT/"web", input=json.dumps(data), text=True, check=True)


if __name__ == "__main__":
    main()
