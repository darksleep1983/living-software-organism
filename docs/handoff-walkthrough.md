# Five-minute walkthrough: hand off a project between two AI agents

This walkthrough uses a throwaway fictional project named `notes-reader`. You do not need application code or an AI account. You will create the project records, leave a decision in them, and let a second agent continue from the files alone.

Run every command from the root of the extracted Living Software Organism source. The CLI path is relative to that root. On Windows, use PowerShell with the same commands; quote paths that contain spaces.

## 1. Initialize a scratch project

Create an empty directory next to your source checkout, then preview and apply initialization:

```sh
mkdir notes-reader
node components/organism/cli.js init notes-reader --dry-run
node components/organism/cli.js init notes-reader --yes
node components/organism/cli.js doctor notes-reader
```

The dry run ends with `Result: NOT_APPLIED` and writes nothing. The apply step ends with `INITIALIZED`. The doctor report should show `Project identity: HEALTHY`, `Health: STABLE` and `Recovery evidence: READY`.

The generated `PROJECT.md` still contains template placeholders; for real work, replace its Objective and Invariants with the actual purpose and constraints. `doctor` validates structure, not whether the prose is meaningful.

The extracted source archive has no `.git` directory. The root `AGENTS.md` of the LSO source is a maintainer protocol for changing LSO itself; for this walkthrough, follow `notes-reader/AGENTS.md` when changing the scratch project.

Those labels mean the declared project records agree with each other. They do not mean an application exists, was tested or can be fully reconstructed. See [checks and limits](../README.md#checks-and-limits).

## 2. Agent A records what the next session needs

Open `notes-reader/.project-corpus/state/STATUS.md` in any editor. Keep its metadata header unchanged and edit the body under Current Verified Baseline and Exact Next Action; leave the other sections in place. For example:

```markdown
## Current Verified Baseline

The reader will search a local offline index. No application code exists yet.

## Blockers

NONE

## Evidence References

NONE

## Exact Next Action

Implement the smallest reader with local search, then verify a first launch with an empty index.
```

For this scratch demo you can leave the metadata header unchanged. If you do edit it, use the documented vocabulary: `Lifecycle-Status` is `ACTIVE`, `PAUSED`, `BLOCKED` or `COMPLETE`; `Active-Task-ID` is `NONE` or a lowercase task identifier whose file exists at `.project-corpus/tasks/<id>.md`; `Last-Verified-At` is `UNVERIFIED` or a UTC timestamp such as `2026-12-15T12:00:00Z`; `Evidence-Class` is `OBSERVED`, `DOCUMENTED`, `INFERRED` or `UNVERIFIED`. When `Lifecycle-Status` is `ACTIVE`, `Exact Next Action` must not be `NONE`.

Run `node components/organism/cli.js doctor notes-reader` again. It remains `STABLE` because the file structure and project identity still agree. This is the whole memory mechanism: a person or an agent updates plain Markdown beside the code. LSO does not read chats or edit these files for you.

You can inspect the pointers an agent receives:

```sh
node components/organism/cli.js context notes-reader --json
```

The output names `AGENTS.md`, `PROJECT.md`, `STATUS.md` and the policy file, with SHA-256 fingerprints. It is an index, not a replacement for reading those files.

## 3. Hand off to Agent B in a separate session

Open a fresh chat with a different agent provider or model. Do not paste the previous conversation. Give the agent access to the same repository and project folder, then send a short prompt based on project-owned files:

> You are taking over the project at `notes-reader`. Read `AGENTS.md`, `.project-corpus/state/PROJECT.md` and `.project-corpus/state/STATUS.md` in full. From the Living Software Organism source root, run `node components/organism/cli.js context notes-reader --json` and `node components/organism/cli.js doctor notes-reader`. Check the current files yourself, then continue with the Exact Next Action in STATUS. Record what you actually verified and what remains next. Do not claim checks you did not run.

The second agent now has the same starting point as the first one: the rules, the purpose, the decision and the exact next test are in the project, independent of the model or chat history.

A useful outcome is concrete, not theatrical. If the reader is not implemented yet, Agent B records that the empty-index check could not run, adds the implementation step it actually completed and leaves the next verification explicit. If the records later contradict each other, `doctor` reports the finding and exits non-zero instead of repairing anything.

## 4. Where to go next

- [Getting started](getting-started.md): everyday commands, recovery evidence and version boundaries.
- [CLI and agent workflow](productization.md): how to keep STATUS current without turning every edit into paperwork.
- [Architecture](architecture.md): Project Corpus, LSO Core and experimental previews.
- [Project Corpus integration](../components/organism/docs/project-corpus.md): use the records without the Node.js layer.

To remove the scratch project, delete the `notes-reader` directory you created. LSO created no background service and no state outside the project and the source runtime directory.
