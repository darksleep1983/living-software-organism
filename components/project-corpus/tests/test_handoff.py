from pathlib import Path
import tempfile
import unittest

from test_transactions import make_fixture as base_fixture
from dataclasses import replace
from project_corpus.policy import parse_project_policy

def make_fixture(base):
    root, runtime, trust, old, new = base_fixture(base)
    path = root / ".project-corpus/policy.toml"
    content = path.read_bytes().replace(b'"state.update",', b'"handoff.close", "handoff.checkpoint", "state.update",')
    content = content.replace(b'read = [', b'read = ["AGENTS.md", "link.md", "HANDOFF.md", ".project-corpus/handoff-archive/**", ')
    content = content.replace(b'write = [', b'write = ["HANDOFF.md", ".project-corpus/handoff-archive/**", ".project-corpus/audit/**", ')
    path.write_bytes(content)
    policy = parse_project_policy(content)
    trust = replace(trust, policy_sha256=policy.digest,
                    capability_ceiling=trust.capability_ceiling | {"handoff.close", "handoff.checkpoint"})
    return root, runtime, trust, old, new
from project_corpus import handoff
from project_corpus.platform import open_native_backend


class HandoffTest(unittest.TestCase):
    def test_archive_and_reject_corruption_and_stale_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            source = root / "AGENTS.md"
            specs = ["AGENTS.md=" + handoff.digest(source.read_bytes())]
            first = handoff.close(root, project, specs, "ABSENT", project, "close", trust)
            old = (root / "HANDOFF.md").read_bytes()
            second = handoff.close(root, project, specs, first["sha256"], project, "close", trust)
            self.assertTrue(second["previous_archived"])
            with open_native_backend(root) as backend:
                self.assertEqual(handoff.verify(backend, project)["archives"], 1)
            archived = next((root / handoff.ARCHIVE).glob("*.md"))
            self.assertEqual(archived.read_bytes(), old)
            before = (root / "HANDOFF.md").read_bytes()
            with self.assertRaises(ValueError):
                handoff.close(root, project, specs, first["sha256"], project, "close", trust)
            archived.write_bytes(b"corrupt")
            with self.assertRaises(ValueError):
                handoff.close(root, project, specs, second["sha256"], project, "close", trust)
            self.assertEqual((root / "HANDOFF.md").read_bytes(), before)

    def test_explicit_authorization_and_source_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            with self.assertRaises(PermissionError):
                handoff.close(root, "transaction-fixture", [], "ABSENT", "", "close", trust)
            with self.assertRaises(ValueError):
                handoff.close(root, "transaction-fixture", ["AGENTS.md=" + "0" * 64],
                              "ABSENT", "transaction-fixture", "close", trust)
            self.assertFalse((root / "HANDOFF.md").exists())

    def test_concurrent_close_serializes_and_stale_writer_fails(self):
        from concurrent.futures import ThreadPoolExecutor
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            def run():
                try:
                    return handoff.close(root, project, specs, "ABSENT", project, "close", trust)
                except Exception as exc:
                    return exc
            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(lambda _: run(), range(2)))
            self.assertEqual(sum(isinstance(x, dict) for x in results), 1)
            self.assertEqual(sum(isinstance(x, Exception) for x in results), 1)

    def test_link_and_traversal_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            for ref in ("../outside", "state/../../AGENTS.md"):
                with self.assertRaises((ValueError, RuntimeError, PermissionError)):
                    handoff.close(root, project, [ref + "=" + "0" * 64], "ABSENT", project, "close", trust)
            try:
                (root / "link.md").symlink_to(root / "AGENTS.md")
            except OSError:
                self.skipTest("symlinks unavailable")
            with self.assertRaises((ValueError, RuntimeError, PermissionError)):
                handoff.close(root, project, ["link.md=" + handoff.digest((root / "AGENTS.md").read_bytes())],
                              "ABSENT", project, "close", trust)
            self.assertFalse((root / "HANDOFF.md").exists())

    def test_failed_archive_write_preserves_handoff(self):
        from unittest.mock import patch
        import os
        if os.name != "posix":
            self.skipTest("POSIX fault injection")
        from project_corpus.platform.posix import PosixNativeBackend
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            first = handoff.close(root, project, specs, "ABSENT", project, "close", trust)
            original = (root / "HANDOFF.md").read_bytes()
            with patch.object(PosixNativeBackend, "stage_bytes", side_effect=OSError("simulated failure")):
                with self.assertRaises(OSError):
                    handoff.close(root, project, specs, first["sha256"], project, "close", trust)
            self.assertEqual((root / "HANDOFF.md").read_bytes(), original)

    def test_owner_grant_policy_root_and_transport_denials(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            for bad in (replace(trust, capability_ceiling=frozenset()),
                        replace(trust, root_identity="different"),
                        replace(trust, transports=frozenset({"stdio-mcp"})),
                        replace(trust, policy_sha256="0" * 64),
                        replace(trust, filesystem="other")):
                with self.assertRaises(PermissionError):
                    handoff.close(root, project, specs, "ABSENT", project, "close", bad)
            self.assertFalse((root / "HANDOFF.md").exists())

    def test_audit_intent_records_exact_hashes(self):
        import json
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            result = handoff.close(root, project, specs, "ABSENT", project, "close", trust)
            receipt = json.loads((root / result["audit"]).read_text())
            self.assertEqual(receipt["new_sha256"], result["sha256"])
            self.assertEqual(receipt["outcome"], "INTENT_ONLY_VERIFY_TARGET")

    def test_decision_projection_and_conflict_stop_close(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            def record(ident, value, extra=""):
                return (f"# Decision\n- ID: {ident}\n- Key: db\n- Scope: app\n"
                        f"- Value: {value}\n- Status: approved\n- Rationale: owner\n{extra}").encode()
            (root / "AGENTS.md").write_bytes(record("a", "sqlite"))
            (root / "link.md").write_bytes(record("b", "postgres"))
            specs = [ref + "=" + handoff.digest((root / ref).read_bytes())
                     for ref in ("AGENTS.md", "link.md")]
            with self.assertRaisesRegex(ValueError, "DECISION_CONFLICT"):
                handoff.close(root, project, specs, "ABSENT", project, "close", trust,
                              decisions=("AGENTS.md", "link.md"))
            self.assertFalse((root / "HANDOFF.md").exists())
            (root / "link.md").write_bytes(record("b", "postgres", "- Supersedes: a\n"))
            specs[1] = "link.md=" + handoff.digest((root / "link.md").read_bytes())
            handoff.close(root, project, specs, "ABSENT", project, "close", trust,
                          decisions=("AGENTS.md", "link.md"))
            text = (root / "HANDOFF.md").read_text()
            projection = text.split("## Verified sources")[1]
            self.assertIn("b: db / app = postgres", projection)

    def test_cli_start_close_verify(self):
        import contextlib
        import io
        from project_corpus.cli import main
        from project_corpus.trust import write_trust_grant
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            grant = Path(tmp) / "owner.toml"
            write_trust_grant(grant, trust)
            source = "AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())
            common = [str(root), "--project-id", "transaction-fixture", "--trust", str(grant)]
            with contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(main(["handoff", "start", *common, "--source", source]), 0)

                self.assertEqual(main(["handoff", "close", *common, "--source", source,
                    "--expected-sha256", "ABSENT",
                    "--authorize-project", "transaction-fixture", "--authorize-operation", "close"]), 0)
                self.assertEqual(main(["handoff", "verify", *common]), 0)

    def test_checkpoint_resume_and_archive_schema(self):
        import json
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            first = handoff.close(root, project, specs, "ABSENT", project, "checkpoint", trust)
            self.assertEqual(handoff.inspect(root, project, specs, trust)["mode"], "checkpoint")
            second = handoff.close(root, project, specs, first["sha256"], project, "close", trust)
            self.assertEqual(handoff.inspect(root, project, specs, trust)["mode"], "close")
            metadata = next((root / handoff.ARCHIVE).glob("*.json"))
            good = metadata.read_text()
            for corrupt in ("[]", json.dumps({**json.loads(good), "date": ""}),
                            json.dumps({**json.loads(good), "date": "2026-01-01T00:00:00"})):
                metadata.write_text(corrupt)
                with open_native_backend(root) as backend:
                    with self.assertRaises(ValueError):
                        handoff.verify(backend, project)
                with self.assertRaises(ValueError):
                    handoff.close(root, project, specs, second["sha256"], project, "close", trust)
            metadata.write_text(good)

    def test_checkpoint_capability_is_separate(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            project = "transaction-fixture"
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            restricted = replace(trust, capability_ceiling=trust.capability_ceiling - {"handoff.checkpoint"})
            with self.assertRaises(PermissionError):
                handoff.close(root, project, specs, "ABSENT", project, "checkpoint", restricted)

    def test_fresh_missing_audit_directory(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            audit = root / ".project-corpus/audit"
            (audit / ".gitkeep").unlink()
            audit.rmdir()
            project = "transaction-fixture"
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            result = handoff.close(root, project, specs, "ABSENT", project, "checkpoint", trust)
            self.assertTrue((root / result["audit"]).is_file())

    def test_denied_read_scope_blocks_start_and_close(self):
        from project_corpus.policy import parse_project_policy
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            policy_path = root / ".project-corpus/policy.toml"
            policy = policy_path.read_bytes().replace(b'"HANDOFF.md", ".project-corpus/handoff-archive/**", ', b'')
            policy_path.write_bytes(policy)
            trust = replace(trust, policy_sha256=parse_project_policy(policy).digest)
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            with self.assertRaises(PermissionError):
                handoff.inspect(root, "transaction-fixture", specs, trust)
            with self.assertRaises(PermissionError):
                handoff.close(root, "transaction-fixture", specs, "ABSENT", "transaction-fixture", "close", trust)
            self.assertFalse((root / handoff.ARCHIVE).exists())

    def test_archive_probe_scope_cannot_authorize_new_archive(self):
        from project_corpus.policy import parse_project_policy
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            policy_path = root / ".project-corpus/policy.toml"
            content = policy_path.read_bytes()
            content = content.replace(b'read = ["AGENTS.md", "link.md", "HANDOFF.md", ".project-corpus/handoff-archive/**", ', b'read = ["AGENTS.md", "link.md", "HANDOFF.md", ".project-corpus/handoff-archive/probe", ')
            policy_path.write_bytes(content)
            trust = replace(trust, policy_sha256=parse_project_policy(content).digest)
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            with self.assertRaises(PermissionError):
                handoff.close(root, "transaction-fixture", specs, "ABSENT", "transaction-fixture", "close", trust)
            self.assertFalse((root / handoff.ARCHIVE).exists())

    def test_handoff_audit_uses_distinct_name(self):
        with tempfile.TemporaryDirectory() as tmp:
            root, _, trust, _, _ = make_fixture(Path(tmp))
            specs = ["AGENTS.md=" + handoff.digest((root / "AGENTS.md").read_bytes())]
            result = handoff.close(root, "transaction-fixture", specs, "ABSENT", "transaction-fixture", "close", trust)
            self.assertTrue(Path(result["audit"]).name.startswith("handoff-"))
