"""Integration checks for opt-in START contracts with a real native backend."""
from contextlib import redirect_stderr, redirect_stdout
from dataclasses import replace
from io import StringIO
import json
from pathlib import Path
import tempfile
import unittest
from project_corpus.trust import write_trust_grant

from project_corpus import cli, handoff
from project_corpus.policy import parse_project_policy
from test_handoff import make_fixture


class StartChecks(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root, _, self.trust, _, _ = make_fixture(Path(tmp.name))
        self.view = ".project-corpus/state/view.json"
        self.catalog = ".project-corpus/state/catalog.json"
        self.ref = ".project-corpus/state/team/STATUS.md"
        (self.root / self.ref).parent.mkdir()
        (self.root / self.ref).write_bytes(b"ready")
        (self.root / "HANDOFF.md").write_bytes(b"reviewed")
        self.baseline = {"schema": 1, "reviewed_by": "owner", "reason": "checked team",
                         "handoff_sha256": handoff.digest(b"reviewed"),
                         "projects": {"team": {self.ref: handoff.digest(b"ready")}}}
        self.pin_view()

    def pin_view(self):
        (self.root / self.view).write_text(json.dumps(self.baseline), encoding="utf-8")
        self.spec = self.view + "=" + handoff.digest((self.root / self.view).read_bytes())

    def start(self, *args, code=0):
        grant = self.root.parent / "owner-config" / "trust" / "test.toml"
        if not grant.exists():
            write_trust_grant(grant, self.trust)
        argv = ["handoff", "start", str(self.root), "--project-id", self.trust.project_id,
                "--trust", str(grant), "--source", self.spec, *args]
        out, err = StringIO(), StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            rc = cli.main(argv)
        self.assertEqual(rc, code, err.getvalue() + out.getvalue())
        raw = err.getvalue() if rc == 2 else out.getvalue()
        return json.loads(raw), len(raw.encode())

    def test_compact_keeps_all_paths_and_review_signal(self):
        normal, size = self.start("--view", self.view)
        compact, small = self.start("--view", self.view, "--compact")
        self.assertLess(small, size)
        self.assertEqual(compact["source_paths"], [self.view])
        self.assertEqual(normal["view"], {"changes": [], "status": "CURRENT"})
        self.assertEqual(compact["view"], normal["view"])
        self.assertEqual(compact["handoff_sha256"], normal["handoff_sha256"])
        (self.root / self.ref).write_bytes(b"changed")
        (self.root / "HANDOFF.md").write_bytes(b"other")
        result, _ = self.start("--view", self.view, "--compact", code=1)
        self.assertFalse(result["ok"])
        self.assertEqual({x["path"] for x in result["view"]["changes"]}, {self.ref, "HANDOFF.md"})
        self.assertEqual(self.start()[0]["sources"][0]["path"], self.view)

    def test_unpinned_changed_and_out_of_scope_fail(self):
        self.start("--view", "other.json", code=2)
        self.start("--projection", "other.json", code=2)
        (self.root / self.view).write_bytes(b"{}")
        self.start("--view", self.view, code=2)
        self.baseline["projects"] = {"x": {"private.md": handoff.digest(b"")}}
        self.pin_view()
        self.assertIn("READ_SCOPE_DENIED", self.start("--view", self.view, code=2)[0]["detail"])

    def test_both_checks_together_and_tamper(self):
        path = self.root / ".project-corpus/policy.toml"
        policy = path.read_bytes().replace(b"read = [", b'read = [".project-corpus/decisions/**", ')
        path.write_bytes(policy)
        self.trust = replace(self.trust, policy_sha256=parse_project_policy(policy).digest)
        note = b"DB: sqlite\n"
        (self.root / "AGENTS.md").write_bytes(note)
        catalog = [{"id": "a", "key": "db", "scope": "app", "status": "approved",
                    "rationale": "owner", "source": "AGENTS.md", "sha256": handoff.digest(note),
                    "marker": "DB:"}]
        raw = json.dumps(catalog).encode()
        (self.root / self.catalog).write_bytes(raw)
        record = self.root / ".project-corpus/decisions/a.md"
        record.parent.mkdir()
        record.write_bytes(b"# Decision\n- ID: a\n- Key: db\n- Scope: app\n- Value: sqlite\n"
                           b"- Status: approved\n- Rationale: owner\n")
        args = ["--view", self.view, "--projection", self.catalog, "--source",
                self.catalog + "=" + handoff.digest(raw), "--compact"]
        result, _ = self.start(*args)
        self.assertTrue(result["projection"]["ok"])
        self.assertNotIn("sqlite", json.dumps(result))
        record.write_bytes(record.read_bytes().replace(b"sqlite", b"other"))
        self.start(*args, code=2)
