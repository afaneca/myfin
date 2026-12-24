# Architecture

How the app is put together and how to add a screen. Coding style, UI and translation rules are in [`frontend-guidelines.md`](frontend-guidelines.md).

## Main parts

| Where | What |
| --- | --- |
| `src/App.tsx` | Wraps the app in the theme provider and the React Query client, then renders the routes. |
| `src/providers/RoutesProvider.tsx` | Every route, as `ROUTE_*` constants, inside a `HashRouter` (URLs look like `/#/budgets`). Pages that need a login sit under `PrivateRoute`. |
| `src/providers/` | Theme, user, loading and snackbar providers. |
| `src/data/axios.ts` | The one Axios instance. It uses `VITE_MYFIN_BASE_API_URL`, and adds the session headers (`sessionkey`, `authusername`), `Accept-Language` and a `t` timestamp to every request so responses are never cached. |
| `src/data/localStore.ts` | The session and other saved settings in `localStorage`, under the `myfin.` prefix. |
| `src/data/react-query.ts` | The `QueryClient`: no retries and no refetch on window focus. |
| `src/services/<domain>/` | `*Services.ts` with one function per API call and its request and response types, and `*Hooks.ts` with the React Query hooks that screens use. |
| `src/features/<domain>/` | Screens and dialogs for one area of the app. |
| `public/locales/<locale>/translation.json` | Translations, loaded at runtime by i18next. |

Data flows one way: screen → hook in `*Hooks.ts` → function in `*Services.ts` → `axios` → API. Screens never call `axios` or the service functions directly; they only import types from `*Services.ts`.

## Example: entities

- `src/services/entity/entityServices.ts` has `getEntities`, `addEntity`, `editEntity` and `removeEntity`, each a single `axios` call with typed requests.
- `src/services/entity/entityHooks.ts` wraps them: `useGetEntities` is a `useQuery` keyed by `QUERY_KEY_GET_ENTITIES`, and each mutation hook invalidates that key after it succeeds, so the list reloads.
- `src/features/entities/Entities.tsx` is the page and `AddEditEntityDialog.tsx` its dialog. They only use the hooks.

## Adding a screen

1. Add the API calls and their types to `src/services/<domain>/*Services.ts`, matching the API's request and response shapes.
2. Add hooks to `*Hooks.ts`: a query per read with its own key, and mutations that invalidate the keys they change.
3. Build the page under `src/features/<domain>/` with the shared components and the MUI theme.
4. Add a `ROUTE_*` constant and the route in `RoutesProvider.tsx`, under `PrivateRoute` when it needs a login.
5. Add every new text to all locales, as described in the frontend guidelines.

## Decisions

- **The web app works with the API version it is released with or newer.** Each release says which API version it needs (see `.github/release-drafter.yml`), and the API is released first.
