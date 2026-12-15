# Living Software Organism - repository protocol

This repository contains the unified Living Software Organism stack.

## Architecture boundary

Project Corpus is the durable project-owned substrate for identity, continuity, authority and context. It remains independently usable.

The organism component derives bounded health, supervised repair, recovery, history and experimental organ-system evidence through explicit adapters. It never becomes semantic authority over Project Corpus or a consuming project.

The software project is the durable organism. AI models, providers and executors are replaceable temporary organs.

## Authority order

1. System/developer instructions and the explicit current Owner request.
2. This AGENTS.md for repository workflow and safety.
3. Local ignored .project-corpus/state/PROJECT.md and STATUS.md for repository-maintenance continuity.
4. The exact active local Task and its referenced Reports.
5. Public component contracts, source, tests and documentation.
6. Fresh filesystem, Git, runtime and test evidence for mutable facts.

Reports and executor summaries are claims until checked against direct evidence.

## Distribution for agents

Download a source ZIP from GitHub Releases or clone this repository. Read the target project's own instructions before changing it.

1. Check Node.js 26+ and confirm the source root and the existing target project path. Source execution needs no dependency installation.
2. Run `node components/organism/cli.js init YOUR_PROJECT_PATH --dry-run` from the source root. Replace the placeholder with the actual path and review the proposed files.
3. Only when initialization is authorized, repeat with `--yes` in place of `--dry-run`. Run `node components/organism/cli.js doctor YOUR_PROJECT_PATH` and report any remaining findings.
4. For an optional offline install use the verified GitHub release archive in [the quick start](docs/getting-started.md). Keep distribution on GitHub. Run `npm test` and `npm run check` for repository changes.

## START

Before substantive work:

1. confirm this exact repository root and local Git top-level;
2. read this file and local ignored PROJECT, STATUS, policy and active Task in full;
3. identify which component owns the requested responsibility;
4. read relevant component contracts/source/tests in full;
5. fresh-check Git status and task-relevant runtime/test evidence.

Do not infer publication authority from local implementation authority.

## Component ownership

- components/project-corpus owns Project Corpus Protocol, optional Python Runtime, templates, docs and component release history.
- components/organism owns LSO stable v0.1-v0.7 contracts and experimental unversioned Organ Systems.
- root docs and examples own the integration story and monorepo developer experience.
- Project Corpus and organism versioning remain separate unless the Owner explicitly changes that architecture.

## Safety

Derived health, repair intent, readiness, traces, capsules, history and phenotype are evidence only.

No implicit shell, network listener, background polling, deletion, live restore, automatic repair/dispatch, provider switching, billing or publication authority is allowed.

Path-sensitive organism operations remain confined to an explicit project root and fail closed on traversal and link/reparse ambiguity.

## Git

- Work only in this exact repository.
- Check top-level, HEAD, status and complete task diff before staging.
- Stage only exact reviewed files. Do not use blanket add.
- Local commits require an Owner-authorized Task.
- Push, remote creation, tag, release, registry publication, repository archive/delete and settings changes require separate explicit Owner authority.
- Local .project-corpus continuity is root-only and ignored by product Git.
- Nested .project-corpus directories inside the Project Corpus component are public templates/fixtures and must remain versioned.

## Licensing

The umbrella repository and organism layer are MIT-licensed under the root LICENSE; the organism package also carries its MIT component license.

The embedded Project Corpus component retains its own MIT license and attribution. Licensing does not grant publication authority: push, tags, releases and registry publication remain separately Owner-controlled under the Git gates above.

## CLOSE

Fresh-check Git, tests and active continuity. Record direct evidence, current blockers and one exact next action. If no work remains, set local lifecycle PAUSED, Active Task NONE and next action NONE. Publication is never implied by CLOSE.

## Local maintenance and evidence hygiene

- Read optional owner-approved local maintenance instructions under the ignored
  root .project-corpus/state/local-maintenance.md file when present. They apply only to this checkout
  and never grant publication or wider authority.
- Replace superseded current facts in STATUS; preserve earlier evidence in
  scoped history or reports. Keep instructions concise and do not duplicate
  project-specific rules globally. Fresh observations resolve factual drift,
  not permission conflicts.
- During changed work, checkpoint verified progress using the project's own
  continuity mechanism. At task completion or handoff, perform its CLOSE before
  the final report. Preserve partial or blocked outcomes; no implied Git action.
- Separate structural consistency, configuration, running process, functional
  acceptance and recovery evidence. Record exact checks and unrun scenarios.
  A report or a structural PASS is not independent functional acceptance.
- Keep local handoffs, machine paths, credentials and operational history out
  of public diffs and packages. Review the complete scoped diff and release
  artifacts before any separately authorized publication.
