# Optional structured decisions

A project may store one decision per Markdown file. The owner selects the sources; the files remain the authority. Use exactly one line for each field: `- ID: ...`, `- Key: ...`, `- Scope: ...`, `- Value: ...`, `- Status: approved|proposal`, `- Rationale: ...`. ID contains ASCII letters, digits, dot, underscore or hyphen. Optional `- Supersedes: ID` explicitly names an approved decision with the same key and scope. Text outside these lines can supply context. Compare key, scope and value literally; this format does not claim semantic analysis. Keep identifiers unique. Ambiguous or invalid input requires owner review. Proposals are not approved decisions and automated tools must never promote or modify decisions.

A proposal may use Supersedes to refer to the current approved decision with the same Key and Scope as an intention; it never replaces that decision. An unknown or already replaced target requires review.
