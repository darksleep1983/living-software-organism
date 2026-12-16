import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest

from project_corpus.freshness import verify_view
from project_corpus.platform import open_native_backend


def sha(value):
    return hashlib.sha256(value).hexdigest()


class FreshnessTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "project").mkdir()
        (self.root / "project" / "STATUS.md").write_bytes(b"status")
        self.base = {"schema": 1, "handoff_sha256": sha(b"handoff"),
                     "reviewed_by": "owner", "reason": "reviewed",
                     "projects": {"project": {"project/STATUS.md": sha(b"status")}}}

    def call(self, backend, baseline=None, handoff=None, authorize=lambda paths: None):
        raw = json.dumps(self.base if baseline is None else baseline).encode()
        return verify_view(backend, raw, handoff or sha(b"handoff"), authorize)

    def test_current_changed_missing_and_handoff(self):
        with open_native_backend(self.root) as backend:
            called = []
            self.assertEqual(self.call(backend, authorize=lambda refs: called.extend(refs)),
                             {"status": "CURRENT", "changes": []})
            self.assertEqual(called, ["project/STATUS.md"])
            (self.root / "project" / "STATUS.md").write_bytes(b"changed")
            self.assertEqual(self.call(backend)["changes"][0]["reason"], "SOURCE_CHANGED")
            (self.root / "project" / "STATUS.md").unlink()
            self.assertEqual(self.call(backend)["changes"][0]["reason"], "SOURCE_MISSING")
            self.assertEqual(self.call(backend, handoff=sha(b"other"))["status"], "REVIEW")

    def test_validation_and_authorization_before_read(self):
        with open_native_backend(self.root) as backend:
            for ref in ("../outside", "/absolute", "a/../b", "C:/file", "a\\\\b", "a/NUL"):
                bad = dict(self.base, projects={"x": {ref: sha(b"x")}})
                with self.assertRaises((ValueError, RuntimeError)):
                    self.call(backend, bad)
            for raw in (b"{}", b'{"schema":1,"schema":1}', b"\\xff"):
                with self.assertRaises(ValueError):
                    verify_view(backend, raw, sha(b"handoff"), lambda paths: None)
            def deny(paths):
                raise PermissionError("denied")
            with self.assertRaises(PermissionError):
                self.call(backend, authorize=deny)

    def test_false_authorization_stops_before_read(self):
        class NoRead:
            def stat_optional(self, ref):
                raise AssertionError("read attempted before authorization")
        with self.assertRaises(PermissionError):
            self.call(NoRead(), authorize=lambda refs: False)

    @unittest.skipUnless(os.name == "nt", "Windows junction only")
    def test_windows_junction_parent_is_not_followed(self):
        import subprocess
        target = self.root / "outside"
        target.mkdir()
        (target / "STATUS.md").write_bytes(b"status")
        (self.root / "project" / "STATUS.md").unlink()
        (self.root / "project").rmdir()
        junction = self.root / "project"
        created = subprocess.run(
            ["cmd", "/d", "/c", "mklink", "/J", str(junction), str(target)],
            capture_output=True, check=False,
        )
        self.assertEqual(created.returncode, 0, created.stderr)
        try:
            with open_native_backend(self.root) as backend:
                with self.assertRaises((ValueError, RuntimeError, OSError)):
                    self.call(backend)
            self.assertEqual((target / "STATUS.md").read_bytes(), b"status")
        finally:
            os.rmdir(junction)

    def test_symlink_parent_is_not_followed(self):
        outside = self.root / "outside"
        outside.mkdir()
        (outside / "STATUS.md").write_bytes(b"status")
        (self.root / "project" / "STATUS.md").unlink()
        (self.root / "project").rmdir()
        try:
            (self.root / "project").symlink_to(outside, target_is_directory=True)
        except (OSError, NotImplementedError):
            self.skipTest("symlink unavailable")
        with open_native_backend(self.root) as backend:
            with self.assertRaises((ValueError, RuntimeError, OSError)):
                self.call(backend)


if __name__ == "__main__":
    unittest.main()
