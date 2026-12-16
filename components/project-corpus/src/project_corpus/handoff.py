"""Explicit, project-local HANDOFF snapshots; never a project backup."""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from .platform import open_native_backend
from .validation import validate_v2_project
from .authority import evaluate_authority
from .policy import parse_project_policy
from .transactions import path_matches_scopes
from .decisions import decision_section

ARCHIVE = ".project-corpus/handoff-archive"
TARGET = "HANDOFF.md"
LIMIT = 1024 * 1024
HASH = re.compile(r"^[0-9a-f]{64}$")


def digest(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def identity(root: Path, expected: str) -> None:
    result = validate_v2_project(root)
    if not result.valid or result.project_id != expected:
        raise ValueError("PROJECT_IDENTITY_INVALID")


def sources(backend, specifications):
    result = []
    if len(specifications) > 32:
        raise ValueError("SOURCE_LIMIT")
    for spec in specifications:
        ref, sep, expected = spec.rpartition("=")
        if not sep or not HASH.fullmatch(expected) or ref == TARGET or ref.startswith(ARCHIVE + "/"):
            raise ValueError("SOURCE_SPEC_INVALID")
        before = backend.stat(ref)
        content = backend.read_bytes(ref, max_bytes=LIMIT)
        after = backend.stat(ref)
        if before != after or digest(content) != expected or after.sha256 != expected:
            raise ValueError("STALE_SOURCE")
        result.append((ref, expected, content))
        if sum(len(item[2]) for item in result) > LIMIT:
            raise ValueError("SOURCE_LIMIT")
    if not result or len({x[0] for x in result}) != len(result):
        raise ValueError("SOURCES_REQUIRED_OR_DUPLICATED")
    return result


def verify(backend, project_id):
    if "handoff-archive" not in backend.directory_entries(".project-corpus"):
        return {"ok": True, "archives": 0, "restore_authorized": False}
    entries = backend.directory_entries(ARCHIVE)
    names = set(entries) - {"writer.lock"}
    ids = {x[:-5] for x in names if x.endswith(".json")}
    expected = {name for item in ids for name in (item + ".json", item + ".md")}
    if names != expected:
        raise ValueError("ARCHIVE_INCOMPLETE")
    for item in sorted(ids):
        if not re.fullmatch(r"[0-9a-f]{32}", item):
            raise ValueError("ARCHIVE_NAME_INVALID")
        meta = json.loads(backend.read_bytes(ARCHIVE + "/" + item + ".json", max_bytes=LIMIT))
        data = backend.read_bytes(ARCHIVE + "/" + item + ".md", max_bytes=LIMIT)
        if not isinstance(meta, dict) or set(meta) != {"id", "project_id", "date", "size", "sha256"}:
            raise ValueError("ARCHIVE_CORRUPT")
        try:
            date = datetime.fromisoformat(meta["date"])
            if date.tzinfo is None or date.utcoffset().total_seconds() != 0:
                raise ValueError()
        except (ValueError, TypeError, AttributeError):
            raise ValueError("ARCHIVE_CORRUPT")
        if (type(meta.get("size")) is not int or meta.get("size") < 0 or
                meta.get("project_id") != project_id or meta.get("id") != item
                or meta.get("size") != len(data) or meta.get("sha256") != digest(data)
                or not isinstance(meta.get("date"), str)):
            raise ValueError("ARCHIVE_CORRUPT")
    return {"ok": True, "archives": len(ids), "restore_authorized": False}


def read_authorize(backend, root, project_id, trust, refs, require_archive=False):
    if trust is None or trust.project_id != project_id or trust.physical_root != root or trust.protocol_version != "2.0":
        raise PermissionError("TRUST_PROJECT_MISMATCH")
    policy = parse_project_policy(backend.read_bytes(".project-corpus/policy.toml", max_bytes=LIMIT))
    decision = evaluate_authority(trust=trust, policy=policy, session_capabilities={"corpus.read"},
                                  observed_root_identity=backend.root_identity, transport="cli")
    if backend.filesystem != trust.filesystem or not decision.permits("corpus.read"):
        raise PermissionError("CAPABILITY_DENIED")
    if require_archive and not any(scope.endswith("/**") and (ARCHIVE == scope[:-3] or ARCHIVE.startswith(scope[:-3] + "/")) for scope in policy.read_scopes):
        raise PermissionError("ARCHIVE_READ_SCOPE_REQUIRED")
    if any(not path_matches_scopes(ref, policy.read_scopes) for ref in refs):
        raise PermissionError("READ_SCOPE_DENIED")
    return policy


def inspect(root, project_id, specifications, trust, *, view=None, projection=None, compact=False):
    identity(root, project_id)
    with open_native_backend(root) as backend:
        read_authorize(backend, root, project_id, trust, [TARGET] + [x.rpartition("=")[0] for x in specifications])
        data = sources(backend, specifications)
        target = backend.stat_optional(TARGET)
        mode = None
        if target:
            raw = backend.read_bytes(TARGET, max_bytes=LIMIT)
            if backend.stat(TARGET) != target or digest(raw) != target.sha256:
                raise ValueError("HANDOFF_CHANGED")
            lines = raw.decode("utf-8").splitlines()
            if len(lines) > 4 and lines[4] in ("Mode: close", "Mode: checkpoint"):
                mode = lines[4][6:]
        result = {"ok": True, "project_id": project_id,
                  "handoff_sha256": target.sha256 if target else "ABSENT", "mode": mode}
        if compact:
            result["source_paths"] = [p for p, _, _ in data]
        else:
            result["sources"] = [{"path": p, "sha256": h} for p, h, _ in data]

        # Both contracts must be pinned inputs, never discovered from an untrusted tree.
        inputs = {path: raw for path, _, raw in data}
        if any(ref is not None and ref not in inputs for ref in (projection, view)):
            raise ValueError("CHECK_SOURCE_NOT_PINNED")

        def authorize(refs):
            policy = read_authorize(backend, root, project_id, trust, refs)
            for ref in refs:
                if ref.endswith("/**") and not any(
                    scope.endswith("/**") and ref.startswith(scope[:-2])
                    for scope in policy.read_scopes
                ):
                    raise PermissionError("DIRECTORY_READ_SCOPE_REQUIRED")

        if projection is not None:
            from .projection import verify_projection
            result["projection"] = verify_projection(backend, inputs[projection], authorize)
            result["ok"] = result["projection"]["ok"]
        if view is not None:
            from .freshness import verify_view
            status = verify_view(backend, inputs[view], result["handoff_sha256"], authorize)
            result["view"] = status
            result["ok"] = result["ok"] and status["status"] == "CURRENT"
        if (projection is not None or view is not None) and backend.stat_optional(TARGET) != target:
            raise ValueError("HANDOFF_CHANGED")
        return result



def close(root, project_id, specifications, expected, authorized_project, authorized_operation, trust, decisions=(), refresh_trust=None):
    if authorized_project != project_id or authorized_operation not in ("close", "checkpoint"):
        raise PermissionError("EXPLICIT_AUTHORIZATION_REQUIRED")
    if expected != "ABSENT" and not HASH.fullmatch(expected):
        raise ValueError("EXPECTED_HASH_INVALID")
    identity(root, project_id)
    if trust is None or trust.project_id != project_id or trust.physical_root != root or trust.protocol_version != "2.0":
        raise PermissionError("TRUST_PROJECT_MISMATCH")
    with open_native_backend(root) as backend:
        archive_id, transaction_id = uuid4().hex, uuid4().hex
        audit_ref = ".project-corpus/audit/handoff-" + transaction_id + ".json"
        def authorize():
            policy = parse_project_policy(backend.read_bytes(".project-corpus/policy.toml", max_bytes=LIMIT))
            decision = evaluate_authority(trust=trust, policy=policy, session_capabilities={"handoff." + authorized_operation},
                                          observed_root_identity=backend.root_identity, transport="cli")
            if backend.filesystem != trust.filesystem or not decision.permits("handoff." + authorized_operation):
                raise PermissionError("CAPABILITY_DENIED")
            for ref in [TARGET, ARCHIVE + "/writer.lock", ARCHIVE + "/" + archive_id + ".md", ARCHIVE + "/" + archive_id + ".json", audit_ref]:
                if not path_matches_scopes(ref, policy.write_scopes):
                    raise PermissionError("WRITE_SCOPE_DENIED")
            for spec in specifications:
                if not path_matches_scopes(spec.rpartition("=")[0], policy.read_scopes):
                    raise PermissionError("READ_SCOPE_DENIED")
            return policy.digest
        policy_digest = authorize()
        read_authorize(backend, root, project_id, trust, [TARGET, ARCHIVE + "/" + archive_id + ".md", ARCHIVE + "/" + archive_id + ".json"] + [x.rpartition("=")[0] for x in specifications], require_archive=True)
        backend.create_directory(".project-corpus/audit", exist_ok=True)
        backend.create_directory(ARCHIVE, exist_ok=True)
        with backend.writer_lock(ARCHIVE + "/writer.lock"):
            read_authorize(backend, root, project_id, trust, [TARGET, ARCHIVE + "/" + archive_id + ".md", ARCHIVE + "/" + archive_id + ".json"] + [x.rpartition("=")[0] for x in specifications], require_archive=True)
            archive_refs = [ARCHIVE + "/" + name for name in backend.directory_entries(ARCHIVE) if name != "writer.lock"]
            read_authorize(backend, root, project_id, trust, archive_refs)
            verify(backend, project_id)
            data = sources(backend, specifications)
            projection = decision_section(data, decisions) if decisions else None
            previous = backend.stat_optional(TARGET)
            if (previous.sha256 if previous else "ABSENT") != expected:
                raise ValueError("STALE_HANDOFF")
            old = backend.read_bytes(TARGET, max_bytes=LIMIT) if previous else None
            if previous and (backend.stat(TARGET) != previous or digest(old) != expected):
                raise ValueError("HANDOFF_CHANGED")
            now = datetime.now(timezone.utc).isoformat()
            if old is not None:
                item = archive_id
                meta = {"id": item, "project_id": project_id, "date": now,
                        "size": len(old), "sha256": digest(old)}
                for ref, content in ((ARCHIVE + "/" + item + ".md", old),
                                     (ARCHIVE + "/" + item + ".json", (json.dumps(meta, sort_keys=True) + "\n").encode())):
                    staged = backend.stage_bytes(ref, content)
                    try:
                        backend.publish(staged, replace=False)
                    finally:
                        if not staged.published:
                            backend.discard(staged)
                    if backend.read_bytes(ref, max_bytes=LIMIT) != content:
                        raise ValueError("ARCHIVE_READBACK_FAILED")
                read_authorize(backend, root, project_id, trust, [ARCHIVE + "/" + item + ".md", ARCHIVE + "/" + item + ".json"])
                verify(backend, project_id)
            lines = ["# HANDOFF", "", "Project: " + project_id, "Generated: " + now, "Mode: " + authorized_operation,
                     "", "## Verified sources", ""]
            if projection:
                lines += [projection, ""]
            for ref, sha, content in data:
                if ref in decisions:
                    lines += ["### " + ref, "", "SHA-256: " + sha, ""]
                    continue
                lines += ["### " + ref, "", "SHA-256: " + sha, "", content.decode("utf-8"), ""]
            content = ("\n".join(lines)).encode()
            if len(content) > LIMIT:
                raise ValueError("HANDOFF_TOO_LARGE")
            audit = {"format": "project-corpus-handoff-intent-v1", "transaction_id": transaction_id,
                     "project_id": project_id, "operation": "handoff." + authorized_operation, "target": TARGET,
                     "previous_sha256": expected, "new_sha256": digest(content),
                     "source_sha256": [{"path": ref, "sha256": sha} for ref, sha, _ in data],
                     "policy_sha256": policy_digest, "created_at": now,
                     "outcome": "INTENT_ONLY_VERIFY_TARGET"}
            audit_bytes = (json.dumps(audit, sort_keys=True) + "\n").encode()
            audit_stage = backend.stage_bytes(audit_ref, audit_bytes)
            try:
                backend.publish(audit_stage, replace=False)
            finally:
                if not audit_stage.published:
                    backend.discard(audit_stage)
            if backend.read_bytes(audit_ref, max_bytes=LIMIT) != audit_bytes:
                raise ValueError("AUDIT_READBACK_FAILED")
            staged = backend.stage_bytes(TARGET, content)
            try:
                if previous:
                    backend.prepare_replacement(staged)
                if backend.stat_optional(TARGET) != previous:
                    raise ValueError("STALE_HANDOFF")
                if authorize() != policy_digest:
                    raise PermissionError("POLICY_CHANGED")
                if sources(backend, specifications) != data:
                    raise ValueError("STALE_SOURCE")
                identity(root, project_id)
                if refresh_trust is not None and refresh_trust() != trust:
                    raise PermissionError("TRUST_CHANGED")
                if backend.stat_optional(TARGET) != previous:
                    raise ValueError("STALE_HANDOFF")
                backend.publish(staged, replace=previous is not None)
                if backend.read_bytes(TARGET, max_bytes=LIMIT) != content:
                    raise ValueError("HANDOFF_READBACK_FAILED")
            finally:
                if not staged.published:
                    backend.discard(staged)
            return {"ok": True, "sha256": digest(content), "previous_archived": old is not None, "audit": audit_ref}
