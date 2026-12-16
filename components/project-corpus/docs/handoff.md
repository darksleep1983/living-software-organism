# Explicit HANDOFF snapshots

The optional Runtime offers `project-corpus handoff start|checkpoint|close|verify`. START reads the listed sources and returns checked hashes and current HANDOFF mode and hash; checkpoint writes a resumable HANDOFF using the same verified archive as CLOSE; they do not detect a chat ending or change lifecycle authority. Give the project root and `--project-id ID`. For each source provide `--source RELATIVE_PATH=SHA256`. CLOSE and checkpoint require an externally stored owner grant passed as `--trust PATH`, a policy that explicitly allows the chosen capability (`handoff.close` for CLOSE, `handoff.checkpoint` for checkpoint), an owner grant whose capability ceiling includes that capability, CLI transport, and explicit policy scopes: read scopes for every selected source, HANDOFF and archive, and write scopes covering `HANDOFF.md`, `.project-corpus/handoff-archive/**` and `.project-corpus/audit/**`. Existing policy profiles do not enable this capability automatically. Create a new grant only after approving the policy and its scopes. CLOSE additionally requires `--expected-sha256 HASH` (or `ABSENT` for the first file), `--authorize-project ID --authorize-operation close`. It builds HANDOFF from the exact selected UTF-8 source bytes, so select only material appropriate to copy there. It archives the previous bytes with project, UTC date, size and digest under `.project-corpus/handoff-archive`, verifies the copy and replaces HANDOFF atomically. VERIFY is read-only and requires the root, project ID and grant. A malformed or incomplete archive blocks subsequent CLOSE; investigate it manually.

The writer lock coordinates this mechanism's writers only; other programs must cooperate. As with ordinary filesystem operations, a concurrent non-cooperating writer can race the final check. A crash can leave an incomplete archive or temporary stage that requires owner investigation. This archive covers HANDOFF only; it is not a backup of the project. Restoration, deletion and publication require separate permission. Existing projects do not need to use this feature.

To include a compact current decision projection, add `--decision-source RELATIVE_PATH` for each structured decision; each must also be present in `--source` with its expected hash. At most 32 records and 8 KiB of projection are accepted. Invalid or conflicting records stop CLOSE; resolve them in project authority first. Proposals and explicitly replaced decisions are excluded from the projection. Only the decision projection and provenance are copied for decision sources; non-decision sources are included in full.

Before publishing HANDOFF, CLOSE creates a verified audit intent in `.project-corpus/audit/`. The intent records expected old and new hashes and sources; it does not assert publication succeeded. Compare the target hash to the receipt after an interruption. Neither the audit nor the archive authorizes restore.

For example, after owner approval, select the `SAFE_EDIT` profile and add `corpus.read`, `handoff.checkpoint`, and `handoff.close` to policy capabilities and authorize the relevant scopes. A minimal scope example is:

```toml
[scopes]
read = [".project-corpus/state/**", "HANDOFF.md", ".project-corpus/handoff-archive/**"]
write = ["HANDOFF.md", ".project-corpus/handoff-archive/**", ".project-corpus/audit/**"]

[requirements]
expected_hash = true
verified_readback = true
audit_receipt = true
```

With a valid V2 project named `example-project`, create a grant outside the project and use the exact SHA-256 printed by your hash tool:

```sh
project-corpus trust create /projects/example --trust /owner/example.toml --allow corpus.read --allow handoff.checkpoint --allow handoff.close --transport cli
project-corpus handoff start /projects/example --project-id example-project --trust /owner/example.toml --source .project-corpus/state/STATUS.md=SHA256
project-corpus handoff checkpoint /projects/example --project-id example-project --trust /owner/example.toml --source .project-corpus/state/STATUS.md=SHA256 --expected-sha256 ABSENT --authorize-project example-project --authorize-operation checkpoint
project-corpus handoff verify /projects/example --project-id example-project --trust /owner/example.toml
```

Replace `SHA256` with the actual 64 lowercase hex digits. For CLOSE use the fresh HANDOFF hash returned by START and replace `checkpoint` with `close` in the command and `--authorize-operation close`; all other arguments stay the same. Each operation requires its own explicit policy capability and grant; checkpoint does not require the close capability. This mechanism does not interpret free text semantically: structured comparisons are literal and the supplied list is not proof that every project decision was included.
