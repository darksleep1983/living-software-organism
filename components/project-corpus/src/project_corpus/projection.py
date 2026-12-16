"""Verify an explicitly pinned projection catalog without publishing its contents."""
import hashlib
import json
import re

from .decisions import project
from .platform import BackendError
from .platform.common import validate_relative_path

DIRECTORY = ".project-corpus/decisions"
LIMIT = 1024 * 1024
FIELDS = {"id", "key", "scope", "status", "rationale", "source", "sha256", "marker"}


def _unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("PROJECTION_DUPLICATE_FIELD")
    return result


def _catalog(raw):
    if not isinstance(raw, bytes) or len(raw) > LIMIT:
        raise ValueError("PROJECTION_CATALOG_INVALID")
    try:
        rows = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=_unique)
    except (ValueError, RecursionError):
        raise ValueError("PROJECTION_CATALOG_INVALID") from None
    if not isinstance(rows, list) or not 1 <= len(rows) <= 32:
        raise ValueError("PROJECTION_CATALOG_INVALID")
    outputs, hashes, selectors = {}, {}, set()
    for row in rows:
        if (not isinstance(row, dict) or set(row) not in (FIELDS, FIELDS | {"supersedes"})
                or any(not isinstance(v, str) or not v or v.strip() != v or not v.isprintable()
                       or len(v.encode()) > 1024 for v in row.values())
                or not re.fullmatch(r"[a-zA-Z0-9._-]{1,128}", row["id"])
                or not re.fullmatch("[0-9a-f]{64}", row["sha256"])
                or row["status"] not in ("approved", "proposal")):
            raise ValueError("PROJECTION_CATALOG_INVALID")
        source, name = row["source"], row["id"] + ".md"
        validate_relative_path(source, windows=True)
        validate_relative_path(name, windows=True)
        if re.match(r"^\.project-corpus/(decisions|history|handoff-archive)(/|$)", source, re.I):
            raise ValueError("PROJECTION_SOURCE_INVALID")
        selector = (source, row["marker"])
        if (selector in selectors or name.lower() in outputs
                or hashes.setdefault(source, row["sha256"]) != row["sha256"]):
            raise ValueError("PROJECTION_AMBIGUOUS")
        selectors.add(selector)
        outputs[name.lower()] = name
    return rows, hashes, set(outputs.values())


def _render(row, lines):
    prefix = row["marker"] + " "
    matches = [line[len(prefix):] for line in lines if line == row["marker"] or line.startswith(prefix)]
    if (len(matches) != 1 or not matches[0] or matches[0].strip() != matches[0]
            or not matches[0].isprintable() or len(matches[0].encode()) > 1024):
        raise ValueError("PROJECTION_SELECTOR_INVALID")
    text = (f"# Decision\n- ID: {row['id']}\n- Key: {row['key']}\n- Scope: {row['scope']}\n"
            f"- Value: {matches[0]}\n- Status: {row['status']}\n- Rationale: {row['rationale']}\n")
    if "supersedes" in row:
        text += f"- Supersedes: {row['supersedes']}\n"
    return text.encode()


def verify_projection(backend, raw, authorize):
    """Caller pins the catalog bytes. authorize must enforce recursive directory access."""
    rows, hashes, names = _catalog(raw)
    refs = [DIRECTORY + "/**", *hashes, *(DIRECTORY + "/" + name for name in sorted(names))]
    if authorize(refs) is False:
        raise PermissionError("READ_SCOPE_DENIED")
    snapshots = {}

    def read(ref, limit):
        data = backend.read_bytes(ref, max_bytes=limit)
        observed = backend.stat(ref)
        if observed.sha256 != hashlib.sha256(data).hexdigest():
            raise ValueError("PROJECTION_CHANGED")
        snapshots[ref] = observed
        return data

    try:
        if set(backend.directory_entries(DIRECTORY)) != names:
            raise ValueError("PROJECTION_SET_MISMATCH")
        lines, records = {}, []
        remaining = LIMIT
        for source, expected in hashes.items():
            data = read(source, LIMIT)
            remaining -= len(data)
            if remaining < 0 or snapshots[source].sha256 != expected:
                raise ValueError("PROJECTION_SOURCE_MISMATCH")
            text = data.decode("utf-8-sig").replace("\r\n", "\n")
            if re.search(r"[\r\x00\x85\u2028\u2029]", text):
                raise ValueError("PROJECTION_SOURCE_INVALID")
            lines[source] = text.split("\n")
        for row in rows:
            ref = DIRECTORY + "/" + row["id"] + ".md"
            expected = _render(row, lines[row["source"]])
            if read(ref, 65536) != expected:
                raise ValueError("PROJECTION_CONTENT_MISMATCH")
            records.append((ref, snapshots[ref].sha256, expected))
        result = project(records)
        if result["issues"]:
            raise ValueError("DECISION_UNCERTAIN")
        if result["conflicts"]:
            raise ValueError("DECISION_CONFLICT_STOP_DEPENDENT_WORK")
        if (any(backend.stat(ref) != observed for ref, observed in snapshots.items())
                or set(backend.directory_entries(DIRECTORY)) != names):
            raise ValueError("PROJECTION_CHANGED")
    except (BackendError, OSError, UnicodeError):
        raise ValueError("PROJECTION_READ_FAILED") from None
    return {"ok": True, "authority": "NON_AUTHORITATIVE", "records": len(rows), "sources": len(hashes)}
