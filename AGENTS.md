# Nudge conventions

- **Product priority:** Overall product experience first (dashboard + extension + API with swappable simulated worker), then onboarding & GitHub App connection, and real coding-agent workers last.
- **UI library:** shadcn/ui (Radix primitives + Tailwind) mapped to Nudge brand tokens in `packages/shared/tokens/nudge.tokens.css` and `packages/dashboard/src/styles.css`.
- **Component rule:** 1 file = 1 component for all custom application components.
- **Token rule:** Never hardcode raw colours in components. Define semantic tokens first and reference them everywhere.
- **Radius rule:** Corners are minimal (3-8px, from the `--radius-*` tokens). No pill shapes; only dots, avatars and the pin mark are round.
- **Motion rule:** Add small, tactile mini-interactions for every action (hover, focus, press scale, transitions, saved checkmarks), always respecting `prefers-reduced-motion`.
- **Swappable worker:** Every coding-agent provider implements `AgentHarness` in `packages/shared/src/harness.ts`. All run status transitions go through `transitionRun()` in `packages/shared/src/run-states.ts`.
- **API:** FastAPI in `backend/`. Hand-written SQL with psycopg; schema changes are new numbered files in `backend/migrations/`, applied with `npm run db:migrate`. Never edit a migration that has been applied.
- **Tenancy:** Every endpoint that touches org data takes `Member`, `Reviewer` or `Admin` from `backend/app/auth/deps.py` and filters by `member.org_id`.
- **Python counterparts:** The API runs workers through `backend/app/harness.py` and changes a run's status only through `set_status()` in `backend/app/runner.py`. `run_states.py`, `harness.py` and `tokens.py` mirror `packages/shared`; change both sides together (`backend/tests/test_parity.py` checks).
- **Code hosts:** GitHub sits behind the `CodeHost` contract in `backend/app/code_hosts/base.py`. Only `code_hosts/github.py` may talk to GitHub; a new host is one new file plus a line in `code_hosts/__init__.py`. People can only connect repos from their own `code_host_access` list.
- **Confirm before sending:** The extension never sends to the agent without the review screen (`packages/extension/src/content/review.ts`).
- **Source labels:** `packages/source` adds `data-nudge-src` (where an element is written) and `data-nudge-use` (where its component is used) at build time. Only `packages/extension/src/content/source.ts` reads them. Never write them by hand.
- **Run locally:** `npm run db:up && npm run db:migrate`, then `npm run dev:api`, `dev:dashboard` and `dev:playground`. Tests: `npm run test:api`, `npm run test:source`, `npm run test:shared` and `npm run test:extension`.
