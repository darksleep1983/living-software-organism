# Structured decisions

Select sources explicitly with the project owner. An `approved` status only represents an owner-selected source; it is not proof of approval or completeness. The read-only command checks the given files and SHA-256 values, compares structured values literally, reports conflicts to the owner, and never modifies sources. Free text is not semantically analysed. Omitted sources may contain newer decisions; this is a projection of the selected set only. Archive and history folders cannot supply active decisions.

Example approved `decisions/database.md`:

```md
# Database decision
- ID: db-v1
- Key: database
- Scope: application
- Value: SQLite
- Status: approved
- Rationale: Owner approved the local deployment.
```

A proposal may refer to a currently approved decision without replacing it:

```md
# Proposal
- ID: db-proposal
- Key: database
- Scope: application
- Value: PostgreSQL
- Status: proposal
- Rationale: Evaluate concurrent writes.
- Supersedes: db-v1
```

If the owner approves a replacement, record a new approved decision with the same key and scope and `Supersedes: db-v1`; include the predecessor and the replacement in the input to show the history. A proposal does not replace anything.

Get hashes with `sha256sum decisions/database.md` on Linux or `(Get-FileHash decisions/database.md -Algorithm SHA256).Hash.ToLower()` in PowerShell. Substitute the actual lowercase hashes:

```sh
node components/organism/cli.js decisions /absolute/project decisions/database.md=SHA256 decisions/proposal.md=SHA256
```

See [HANDOFF](../components/project-corpus/docs/handoff.md) for using decisions in checkpoint and CLOSE.

[Optional START checks](start-checks.md)
