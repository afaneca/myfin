# MyFin Web

Guidance for anyone working on this repository, including AI coding agents. MyFin Web is the web app of MyFin, a personal finance app: React 19, TypeScript and Vite with MUI, React Query and i18next, talking to [myfin-api](https://github.com/afaneca/myfin-api).

## Docs: read the one that fits the task

- [`docs/frontend-guidelines.md`](docs/frontend-guidelines.md): before changing any code, UI, copy or translations. It has the coding style, folder rules and translation rules.
- [`docs/architecture.md`](docs/architecture.md): before adding a screen, an API call or a route, or changing how data is fetched.
- [`docs/development.md`](docs/development.md): to set up, run the app (also against the API sandbox), or for branch, pull request and release details.
- [`docs/announcements.md`](docs/announcements.md): only when adding a "What's new" entry.

## Rules that always apply

- Every user-facing text goes into the `translation.json` of every folder in `public/locales`.
- Screens get data through the React Query hooks in `src/services/<domain>/*Hooks.ts`, never by calling `axios` directly.
- Do only what the task needs. Mention useful extra changes instead of making them, and don't bump dependencies or reformat unrelated files.
- Leave uncommitted changes you didn't make alone.

## Check your work

There is no test suite yet. Run `npm run lint`, then `npm run build` (which also type-checks). For UI changes, look at the screen in a browser, ideally with `npm run dev:sandbox` against the API sandbox; don't create test data through an API that uses a real database. Say which checks you couldn't run and why.

## Keeping the docs current

- Before changing an area, read the doc listed above for it.
- In the same commit, update the doc or this file when your change makes it wrong (a command, path, workflow or rule) or adds a rule or decision that can't be seen in the code. Why: contributors and agents follow these files, so a stale line causes the next mistake.
- Skip doc updates for routine changes that follow existing patterns, such as a bug fix, a new field or a copy tweak, so the docs stay short.

## Commits

- Branch from `origin/master` without tracking it: `git switch --no-track -c <issue id>-slug origin/master`.
- Commit messages: `[#123] <type>: what changed`, with an optional issue prefix and the type `feature`, `fix`, `chore` or `doc`. Describe the change only, with no tool signatures or trailers.
- Don't bump the version in a feature branch.
