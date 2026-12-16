import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock

from project_corpus.platform import open_native_backend
from project_corpus.projection import verify_projection


class ProjectionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.directory = self.root / ".project-corpus/decisions"
        self.directory.mkdir(parents=True)
        self.source = self.root / "notes.md"
        self.source.write_bytes(b"Title\r\nDB: sqlite\r\n")
        self.output = self.directory / "a.md"
        self.output.write_bytes(b"# Decision\n- ID: a\n- Key: db\n- Scope: app\n"
                                b"- Value: sqlite\n- Status: approved\n- Rationale: owner\n")
        self.row = dict(id="a", key="db", scope="app", status="approved", rationale="owner",
                        source="notes.md", sha256=self.sha(), marker="DB:")
        self.rows = [self.row]

    def sha(self):
        return hashlib.sha256(self.source.read_bytes()).hexdigest()

    def verify(self):
        with open_native_backend(self.root, require_qualified=False) as backend:
            return verify_projection(backend, json.dumps(self.rows).encode(), lambda refs: None)

    def test_summary(self):
        self.assertEqual(self.verify(), dict(ok=True, authority="NON_AUTHORITATIVE", records=1, sources=1))

    def test_authorize_before_any_io(self):
        backend, authorize = Mock(), Mock(side_effect=PermissionError)
        with self.assertRaises(PermissionError):
            verify_projection(backend, json.dumps(self.rows).encode(), authorize)
        authorize.assert_called_once_with([".project-corpus/decisions/**", "notes.md",
                                           ".project-corpus/decisions/a.md"])
        self.assertFalse(backend.mock_calls)

    def test_exact_bytes_even_if_record_still_parses(self):
        original = self.output.read_bytes()
        for data in (original.replace(b"sqlite", b"mysql"), original + b"\n", original.rstrip()):
            self.output.write_bytes(data)
            with self.assertRaisesRegex(ValueError, "PROJECTION_CONTENT_MISMATCH"):
                self.verify()

    def test_missing_and_unexpected(self):
        extra = self.directory / "extra"
        extra.write_bytes(b"")
        with self.assertRaisesRegex(ValueError, "SET_MISMATCH"):
            self.verify()
        extra.unlink()
        self.output.unlink()
        with self.assertRaisesRegex(ValueError, "SET_MISMATCH"):
            self.verify()

    def test_source_pinning_and_unique_selector(self):
        self.source.write_bytes(b"DB: sqlite\nDB: sqlite\n")
        with self.assertRaisesRegex(ValueError, "SOURCE_MISMATCH"):
            self.verify()
        self.row["sha256"] = self.sha()
        with self.assertRaisesRegex(ValueError, "SELECTOR_INVALID"):
            self.verify()
        self.row["marker"] = "Missing:"
        with self.assertRaisesRegex(ValueError, "SELECTOR_INVALID"):
            self.verify()

    def test_invalid_catalog(self):
        row = self.row
        for rows in ([], [row, row], [dict(row, value="sqlite")], [dict(row, id="../a")],
                     [dict(row, key="x\n- Value: injected")], [dict(row, source="../notes.md")],
                     [dict(row, source=".project-corpus/decisions/a.md")],
                     [dict(row, source=".project-corpus/history/notes.md")]):
            self.rows = rows
            with self.assertRaises(ValueError):
                self.verify()
        with self.assertRaises(ValueError):
            verify_projection(Mock(), b'[{"id":"a","id":"b"}]', Mock())

    def test_conflict_and_supersession(self):
        self.source.write_bytes(b"DB: sqlite\nNew: postgres\n")
        self.row["sha256"] = self.sha()
        self.rows.append(dict(self.row, id="b", marker="New:"))
        second = self.directory / "b.md"
        second.write_bytes(self.output.read_bytes().replace(b"ID: a", b"ID: b").replace(b"sqlite", b"postgres"))
        with self.assertRaisesRegex(ValueError, "DECISION_CONFLICT"):
            self.verify()
        self.rows[1]["supersedes"] = "a"
        second.write_bytes(second.read_bytes() + b"- Supersedes: a\n")
        self.assertEqual(self.verify()["records"], 2)

    def test_link_substitution(self):
        for path in (self.source, self.output, self.directory):
            target = path.rename(self.root / ("moved-" + path.name))
            try:
                path.symlink_to(target, target_is_directory=target.is_dir())
            except OSError as exc:
                self.skipTest(str(exc))
            with self.assertRaises(ValueError):
                self.verify()
            path.unlink()
            target.rename(path)
