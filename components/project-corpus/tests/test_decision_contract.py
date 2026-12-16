import hashlib
import json
from pathlib import Path
import subprocess
import shutil
import tempfile
import unittest

from project_corpus.decisions import project


def record(ident, value="sqlite", status="approved", extra=""):
    return (f"# Decision\n- ID: {ident}\n- Key: db\n- Scope: app\n"
            f"- Value: {value}\n- Status: {status}\n- Rationale: owner\n{extra}").encode()


class DecisionContract(unittest.TestCase):
    def test_cross_language_contract(self):
        cases = [
            [record("a"), record("b", "postgres")],
            [record("a"), record("b", "postgres", extra="- Supersedes: a\n")],
            [record("a"), record("b", status="proposal")],
            [record("a"), record("b", status="proposal", extra="- Supersedes: a\n")],
            [record("a"), record("b", extra="- Supersedes: a\n"), record("c", status="proposal", extra="- Supersedes: a\n")],
            [b"\xef\xbb\xbf" + record("a").replace(b"\n", b"\r\n")],
            [record("a").replace(b"\n", "\u2028".encode())],
            [record("a") + b"- Status:approved\n"],
            [record("a", status="proposal", extra="- Supersedes: x\n")],
            [record("a", extra="- Supersedes: b\n"), record("b", extra="- Supersedes: a\n")],
            [record("a", extra="- Supersedes: x\n")],
            [record("a"), record("b", extra="- Supersedes: a\n"), record("c", extra="- Supersedes: a\n")],
            [record("a") + b"\xff"],
            [record(str(i), str(i)) for i in range(32)],
        ]
        module = Path(__file__).resolve().parents[2] / "organism/src/decision-projection.js"
        if not module.exists() or not shutil.which("node"):
            self.skipTest("cross-component contract requires organism and Node")
        js = """const fs=require('node:fs');const crypto=require('node:crypto');
const [modulePath, root]=process.argv.slice(1);
const names=fs.readdirSync(root).sort();
const specs=names.map(path=>({path,sha256:crypto.createHash('sha256').update(fs.readFileSync(root+'/'+path)).digest('hex')}));
process.stdout.write(JSON.stringify(require(modulePath).decisions(root,specs)));"""
        for case in cases:
            with self.subTest(case=case), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp).resolve()
                data = []
                for i, raw in enumerate(case):
                    name = f"{i:02}.md"
                    (root / name).write_bytes(raw)
                    data.append((name, hashlib.sha256(raw).hexdigest(), raw))
                result = subprocess.run(["node", "-e", js, str(module), str(root)], capture_output=True, text=True, encoding="utf-8")
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(project(data), json.loads(result.stdout))

    def test_proposal_history_and_archived_source(self):
        a, b = record("a"), record("b", "postgres", extra="- Supersedes: a\n")
        c = record("c", status="proposal", extra="- Supersedes: b\n")
        data = [(name, hashlib.sha256(raw).hexdigest(), raw)
                for name, raw in (("a.md", a), ("b.md", b), ("c.md", c))]
        value = project(data)
        self.assertEqual(value["current"][0]["id"], "b")
        self.assertEqual(value["history"][0]["id"], "a")
        self.assertEqual(value["proposals"][0]["target"]["id"], "b")
        with self.assertRaisesRegex(ValueError, "DECISION_HISTORICAL_SOURCE"):
            project([(".project-corpus/history/old.md", "0" * 64, a)])
