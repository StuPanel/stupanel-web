<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## StuPanel — read before any work (ChatGPT / Codex, Claude and other agents)

This repo is **public**. The project rules, docs and decisions live in the private repo
**`StuPanel/stupanel-api`, folder `docs/`** — read `docs/README.md` there first, then `WORKING_RULES.md`,
`DECISIONS.md` and `TASKS.md`. Never copy anything from those docs (decisions, emails, phone numbers, accounts) into
this repo, and never put secrets or keys in frontend code.

RULE NUMBER ONE: real studios use StuPanel. Test, create, change or delete ONLY in the StuPanel Test studio; never touch,
test in, impersonate or message any other studio or its people. Before anything goes live: test it yourself live in
StuPanel Test (phone + desktop, every role), check every other page/feature it could affect, fix what broke, then merge.

Live database (Supabase): you may read to find bugs, but before ANY write (insert, update, delete, schema, migration,
storage, settings) — even in StuPanel Test — tell Faisal exactly what and wait for his "yes".

Short version: start from the newest `origin/main`; one branch per task (ChatGPT: prefix `codex/`); PR, never
force-push `main`; never revert another session's work; test only in the StuPanel Test studio; use `apiFetch`;
answer Faisal in simple Bengali. Log your work as a new file in `stupanel-api/docs/changelog/entries/`.

Working at the same time as the other AI: Before starting, check open PRs in all StuPanel repos; if one covers the same feature/files, ask Faisal instead of starting a second version. Claim each task at once with a draft PR `[WIP] <area>: <task>` (By / Touches / Status), push often, keep Status current, and write what is done and next if you stop half-way. Details: stupanel-api docs/WORKING_RULES.md 2a.
