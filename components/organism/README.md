# Living Software Organism

**AI agents change. Your project remembers.**

Leave the next developer or AI agent a clear starting point. Keep decisions and the next step in Markdown alongside your code. LSO checks those records and helps you see where to pick up.

[Русская версия](README.ru.md) · [Five-minute walkthrough](../../docs/handoff-walkthrough.md) · [Workspace demo](docs/workspace.md) · [API](docs/api.md)

## Start here

On Windows and Linux, all you need is **Node.js 26 or newer**. Choose a version on [GitHub Releases](https://github.com/darksleep1983/living-software-organism/releases) and download **Source code (zip)**. Extract the archive or clone the repository.

Open a terminal in the folder containing `AGENTS.md`. Replace `YOUR_PROJECT_PATH` with the path to your existing project. Quote paths that contain spaces. The first command only previews the changes.

```sh
node components/organism/cli.js init YOUR_PROJECT_PATH --dry-run
```

If the plan looks right, create the files and check the result.

```sh
node components/organism/cli.js init YOUR_PROJECT_PATH --yes
node components/organism/cli.js doctor YOUR_PROJECT_PATH
```

Fill in the project description and record where you left off. The `doctor` command checks that your records agree. Run your application tests separately.

[Run the CLI from a GitHub archive](https://github.com/darksleep1983/living-software-organism/blob/main/docs/getting-started.md) · [Five-minute two-agent walkthrough](../../docs/handoff-walkthrough.md)

For example, record that offline search works with a populated index and that the empty-index case still needs a test. The next agent can start with that test.

## Minimal continuity

With the bundled Project Corpus V2 adapter, the primary human-readable files are:

```text
AGENTS.md
.project-corpus/state/PROJECT.md
.project-corpus/state/STATUS.md
```

A small policy file and `lso.config.json` bind the tooling.

Tasks/Reports are available for durable work records. LSO itself does not require one for every trivial edit; use them when the project's local protocol requires them or when work is substantial, delegated, risky, resumable or needs durable evidence.

## CLI

Useful first commands:

```sh
node components/organism/cli.js doctor YOUR_PROJECT_PATH
node components/organism/cli.js status YOUR_PROJECT_PATH
node components/organism/cli.js context YOUR_PROJECT_PATH --json
node components/organism/cli.js recover plan YOUR_PROJECT_PATH
node components/organism/cli.js recover rehearse YOUR_PROJECT_PATH
```

The CLI is read-only by default. `init` creates only the explicitly shown bootstrap paths after confirmation. Recovery rehearsal writes isolated evidence under the configured runtime and never authorizes live restore.

## Multiple projects in one workspace

The experimental Workspace preview reads a local manifest, traces the impact of a dependency change, flags overlapping edit proposals and renders a navigable offline map. The [walkthrough](docs/workspace.md) uses a fictional two-host example. No network connection is needed.

## Programmatic API

Stable public namespaces are:

- `homeostasis`
- `repair`
- `capabilities`
- `immune`
- `metabolism`
- `history`
- `recovery`

The unversioned `experimental` namespace (`lso.experimental`) and the workspace preview remain available for compatibility, but are outside the stable v0.1-v0.7 contracts and may change. Their implementation is isolated under `experimental/`; stable modules do not import it. CLI internals under `lib/cli/` are not part of the programmatic API.

Those names are architecture vocabulary, not onboarding requirements.

Plain-language mapping:

| Namespace / term | Meaning |
|---|---|
| `homeostasis` | Project health |
| `repair` | Supervised repair intent and verification |
| `capabilities` | Explicit capability eligibility and binding |
| `immune` | Verified reusable lessons |
| `metabolism` | Resource budgets and observations |
| `history` | Change-only health history |
| `recovery` | Recovery readiness and isolated rehearsal |
| experimental hygiene/autophagy | Cleanup planning |
| capsule | Bounded reconstruction evidence |
| trace | Causal evidence tracing |
| phenotype | Declared property comparison |

See [the API guide](docs/api.md) for exact signatures.

## Architecture and maturity

The software project is the durable system. Models, providers and executors are replaceable.

Accepted architecture remains v0.1-v0.7. Experimental Organ Systems remain unversioned and include recovery dependency declarations, reconstruction evidence, readiness, tracing, hygiene, supervision and reproducible-property comparison.

This is still a prerelease product. Do not infer broad compatibility, whole-application recovery, fresh-machine reconstruction or bitwise reproducibility from local checks.

## Project Corpus relationship

Project Corpus is an optional, independently usable Markdown-first identity/continuity substrate. LSO consumes it through a small reference adapter. Another explicit adapter can provide equivalent normalized project evidence.

The core does not require a database, an AI provider or the optional Project Corpus Python Runtime.

## Development

```sh
node --test test/*.test.js
node examples/smoke.js
node scripts/check.js
```

From the unified repository root, `node tools/verify.js` runs all JavaScript tests, the bundled Project Corpus Python tests, the smoke demos and repository checks. It selects a compatible Python 3.11+ interpreter automatically; see the [quick start](../../docs/getting-started.md#repository-verification).

Generated evidence belongs under the configured project-local runtime directory, default `.lso-runtime`.

## What LSO does not do

LSO does not autonomously repair or dispatch work. It does not execute arbitrary shell commands, poll in the background, start a daemon, delete project files, back up or restore live state, overwrite canonical files, switch providers, purchase services or publish externally.

Recovery readiness is evidence, not permission.

Further reading: [architecture](docs/architecture.md), [safety](docs/safety.md), [Project Corpus integration](docs/project-corpus.md), [recovery](docs/recovery.md), [experimental systems](docs/experimental.md), and [API](docs/api.md).

LSO is licensed under the MIT License. See [LICENSE](LICENSE).
