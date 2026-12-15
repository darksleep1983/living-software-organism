# Getting started

Living Software Organism (LSO) keeps project-owned continuity and gives you read-only health and recovery evidence that can survive a switch between AI agents.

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

The CLI requires neither Python nor an npm account. Project Corpus works independently. For multiple projects, see the [Workspace preview](../components/organism/docs/workspace.md).

In the examples below, `lso` is shorthand for `node components/organism/cli.js` from the source root. Supply your project path as shown above. Initialization leaves compatible existing records intact and does not install dependencies, run project scripts or create commits.

## What gets added

For a project that does not already have Project Corpus V2, `init` creates the minimal continuity substrate:

```text
AGENTS.md
.project-corpus/state/PROJECT.md
.project-corpus/state/STATUS.md
.project-corpus/policy.toml
.project-corpus/tasks/
.project-corpus/reports/
.project-corpus/history/
lso.config.json
```

The three human-readable files you normally care about first are `AGENTS.md`, `PROJECT.md`, and `STATUS.md`.

The policy and config files bind the tooling safely. Empty Tasks/Reports/history directories are continuity locations, not paperwork quotas.

## Everyday workflow

For small day-to-day work:

1. Keep `AGENTS.md`, `PROJECT.md`, and `STATUS.md` accurate.
2. Let the agent read those files before acting.
3. Use a Task/Report only when the local project protocol requires it or when work is substantial, delegated, risky, resumable across sessions, or needs durable evidence.
4. Run `node components/organism/cli.js doctor YOUR_PROJECT_PATH` or `node components/organism/cli.js status YOUR_PROJECT_PATH` when you want a fresh consistency check.

LSO does not require a Task/Report for every trivial edit.

## Main commands

### Everyday

- `lso doctor [path] [--json]` checks project identity, continuity, health and recovery readiness. It writes nothing.
- `lso status [path] [--json]` gives a compact read-only snapshot.
- `lso context [path] --json` gives an agent bounded pointers and evidence. It never replaces reading the actual project authority.
- `lso findings [path] [--json]` shows current proposal-only findings.

### Recovery evidence

- `lso recover plan [path] [--json]` shows verified local inputs, missing items and unproven prerequisites. It executes nothing.
- `lso recover deps [path] [--json]` shows declared recovery dependencies.
- `lso recover rehearse [path] [--json]` performs an isolated rehearsal and always preserves `restore_authorized: false`.
- `lso origin verify [path] --remote <https-or-ssh-git-url> --commit <40-hex> --file <tracked-path>` performs an explicit bounded Git fetch into owned temporary storage and verifies exact declared source bytes.

A successful origin check proves source reacquisition only for the declared files at that URL/commit and time. It does not prove secrets, toolchains, services, data, deployment state or whole-application reconstruction.

## Plain terms first

You can use LSO without learning the biological vocabulary.

- Project identity: what this project is and what rules apply.
- Current state: what is true now and what work is active.
- Health: whether those declarations agree with fresh evidence.
- Recovery evidence: what can actually be verified about the declared project substrate.

Advanced architecture terms such as Homeostasis, Immune Memory, Metabolism, Autophagy and Rebirth Capsule are documented in [architecture](architecture.md). Stable JSON/API names remain unchanged.

## Existing Project Corpus projects

If the project already has a compatible Project Corpus V2 layout, `lso init` adds only the missing LSO configuration. Partial or incompatible Corpus state fails closed rather than being overwritten.

If all you need is durable identity/current-state handoff, Project Corpus can still be used by itself. LSO is optional.

## Optional local installation

Download the CLI `.tgz` and `SHA256SUMS` from **Assets** in the same [GitHub release](https://github.com/darksleep1983/living-software-organism/releases/tag/v0.1.0-rc.7). Save both files in a new empty directory and open a terminal there. Check the archive with Node.js.

```sh
node -e "const fs=require('node:fs'),f='living-software-organism-0.1.0-rc.7.tgz',h=require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');require('node:assert/strict').equal(fs.readFileSync('SHA256SUMS','utf8').trim(),h+'  '+f);console.log('OK')"
```

Continue only if the result is `OK`. Installing in a separate folder keeps your application's dependencies intact. Replace `YOUR_PROJECT_PATH` with an absolute path to the project.

```sh
npm install --offline --ignore-scripts --no-audit --no-fund --no-save ./living-software-organism-0.1.0-rc.7.tgz
npx --offline --no-install lso init YOUR_PROJECT_PATH --dry-run
```

To build your own archive, run `npm pack ./components/organism --offline --ignore-scripts` from the source root. Move the result to a separate folder and use its filename in the install command. The published checksum applies only to the downloaded archive. The `private` flag prevents accidental publication to the npm registry.

## Repository verification

From the repository root:

```sh
npm test
npm run check
npm run demo
npm run pack:organism
```

## Version and safety boundaries

Package version is `0.1.0-rc.7`. Accepted LSO architecture remains v0.1-v0.7. Experimental Organ Systems remain unversioned. Project Corpus remains Protocol 2.0 with optional Runtime 2.2.0.

LSO does not autonomously repair, execute arbitrary shell commands, poll in the background, delete project files, perform live restore, switch providers, spend money or publish. `doctor` never fetches from the network.

See [CLI and agent workflow](productization.md), [architecture](architecture.md), [API](../components/organism/docs/api.md), and [safety](../components/organism/docs/safety.md).
