# Working in this repo (StuPanel)

**RULE NUMBER ONE:** real studios use StuPanel. Test, create, change or delete ONLY in the StuPanel Test studio. Never
touch, test in, impersonate or message any other studio or its people; changes to other studios' existing data need
Faisal's yes first. Before merging anything: test it yourself live in StuPanel Test and check every other place it
could affect. Old pages, links and data must keep working for every studio.

Faisal runs several Claude chats on StuPanel at the same time (music, packages, bugs, design…). Other sessions may be pushing to this repo right now. Full rules and all project docs: `docs/` in the private repo **StuPanel/stupanel-api** (start with `docs/README.md`). This web repo is PUBLIC: never copy docs, decisions, emails or phone numbers here. ChatGPT (Codex) works here too by the same rules (`AGENTS.md`); its branches start with `codex/`.

- Start every task from the newest `origin/main` (fetch first); one branch per task, named by area: `music/…`, `packages/…`, `fix/<area>-…`.
- Before merging, bring the branch up to date with `origin/main`, let the PR checks run on that, and re-check any lines other sessions changed in the same files. Never drop their change.
- Never force-push `main`; never revert, delete or close another session's commits, branches or PRs. If someone else's commit breaks the build or deploy, report it instead of reverting.
- Migrations: pull the newest `main` first, fresh timestamp name, additive only, never edit an existing migration.
- Stay in your own feature's files where you can; say in the PR when you touch another area.
- Shared docs (CHANGELOG, OVERVIEW, TASKS): re-read right before editing and change only your own entry.
- Work log: one new file per task in `stupanel-api/docs/changelog/entries/`.

Working at the same time as the other AI: Before starting, check open PRs in all StuPanel repos; if one covers the same feature/files, ask Faisal instead of starting a second version. Claim each task at once with a draft PR `[WIP] <area>: <task>` (By / Touches / Status), push often, keep Status current, and write what is done and next if you stop half-way. Details: stupanel-api docs/WORKING_RULES.md 2a.
