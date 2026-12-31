# Tests

Vitest + Testing Library. Runs in jsdom.

## Conventions

- **Where:** tests live alongside the code they cover, but inside `src/__tests__/` mirroring the source tree (e.g. `helpers/merge.ts` → `__tests__/helpers/merge.test.ts`). This keeps `src/` itself clean of `.test.*` noise.
- **Naming:** `*.test.ts` for unit tests (pure functions, stores), `*.test.tsx` for component tests.
- **Imports:** use `@/` aliases inside tests — they're configured in `vitest.config.ts` to match the app.
- **Globals:** `describe`, `it`, `expect`, `vi` are global (set via `globals: true`). No imports needed.
- **Shared support:** `support/` holds what several files use: the fake server (below), the marker language (last section), the records and input orders of the list-order tests (`addedOrder.ts`), the paging tests' dates and buttons (`longList.ts`), and the filter-panel toggle tests the Teas, Journal and Brews filter files run (`filterToggle.ts`, `describeFilterToggle`).

## Running

```sh
npm test            # one-shot CI run
npm run test:watch  # watch mode
npm run test:ui     # interactive browser UI
```

## What to test first

Highest leverage, lowest risk:

1. **`helpers/merge.ts`** — pure function, no IO, drives the entire sync correctness. Covered by `helpers/merge.test.ts`; extend that file.
2. **`helpers/storage.ts`** — thin localStorage wrapper, easy to mock.
3. **Stores (`stores/*`)** — Zustand stores. Test mutations and `visibleX()` selectors against the fake Supabase (below).
4. **Components** — only test components with non-trivial logic (filtering, conditional rendering). Skip pure presentational ones.

## Mocking Supabase

The Supabase client is the default export of `@/utils/supa`.

**Anything that reads or writes a table or a photo: use the fake.** `support/fakeSupabase.ts` is an in-memory server (rows per table, the query shapes the app uses, the tea photo storage calls, realtime as a no-op). Wire it up at the top of the file and reset it before each test; its only `auth` call is `signOut` (it answers no error, so `useAuthStore.signOut()` runs), so sign in through the store:

```ts
import type { User } from '@supabase/supabase-js'
import { fakeSupabase as server } from '@/__tests__/support/fakeSupabase'
import { useAuthStore } from '@/stores/useAuthStore'

vi.mock('@/utils/supa', async () => ({
    default: (await import('@/__tests__/support/fakeSupabase')).fakeSupabase.client,
}))

beforeEach(() => {
    server.reset()
    useAuthStore.setState({ user: { id: 'user-1' } as User })
})
```

- **It refuses what the server refuses.** Writes to `brews`, `journals`, `presets` and `teas` are checked against their columns as `supabase/schema-snapshot.sql` declares them (`TABLES`): a key that is not a column, `''` in a uuid or timestamp column, a fraction or an out-of-range number in an integer column, an explicit `null` in a not-null column. Such a write returns the server's error code and stores nothing. When the snapshot changes, change `TABLES` with it.
- **Row-level security is on in every test.** The snapshot's owner-only policies apply as the user signed in to `useAuthStore` at the time of each call: reads and updates see only that user's rows, an upsert of another user's row, or with another `user_id`, is refused (42501), and with nobody signed in nothing is seen and every upsert is refused. `server.authUid` fixes another id; `server.rowLevelSecurity = false` turns the policies off, and a test that does so says why on the same line. The fake reads the auth store through a lazy import made when it loads. A `vi.mock` factory's result outlives `vi.resetModules()`, so a test that loads the stores afresh and still talks to the server registers the client again with `vi.doMock` after the reset and imports the fake again (`helpers/storage.test.ts` does).
- Seed with `server.seed(table, rows)`; cap rows per select with `server.maxRows`; make chosen reads or writes fail with `server.failRead` / `server.failWrite`; hold a request back until others have been answered with `server.hold` (called with every request as it is sent; a returned promise delays the answer until it settles); assert on `server.rows(table)`, `server.row(table, id)`, `server.reads` and `server.writes` (refused writes included), and on `files`, `signCalls` and `removeCalls` for photos.
- Like the wire, it drops `undefined` keys, so a missing key keeps the server's value. It does not model column defaults (`dateAdded`, `created_at`), the `updated_at` trigger or an omitted not-null column.

**A small stub is still right** when the test needs no server state or needs control the fake does not give: the route guard tests, `AppInitializer.test.tsx`, `main.test.tsx`, `components/dashboard/AiInsights.test.tsx`, `pages/LoginPage.test.tsx`, `pages/SignupPage.test.tsx`, `pages/ForgotPasswordPage.test.tsx` and `pages/ResetPasswordPage.test.tsx` stub only `auth` (`vi.mock('@/utils/supa', () => ({ default: { auth } }))` with `auth` from `vi.hoisted`), `useAuthStore.test.ts` stubs `auth`, a `from` whose reads and settings updates wait for the test, and a `channel` whose realtime handlers the test calls (its sign-out tests play a sync, a settings load, a settings update and a realtime brew that a sign-out overtakes), `useBrewSessionStore.test.ts` and `App.test.tsx` use bare `vi.fn`s, and `BrewPage.test.tsx` holds first-page reads back to play a slow network. Pure helpers and components that never reach the client (`merge.test.ts`, `components/journal/JournalItem.test.tsx`, the item, filter and preset-form tests and `components/journal/JournalList.test.tsx`) need no mock; `components/PieChart.test.tsx` mocks only `recharts`, giving the chart a fixed size and no entry animation, since jsdom lays nothing out.

## Text from the language files

`support/markerLanguage.ts` switches i18next to a test language in which every key reads as `‹key›` (a value's `<a>…</a>` tags are kept, so a `<Trans>` link still renders). `untranslatedText(container)` then lists every text node, placeholder, `aria-label`, `title` and `alt` that still holds letters outside a marker: words that did not come from the language files. `marker('key')` is what a key reads as there. Switch back with `switchToEnglish()` in `afterEach`, since the language is global. `lang/formMessages.test.tsx` also scans the source for browser pop-ups (`alert(`, `confirm(`, `prompt(`), which the app does not use.
