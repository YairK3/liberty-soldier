# Working on Liberty Soldier with other agents

Several AI agents (Claude threads, OpenAI Codex) and people can work in this repo at the same time. Before you start any task:

1. **Sync.** `git fetch origin` and check `origin/main`. If your branch is behind, merge or rebase on main first.
2. **Read recent history.** `git log --oneline origin/main -15`, and `git log -3 -p -- CHANGELOG.md` to see what just landed.
3. **List open work.** `gh api 'repos/yairk3/liberty-soldier/pulls?state=open' --jq '.[] | "#\(.number) \(.head.ref) \(.title)"'` and `gh api 'repos/yairk3/liberty-soldier/branches' --jq '.[].name'`. Note which files each open PR touches (`gh api repos/yairk3/liberty-soldier/pulls/<n>/files --jq '.[].filename'`).
4. **Avoid collisions.** Don't edit files an open PR is changing unless your task needs it. If it does, say so in your PR and expect a rebase.
5. **Only change what the task asks for.** No drive-by refactors or unrelated fixes.

## Gameplay roadmap

For G01–G30 assignments, follow the [ROADMAP.md tracking rules](ROADMAP.md#tracking-rules). Check current main, remote claims and open PRs before taking work. Push a claim on your own task branch before implementation. Check off verified subtasks and record the owner branch, PR link, test results and blockers. Keep the task IN REVIEW until the merge is verified on main. Reconcile merged work before the next assignment. Only mark the full task DONE after all required acceptance checks pass. Keep partial work open and preserve other agents’ rows.

## Merging

- Merge PRs one at a time. Rebase the next PR on the new main before merging it.
- `CHANGELOG.md`, the `VER` string in `index.html` and the `style.css?v=` tag conflict in almost every parallel merge. After a rebase, take main's version and re-apply your own line and version bump.

## Before opening a PR

- Run the smoke test: `node tests/smoke.mjs` (and `node tests/logic.mjs`). Install once with `npm i --no-save playwright && npx playwright install chromium`. Don't open a PR with failing tests.
- Bump `VER` in `index.html` and the `style.css?v=` tag whenever any `js/` or CSS file changes.
- Add a player-facing line to `CHANGELOG.md` for any change a player would notice.
- For any visual change, include screenshots of the result in the PR and in your report.

## Branches and PRs

- Work on your own `claude/...` branch and push only to it. Never force-push someone else's branch.
- Use the PR template if the repo has one, and follow the project's attribution rules.

## Graphics

- `js/10c-graphics.js` shares the Graphics dialog between Settings and Pause. Resolve preferences on change and keep DOM and storage access out of the render loop. Presets and save validation live in `js/01-core.js`.
- Run `node tests/graphics.mjs` for controls, persistence and paired captures in `docs/graphics/`. Run `node tests/scenes.mjs` for the six-scene benchmark.
