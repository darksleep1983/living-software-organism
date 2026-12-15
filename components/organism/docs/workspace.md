# Workspace preview

[По-русски](workspace.ru.md)

Which features depend on a service? Can two proposed edits overlap? The optional workspace commands answer these questions from one local declaration. Existing projects need no migration. LSO never contacts the named hosts, scans their disks or locks an editor.

## Try it from the unified repository

With Node.js 26 or newer, run these commands from the repository root.

```sh
node components/organism/cli.js workspace check components/organism/examples/workspace
node components/organism/cli.js workspace impact catalog components/organism/examples/workspace
node components/organism/cli.js workspace uses reader components/organism/examples/workspace --json
node components/organism/cli.js workspace map components/organism/examples/workspace > workspace-map.html
```

Open the HTML file locally. Choose a node, follow its consumers or dependencies and return to the index. The map shows direct links. It contains no scripts or external assets. The shell redirection creates or replaces the output file.

In the [sample](../examples/workspace/lso.workspace.json), the indexer requires the catalog. The reader uses the indexer for an optional feature. Losing the catalog can affect that feature while the rest of the reader may still work. Confirm the outcome with a functional test.

## Describe your own workspace

Copy the sample to a new `lso.workspace.json` in a directory you control. Do not overwrite an existing manifest. All commands accept the directory as the last positional argument and otherwise use the current directory. With this candidate installed locally, run `npx --offline --no-install lso workspace list` in that directory.

| Field | Contract |
|---|---|
| schemaVersion | Integer 1. Maximum UTF-8 input size 256 KiB. Only the documented fields are accepted. |
| nodes | 1–256 objects. Each has a globally unique id, a host label and a kind of project, service or tool. Set standalone to true only for an intentionally isolated node. |
| links | Up to 1024 objects. Each link has from (consumer), to (resource) and type. Each ordered pair can appear once. No self-links. |
| claims | Optional array of up to 128 proposed edits. Each has owner, node and scope. No external lock service is needed. |

Use lowercase ASCII letters, digits, dots, underscores or hyphens for identifiers and host or owner labels. Start with a letter and use at most 63 characters. Scopes are logical relative paths up to 180 characters using letters, digits, dot, underscore, slash and hyphen. The same file or a parent and child on one node trigger a review across different owners, ignoring ASCII case. A claim is an observation supplied by the caller. It cannot grant access, reserve a file or detect an undeclared edit.

A required link describes a hard dependency. Activation describes a resource used when triggered. Optional describes a feature and fallback describes a secondary route. Traversal keeps a shortest path for each reachable node and condition class. Any optional or fallback step makes the path conditional. Cycles terminate. The path order follows the query direction. The result is a bounded explanation, not every possible path.

## Interpreting results

- `check` reports unlinked nodes and overlapping claims. Declare genuine standalone nodes explicitly.
- `list` shows nodes and links. `impact ID` follows reverse links to consumers. `uses ID` follows forward links to resources.
- `--json` returns structured output for these four commands. A manifest hash identifies the normalized input. `map` writes HTML to standard output.
- Exit codes are 0 for success, 1 for review or invalid workspace data, 2 for usage and 3 for other errors. A successful query does not certify availability, permission to remove anything or recovery.

Keep personal labels, addresses, tokens and real task descriptions out of shared inputs. Both HTML and JSON can reveal topology. Use fictional names for public examples. Keep local manifests and output files outside version control unless explicitly reviewed.
