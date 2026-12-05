from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

import score_shore_models as shore


class ScoreShoreModelsTest(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.evidence_root = Path(temp.name)
        evidence = self.evidence_root / "frame.png"
        evidence.write_bytes(b"review evidence")
        self.row = {"id": "hero", "reviewGlb": "model.glb", "editableBlend": "model.blend"}
        self.inventory = {
            "candidateCommit": "previous",
            "expectedItemCounts": {"players": 1},
            "categories": {"players": {"weightPercent": 100, "items": [self.row]}},
        }
        self.review = {
            "glb": "model-digest",
            "capture": "versioned playback",
            "reviewer": "independent reviewer",
            "programFiles": ["render.ts"],
            "evidence": [{"path": evidence.name, "sha256": sha256(evidence.read_bytes()).hexdigest()}],
            "approvedReference": True,
            "completeMcpEvidence": True,
            "scores": shore.LIMITS.copy(),
        }
        self.current = {
            "candidateCommit": "candidate", "inventoryCandidateCommit": "previous",
            "items": {"hero": self.review},
        }

    def score(self, *, changed=None, verify=True):
        def fake_git(command, *args):
            if command == "cat-file":
                return b""
            self.assertEqual(command, "diff")
            return f"{changed}\n".encode() if changed in args else b""

        with patch.object(shore, "digest", return_value="model-digest"), patch.object(shore, "git", fake_git):
            return shore.score(
                self.inventory, self.current, "other" if changed else "candidate",
                self.evidence_root if verify else None,
            )

    def test_verified_complete_report_passes(self):
        result = self.score()
        self.assertEqual((result["actualScore"], result["gate"]), (100, "PASS"))

    def test_blender_source_change_invalidates_source_score(self):
        result = self.score(changed="model.blend")
        self.assertIsNone(result["scores"]["hero"]["source"])
        self.assertEqual(result["scores"]["hero"]["camera"], 20)
        self.assertIsNone(result["actualScore"])
        self.assertEqual(result["gate"], "HELD")

    def test_unverified_archive_cannot_pass(self):
        result = self.score(verify=False)
        self.assertEqual(result["upperBound"], 100)
        self.assertIsNone(result["actualScore"])
        self.assertEqual((result["completeUnits"], result["gate"]), (0, "HELD"))

    def test_missing_or_changed_evidence_cannot_pass(self):
        path = self.evidence_root / "frame.png"
        path.write_bytes(b"changed")
        with self.subTest("changed"):
            self.assertEqual(self.score()["gate"], "HELD")
        path.unlink()
        with self.subTest("missing"):
            self.assertEqual(self.score()["gate"], "HELD")

    def test_review_completion_flags_must_be_json_booleans_or_null(self):
        for flag in ("approvedReference", "completeMcpEvidence"):
            for value in ("false", "true", 0, 1):
                with self.subTest(flag=flag, value=value), patch.dict(self.review, {flag: value}):
                    with self.assertRaisesRegex(ValueError, flag):
                        self.score()
            for value in (False, None):
                with self.subTest(flag=flag, value=value), patch.dict(self.review, {flag: value}):
                    self.assertEqual(self.score()["gate"], "HELD")
