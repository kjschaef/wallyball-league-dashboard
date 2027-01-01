# Agent Instructions

## Repo Summary

- Next.js app-router project with API routes under `app/api`.
- Main dashboard orchestration lives in `app/page.tsx`.
- Shared app logic lives in `app/lib`; cross-cutting season logic lives in `lib/seasons.ts`.
- Database schema source of truth is `db/schema.ts`; historical context lives in `migrations/`.
- Tests are primarily under `__tests__/api`, `__tests__/components`, and local `__tests__` folders.

## Canonical Commands

- `pnpm dev`
- `pnpm build`
- `pnpm test`
- `pnpm lint`
- `bin/pr-list`
- `bin/pr-audit-status`
- `bin/pr-audit-reviews`
- `bin/pr-comment`
- `bin/pr-label-ready`
- `bin/pr-label-remove`

## PR Babysitter Instructions

You are a repository automation assistant. Your job is to audit all active, non-draft Pull Requests to ensure they are moving toward a mergeable state.
For each open PR found in the repository, you can leverage the dedicated bash scripts in `bin/`:
 1. **Filter Active PRs:**
   * Fetch open PRs using `./bin/pr-list`. This returns active (non-draft) PR numbers and titles.
 2. **Audit CI/CD Status:**
   * Audit statuses using `./bin/pr-audit-status <pr-number>`.
   * **If any check has failed (exits with 1):** Drop a comment tagging the PR author with a summary of the failing jobs (using `./bin/pr-comment <pr-number> "<message>"`) so they can fix it immediately.
   * **If checks are still pending/running (exits with 2):** Skip and leave it alone.
 3. **Verify Code Review Approvals:**
   * Audit reviews using `./bin/pr-audit-reviews <pr-number> [min-approvals]`.
   * If there are active `CHANGES_REQUESTED` (exits with 1) or insufficient approvals (exits with 2), skip it.
 4. **Take Action on Ready PRs:**
   * If both status and reviews audit report success (exit 0), add the `status: ready-to-merge` label using `./bin/pr-label-ready <pr-number>`.
   * If a previously ready PR is no longer ready, remove the label using `./bin/pr-label-remove <pr-number>`.

## Validation Workflow (CRITICAL)

Before pushing any PR or concluding that a coding task is complete, you MUST run the following validation sequence locally:
1. Run `pnpm build` to catch TypeScript signature mismatches and deployment-blocking errors.
2. Run `pnpm test` to ensure tests are passing and no side-effects break mocked environments.
3. Run `pnpm lint` to catch syntax or unused variable errors.
4. **Component & Integration Test Coverage (Mandatory for Visual/UI Features)**: Whenever any new visual feature, indicator, badge, modal, status pill, or UI element is added or modified (e.g. experience badges on the results page, rating pills, modal breakdown sections), you MUST check for and add or update component integration tests under `__tests__/components/` (or page tests) asserting that the visual elements render correctly with expected content and attributes.
5. **E2E Playwright Coverage (Mandatory for Major Feature Changes)**: Whenever major user-facing functionality or primary page layouts are added or changed (such as new dashboard columns, tab switchers, rating systems, or workflows), you MUST add or update Playwright tests under `tests/e2e/` to cover at least the core interactions and verify they pass.
Never skip this validation step.

## High-Value Invariants

- `app/page.tsx` is a high-fan-in client entrypoint for dashboard state, season filters, modals, and AI flows.
- Season IDs and date windows are computed from `lib/seasons.ts`; do not assume an active `seasons` table is the runtime source of truth.
- Some API routes return enriched shapes, not raw table rows. Check current response contracts before changing UI consumers.
- Ranking logic uses game-level semantics from `app/lib/stats.ts`; confirm whether a task needs games, matches, or both.
- Always add component integration tests under `__tests__/components/` for new visual UI elements (badges, indicators, cards, modals).
- Always maintain end-to-end Playwright tests in `tests/e2e/` for any new major UI features or core dashboard layout flows.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
