"""Read-only check of an explicitly reviewed project-view baseline."""
from __future__ import annotations

import hashlib
import json
import re

from .platform.common import validate_relative_path

_HASH = re.compile(r"^[0-9a-f]{64}$")
_MAX_BASELINE = 262144
_MAX_SOURCE = 1024 * 1024
_MAX_PROJECTS = 128
_MAX_SOURCES = 512


def _unique_pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("VIEW_DUPLICATE_KEY")
        result[key] = value
    return result


def _text(value):
    return (isinstance(value, str) and bool(value.strip())
            and value == value.strip() and len(value.encode("utf-8")) <= 1024
            and not any(ord(ch) < 32 or ord(ch) == 127 for ch in value))


def verify_view(backend, raw, handoff_sha256, authorize):
    """Check a previously SHA-verified baseline; never writes or refreshes it."""
    if not isinstance(raw, bytes) or len(raw) > _MAX_BASELINE:
        raise ValueError("VIEW_BASELINE_INVALID")
    if not isinstance(handoff_sha256, str) or not _HASH.fullmatch(handoff_sha256):
        raise ValueError("VIEW_HANDOFF_HASH_INVALID")
    try:
        baseline = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique_pairs)
    except (UnicodeError, json.JSONDecodeError, RecursionError) as exc:
        raise ValueError("VIEW_BASELINE_INVALID") from exc
    if (not isinstance(baseline, dict)
            or set(baseline) != {"schema", "handoff_sha256", "reviewed_by", "reason", "projects"}
            or type(baseline["schema"]) is not int or baseline["schema"] != 1
            or not isinstance(baseline["handoff_sha256"], str)
            or not _HASH.fullmatch(baseline["handoff_sha256"])
            or not _text(baseline["reviewed_by"]) or not _text(baseline["reason"])):
        raise ValueError("VIEW_BASELINE_INVALID")
    projects = baseline["projects"]
    if not isinstance(projects, dict) or not projects or len(projects) > _MAX_PROJECTS:
        raise ValueError("VIEW_PROJECTS_INVALID")
    refs = []
    seen = set()
    for name, sources in projects.items():
        if not _text(name) or not isinstance(sources, dict) or not sources:
            raise ValueError("VIEW_PROJECT_INVALID")
        for ref, expected in sources.items():
            if not isinstance(ref, str) or len(ref.encode("utf-8")) > 4096:
                raise ValueError("VIEW_PATH_INVALID")
            validate_relative_path(ref, windows=True)
            if ref in seen or not isinstance(expected, str) or not _HASH.fullmatch(expected):
                raise ValueError("VIEW_SOURCE_INVALID")
            seen.add(ref)
            refs.append((name, ref, expected))
            if len(refs) > _MAX_SOURCES:
                raise ValueError("VIEW_SOURCE_LIMIT")
    if authorize([ref for _, ref, _ in refs]) is False:
        raise PermissionError("READ_SCOPE_DENIED")
    changes = []
    if baseline["handoff_sha256"] != handoff_sha256:
        changes.append({"path": "HANDOFF.md", "reason": "HANDOFF_CHANGED"})
    for name, ref, expected in refs:
        before = backend.stat_optional(ref)
        if before is None:
            changes.append({"project": name, "path": ref, "reason": "SOURCE_MISSING"})
            continue
        data = backend.read_bytes(ref, max_bytes=_MAX_SOURCE)
        after = backend.stat_optional(ref)
        if (after is None or before != after or before.sha256 != expected
                or hashlib.sha256(data).hexdigest() != expected):
            changes.append({"project": name, "path": ref, "reason": "SOURCE_CHANGED"})
    return {"status": "REVIEW" if changes else "CURRENT", "changes": changes}
