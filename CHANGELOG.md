# Changelog

## 0.1.0-rc.11 — 2026-12-16

- The optional Project Corpus Python runtime now checks selected inputs at `handoff start`. Existing commands keep their previous output.
- `--projection` verifies decision files against a pinned catalog and their original sources. Missing, unexpected, altered or conflicting records stop the check.
- `--view` checks a reviewed workspace snapshot against the root HANDOFF and required project files. Changes trigger REVIEW. The command never refreshes the snapshot automatically.
- `--compact` keeps paths, the HANDOFF hash and review findings while omitting individual source hashes. The checks use existing permissions and reject unsafe paths, including directory links and Windows junctions.

[Examples and exit codes](docs/start-checks.md)

## 0.1.0-rc.10 — 2026-12-16

- Adds a bounded read-only projection of owner-selected structured decisions with provenance, explicit supersession history, proposals and conflict reporting. Comparisons are literal and do not resolve conflicts.
- Adds optional Project Corpus START, checkpoint, CLOSE and archive verification with explicit capability grants, source hashes and checked archival of previous HANDOFF bytes.
- Checkpoint and CLOSE use cooperative locking; the HANDOFF archive is not a full project backup. Restoration remains separately authorized.
- LSO architecture remains v0.1-v0.7; Project Corpus remains independently usable, Protocol 2.0, optional Runtime 2.2.0.

## 0.1.0-rc.9 — 2026-12-15

Release candidate 0.1.0-rc.9. This entry describes the candidate prepared from the previous 0.1.0-rc.8 tree; publication is a separate owner-controlled step.

### Highlights

- **Clearer component boundaries.** Stable library contracts stay in `components/organism/src/`. Experimental organ systems and the read-only workspace preview now live in `components/organism/experimental/`. Stable modules do not import experimental code; `lso.experimental` and the workspace CLI remain available for compatibility.
- **Simpler CLI internals.** `cli.js` is a thin entrypoint. Argument parsing, command handlers, output formatting and filesystem operations live in small modules under `lib/cli/`. The public commands, options, exit codes and JSON fields are unchanged.

### Fixes

- Repository verification selects a compatible Python 3.11+ interpreter automatically: `PYTHON` from the environment, then `python3`, `python`, and on Windows `py -3`. When no compatible interpreter is found, it reports every attempt and how to fix the environment.
- GitHub Actions no longer runs duplicate checks when a branch and its tag are pushed. Tag pushes do not start a second copy of branch checks; `pull_request` and manual `workflow_dispatch` runs remain available, and concurrency cancels superseded pull-request and topic-branch runs without cancelling `main`.
- The privacy commit check now supports manual `workflow_dispatch` runs by checking `GITHUB_SHA` with the same full-history author, committer, message and secret-pattern rules used for `push` and `pull_request`.
- CLI errors with uppercase domain codes such as `SUBSTRATE_NOT_READY` now return that code and exit status 1 instead of an `INTERNAL_ERROR` with status 3.
- `init` transliterates Cyrillic directory names into readable project identifiers; existing project identifiers are never migrated automatically.

### Documentation and verification

- English and Russian guides are synchronized. The new [five-minute walkthrough](docs/handoff-walkthrough.md) shows a project handoff between two independent agents, including the allowed `STATUS.md` metadata values and the rule for `ACTIVE` tasks.
- Public documentation refers only to GitHub Releases source archives as the distribution channel. Automated repository checks scan every public Markdown file for unsupported installation references, internal paths, private data and secrets; both package manifests stay private and expose no publish scripts.
- The default test runner discovers all new JavaScript regression tests: Python selection, CI workflow rules, documentation structure and links, agent handoff workflow, and architecture boundaries.

### Compatibility

- Package version: `0.1.0-rc.9`. Accepted LSO architecture remains v0.1-v0.7; experimental Organ Systems remain unversioned. Project Corpus remains Protocol 2.0 with optional Python Runtime 2.2.0 and is unchanged in this candidate.
- Stable public namespaces, CLI commands and options, and JSON contracts keep their existing names and structure. Undocumented deep imports `src/experimental.js` and `src/workspace.js` moved to `experimental/index.js` and `experimental/workspace.js`; use `lso.experimental` or the CLI instead.
- No runtime dependencies were added. The full Linux and Windows verification, including a clean source ZIP run, is recorded in the local project report for the owner.
