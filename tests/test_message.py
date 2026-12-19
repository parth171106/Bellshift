"""Family text exports are checked against the latest stored publication."""
from pathlib import Path
import sys
import unittest
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".local/lib"))
from backend.auth import check
from backend.school import DEFAULT, example
from backend.service import Service, digest
from backend.store import SQLiteStore


class FamilyMessage(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.store = SQLiteStore(Path(tmp.name) / "test.db")
        self.key = uuid4().hex
        self.app = Service(self.store, digest(self.key))

    def publish(self, version=0, **edits):
        body = dict(input={**DEFAULT, **edits}, expectedVersion=version, requestId=str(uuid4()))
        status, saved = self.app.handle("POST /api/publish", body, self.key)
        self.assertEqual(status, 200)
        self.assertNotIn("recovery", saved["published"]["schedule"])

    def message(self, **fields):
        return self.app.handle("POST /api/message", {**dict(expectedVersion=1, section="9A",
                                                           language="en"), **fields})

    def test_policy_distinguishes_actions(self):
        for editor, verified, expected, current, decision in [
            (False, True, 1, 1, "Allow"), (False, True, 0, 0, "Deny"),
            (False, False, 1, 1, "Deny"), (False, True, 1, 2, "Deny"),
            (True, True, 1, 1, "Deny")
        ]:
            receipt = check(editor, verified, expected, current, action="prepareMessage")
            self.assertEqual(receipt["decision"], decision)
        self.assertEqual(check(False, True, 1, 1)["decision"], "Deny")

    def test_english_and_hindi_use_published_class_and_actual_dismissal(self):
        self.publish(cutoffMin=830)
        status, message = self.message()
        self.assertEqual(status, 200)
        self.assertEqual(set(message), {"text", "receipt"})
        self.assertIn("Class 9A · v1", message["text"])
        self.assertIn("Dismissal 13:30", message["text"])
        self.assertIn("09:40–10:10  Art", message["text"])
        self.assertIn("11:10–11:30  Break", message["text"])
        self.assertNotIn("9B", message["text"])
        self.assertEqual(message["receipt"]["role"], "reader")
        self.assertEqual(message["receipt"]["action"], "prepareMessage")
        status, message = self.message(language="hi", section="9B")
        self.assertEqual(status, 200)
        self.assertIn("कक्षा 9B · संस्करण 1", message["text"])
        self.assertIn("09:40–10:10  अंग्रेज़ी", message["text"])
        self.assertIn("अवकाश", message["text"])
        self.assertEqual(message["text"].count("–"), 8)
        self.assertEqual(self.store.read()["version"], 1)

    def test_missing_old_and_future_notices_return_no_text(self):
        code, empty = self.message(expectedVersion=0)
        self.assertEqual(code, 404)
        self.assertNotIn("text", empty)
        self.publish()
        self.publish(1, block="NONE")
        for version in [0, 1, 3]:
            code, result = self.message(expectedVersion=version)
            self.assertEqual((code, result["receipt"]["decision"]), (409, "Deny"))
            self.assertNotIn("text", result)
        self.assertEqual(self.message(expectedVersion=2)[0], 200)

    def test_reject_forged_content_or_unpublished_class(self):
        self.publish()
        for change in [dict(text="new dismissal"), dict(verified=True), dict(expectedVersion=True),
                       dict(language="fr"), dict(section="8B"), dict(section=["9A"])]:
            with self.assertRaises(ValueError):
                self.message(**change)

    def test_corrupted_stored_schedule_fails_closed(self):
        self.publish()
        current = self.store.read()
        current["published"]["schedule"]["slots"][0]["endMin"] += 1
        with patch.object(self.store, "read", return_value=current):
            code, result = self.message()
        self.assertEqual((code, result["receipt"]["decision"]), (403, "Deny"))
        self.assertNotIn("text", result)

    def test_custom_subject_fallback_and_staff_codes_omitted(self):
        lessons = example()
        lessons[2].update(subject="Creative design", teacher="T17")
        self.publish(lessons=lessons)
        code, message = self.message(language="hi")
        self.assertEqual(code, 200)
        self.assertIn("Creative design", message["text"])
        self.assertNotIn("T17", message["text"])
