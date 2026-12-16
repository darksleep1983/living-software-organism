# Architecture

## Public model

The project owns its rules, decisions and current state. People and AI agents can read the same records across sessions. LSO checks them and reports which recovery inputs it could verify.

![Project Corpus supplies LSO with project records through an adapter. Workspace uses an optional manifest.](assets/architecture.svg)

## Two implementation layers

The bundled adapter reads the project records. LSO Core derives health, history and recovery results from those records. Experimental modules can use these results for tracing, supervision and cleanup planning. The optional Workspace view has its own input.

### Project Corpus

Project Corpus is the durable, Markdown-first project-owned substrate. It is independently usable and does not require LSO or its Node.js package.

The optional Python Runtime remains optional.

### LSO Core

LSO consumes normalized project evidence through an explicit adapter and derives bounded, non-authoritative views. The bundled Project Corpus adapter is the default integration, not a source of semantic authority.

LSO never owns PROJECT, STATUS, policy, Tasks, Reports, source code or Owner decisions.

The stable Node.js implementation lives in `components/organism/src/`. Experimental organ systems and the workspace preview are isolated under `components/organism/experimental/` and exposed only through the explicit `lso.experimental` namespace or the experimental workspace CLI commands. Stable modules do not import experimental code. The CLI entrypoint `cli.js` is a thin composition root; argument handling, command handlers, output formatting and filesystem operations live in small modules under `components/organism/lib/cli/`, which are not part of the programmatic API.

## Everyday continuity versus durable work records

The smallest human-facing continuity is:

```text
AGENTS.md
.project-corpus/state/PROJECT.md
.project-corpus/state/STATUS.md
```

Policy/config files provide machine binding and safety. Tasks, Reports and history are available for durable work records.

LSO itself does not require a Task/Report for every small edit. A project may require them through its own local protocol. They are especially useful for substantial, delegated, risky, resumable or evidence-heavy work.

## Advanced architecture vocabulary

The biological terminology is an internal architecture vocabulary. It maps to ordinary engineering concepts:

| Architecture term | Engineering responsibility |
|---|---|
| Homeostasis | Fresh derived project health |
| Supervised Repair | Frozen repair intent plus independent verification |
| Capability Binding | Explicit eligibility and scope binding |
| Immune Memory | Verified reusable lesson evidence |
| Metabolism | Resource budgets and observations |
| Health History | Change-only longitudinal health observations |
| Recovery Readiness | Evidence about declared recovery inputs |
| Autophagy / Hygiene | Cleanup planning without deletion authority |
| Rebirth Capsule | Bounded reconstruction evidence |
| Nervous System Tracing | Causal evidence tracing |
| Supervision Tree | Declared dependency/parent-child readiness |
| Phenotype | Comparison of declared reproducible properties |

These names remain in stable APIs where already public. The CLI and first-contact documentation use plain language first.

## Supported modes

1. **Project Corpus only**: durable project identity and continuity, no organism runtime required.
2. **LSO with another adapter**: health/recovery contracts over another explicit project-owned substrate.
3. **Project Corpus + LSO**: the bundled complete stack.

## Workspace preview (experimental, unversioned)

A read-only CLI projection over an explicit manifest connects logical project, tool and service IDs. Cross-host links are declarations. Only the manifest is read. No remote authority, runtime health, locking or recovery evidence is inferred from it. This optional view adds no required Project Corpus files and does not change stable LSO contracts. See the [workspace guide](../components/organism/docs/workspace.md).

## Version boundaries

- Source candidate: `living-software-organism@0.1.0-rc.11` (publication is separate)
- Accepted LSO architecture: v0.1-v0.7
- Experimental Organ Systems: unversioned
- Project Corpus: Protocol 2.0
- Optional Project Corpus Runtime: 2.2.0

Package version, architecture version and Project Corpus protocol/runtime versions are separate dimensions.

## Authority and safety boundary

Derived health, readiness, recovery, history, traces, capsules and property comparisons are evidence. They cannot authorize repair execution, shell execution, restore/overwrite, deletion, provider switching, billing, publication or canonical-state mutation.

LSO intentionally separates evidence from authority.
