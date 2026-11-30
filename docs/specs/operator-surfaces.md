# The operator surface — every page, its address and its gate

<!-- docs-nav:begin -->

[Docs hub](../README.md) › **Specs & design briefs** › Operator surfaces · prev [ADR — operator surface separation](operator-separation-adr.md) · next [Plan / Spec / Build / Review (binding spec)](plan-spec-build-review.md)

<!-- docs-nav:end -->

**Status: measured inventory, not a decision.** This page answers one question a reader asks with a
file open: _is this page operator tooling, and what switches it off?_ The decision is the ADR
[`operator-separation-adr.md`](operator-separation-adr.md); the dependency rules are
[`operator-seam.md`](operator-seam.md); the machine-readable set is `lib/operator/routes.ts`. This
page is the row-by-row reading of the tree, so a row can be checked against a file rather than
believed.

|                             |                                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tree measured               | `87ec9528` (`origin/main`, package `2.1.0`), 2026-11-29                                                                                           |
| `page.tsx` files enumerated | **61** — 34 under `app/(mainlayout)/admin/**`, 27 under `app/(mainlayout)/dashboard/**`                                                           |
| Distinct URL patterns       | **51** — 10 of the 61 files are `@flow` intercepts that render an address another file already serves                                             |
| Split                       | **25 `gate` · 1 `reader-only` · 35 `keep`**                                                                                                       |
| Gate                        | one capability, `product.operator` (`data/flags.ts`), resolved by `lib/brand-boundary.ts::requireOperator()`, answering Next `notFound()` — a 404 |

## What a row says

| Column              | Meaning                                                                                                                                                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Page module**     | The file, repo-relative. Every row is a `page.tsx` that Next renders.                                                                                                                                                                                                                   |
| **URL**             | The address the file serves, route groups `(…)` and parallel slots `@…` removed from the path.                                                                                                                                                                                          |
| **Gates, in order** | The call sequence at the top of the render, as measured. `requireAdminProduct()` is `product.admin` (the console), `requireOperator()` is `product.operator` (the tooling), and the role gates (`requireAdmin`, `requireSpecReader`, `requireRole`) answer `/login`, a 404 or the page. |
| **Disposition**     | `gate` — switched off by `product.operator`, a 404 on a build that does not claim it. `reader-only` — reachable by any console admin, deliberately outside the operator set. `keep` — a product surface; no product capability closes it.                                               |
| **Notes**           | The write path beside the page, the role rung, or the reason the row is excluded.                                                                                                                                                                                                       |

A **capability** is not a permission (`operator-seam.md`, `lib/brand-boundary.ts`): `product.operator`
says whether _this build_ ships the tooling, and the role gates below it still run. Both templates
this tree ships claim it today (`templates: ["quizhub", "alignsynch"]`), so nothing a user sees
changes; `FLAG_PRODUCT_OPERATOR=0` is the lever that closes all 25 rows at once.

## The split, and the `23 · 1 · 35` in #1391

The numbers this page states do **not** match the `23 gate / 1 reader-only / 35 keep` that the ADR
and #1391 carry, and the difference is arithmetic on two files that landed after that measurement
rather than a disagreement about a row:

| Tree                                     | `page.tsx` files             | gate | reader-only | keep |
| ---------------------------------------- | ---------------------------- | ---- | ----------- | ---- |
| `89900d3d0` (2026-11-25, the ADR's tree) | 59 (32 admin + 27 dashboard) | 23   | 1           | 35   |
| `87ec9528` (this measurement)            | 61 (34 admin + 27 dashboard) | 25   | 1           | 35   |

The two added files, both under `admin/`, both gated, both a distinct URL — which is why the file
count and the pattern count moved together (58/48 → 59/49 → 61/51):

- **`/admin/settings`** — the Settings write path (#1443). `lib/operator/routes.ts:25` records it as
  the twenty-fourth enumerated row, `tests/operator-seam.test.ts:141` asserts `24`.
- **`/admin/spec/ui-v2`** — the 307 door to the v2 draft pages, added 2026-11-26
  (`app/(mainlayout)/admin/spec/ui-v2/page.tsx:2`). It **calls `requireOperator()`** (line `51`) but
  is named in `OPERATOR_EXCLUDED_PATTERNS` as _"an address, not a screen"_
  (`lib/operator/routes.ts:128`) — so it is gated while the enumerated surface stays 24. That is the
  one place where "gated page modules" (25) and "`OPERATOR_ROUTES` rows" (24) legitimately differ,
  and it is why this page counts files rather than rows.

`keep` is unchanged at 35 because no dashboard page was added or removed between the two trees — the
27 `dashboard/**` files are byte-identical in count, including the ten intercepts.

## `app/(mainlayout)/admin/**` — 34 files

| #   | Page module                                                  | URL                                 | Gates, in order                                                                        | Disposition   | Notes                                                                                                                                                                                                    |
| --- | ------------------------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `app/(mainlayout)/admin/audit/page.tsx`                      | `/admin/audit`                      | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Reads `lib/db/admin-audit`. No `actions.ts`.                                                                                                                                                             |
| 2   | `app/(mainlayout)/admin/billing/page.tsx`                    | `/admin/billing`                    | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Write path `billing/actions.ts`, gated.                                                                                                                                                                  |
| 3   | `app/(mainlayout)/admin/brand/page.tsx`                      | `/admin/brand`                      | `requireAdminProduct` → `requireOperator` → `requireAlignmentProduct` → `requireAdmin` | `gate`        | The only operator row that is also alignment-only: the brand profile is never on QuizHub.                                                                                                                |
| 4   | `app/(mainlayout)/admin/broadcast/page.tsx`                  | `/admin/broadcast`                  | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Write path `broadcast/actions.ts`, gated.                                                                                                                                                                |
| 5   | `app/(mainlayout)/admin/console/page.tsx`                    | `/admin/console`                    | `requireAdminProduct` (page) → `requireAdmin` (`console/layout.tsx`)                   | `keep`        | Console entry point. `requireAdminProduct()` is also in the page, the same as the layout.                                                                                                                |
| 6   | `app/(mainlayout)/admin/console/relationships/[id]/page.tsx` | `/admin/console/relationships/[id]` | `requireAdminProduct` → `requireAdmin` (layout only)                                   | `keep`        | No page-level gate: `admin/console/layout.tsx:46-47` is the only layout under `admin/`, and it covers the subtree.                                                                                       |
| 7   | `app/(mainlayout)/admin/console/relationships/page.tsx`      | `/admin/console/relationships`      | `requireAdminProduct` → `requireAdmin` (layout only)                                   | `keep`        | Same subtree gate.                                                                                                                                                                                       |
| 8   | `app/(mainlayout)/admin/console/templates/[id]/page.tsx`     | `/admin/console/templates/[id]`     | `requireAdminProduct` → `requireAdmin` (layout only)                                   | `keep`        | The console's own template registry — excluded by name in the ADR, §3.4.                                                                                                                                 |
| 9   | `app/(mainlayout)/admin/console/templates/page.tsx`          | `/admin/console/templates`          | `requireAdminProduct` → `requireAdmin` (layout only)                                   | `keep`        | Same.                                                                                                                                                                                                    |
| 10  | `app/(mainlayout)/admin/console/users/page.tsx`              | `/admin/console/users`              | `requireAdminProduct` → `requireAdmin` (layout only)                                   | `keep`        | Same.                                                                                                                                                                                                    |
| 11  | `app/(mainlayout)/admin/dashboard/page.tsx`                  | `/admin/dashboard`                  | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | The console landing, `/admin/dashboard` (#1382).                                                                                                                                                         |
| 12  | `app/(mainlayout)/admin/docs/features/page.tsx`              | `/admin/docs/features`              | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | The ADR listed this as unclassified (§8) and left the decision open; the widened set gated it.                                                                                                           |
| 13  | `app/(mainlayout)/admin/docs/page.tsx`                       | `/admin/docs`                       | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | The hub only — the pages it lists stay open (row 15).                                                                                                                                                    |
| 14  | `app/(mainlayout)/admin/docs/releases/page.tsx`              | `/admin/docs/releases`              | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Release notes, read from the update ledger.                                                                                                                                                              |
| 15  | `app/(mainlayout)/admin/docs/[...slug]/page.tsx`             | `/admin/docs/[...slug]`             | `requireAdminProduct` → `requireAdmin`                                                 | `reader-only` | **The one `reader-only` row.** Product documentation; a console admin reads it, an operator build is not required. Excluded by name in `OPERATOR_EXCLUDED_PATTERNS`.                                     |
| 16  | `app/(mainlayout)/admin/docs/updates/page.tsx`               | `/admin/docs/updates`               | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | The updates ledger shelf.                                                                                                                                                                                |
| 17  | `app/(mainlayout)/admin/email-templates/[id]/page.tsx`       | `/admin/email-templates/[id]`       | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | The editor, beside the list — a child path of row 18, gated in its own module.                                                                                                                           |
| 18  | `app/(mainlayout)/admin/email-templates/page.tsx`            | `/admin/email-templates`            | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Write path `email-templates/actions.ts`, gated.                                                                                                                                                          |
| 19  | `app/(mainlayout)/admin/gaps/page.tsx`                       | `/admin/gaps`                       | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | One of the two page files still in the seam baseline (`→ components/console/gap-analysis`).                                                                                                              |
| 20  | `app/(mainlayout)/admin/growth/page.tsx`                     | `/admin/growth`                     | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Business operations, gated with the set.                                                                                                                                                                 |
| 21  | `app/(mainlayout)/admin/health/page.tsx`                     | `/admin/health`                     | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | The order `/admin/settings` copies.                                                                                                                                                                      |
| 22  | `app/(mainlayout)/admin/inbox/page.tsx`                      | `/admin/inbox`                      | `requireAdminProduct` → `requireOperator` → `requireRole("support")`                   | `gate`        | The role rung is `support`, not `admin`. Write path `inbox/actions.ts`, gated.                                                                                                                           |
| 23  | `app/(mainlayout)/admin/instances/[id]/page.tsx`             | `/admin/instances/[id]`             | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Write path `instances/[id]/actions.ts`, gated.                                                                                                                                                           |
| 24  | `app/(mainlayout)/admin/instances/[id]/report/page.tsx`      | `/admin/instances/[id]/report`      | `requireAdminProduct` → `requireOperator` → `requireRole("support")`                   | `gate`        | Write path `instances/[id]/report/actions.ts`, gated.                                                                                                                                                    |
| 25  | `app/(mainlayout)/admin/instances/page.tsx`                  | `/admin/instances`                  | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | The session list (`ADMIN_SESSIONS_PATH`).                                                                                                                                                                |
| 26  | `app/(mainlayout)/admin/permissions/page.tsx`                | `/admin/permissions`                | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Reads the CRUD matrix from `docs/specs/v2-prototype/crud-matrix.md`.                                                                                                                                     |
| 27  | `app/(mainlayout)/admin/review/page.tsx`                     | `/admin/review`                     | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Write path `review/actions.ts`, gated — the ADR's "a page gate closes an address, not an action id".                                                                                                     |
| 28  | `app/(mainlayout)/admin/settings/page.tsx`                   | `/admin/settings`                   | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | The twenty-fourth enumerated row (#1443). Write path `settings/actions.ts`, gated.                                                                                                                       |
| 29  | `app/(mainlayout)/admin/spec/[group]/page.tsx`               | `/admin/spec/[group]`               | `requireAdminProduct` → `requireOperator` → `requireSpecReader`                        | `gate`        | A child of row 30, gated in its own module.                                                                                                                                                              |
| 30  | `app/(mainlayout)/admin/spec/page.tsx`                       | `/admin/spec`                       | `requireAdminProduct` → `requireOperator` → `requireSpecReader`                        | `gate`        | `requireSpecReader` is stakeholder and above; a `support` seat gets the 404.                                                                                                                             |
| 31  | `app/(mainlayout)/admin/spec/ui-v2/page.tsx`                 | `/admin/spec/ui-v2`                 | `requireAdminProduct` → `requireOperator` → `requireAdmin`                             | `gate`        | Gated, then `redirect()`s to `ADMIN_SPEC_DOCS_URL` (307). Named in `OPERATOR_EXCLUDED_PATTERNS` as an address, not a screen — the one row where gated files (25) and `OPERATOR_ROUTES` rows (24) differ. |
| 32  | `app/(mainlayout)/admin/spec/validation/page.tsx`            | `/admin/spec/validation`            | `requireAdminProduct` → `requireOperator` → `requireSpecReader`                        | `gate`        | The validation matrix.                                                                                                                                                                                   |
| 33  | `app/(mainlayout)/admin/templates/[id]/page.tsx`             | `/admin/templates/[id]`             | `requireAdminProduct` → `requireAlignmentProduct` → `requireAdmin`                     | `keep`        | Assessment-template authoring — product authoring, excluded by name in the ADR, §3.4.                                                                                                                    |
| 34  | `app/(mainlayout)/admin/templates/page.tsx`                  | `/admin/templates`                  | `requireAdminProduct` → `requireAlignmentProduct` → `requireAdmin`                     | `keep`        | Same, the list.                                                                                                                                                                                          |

### The write path — 8 action modules

A page gate closes an address; a server action is posted to an id and never renders the page module.
The eight modules below carry `requireOperator()` for that reason (`lib/operator/routes.ts::OPERATOR_ACTION_FILES`):

| #   | Module                                                    | Beside                         |
| --- | --------------------------------------------------------- | ------------------------------ |
| 1   | `app/(mainlayout)/admin/billing/actions.ts`               | `/admin/billing`               |
| 2   | `app/(mainlayout)/admin/broadcast/actions.ts`             | `/admin/broadcast`             |
| 3   | `app/(mainlayout)/admin/email-templates/actions.ts`       | `/admin/email-templates`       |
| 4   | `app/(mainlayout)/admin/inbox/actions.ts`                 | `/admin/inbox`                 |
| 5   | `app/(mainlayout)/admin/instances/[id]/actions.ts`        | `/admin/instances/[id]`        |
| 6   | `app/(mainlayout)/admin/instances/[id]/report/actions.ts` | `/admin/instances/[id]/report` |
| 7   | `app/(mainlayout)/admin/review/actions.ts`                | `/admin/review`                |
| 8   | `app/(mainlayout)/admin/settings/actions.ts`              | `/admin/settings`              |

`app/(mainlayout)/admin/templates/actions.ts` names `requireOperator()` in its docstring and does not
carry the call: `/admin/templates` is a product surface (row 33).

## `app/(mainlayout)/dashboard/**` — 27 files, 17 URLs

Every row here is a product surface — the initiator's own side — and no product capability closes
one. The role gate is `requireRole("member")` where a session is required; the flow's five stages read
the viewer with `currentUserIfConfigured()` inside the stage component instead, so a signed-out
visitor reaches the form and the store refuses at the end.

| #   | Page module                                                                                              | URL                                                           | Gates, in order                               | Disposition | Notes                                                                                                                                 |
| --- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `app/(mainlayout)/dashboard/page.tsx`                                                                    | `/dashboard`                                                  | `currentUser()`                               | `keep`      | The member landing. No `requireRole` call in the page; the shell is `(mainlayout)/layout.tsx`.                                        |
| 2   | `app/(mainlayout)/dashboard/chat/page.tsx`                                                               | `/dashboard/chat`                                             | `requireRole("member")`                       | `keep`      |                                                                                                                                       |
| 3   | `app/(mainlayout)/dashboard/help/page.tsx`                                                               | `/dashboard/help`                                             | `requireRole("member")`                       | `keep`      |                                                                                                                                       |
| 4   | `app/(mainlayout)/dashboard/payment/page.tsx`                                                            | `/dashboard/payment`                                          | `requireRole("member")`                       | `keep`      |                                                                                                                                       |
| 5   | `app/(mainlayout)/dashboard/relationships/page.tsx`                                                      | `/dashboard/relationships`                                    | `requireRole("member")`                       | `keep`      | The shelf the create flow opens over.                                                                                                 |
| 6   | `app/(mainlayout)/dashboard/relationships/[id]/page.tsx`                                                 | `/dashboard/relationships/[id]`                               | `requireRole("member")`                       | `keep`      | An unknown id is `notFound()`.                                                                                                        |
| 7   | `app/(mainlayout)/dashboard/relationships/@flow/(...)dashboard/templates/[slug]/create/page.tsx`         | _(intercept of `/dashboard/templates/[slug]/create`)_         | —                                             | `keep`      | Stage 1 as a dialog over `/dashboard/relationships`. Renders `components/flow/template-create/create.tsx`.                            |
| 8   | `app/(mainlayout)/dashboard/relationships/@flow/(...)dashboard/templates/[slug]/create/mode/page.tsx`    | _(intercept of `/dashboard/templates/[slug]/create/mode`)_    | —                                             | `keep`      | Stage 2 as a dialog.                                                                                                                  |
| 9   | `app/(mainlayout)/dashboard/relationships/@flow/(...)dashboard/templates/[slug]/create/aspects/page.tsx` | _(intercept of `/dashboard/templates/[slug]/create/aspects`)_ | —                                             | `keep`      | Stage 3 as a dialog.                                                                                                                  |
| 10  | `app/(mainlayout)/dashboard/relationships/@flow/(...)dashboard/templates/[slug]/create/commit/page.tsx`  | _(intercept of `/dashboard/templates/[slug]/create/commit`)_  | —                                             | `keep`      | Stage 4 as a dialog.                                                                                                                  |
| 11  | `app/(mainlayout)/dashboard/relationships/@flow/(...)dashboard/templates/[slug]/create/invite/page.tsx`  | _(intercept of `/dashboard/templates/[slug]/create/invite`)_  | —                                             | `keep`      | Stage 5 as a dialog.                                                                                                                  |
| 12  | `app/(mainlayout)/dashboard/support/page.tsx`                                                            | `/dashboard/support`                                          | `requireRole("member")`                       | `keep`      |                                                                                                                                       |
| 13  | `app/(mainlayout)/dashboard/support/articles/[slug]/page.tsx`                                            | `/dashboard/support/articles/[slug]`                          | `requireRole("member")`                       | `keep`      |                                                                                                                                       |
| 14  | `app/(mainlayout)/dashboard/templates/page.tsx`                                                          | `/dashboard/templates`                                        | `requireRole("member")`                       | `keep`      | **Excluded by name** in the ADR: native template creation is the initiator's surface, not dev machinery.                              |
| 15  | `app/(mainlayout)/dashboard/templates/[id]/page.tsx`                                                     | `/dashboard/templates/[id]`                                   | `requireRole("member")`                       | `keep`      | The editor, keyed on `record.id`.                                                                                                     |
| 16  | `app/(mainlayout)/dashboard/templates/[id]/propose/page.tsx`                                             | `/dashboard/templates/[id]/propose`                           | `requireRole("member")`                       | `keep`      |                                                                                                                                       |
| 17  | `app/(mainlayout)/dashboard/templates/[id]/create/page.tsx`                                              | `/dashboard/templates/[id]/create`                            | none in the page — the stage reads the viewer | `keep`      | Stage 1 at its real address: a thin route over `components/flow/template-create/create.tsx`, which calls `currentUserIfConfigured()`. |
| 18  | `app/(mainlayout)/dashboard/templates/[id]/create/mode/page.tsx`                                         | `/dashboard/templates/[id]/create/mode`                       | none in the page — the stage reads the viewer | `keep`      | Stage 2.                                                                                                                              |
| 19  | `app/(mainlayout)/dashboard/templates/[id]/create/aspects/page.tsx`                                      | `/dashboard/templates/[id]/create/aspects`                    | none in the page — the stage reads the viewer | `keep`      | Stage 3.                                                                                                                              |
| 20  | `app/(mainlayout)/dashboard/templates/[id]/create/commit/page.tsx`                                       | `/dashboard/templates/[id]/create/commit`                     | none in the page — the stage reads the viewer | `keep`      | Stage 4.                                                                                                                              |
| 21  | `app/(mainlayout)/dashboard/templates/[id]/create/invite/page.tsx`                                       | `/dashboard/templates/[id]/create/invite`                     | none in the page — the stage reads the viewer | `keep`      | Stage 5.                                                                                                                              |
| 22  | `app/(mainlayout)/dashboard/templates/@flow/(.)[slug]/create/page.tsx`                                   | _(intercept of `/dashboard/templates/[slug]/create`)_         | —                                             | `keep`      | Stage 1 as a dialog over `/dashboard/templates`.                                                                                      |
| 23  | `app/(mainlayout)/dashboard/templates/@flow/(.)[slug]/create/mode/page.tsx`                              | _(intercept of `/dashboard/templates/[slug]/create/mode`)_    | —                                             | `keep`      | Stage 2 as a dialog.                                                                                                                  |
| 24  | `app/(mainlayout)/dashboard/templates/@flow/(.)[slug]/create/aspects/page.tsx`                           | _(intercept of `/dashboard/templates/[slug]/create/aspects`)_ | —                                             | `keep`      | Stage 3 as a dialog.                                                                                                                  |
| 25  | `app/(mainlayout)/dashboard/templates/@flow/(.)[slug]/create/commit/page.tsx`                            | _(intercept of `/dashboard/templates/[slug]/create/commit`)_  | —                                             | `keep`      | Stage 4 as a dialog.                                                                                                                  |
| 26  | `app/(mainlayout)/dashboard/templates/@flow/(.)[slug]/create/invite/page.tsx`                            | _(intercept of `/dashboard/templates/[slug]/create/invite`)_  | —                                             | `keep`      | Stage 5 as a dialog.                                                                                                                  |
| 27  | `app/(mainlayout)/dashboard/user/page.tsx`                                                               | `/dashboard/user`                                             | `currentUser()`                               | `keep`      |                                                                                                                                       |

Rows 7–11 and 22–26 are the ten `@flow` intercepts: each renders the stage component the matching
`templates/[id]/create/**` page renders, as a dialog, so the five stages have fifteen files and five
addresses. They are the reason 61 files carry 51 distinct URL patterns.

## How to re-measure this page

```bash
find "app/(mainlayout)/admin" -name 'page.tsx' | wc -l                       # 34
find "app/(mainlayout)/dashboard" -name 'page.tsx' | wc -l                   # 27
find "app/(mainlayout)/dashboard" -path '*/@flow/*' -name 'page.tsx' | wc -l # 10  (intercepts)
grep -c 'page: "app' lib/operator/routes.ts                                  # 24  (OPERATOR_ROUTES)
grep -rl '^  requireOperator();' "app/(mainlayout)/admin" --include=page.tsx | wc -l    # 25  (gated pages)
grep -rl '^  requireOperator();' "app/(mainlayout)/admin" --include=actions.ts | wc -l  # 8   (write path)
```

Two of these disagree on purpose and that disagreement is the row-31 note: 25 page modules call
`requireOperator()`, while `OPERATOR_ROUTES` enumerates 24, because `/admin/spec/ui-v2` is a redirect
door and is excluded from the enumerated set by name.

If a count moves, the row that moved — not the number — is what this page needs: add the file with
its gate sequence, or say in the row's note why it is outside the set. `tests/operator-seam.test.ts`
fails on an admin page that is neither in `OPERATOR_ROUTES` nor in `OPERATOR_EXCLUDED_PATTERNS`, so a
missing row is a red gate rather than a stale table.

## What this inventory does not settle

- **The home of the operator code.** In-repo module, own package, own deployment, own repo — the
  ADR's §7, still roadmap. This page lists files so that decision has a complete list to move.
- **The role rungs.** `requireAdmin`, `requireSpecReader` and `requireRole("support")` are recorded
  as measured, not endorsed; the permission decision is `/admin/permissions` and
  `docs/specs/v2-prototype/crud-matrix.md`.
- **The two page files and seven component files still in the seam baseline**
  (`tests/fixtures/operator-seam-baseline.json`). They are coupling, not gate, and the seam test
  prints them every run.

<!-- docs-nav:begin -->

[Docs hub](../README.md) › **Specs & design briefs** › Operator surfaces · prev [ADR — operator surface separation](operator-separation-adr.md) · next [Plan / Spec / Build / Review (binding spec)](plan-spec-build-review.md)

<!-- docs-nav:end -->
