from __future__ import annotations
import json
import re


def project(data):
    if not data or len(data) > 32 or len({r for r, _, _ in data}) != len(data):
        raise ValueError("DECISION_SOURCES_INVALID")
    records, issues = [], []
    for ref, sha, raw in data:
        if re.match(r"^\.project-corpus/(?:history|handoff-archive)(?:/|$)", ref, re.I):
            raise ValueError("DECISION_HISTORICAL_SOURCE")
        if len(raw) > 65536:
            raise ValueError("DECISION_SOURCE_INVALID")
        fields, invalid = {}, False
        try:
            text = raw.decode("utf-8-sig")
            invalid = bool(re.search(r"\r(?!\n)|[\u0085\u2028\u2029]", text))
            lines = text.replace("\r\n", "\n").split("\n")
        except UnicodeDecodeError:
            issues.append({"source": ref, "sha256": sha, "reason": "INVALID_OR_UNCERTAIN_RECORD"})
            continue
        for line in lines:
            if not re.match(r"-\s*(ID|Key|Scope|Value|Status|Rationale|Supersedes)\s*:", line, re.I):
                continue
            match = re.fullmatch(r"- (ID|Key|Scope|Value|Status|Rationale|Supersedes): (.*)", line)
            if not match or match[1] in fields:
                invalid = True
                continue
            fields[match[1]] = match[2].strip()
        required = ("ID", "Key", "Scope", "Value", "Status", "Rationale")
        if (invalid or any(len(v.encode()) > 1024 for v in fields.values()) or
            any(not fields.get(k) for k in required) or
            not re.fullmatch(r"[A-Za-z0-9._-]+", fields.get("ID", "")) or
            fields.get("Status") not in ("approved", "proposal") or
            ("Supersedes" in fields and not fields["Supersedes"])):
            issues.append({"source": ref, "sha256": sha, "reason": "INVALID_OR_UNCERTAIN_RECORD"})
            continue
        records.append(dict(id=fields["ID"], key=fields["Key"], scope=fields["Scope"],
                            value=fields["Value"], status=fields["Status"], rationale=fields["Rationale"],
                            supersedes=fields.get("Supersedes") or None, source=ref, sha256=sha))
    by_id, replaced = {}, set()
    for r in records:
        if r["id"] in by_id:
            issues.append(dict(source=r["source"], sha256=r["sha256"], reason="DUPLICATE_ID"))
        else:
            by_id[r["id"]] = r
    for r in records:
        if r["status"] != "approved" or not r["supersedes"]:
            continue
        old = by_id.get(r["supersedes"])
        if (not old or old is r or old["status"] != "approved" or old["key"] != r["key"]
            or old["scope"] != r["scope"] or old["id"] in replaced):
            issues.append(dict(source=r["source"], sha256=r["sha256"], reason="INVALID_SUPERSEDES"))
        else:
            replaced.add(old["id"])
    for r in records:
        seen, node = set(), r
        while node and node["status"] == "approved" and node["supersedes"]:
            if node["id"] in seen:
                issues.append(dict(source=r["source"], sha256=r["sha256"], reason="SUPERSEDES_CYCLE"))
                break
            seen.add(node["id"])
            node = by_id.get(node["supersedes"])
    proposals = []
    for r in (r for r in records if r["status"] == "proposal"):
        target = None
        if r["supersedes"]:
            old = by_id.get(r["supersedes"])
            if (not old or old is r or old["status"] != "approved" or old["key"] != r["key"]
                or old["scope"] != r["scope"] or old["id"] in replaced):
                issues.append(dict(source=r["source"], sha256=r["sha256"], reason="INVALID_PROPOSAL_TARGET"))
                continue
            target = dict(id=old["id"], source=old["source"], sha256=old["sha256"])
        proposals.append({**r, "target": target})
    history = [dict(id=r["id"], source=r["source"], sha256=r["sha256"], supersedes=r["supersedes"])
               for r in records if r["status"] == "approved" and r["id"] in replaced]
    candidates = [r for r in records if r["status"] == "approved" and r["id"] not in replaced]
    groups = {}
    for r in candidates:
        groups.setdefault((r["key"], r["scope"]), []).append(r)
    conflicts = [dict(key=g[0]["key"], scope=g[0]["scope"], decisions=g,
                      recommendation="Stop dependent work until the owner resolves this conflict.")
                 for g in groups.values() if len({r["value"] for r in g}) > 1]
    result = dict(authority="NON_AUTHORITATIVE", scope="SELECTED_SOURCES_ONLY",
                  current=[] if issues or conflicts else candidates, proposals=proposals, history=history, conflicts=conflicts, issues=issues)
    if len(json.dumps(result, ensure_ascii=False, separators=(",", ":")).encode()) + 1 > 32768:
        raise ValueError("DECISION_BUDGET_EXCEEDED")
    return result


def decision_section(data, refs):
    indexed = {ref: (ref, sha, raw) for ref, sha, raw in data}
    if len(refs) > 32 or len(set(refs)) != len(refs) or any(ref not in indexed for ref in refs):
        raise ValueError("DECISION_SOURCE_NOT_VERIFIED")
    result = project([indexed[ref] for ref in refs])
    if result["issues"]:
        raise ValueError("DECISION_UNCERTAIN")
    if result["conflicts"]:
        raise ValueError("DECISION_CONFLICT_STOP_DEPENDENT_WORK")
    lines = ["## Current decisions (derived, non-authoritative)", ""]
    for r in result["current"]:
        lines += [f"- {r['id']}: {r['key']} / {r['scope']} = {r['value']}; rationale: {r['rationale']}",
                  f"  Source: {r['source']} SHA-256: {r['sha256']}"]
        if r["supersedes"]:
            lines.append("  Supersedes: " + r["supersedes"])
    text = "\n".join(lines)
    if len(text.encode()) > 8192:
        raise ValueError("DECISION_BUDGET_EXCEEDED")
    return text
