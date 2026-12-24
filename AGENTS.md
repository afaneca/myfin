# MyFin Web

Guidance for anyone working on this repository, including AI coding agents. Setup, branching and releases are in [`docs/development.md`](docs/development.md). Read [`docs/frontend-guidelines.md`](docs/frontend-guidelines.md) before changing UI, copy or translations.

## Project

MyFin Web is the web app of MyFin, a personal finance app. It is React 19, TypeScript and Vite, with MUI, React Query, React Router (hash routes, such as `/#/budgets`), Formik, Yup and i18next. It talks to [myfin-api](https://github.com/afaneca/myfin-api), whose URL comes from `VITE_MYFIN_BASE_API_URL`.

## Map

- `src/features/<domain>`: screens and components for one area of the app.
- `src/services/<domain>`: API calls and React Query hooks.
- `src/components`, `src/providers`, `src/utils`: shared UI, providers and helpers.
- `public/locales/<locale>/translation.json`: translations. Every locale folder gets the same keys.
- `docs/announcements.md`: how to add a "What's new" entry.

## Rules

- Reuse the MUI theme, the shared components and the existing React Query patterns before adding new ones.
- Keep TypeScript strict: no `any`, keep null checks.
- Keep changes to what the task needs. Mention useful extra changes instead of making them, and don't bump dependencies or reformat unrelated files.
- Treat uncommitted changes you didn't make as someone else's work and leave them alone.
- Don't edit `dist` or `node_modules`.

## Check your work

There is no test suite yet. Run, in this order:

1. `npm run lint` (Biome).
2. `npm run build`, which also type-checks.
3. For UI changes, look at the screen in a browser. `npm run dev:sandbox` serves the app on port 5180 against the API sandbox (start `npm run dev:sandbox` in myfin-api first; log in as `demo` / `demo1234`). Don't create test data through an API that uses a real database.

Say which checks you couldn't run and why. CI runs lint and build on every pull request.

## Keeping the docs current

- Before changing an area, read this file and the doc for that area in `docs/`.
- In the same commit, update the doc or this file when your change makes it wrong (a command, path, workflow or rule) or adds a rule or decision that can't be seen in the code. Why: contributors and agents follow these files, so a stale line causes the next mistake.
- Skip doc updates for routine changes that follow existing patterns, such as a bug fix, a new field or a copy tweak, so the docs stay short.

## Commits and pull requests

- Branch from `origin/master` without tracking it: `git fetch && git switch --no-track -c <issue id>-short-slug origin/master`, or `fix/…`, `feature/…`, `chore/…` without an issue.
- Commit messages: `[#123] <type>: what changed`, where the issue prefix is optional and the type is `feature`, `fix`, `chore` or `doc`. For example `[#669] fix: wrap the FIFO report controls on small screens`.
- Commit messages describe the change only, with no tool signatures or trailers.
- Don't bump the version in a feature branch. Releases have their own pull request, see `docs/development.md`.
