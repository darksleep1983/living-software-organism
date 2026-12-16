# Optional START checks

Use the optional Python runtime from the Project Corpus component with its src directory on PYTHONPATH. Existing START calls keep their output. These checks only read explicitly selected files inside one trusted workspace. They do not discover projects, refresh hashes, or update decisions.

Use the existing external trust grant for corpus.read. The project policy must cover HANDOFF.md, both selected JSON files and every referenced file. The projection also requires recursive read access to .project-corpus/decisions/**. Review permissions before granting access. Replace each placeholder with a real value, using lowercase SHA-256 of the approved file bytes.

```sh
python -m project_corpus.cli handoff start ROOT --project-id PROJECT_ID --trust TRUST_FILE --source .project-corpus/state/view.json=VIEW_SHA --view .project-corpus/state/view.json --source .project-corpus/state/catalog.json=CATALOG_SHA --projection .project-corpus/state/catalog.json --compact
```

Each check is optional. Omit its flag and matching source together. START still needs at least one pinned source. Keep approved hashes separate from the inputs. Computing a new pin from unreviewed content defeats the check.

## VIEW

```json
{"schema":1,"handoff_sha256":"HANDOFF_SHA","reviewed_by":"owner","reason":"Compared summary with both projects","projects":{"api":{"api/STATUS.md":"API_SHA"},"ui":{"ui/HANDOFF.md":"UI_SHA"}}}
```

Paths are workspace-relative. Each project needs at least one required document. Maximum 128 projects and 512 unique files. The root HANDOFF must exist. CURRENT means that the listed bytes match the reviewed snapshot. It cannot prove that the summary is accurate. For REVIEW, inspect each change, restore missing inputs if appropriate, reconcile the summary, then explicitly approve a replacement baseline and its new pin through your existing workflow. No automatic confirmation is available.

## PROJECTION

```json
[{"id":"a","key":"db","scope":"app","status":"approved","rationale":"owner","source":"AGENTS.md","sha256":"SOURCE_SHA","marker":"DB:"}]
```

The source must contain exactly one matching line, here `DB: sqlite`. The catalog selects the value without copying it. Use 1–32 entries, approved or proposal, optionally supersedes. For the example, the entire directory must contain only `.project-corpus/decisions/a.md`, encoded as UTF-8 with LF and a final newline.

```md
# Decision
- ID: a
- Key: db
- Scope: app
- Value: sqlite
- Status: approved
- Rationale: owner
```

If supplied, append `- Supersedes: ID` after Rationale. Missing, extra or altered records and conflicting decisions stop the check. Derived files never become authority.

## CLI

Exit 0 means the selected checks passed. Exit 1 reports REVIEW with changed paths. Exit 2 reports an error on stderr, including denied access, invalid inputs or an integrity failure. Stop dependent work on any nonzero exit. The compact flag replaces per-source hashes with source_paths while keeping the HANDOFF hash and all warnings. Use full output when auditing source hashes.
