# Skills for Claude in this repo

Two guides Claude follows when the work calls for them. Both only read code; they change nothing by themselves.

- `code-reviewer` — reviewing a change before it is merged: real bugs only, each one proven, ranked by how bad it is.
- `vulnerability-scanner` — a security check of the code: who could attack what, traced from the entry point to the damage.

Source: github.com/davila7/claude-code-templates (MIT), copied 2026-12-01 after reading every file. Unchanged.

When Claude uses them for StuPanel:
- code-reviewer: before merging a change that touches money, permissions, the database schema, or sign-in.
- vulnerability-scanner: when Faisal asks for a security check, and before a feature that opens a new public page or upload.
