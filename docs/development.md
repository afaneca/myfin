# Development guide

## Setup

The app is developed on Linux or WSL with Node.js 22. On Windows, run the commands inside WSL, because PowerShell usually doesn't have this project's Node tools. If `rg` inside WSL fails with a permission error, it is a Windows binary: use `find` and `grep`.

1. `npm install` (the project uses npm and commits `package-lock.json`).
2. Copy `.env.example` to `.env` and set `VITE_MYFIN_BASE_API_URL` to your API.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev -- --host 0.0.0.0` | Development server with the API from `.env` |
| `npm run dev:sandbox` | Development server on port 5180 against the API sandbox on port 3011 |
| `npm run lint` | Biome lint |
| `npm run build` | Type check and production build |
| `npm run preview -- --host 0.0.0.0` | Build and serve the production build |

### Sandbox

`npm run dev:sandbox` uses `.env.sandbox`, which points the app at `http://localhost:3011`. Start the API sandbox first with `npm run dev:sandbox` in myfin-api. It has a throwaway database and the demo account `demo` / `demo1234`.

## Verification

After code changes, run `npm run lint` and `npm run build`. For UI changes, also check the screen in a browser, ideally against the sandbox. Report any check you couldn't run and why.

## Branches and pull requests

The repository uses GitHub flow. `master` is the only long-lived branch, and every merge to it deploys to the production server.

- Branch from `origin/master` without upstream tracking: `git fetch && git switch --no-track -c 123-short-slug origin/master`. Name branches `<issue id>-slug` when there is an issue, otherwise `fix/…`, `feature/…` or `chore/…`.
- Commit messages: `[#123] <type>: what changed`, with an optional issue prefix and the type `feature`, `fix`, `chore` or `doc`.
- Open pull requests against `master`. The `lint` and `build` checks must pass before merging.

## Releases

- Bump the version in a dedicated pull request (`npm version X.Y.Z --no-git-tag-version` plus `ARG VERSION` in the `Dockerfile`), merge it, then publish the Release Drafter draft. Publishing creates the `X.Y.Z` tag, which builds the Docker image. Don't bump the version in feature pull requests.
- Deploys from `master` show the version with the short commit hash on the profile page, such as `10.10.0+abc1234`, because the deploy workflow sets `VITE_BUILD_COMMIT`. Local builds and Docker images show only the version.
