"""Local Cedar policy evaluation. Never trust client-supplied policy facts."""
from pathlib import Path
import cedarpy

POLICY_TEXT = Path(__file__).with_name("publish.cedar").read_text(encoding="utf-8")
POLICIES = cedarpy.PolicySet.from_str(POLICY_TEXT)


def check(editor, verified, expected, current, *, action="publish"):
    role = "coordinator" if editor else "reader"
    decision = cedarpy.is_authorized({
        "principal": f'User::"{role}"',
        "action": f'Action::"{action}"',
        "resource": 'SchoolDay::"DEMO-2026-12-18"',
        "context": dict(verified=verified, expectedVersion=expected, currentVersion=current)
    }, POLICIES, [])
    return {"engine": "Cedar", "role": role, "action": action,
            "decision": "Allow" if decision.allowed else "Deny",
            "verified": verified, "expectedVersion": expected, "currentVersion": current}


def audit(verified, version):
    return dict(policy=POLICY_TEXT, cases=[
        check(True, verified, version, version),
        check(False, verified, version, version),
        check(True, verified, version, version + 1),
        check(True, False, version, version)
    ])
