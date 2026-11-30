# Plan / Spec / Build / Review — the delivery lifecycle, one vocabulary

<!-- docs-nav:begin -->

[Docs hub](../README.md) › **Specs & design briefs** › Plan / Spec / Build / Review (binding spec) · prev [Operator surfaces](operator-surfaces.md) · next [The spec register's GitHub join](spec-register-coverage.md)

<!-- docs-nav:end -->

**Status: binding spec, ready to card.** It answers, for every register row and every review
artifact: what phase the work is in, who may move it, what fact moves it, what refuses an illegal
move, where that fact is stored, and what a reader of `/admin/spec` and `/admin/review` sees. Every
product decision this refactor needs is taken here; an executor card quotes this file rather than
re-deciding.

Two surfaces, one lifecycle. `/admin/review` reads the artifacts; `/admin/spec` reads the
agreement. Neither can say _where a row is_, and that is the refactor.

## 1. What exists today, measured

Measured 2026-11-29 on `main` `87ec95287` (register generated 2026-11-28) and on the live app.

| Thing               | Home                                                                                       | Count / value                                                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Register rows       | `data/spec/validation.json`                                                                | **88** rows; 76 in the agreement, 12 Beyond; sections 28 / 20 / 13 / 27                                                                 |
| Register provenance | `content/spec.ts`, E42                                                                     | `VALIDATION.csv@47a1eadb`, register `2.0.0-rc1.2`, main `0ebca6823`, `quotesIncluded: false`                                            |
| Register statuses   | `SPEC_STATUSES`                                                                            | Delivered 27 · Over-Delivered 20 · Partial 13 · Offset 9 · Tentative 15 · Out of Scope 4                                                |
| Register sign-off   | `row.review.{pm,design}`, `row.approval.{jaden,walt}`                                      | **88 / 88 / 88 / 88 read `Pending`** — no row carries a value                                                                           |
| Filed issues        | `riolabs-ai/alignsynch-web`, label `spec`                                                  | **28** open/closed (#1268–#1295); 2 closed carry `spec:reviewed` (#1269, #1271); **0** carry `spec:approved`                            |
| Issue vocabulary    | `lib/spec/issues.ts`                                                                       | `spec`, `tier/R1`, `tier/R2`, `tier/Later`, `area/*`, `spec:reviewed`, `spec:approved`; **no `phase/*` label exists in the repo today** |
| Review artifacts    | `/admin/review`; `data/review-artifacts.ts` + `docs/review/artifacts.json`                 | **11** artifacts in 3 release groups (v1.17.0 · 1, v1.16.0 · 3, v1.7.0 · 7)                                                             |
| Review store        | Postgres `review_artifact`, `review_todo`, `review_issue`, `review_issue_comment` (`0037`) | authored artifacts mirrored from the fixture; todos and issues written at runtime through `act()`                                       |
| Delivery reading    | `lib/spec/delivery.ts` (#1452)                                                             | four readings — `delivered`, `not-planned`, `open`, `unrecorded` — compared against the register's status                               |
| Per-merge ledger    | `/admin/docs/updates`, E44                                                                 | one JSON per feat/fix PR                                                                                                                |
| Workflow prose      | `docs/getting-started/workflow.md`                                                         | five stages: Capture · Repeatability · Depth · Artifact · Stack                                                                         |

The surfaces are read in three different places and **nothing joins them**. A row can be
`Tentative` in the register, `closed/completed` in GitHub, covered by an artifact whose checklist is
1 / 3 done, and shipped in a release — and no screen says so.

## 2. The seven defects this refactor removes

| #   | Defect                                                                                                                                       | Evidence                                                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| D1  | **No phase.** No surface can answer "is this row planned, specified, being built, or in review".                                             | `content/spec.ts` has six _agreement_ statuses and no lifecycle field; `validation-matrix.tsx` draws status only.            |
| D2  | **Sign-off is a snapshot, and it is empty.** The register prints `Pending` for 88 rows while the live fact is a label.                       | 352 `Pending` cells; 2 rows are in fact reviewed (#1269, #1271); the matrix's own comment says "there is no sign-off store". |
| D3  | **No gate.** A label can be set in any order; `spec:approved` on a row with no merged PR is accepted by every reader.                        | 0 approvals exist, so the gate has never been exercised — it is not "working", it is untested.                               |
| D4  | **Review feedback is disconnected.** An artifact's open issue cannot block a row, and a row's approval cannot require the artifact.          | `review_issue` has no link to a register row; the artifact fixture carries no `specRows`.                                    |
| D5  | **Three vocabularies, no dictionary.** Agreement statuses (6), delivery readings (4), workflow stages (5), phases (0).                       | `content/spec.ts`, `lib/spec/delivery.ts`, `workflow.md`.                                                                    |
| D6  | **The delivery read cannot express "in review".** `closed/completed` collapses shipped-and-approved with shipped-and-unreviewed.             | `SPEC_DELIVERY_STATES` has no `review`.                                                                                      |
| D7  | **No rollback story.** Labels are the only write path and nothing states what removing one means, so a wrong label is permanent in practice. | `docs/operations/*` names no relabel procedure.                                                                              |

## 3. The target model — four phases, six states, one store

### 3.1 States

| State     | Kind     | Meaning                                                     |
| --------- | -------- | ----------------------------------------------------------- |
| `plan`    | phase    | In the register, not yet specified. Nothing filed.          |
| `spec`    | phase    | Filed and specified: issue open, Definition of Done agreed. |
| `build`   | phase    | A branch or PR exists and the work is being written.        |
| `review`  | phase    | Merged, awaiting the review decision on the row.            |
| `done`    | terminal | Merged **and** approved. The row ships.                     |
| `dropped` | terminal | Closed `not_planned`. The row will not ship and says why.   |

Four phases, two terminals, six values, one list: `SPEC_PHASES` in `content/spec.ts`.

### 3.2 The one store: GitHub labels

**Phase and sign-off are declared on the issue, as labels, and nowhere else.** The register file
stays generated and read-only; Postgres stays the review _conversation's_ store; the app gains no
write path. This is the owner's 2026-11-19 decision ("let forget in app editing and do gh", AS-15)
applied to the one fact it did not cover: an approval is not a register edit, and a label is a fact
GitHub already timestamps and attributes.

New labels in `riolabs-ai/alignsynch-web` (six, one per state):

| Label           | Colour    | Rule                                                      |
| --------------- | --------- | --------------------------------------------------------- |
| `phase/plan`    | `#cbd5e1` | Declared: this row is planned, nothing filed yet.         |
| `phase/spec`    | `#a3e635` | Declared: the issue exists and the DoD is agreed.         |
| `phase/build`   | `#7dd3fc` | Declared: a PR is open against this row.                  |
| `phase/review`  | `#f59e0b` | Declared: merged, review underway.                        |
| `phase/done`    | `#22c55e` | Declared: approved and shipped.                           |
| `phase/dropped` | `#94a3b8` | Declared: will not ship; the issue must be `not_planned`. |

A **label is a declaration, never an inference**. The app prints a declared phase differently from a
derived one (`declared` vs `derived` on the reading), so a reader can tell "somebody said build" from
"nothing says anything and the issue is open".

### 3.3 Derivation, when no `phase/*` label is present

`lib/spec/phase.ts` is pure: register row + issue facts in, reading out. Precedence, in order:

| #   | Condition                                        | Reading    | Source       |
| --- | ------------------------------------------------ | ---------- | ------------ |
| 1   | exactly one `phase/*` label                      | that phase | `declared`   |
| 2   | two or more `phase/*` labels                     | `null`     | `ambiguous`  |
| 3   | no issue filed                                   | `plan`     | `derived`    |
| 4   | issue open                                       | `spec`     | `derived`    |
| 5   | issue closed, `state_reason: not_planned`        | `dropped`  | `derived`    |
| 6   | issue closed `completed` + `spec:approved` label | `done`     | `derived`    |
| 7   | issue closed `completed`, no `spec:approved`     | `review`   | `derived`    |
| 8   | issue closed with no `state_reason`              | `null`     | `unrecorded` |

A `null` reading is printed as `—` and never guessed: "nobody recorded why this closed" is an
answer, and the matrix already draws it that way for delivery (#1452).

### 3.4 Gates — what a declaration must satisfy

`phaseGateProblemsOf(row, issue, declaredPhase)` returns a problem code, never a boolean:

| Declaring       | Requires                                                          | Refusal code                  |
| --------------- | ----------------------------------------------------------------- | ----------------------------- |
| any             | an issue carrying `<!-- spec-row:<id> -->` matching the row       | `row-mismatch`                |
| any             | at most one `phase/*` label                                       | `phase-ambiguous`             |
| `phase/spec`    | `requirement`, `definitionOfDone` non-empty; ≥ 1 `evidence` entry | `spec-incomplete`             |
| `phase/build`   | `tier/*` **and** `area/*` labels; issue open                      | `not-ready-to-build`          |
| `phase/review`  | `spec:reviewed` label present                                     | `not-reviewed`                |
| `phase/done`    | `spec:approved` present **and** issue closed `completed`          | `not-approved` / `not-merged` |
| `phase/dropped` | issue closed `not_planned`                                        | `drop-unrecorded`             |

The gates are the _ordering_: spec before build, build before review, review before done. A
declaration that skips one is refused by name, and `/admin/review` draws the code beside the row.

**Where this is enforced.** The pure functions are unit-tested in `tests/spec-phase.test.ts` (a gate
step). The network shell `pnpm phase:check` reads the 28 issues and fails on any problem — it is run
by the release (step 0 of `docs/operations/releasing.md`) and by the review lane's banner. It is
**not** a `verify.sh` step: the gate holds no token and no network, and a check that needs either is
the red push this repo has already paid for. The gate keeps the tests; the release keeps the run.

## 4. Responsibilities — who may do what

The app's own ladder (`content/identity.ts::USER_ROLES`, `lib/admin/roles.ts`) is unchanged. Builders
are kanban executor profiles and have no app role at all; they act in GitHub.

| Phase     | Acts                                  | Right in the app                                      | Right in GitHub                                                               |
| --------- | ------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| `plan`    | owner                                 | read the row; file it (via the spec intake)           | create the issue with the row marker                                          |
| `spec`    | admin (**PM**) and admin (**design**) | read; tick artifact TODOs; close/open artifact issues | set `phase/spec`, `spec:reviewed`                                             |
| `build`   | builder profile (kanban executor)     | none — no route under `/admin` accepts a build write  | set `phase/build`; open the PR; the PR body carries `<!-- build-row:<id> -->` |
| `review`  | admin (**design**) then owner         | read; the review lane names the code                  | `spec:reviewed` → `phase/review` → `spec:approved`                            |
| `done`    | owner                                 | read                                                  | `phase/done`; the release note cites the row                                  |
| `dropped` | owner                                 | read                                                  | close `not_planned`; `phase/dropped`                                          |

Rules that follow and are not negotiable:

- **One writer per fact.** The phase is the issue's label — never the register's, never the review
  store's. The review conversation is the review store's. The agreement's status is the register's.
  No surface recomputes one from another; it _compares_ and prints the drift.
- **A `stakeholder` reads and never declares.** `requireSpecReader()` already admits
  `stakeholder|admin|owner` and refuses `support`; `/admin/review` additionally requires
  `requireAdmin()`. The review lane inherits `requireSpecReader()` and does not widen it.
- **A builder cannot approve.** `spec:approved` and `phase/done` are the owner's; the review lane
  draws them as a leaving link to GitHub with the owner named, never as an in-app control.

## 5. What changes, file by file

### 5.1 Model (pure, `data:check`-compiled)

| File                       | Change                                                                                                                                                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/spec.ts`          | add `SPEC_PHASES = ["plan","spec","build","review","done","dropped"]`, `zSpecPhase`, `PHASE_LABEL_PREFIX = "phase/"`, `phaseLabelOf()`, and `SPEC_PHASE_GATES` (the table in §3.4 as data)                                                                       |
| `lib/spec/phase.ts`        | **new.** `SpecPhaseReading` (`phase`, `source: "declared" \| "derived" \| "ambiguous" \| "unrecorded"`, `label`, `declaredAt` no — see 5.2), `phaseOf(row, issue)`, `phaseGateProblemsOf(...)`, `phaseCountsOf(readings)`; no React, no `pg`, no clock, no fetch |
| `lib/spec/phase-issues.ts` | **new.** the network shell: `readSpecPhases()` reusing `SPEC_ISSUES_TAG`; returns the same three answers as `issues-cache.ts` (`ready` / `stale` / `unavailable`), never an empty register                                                                       |
| `lib/spec/delivery.ts`     | add `review` to `SPEC_DELIVERY_STATES`, derived from `phaseOf` (§3.3 rules 6–7); `agreesWithDeclared` unchanged in meaning                                                                                                                                       |
| `lib/spec/issues.ts`       | parse the `phase/*` label into `SpecIssue.phaseLabel` (one token, `null` when absent or duplicated)                                                                                                                                                              |

`lib/spec/phase.ts` **imports** `SPEC_PHASES`; it never re-lists the words. E46 asserts the single
home.

### 5.2 Artifact ↔ row links (fixture, no migration)

| File                           | Change                                                                                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data/review-artifact-rows.ts` | **new.** `REVIEW_ARTIFACT_ROWS: readonly { artifactId: string; rowIds: readonly string[] }[]` — authored, ≤ 8 rows per artifact                                                                             |
| `scripts/data-check.ts`        | **E45** — every `artifactId` exists in `data/review-artifacts.ts`; every `rowId` exists in `data/spec/validation.json`; no artifact id appears twice; a row appearing on two artifacts is legal and counted |
| `lib/review/artifacts.ts`      | `shelfOf()` gains the reverse index `rowsOf(artifactId)` and `artifactsOf(rowId)`, from the fixture, so a shelf entry can print _covers APP-05_                                                             |

Why a fixture and not a column: the link is authored (a person decides which artifact serves which
row), and `review_artifact` is a mirror of `data/review-artifacts.ts` (`db:seed` / `db:verify`). A
column would need a migration, a mirror rule and a V-invariant for a fact that never changes at
runtime. **No migration is added by this refactor.**

### 5.3 Surfaces

| Route                       | Change                                                                                                                                                               |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin/review`             | second view `?view=phases` (no new route, no rail row, no rail regeneration). Force-dynamic already.                                                                 |
| `/admin/review` (artifacts) | each artifact row gains a _covers_ line: `covers APP-05 · APP-09` as chips that link to `?row=<id>&view=phases`; a row renders nothing when the artifact covers none |
| `/admin/spec/validation`    | the Review and Approval columns are replaced by one **Sign-off** column (§6.3); the 352 `Pending` cells stop rendering                                               |
| `/admin/spec` (overview)    | a **Delivery phases** band under the gauge: four counts + one link to `/admin/review?view=phases`                                                                    |
| `/admin/docs/updates`       | unchanged; the release note cites the row id, which §7 makes a check                                                                                                 |

No route is added, so `data/nav-menu.json`, `pnpm nav:menu --check` and E43 are untouched.

## 6. The screens, in detail

### 6.1 `/admin/review?view=phases` — the delivery board

Four columns, in phase order: **Plan · Spec · Build · Review**. Terminal rows are collapsed under a
`Closed` group (done / dropped) that is closed by default, so the board is a worklist.

Each card carries, in this order:

1. `row.id` and `row.requirement` (one line, truncated by CSS, never by the model).
2. The phase chip: `<label> · declared|derived`, or `—` with the reason (`ambiguous`, `unrecorded`).
3. `group` and `tier` — the register's story and the issue's tier label.
4. **Covers**: each linked artifact's title + `n / m done` + open issue count; `none` when the row
   has no artifact and the phase is `build` or later (that is a warning row, not an error).
5. **Problem**: the gate code (§3.4) in words, when the declared phase fails its gate.
6. A `LeavingLink` to the issue (`#1269 — opens in a new tab`).

Emptying the board: a column with no rows says so in one sentence; the page never invents a row.

**Degradation.** When `readSpecPhases()` answers `stale`, the board renders with
`a copy from <instant>` in the header. On `unavailable`, the board is **not** drawn: the page shows
the register rows in a `plan?` column with `the issue read did not answer — nothing here is a
reading` and the refresh control the spec pages already have. An outage is never an empty board.

### 6.2 Word budget

Every new string lives in `data/pages/admin-review.ts` (and `admin-spec.ts` for the matrix column and
the overview band). `data:check` E23 is a **0-budget** rule on these surfaces: a literal in a
component is a build failure, so a card that adds copy adds a key. Column headings, chip words,
empty states, the degradation sentence, the six state names and the seven refusal codes are copy.

### 6.3 `/admin/spec/validation` — Sign-off replaces Pending

One column, three lines per row:

```text
build · declared            ← phase chip: word + source
reviewed ✓  approved —      ← labels: ✓ = present, — = absent (never "Pending")
not-approved                ← the gate code, only when a declaration fails
```

- The register's `review{pm,design}` and `approval{jaden,walt}` fields stay in
  `data/spec/validation.json` (they are the agreement's own record, generated from the CSV) and
  **stop being rendered**. They read `Pending` on 88 rows today; that is not a fact about the
  build, and printing it beside a live label is D2.
- A row with no issue keeps the em dash `—` the issue column already uses: "never filed" and
  "filed, not reviewed" stay different answers.
- "Pending" remains a legal word **only** for the agreement's fields in prose; it is not a render.

### 6.4 `/admin/spec` — the phase band

Under the 58 % gauge, a band of four counts (`plan 0 · spec 12 · build 3 · review 9 · done 4`, from
the read) and the sentence that names where the counts come from (`28 filed rows · GitHub labels read
<instant>`). Counts are `phaseCountsOf()`, never typed.

## 7. Edge cases — each with its required answer

| #     | Case                                                        | Required answer                                                                                                        |
| ----- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| EC-1  | A row is `phase/dropped` but the issue is still open        | `drop-unrecorded` in the Sign-off column and the board; the board keeps the row in Review, not in Closed               |
| EC-2  | Two `phase/*` labels (a bad drag in the GitHub UI)          | reading `null`, source `ambiguous`; `/admin/review` prints **both** label names and the sentence naming the fix        |
| EC-3  | `phase/review` with no `spec:reviewed`                      | `not-reviewed`; the board shows it in Review with the problem, and does not move the row back                          |
| EC-4  | `phase/done` on an open issue                               | `not-merged`                                                                                                           |
| EC-5  | An issue closed `completed` with no `state_reason`          | reading `null`, source `unrecorded`, printed `—` with the words "GitHub did not record a reason"                       |
| EC-6  | A PR body carries `build-row:APP-05` but the issue does not | nothing in the app reads PRs; `phase:check` warns `pr-row-unfiled` (a build exists that no row owns)                   |
| EC-7  | An artifact covers a row that the register drops            | `data:check` E45 fails on the orphan link; the fix is a fixture edit, never a rendered fallback                        |
| EC-8  | An artifact covers no row                                   | legal (`rowIds: []` implicitly — the artifact simply has no entry); its row prints no _covers_ line                    |
| EC-9  | The GitHub read is rate-limited mid-render                  | `stale` for 60 s from `lastGood`, then `unavailable`; never an empty set and never a 500                               |
| EC-10 | More than 100 `spec` issues exist                           | `fetchSpecIssues` already refuses a full page rather than truncating; the answer is `unavailable` with that reason     |
| EC-11 | A row is filed in another repo than `alignsynch-web`        | out of scope by construction: `SPEC_ISSUES_REPO` is one spelling; a second repo means a second read, carded separately |
| EC-12 | A `spec:approved` row is later reopened                     | the derived reading falls back to `spec` (rule 4); `phase/done` left behind is `not-merged` and is named               |
| EC-13 | Two artifacts cover the same row                            | legal; the board lists both and the _covers_ cell counts them                                                          |
| EC-14 | The register regenerates and a row id disappears            | E42 compares the register to the CSV; E45 then fails on the orphaned artifact link — both named, neither silent        |

## 8. Rollback

Three layers, each independently reversible, none needing a migration:

| Layer                  | Reversal                                                                                                                                               | Proof it took                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| The phase band / board | `FLAG_PRODUCT_SPEC_PHASE=0` closes the capability (`requireSpecPhase()`); `/admin/review` renders the artifact shelf only, `/admin/spec` the old gauge | `FLAG_PRODUCT_SPEC_PHASE=0 pnpm build` and the two routes render unchanged |
| A wrong declaration    | delete the `phase/*` label. The reading falls back to rules 3–8, which is a complete state rollback with no app change                                 | `/admin/review?view=phases` shows `derived` again                          |
| The artifact links     | delete `data/review-artifact-rows.ts` and its E45 call; the shelf renders exactly as today                                                             | `pnpm data:check` green, `/admin/review` unchanged                         |
| The matrix column      | revert the component; the register file is untouched throughout                                                                                        | `pnpm data:check` and the matrix render as `main`                          |

**Nothing in the review store changes**, so there is no data to restore: `0037`'s four tables and
every TODO / issue / comment survive every rollback above. That is the reason the phase lives in
labels and not in Postgres.

## 9. Work breakdown — four cards, one writer each, in this order

| Card | Scope                                                                                                         | Depends on |
| ---- | ------------------------------------------------------------------------------------------------------------- | ---------- |
| B1   | `content/spec.ts` + `lib/spec/phase.ts` + `lib/spec/issues.ts` label parse + `tests/spec-phase.test.ts` + E46 | —          |
| B2   | `lib/spec/phase-issues.ts` + `scripts/phase-check.mjs` + `pnpm phase:check` + release step 0                  | B1         |
| B3   | `data/review-artifact-rows.ts` + E45 + `shelfOf()` reverse index + the artifact _covers_ line                 | B1         |
| B4   | `/admin/review?view=phases` + the Sign-off column + the phase band + copy keys + `FLAG_PRODUCT_SPEC_PHASE`    | B1, B2, B3 |

B4 touches three surfaces and two copy files; B1–B3 are additive and land first. The parity manifest
does not move: `/admin/*` is not one of the seven parity routes, and the default `/admin/review` view
is unchanged by B4's new view.

## 10. Acceptance criteria — each one a command

| #     | Criterion                                                                                                 | Command / proof                                                                                         |
| ----- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| AC-1  | The six states exist once, in `content/spec.ts`, and no module re-lists them                              | `grep -rn "phase/plan" lib components app \| grep -v content/spec.ts` → 0 lines; E46 green              |
| AC-2  | Every derivation rule in §3.3 has a test, positive and negative                                           | `pnpm vitest run tests/spec-phase.test.ts` → the eight rules named as test titles, all pass             |
| AC-3  | Every gate in §3.4 returns its code, never a boolean                                                      | same test file: seven `it()` blocks, one per code                                                       |
| AC-4  | A declared phase beats a derived one; an ambiguous pair yields `null`                                     | test cases `declared-wins`, `two-labels-ambiguous`                                                      |
| AC-5  | `phase:check` fails by name on the current tree (today: 28 rows, 0 approvals, 26 rows unfiled)            | `pnpm phase:check; echo $?` → non-zero, and the output names every problem code with a row id           |
| AC-6  | `phase:check` passes once every filed row carries a legal declaration                                     | after the backfill: exit 0, and the printed census reads `28 filed · 28 declared`                       |
| AC-7  | The release cannot start on a failing phase check                                                         | `docs/operations/releasing.md` step 0 runs `pnpm phase:check`; `release.sh` exits non-zero when it does |
| AC-8  | `data:check` E45 refuses an artifact link to a row the register does not carry                            | knowingly break one link → `pnpm data:check` exits 1 naming `E45` and the path                          |
| AC-9  | E45's census prints the link count every run                                                              | `pnpm data:check \| grep E45` → `N artifact→row links, 0 orphaned`                                      |
| AC-10 | `/admin/review?view=phases` renders four columns over the 28 filed rows and links every artifact it names | `pnpm dev`, sign in, open the view: 4 headings, 28 cards, each `covers` chip opens that row's card      |
| AC-11 | A row with no artifact and phase `build` renders the _no artifact_ warning, not an error                  | the board's copy for that state is drawn once; no red                                                   |
| AC-12 | The board degrades to a sentence, never to an empty board, on a failed read                               | run with an unreachable GitHub (`SPEC_ISSUES_API` override) → the degradation sentence, no cards        |
| AC-13 | `/admin/spec/validation` no longer renders the word `Pending`                                             | `curl -s <local>/admin/spec/validation \| grep -c Pending` → 0 (signed in)                              |
| AC-14 | The Sign-off column prints the phase word **and** its source (`declared` / `derived`)                     | a row with a label and a row without both show their source word                                        |
| AC-15 | The phase band's four counts equal `phaseCountsOf()` over the same read                                   | the band prints the read's instant; a `--json` flag on the read (test-only) prints matching numbers     |
| AC-16 | `FLAG_PRODUCT_SPEC_PHASE=0` restores every surface                                                        | `FLAG_PRODUCT_SPEC_PHASE=0 pnpm build` and the two routes render as `main`; the flag is documented      |
| AC-17 | The full gate stays green and DB-free                                                                     | `bash scripts/verify.sh` exit 0 with `DATABASE_URL` unset                                               |
| AC-18 | The doc is in the hub, nav-generated and link-clean                                                       | `pnpm docs:check` exit 0; `docs/specs/plan-spec-build-review.md` listed once with its nav block         |
| AC-19 | Two brands, one tree: the new surfaces are gated by capability, not by brand name                         | `BRAND=quizhub bash scripts/verify.sh` and `BRAND=alignsynch` both exit 0; `pnpm parity` unchanged      |
| AC-20 | The prose workflow and this spec agree, or the prose links here                                           | `docs/getting-started/workflow.md` §3 links this file and names the four phases                         |

AC-5 and AC-6 are the only criteria that need a token; both name it (`GH_TOKEN`) in the card.

## 11. MUST NOT

- **Do not add a `phase` column, table or enum to Postgres.** The phase is a label; a second copy is
  the defect this refactor removes (D1/D2), and `0037`'s store is a conversation, not a state.
- **Do not write to GitHub from the app.** No server action, no mutation route, no `octokit` write:
  AS-15 stands, and the review lane's controls are `LeavingLink`s.
- **Do not render `Pending`.** A snapshot printed beside a live fact is D2; the register's fields
  stay in the file and out of the render.
- **Do not derive a phase from a label's absence by guessing.** Rules 3–8 are the whole permitted
  inference; anything else is `—` with the reason.
- **Do not widen the party that reads.** A `member` still gets the unknown-URL 404, a `support`
  seat still does not read the spec, and the review lane adds no role.
- **Do not put `phase:check` in `verify.sh`.** It needs a token and a network; the gate keeps the
  pure tests and the release keeps the run.
- **Do not touch the review store's schema.** No migration, no backfill, no mirror rule.

## 12. Product decisions taken here (so no executor re-decides)

1. Four phases, two terminal states, six words — §3.1.
2. The store is GitHub labels; the app never writes — §3.2.
3. Derivation has exactly eight rules and two null outcomes — §3.3.
4. Seven gate codes, and a declaration is refused rather than downgraded — §3.4.
5. The board is a query view on `/admin/review`, not a new route — §5.3.
6. The artifact↔row link is a fixture, not a column — §5.2.
7. The register's sign-off fields stop rendering — §6.3.
8. `phase:check` belongs to the release, not the gate — §3.4.
9. The capability is `product.spec-phase`, closed by `FLAG_PRODUCT_SPEC_PHASE=0` — §8.
10. Builders have no app role; their write surface is GitHub and the PR body marker — §4.

<!-- docs-nav:begin -->

[Docs hub](../README.md) › **Specs & design briefs** › Plan / Spec / Build / Review (binding spec) · prev [Operator surfaces](operator-surfaces.md) · next [The spec register's GitHub join](spec-register-coverage.md)

<!-- docs-nav:end -->
