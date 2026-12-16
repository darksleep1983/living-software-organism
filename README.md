![Living Software Organism](docs/assets/banner.svg)

# AI agents change. Your project remembers.

[Русская версия](README.ru.md) · [Quick start](docs/getting-started.md) · [Five-minute walkthrough](docs/handoff-walkthrough.md) · [Workspace demo](components/organism/docs/workspace.md) · [Architecture](docs/architecture.md) · [Changelog](CHANGELOG.md)

**Living Software Organism (LSO)** helps you pick up where you left off when you switch AI coding agents. Your project keeps its rules, decisions and next step in plain Markdown. A local command checks whether those records agree.

## One project, two sessions

Imagine you're building a reader with offline search. You finish one session in Codex and open the next in Claude.

**Before you leave**, you or your agent update `.project-corpus/state/STATUS.md`. A useful handoff can be this short.

> **Decision** — Keep search available offline. Use the local index.
>
> **Verified** — Search works with a populated index and no network.
>
> **Next** — Test the first launch with an empty index.

**When you return**, give the next agent access to the same project and ask it to read `AGENTS.md`, `PROJECT.md` and `STATUS.md`, check the current files and try the empty-index case. It can start with a specific test, even in a fresh chat.

You choose what to record. LSO doesn't read your chats or update the handoff automatically.

For a concrete copy-paste tour with commands and a prompt for the second agent, see the [five-minute walkthrough](docs/handoff-walkthrough.md).

## Try it in your project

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

[Run the CLI from a GitHub archive](docs/getting-started.md)

## Explore a workspace

**What depends on `catalog`?** In this [fictional workspace](components/organism/examples/workspace/lso.workspace.json), each arrow points from a consumer to a resource it uses.

![Reader optionally uses indexer and can launch preview. Indexer requires catalog. Preview uses catalog as a fallback. Notes stands alone.](docs/assets/workspace.svg)

<details>
<summary><strong>See what a catalog outage could affect</strong></summary>

The indexer requires the catalog. The reader uses the indexer for an optional feature, so test that feature first. Preview uses the catalog as a fallback. Notes has no declared dependencies.

The map shows what you declared. It cannot tell whether a service is currently running.

</details>

Run these commands from the repository root with Node.js 26+. You don't need to install LSO.

```sh
node components/organism/cli.js workspace impact catalog components/organism/examples/workspace
node components/organism/cli.js workspace map components/organism/examples/workspace > workspace-map.html
```

Open `workspace-map.html` in your browser. Select **catalog**, follow **indexer**, then **reader** to trace the dependency back to the app. The map works offline. Choose a different output filename if you want to keep an existing map.

The [Workspace preview](components/organism/docs/workspace.md) also flags overlapping edits that people or agents declare in the same manifest. It doesn't lock files or connect to other machines.

## How it fits together

![Project Corpus supplies project records to LSO through an adapter. Workspace reads a separate, optional manifest.](docs/assets/architecture.svg)

[Project Corpus](components/project-corpus/README.md) is the project's memory. It works on its own. In the bundled setup, LSO reads those records through an adapter. Workspace takes its dependencies from a separate file.

| What you want to know | Where to look |
| --- | --- |
| What rules apply here? | `AGENTS.md` |
| What are we building and what must stay true? | `.project-corpus/state/PROJECT.md` |
| What did we check and what's next? | `.project-corpus/state/STATUS.md` |
| Where should an agent start reading? | `node components/organism/cli.js context YOUR_PROJECT_PATH --json` |
| Do the project records agree? | `node components/organism/cli.js doctor YOUR_PROJECT_PATH` |
| Which recovery inputs are missing? | `node components/organism/cli.js recover plan YOUR_PROJECT_PATH` |

For longer work, keep task descriptions and verification reports when the project calls for them. The [agent workflow](docs/productization.md) covers the policy and configuration files.

## Checks and limits

`node components/organism/cli.js recover rehearse YOUR_PROJECT_PATH` checks the declared recovery inputs in isolation. It leaves the live project in place. A successful rehearsal covers only the declared inputs.

LSO doesn't run a background service, repair code on its own, switch providers or publish anything. The explicit `lso origin verify` command contacts the configured Git origin. See [safety](components/organism/docs/safety.md) and [recovery](components/organism/docs/recovery.md).

<details>
<summary><strong>Run repository checks</strong></summary>

See the [quick start](docs/getting-started.md) for running the source archive.

Run the following checks at the repository root. The full suite also runs Python tests for Project Corpus and needs Python 3.11 or newer. `node tools/verify.js` automatically selects a compatible `PYTHON`, `python3`, `python` or, on Windows, `py -3`.

```sh
node tools/verify.js
node tools/check.js
node components/organism/examples/productization-demo.js
```

The [architecture guide](docs/architecture.md) covers LSO v0.1–v0.7 and the experimental systems. [Project Corpus](components/project-corpus/README.md) uses Protocol 2.0 and offers an optional Python Runtime 2.2.0. See the [API reference](components/organism/docs/api.md) for programmatic use.

</details>

## License

Living Software Organism uses the [MIT License](LICENSE). Project Corpus retains its own MIT license and attribution. See [licensing details](LICENSING.md).

[Structured decisions](docs/decisions.md) · [HANDOFF](components/project-corpus/docs/handoff.md)
