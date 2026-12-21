/**
 * `pnpm data:check` — every fixture in `data/` is validated against the zod model
 * at build time.
 *
 * Two layers, deliberately separate:
 *
 *  1. PER-RECORD  — the schema in `content/`. An unknown key is an error (every
 *     object is `strict()`), which is what makes a fixture drift a red build
 *     instead of a silently carried field.
 *  2. COLLECTION  — the invariants a single record cannot see: unique ids across
 *     collections, category scope, referential links, route existence.
 *
 * Diagnostics are collected, not thrown, so one run reports every problem instead
 * of the first one. Exit code is 1 if any E* check fails.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

import { sessionTemplateProblems, zAssessment, zAssessmentSession } from "../content/assessment";
import { zArticleCollection, zKbArticle, zNewsArticle, zTip } from "../content/article";
import {
  assertCategoryScopes,
  assertRenderableCategories,
  zCategories,
  type Category,
} from "../content/category";
import {
  categories as quizCategoryTable,
  categories as taxonomyTable,
  quizCategories as quizSubjects,
} from "../content/categories";
import {
  zQuiz,
  zQuizAuthoringCard,
  zQuizCard,
  selectQuizAuthoringCard,
  selectQuizCard,
  type Question,
  type Quiz,
} from "../content/quiz";
import { zQuizComment, zQuizResult, zQuizReview } from "../content/quiz-result";
import { ROUTE_PATTERNS, routeManifest } from "../content/routes";
import { zNavDocument } from "../content/nav";
import { coverageLine, coverageOf, inventoryDocument } from "../lib/nav-reconcile";
import { inventoryFrom } from "./nav-inventory";
import { updatesCheck } from "./updates-check";
import { matchRoute, normalizePath } from "../content/route-manifest";
import {
  NOTIFICATION_ICON_KEYS,
  checkContactRefs,
  checkConversationRefs,
  checkNotificationRefs,
  checkSocialInstants,
  zContact,
  zConversation,
  zNotification,
  type RouteResolution,
} from "../content/social";
import { DEMO_NOW_ISO } from "../content/core";
import { assessmentSessions, assessments } from "../data/assessments";
import { demoBundleProblems, readStore } from "./bundles";
import { categories as quizCategoryRows } from "../data/categories";
import { contacts as modelContacts, conversations as modelConversations } from "../data/chat-data";
import { categories as tipCategoryTable, tips } from "../data/creator-tips-data";
import { alignSynchArticlesData } from "../data/knowledge-base-alignsynch-data";
import { articlesData } from "../data/knowledge-base-data";
import { categories as newsCategoryTable, newsData } from "../data/news-data";
import { notifications } from "../data/notifications";
import { browseQuizzes } from "../data/browse-quizzes";
import { catalogueAliases, quizShelves, shelvedIds } from "../data/quiz-catalogue";
import { quizAnalytics } from "../data/quiz-analytics";
import { promotions } from "../data/promotions";
import { quizzes as quizRecords } from "../data/quizzes";
import { authoredQuizzes } from "../data/authored-quizzes";
import { createdQuizzes } from "../data/created-quizzes";
import { currentQuiz } from "../data/currentQuiz";
import { mockQuizzes } from "../data/mock-quizzes";
import { searchIndex } from "../data/searchdata";
import { surfaceRegistry, surfaceRegistryProblems, zSurface } from "../data/surface-registry";
import { users } from "../lib/data/users";
import { isFileMedia, zMediaRegistry, type MediaEntry } from "../content/media";
import { specRegisterProblems, zSpecValidation } from "../content/spec";
import { zLeaderboardRow, zPlayer, zWinEvent } from "../content/people";
import { zMetricTable } from "../content/metrics";
import { media } from "../data/media";
import { affiliateTiers, earningSources, metricTable, streakRewards } from "../data/metrics";
import { battleModes, battleRoundOptions } from "../data/battle-modes";
import { dailyChallengeBadges } from "../data/daily-challenge";
import { quizComments } from "../data/quiz-comments";
import { quizResults } from "../data/quiz-results";
import { quizReviews } from "../data/quiz-reviews";
import { leaderboards, players, winEvents } from "../data/players";
import { promotionFindings } from "./data-check-promotions";
import { peopleFindings } from "./data-check-people";
import { COPY_LITERAL_MAX, copyProblems, measureRoute } from "./copy-refs";
import { pageCopies } from "../data/pages";
import { pageCopyBudget } from "../data/pages/budget";
import { copiedFixtureText, moduleRecordArrays } from "./island-refs";
import { imageCensus, imageProblems, nextImageTags } from "./image-refs";
import {
  breakdownProblems,
  metricKeyProblems,
  rangeProblems,
  renderedTableKeys,
  streakRewardProblems,
  tierBandProblems,
  unusedMetricKeys,
} from "./metric-invariants";
import {
  MODE_RULE,
  battleModeProblems,
  dailyChallengeRewardProblems,
  modeWiringProblems,
} from "./mode-invariants";
import { durationLabels, findMetricLiterals, relativeLabels } from "./metric-refs";
import { clientGraphFindings, hasClientDirective } from "./client-graph";
import {
  TEMPLATE_ANCESTOR_EXEMPTIONS,
  TEMPLATE_ANCESTOR_MIN_WALKED,
  ancestorCensus,
  exportsJsx,
  templateAncestorFindings,
} from "./template-ancestor";
import {
  ALIGNMENT_COPY_EXTRAS,
  ALIGNMENT_COPY_OVERRIDES,
  BRAND_WORD_ALLOWANCES,
  alignmentFixtures,
  brandWordFindings,
  gatedPages,
  type CopySurface,
} from "./brand-word";
import { VOCABULARY_ALIGNMENT_COPY, VOCABULARY_ALLOWANCES, vocabularyFindings } from "./vocabulary";
import { NON_EMPTY_LISTS, censusFindings } from "./ui-census";
import {
  danglingEntries,
  generatedKeys,
  registryProblems,
  unregisteredFiles,
  unregisteredRefs,
} from "./media-refs";
import {
  assetOf,
  assetReferences,
  findDeadLinks,
  findMissingAssets,
  navigationReferences,
  type SourceFile,
} from "./ui-refs";
import { findTaxonomyLiterals, taxonomyEntries, taxonomyVocabulary } from "./taxonomy-refs";
import {
  LEAVING_MIN_WALKED,
  dashboardFiles,
  departureSurfaces,
  marketingRoutes,
  runtimeTableDrift,
  unmarkedLeavingLinks,
  unmarkedLeavingMounts,
} from "./leaving-links";
import { LEAVING_ROUTES } from "../lib/marketing-routes";
import { brands } from "../data/brand";
import { brandIconPaths } from "../lib/brand-icon";
import { decodePng } from "./image-bytes";
import { measureIconAgainstMark } from "./icon-fingerprint";

type Severity = "error" | "warn";
interface Diagnostic {
  code: string;
  severity: Severity;
  message: string;
}

const diagnostics: Diagnostic[] = [];
const err = (code: string, message: string) =>
  diagnostics.push({ code, severity: "error", message });
const warn = (code: string, message: string) =>
  diagnostics.push({ code, severity: "warn", message });

const nodeRequire = createRequire(__filename);

/**
 * The generated fixtures (P3 bulk variation) are gitignored and present only after
 * `pnpm gen`. When the source file exists, its compiled CommonJS module — produced by the
 * same `tsc -p tsconfig.datacheck.json` that compiled this validator — is required and its
 * exported array returned; when it is absent the generated set is simply empty. A present
 * but unloadable module is an E26 error, never a silent skip. (E20 is reserved for WU-5's
 * DUP tier — `docs/operations/history/P2-INVENTORY.md` — so the generator takes the next free code.)
 */
function loadGenerated<T>(label: string, exportName: string): readonly T[] {
  const source = join(process.cwd(), "data", "generated", `${label}.ts`);
  if (!existsSync(source)) return [];
  let moduleValue: unknown;
  try {
    moduleValue = nodeRequire(join(__dirname, "..", "data", "generated", label));
  } catch (cause) {
    err(
      "E26",
      `data/generated/${label}.ts exists but its compiled module failed to load: ${String(cause)}`,
    );
    return [];
  }
  const value = (moduleValue as Record<string, unknown>)[exportName];
  if (!Array.isArray(value)) {
    err("E26", `data/generated/${label}.ts must export \`${exportName}\` as an array`);
    return [];
  }
  return value as T[];
}

/* ------------------------------------------------------------------ *
 * E0 — per-record schema
 * ------------------------------------------------------------------ */

function validateCollection<T>(
  code: string,
  label: string,
  schema: { safeParse: (value: unknown) => { success: boolean; error?: { issues: unknown[] } } },
  records: readonly T[],
): T[] {
  const kept: T[] = [];
  records.forEach((record, index) => {
    const result = schema.safeParse(record);
    if (result.success) kept.push(record);
    else {
      for (const issue of result.error?.issues ?? []) {
        const detail = issue as { path: (string | number)[]; message: string };
        err(code, `${label}[${index}] ${detail.path.join(".") || "(root)"}: ${detail.message}`);
      }
    }
  });
  return kept;
}

const quizzes = validateCollection("E0", "quiz", zQuiz, [...quizRecords]);
const news = validateCollection("E0", "news", zNewsArticle, [...newsData]);
const tipRecords = validateCollection("E0", "tip", zTip, [...tips]);
const kbRecords = validateCollection("E0", "kb", zKbArticle, [
  ...articlesData,
  ...alignSynchArticlesData,
]);
const contacts = validateCollection("E0", "contact", zContact, [...modelContacts]);
const conversations = validateCollection("E0", "conversation", zConversation, [
  ...modelConversations,
]);
const notificationRecords = validateCollection("E0", "notification", zNotification, [
  ...notifications,
]);

/**
 * The record model's two template collections (issue #128). An assessment is a
 * template — Items, no parties; a session is that template copied and given two
 * parties, so the Opinions live on the session. Neither carries a Gap: the Gap is
 * `gapOf(one, other)` over two scores, and there is no field to drift.
 *
 * These are the **fixtures**, and they are validated whatever else is installed: they are
 * the demo bundle's source, so a fixture that stops parsing is a red build even when a
 * tenant store is active (E33 below).
 */
const assessmentRecords = validateCollection("E0", "assessment", zAssessment, [...assessments]);
const sessionRecords = validateCollection("E0", "assessment session", zAssessmentSession, [
  ...assessmentSessions,
]);

/* ------------------------------------------------------------------ *
 * E32 — the shipped demo bundle is the canonical export of the fixtures
 *
 * `data/bundles/demo-dataset.alignsynch.json` is the artifact a tenant installs (#147), so
 * it is generated and gated the way `docs/glossary.md` is: `pnpm bundles export --dataset
 * --fix` writes it, and this compares the committed bytes with a fresh canonical export of
 * `data/assessments.ts`. A fixture edited without regenerating the bundle is drift in a
 * file other people import, and nothing else in the gate can see it — the records are
 * valid, the bundle is valid, and they say different things. The `appVersion` stamp is part
 * of that comparison (#1320): the file names the build that made it, so a stamp that is not
 * `package.json`'s version is a false answer to whoever imports it.
 * ------------------------------------------------------------------ */

for (const problem of demoBundleProblems()) {
  err("E32", problem);
}

/* ------------------------------------------------------------------ *
 * E33 — the tenant store, when one has been imported
 *
 * `data/generated/assessments.json` is where `pnpm bundles import` writes (gitignored), and
 * when it exists it is **the active set**: it supersedes the fixtures for the app-facing
 * collections and for E1/E2/E31 below. It is absent on a fresh clone, which is why the demo
 * bundle and the fixtures still matter — deleting the store resets the tenant to them.
 *
 * A store is validated as what an import validated: the dataset payload shape (E0 per
 * record), then the collection rules (E1/E2/E31 shape). One store in one file, so the same
 * three rules are the whole contract.
 * ------------------------------------------------------------------ */

const store = readStore();
if (store.kind === "invalid") {
  for (const problem of store.problems) err("E33", problem);
}

/** The active assessment collections: the store when it is valid, the fixtures when absent. */
const activeAssessmentRecords =
  store.kind === "valid" ? store.records.templates : assessmentRecords;
const activeSessionRecords = store.kind === "valid" ? store.records.sessions : sessionRecords;

/* the whole taxonomy table, in one pass */
const categoryTable: readonly Category[] = taxonomyTable;
const parsedTable = zCategories.safeParse(categoryTable);
if (!parsedTable.success) {
  for (const issue of parsedTable.error.issues) {
    err("E0", `category table ${issue.path.join(".")}: ${issue.message}`);
  }
}
for (const [label, table] of [
  ["news", newsCategoryTable],
  ["tip", tipCategoryTable],
] as const) {
  for (const row of table) {
    if (!categoryTable.some((category) => category.id === row.id)) {
      err(
        "E0",
        `data/${label}-data re-exports category "${row.id}" which is not in the taxonomy table`,
      );
    }
  }
}

/* ------------------------------------------------------------------ *
 * P3 — generated fixtures (bulk variation), validated when present
 *
 * `pnpm gen` writes `data/generated/quizzes.ts` — quizzes only — which is gitignored.
 * When the file exists the records are folded into every collection check below, so a
 * generated quiz is held to exactly the same invariants as a hand-authored one; when it
 * is absent `allQuizzes === quizzes` and this validator behaves as it did before P3.
 *
 * `data/generated/promotions.ts` is **not** a fixture, and its presence is an E26 error
 * rather than 7 E28 lines. A promotion names `(quizId, slot)` where the slot is a
 * position `data/quiz-catalogue.ts` renders, and the shelves there are literal id lists,
 * so a generated quiz (`quiz-gen-*`) is in no shelf: there is no slot at which its
 * campaign could ever run, and a file of them can only fail E28. Campaigns are curated
 * data (`data/promotions.ts`); the generator deletes a file an older clone left behind.
 * ------------------------------------------------------------------ */

const generatedQuizRecords = loadGenerated<Quiz>("quizzes", "generatedQuizzes");
const generatedQuizzes = validateCollection("E0", "generated quiz", zQuiz, [
  ...generatedQuizRecords,
]);
const allQuizzes = [...quizzes, ...generatedQuizzes];

const generatedPromotionsSource = join(process.cwd(), "data", "generated", "promotions.ts");
if (existsSync(generatedPromotionsSource)) {
  err(
    "E26",
    "data/generated/promotions.ts exists, but promotions are curated data (data/promotions.ts) and are never generated: a promotion is addressed to a position a shelf renders (E28), and a generated quiz is in no shelf, so no slot could ever render its campaign — delete the file (`pnpm gen` removes it)",
  );
}

/* ------------------------------------------------------------------ *
 * E1 — ids and slugs are unique
 * ------------------------------------------------------------------ */

function assertUnique<T extends { id: string; slug: string; kind?: string }>(
  code: string,
  label: string,
  rows: readonly T[],
  keyOf: (row: T) => string,
) {
  const seen = new Map<string, string>();
  for (const row of rows) {
    const key = keyOf(row);
    const owner = seen.get(key);
    if (owner) err(code, `${label}: "${key}" is used by both ${owner} and ${row.id}`);
    else seen.set(key, row.id);
  }
}

const articleCollection = zArticleCollection.safeParse({
  news: newsData,
  tips,
  kb: [...articlesData, ...alignSynchArticlesData],
});
if (!articleCollection.success) {
  for (const issue of articleCollection.error.issues)
    err("E1", `article collection: ${issue.message}`);
}
assertUnique(
  "E1",
  "content ids",
  [...allQuizzes, ...news, ...tipRecords, ...kbRecords],
  (row) => row.id,
);
assertUnique(
  "E2",
  "content slugs",
  [...allQuizzes, ...news, ...tipRecords, ...kbRecords],
  (row) => `${row.kind}/${row.slug}`,
);
assertUnique("E1", "category ids", categoryTable, (row) => row.id);

/**
 * The record model's identity rules (issue #128). A record's id is globally unique
 * like every other content id, and `type/slug` is its URL identity — `type` is the
 * field the lexicon names, so the rule reads the field the model reads instead of
 * re-deriving a `kind` for it.
 */
assertUnique(
  "E1",
  "all record ids",
  [...allQuizzes, ...activeAssessmentRecords, ...activeSessionRecords],
  (row) => row.id,
);
assertUnique("E2", "assessment slugs", activeAssessmentRecords, (row) => `${row.type}/${row.slug}`);
assertUnique(
  "E2",
  "assessment session slugs",
  activeSessionRecords,
  (row) => `${row.type}/${row.slug}`,
);

/* ------------------------------------------------------------------ *
 * E31 — a session is a copy of a template, and that template resolves
 *
 * A template is copied and given parties; the session holds the copy. Two things
 * can go wrong without any single record being invalid: the template it names is not
 * in the collection (a rename that forgot the sessions), or the copy has drifted
 * (an Aspect edited on one side only). Either way the parties are answering Aspects
 * nobody else holds, and nothing renders the difference — so it fails here, against
 * the collection, via `sessionTemplateProblems` (content/assessment.ts), which is
 * pure so the negative case can violate it without a filesystem.
 * ------------------------------------------------------------------ */

for (const problem of sessionTemplateProblems(activeAssessmentRecords, activeSessionRecords)) {
  err("E31", problem);
}

/* ------------------------------------------------------------------ *
 * E3 — the collections the UI joins on
 * ------------------------------------------------------------------ */

const questionOwners = new Map<string, string>();
for (const quiz of allQuizzes) {
  for (const question of quiz.questions) {
    const owner = questionOwners.get(question.id);
    if (owner && owner !== quiz.id)
      err("E3", `question id "${question.id}" in both "${owner}" and "${quiz.id}"`);
    questionOwners.set(question.id, quiz.id);
  }
  if (quiz.status === "published" && quiz.questions.length === 0) {
    warn("W1", `published quiz "${quiz.id}" has no questions`);
  }
  if (quiz.status === "published" && quiz.publishedAt === undefined) {
    warn("W2", `published quiz "${quiz.id}" has no publishedAt (no date is invented for it)`);
  }
  if (quiz.stats.rewardCents !== undefined && quiz.stats.limitedTimeEndsAt === undefined) {
    warn("W4", `quiz "${quiz.id}" offers a reward with no limited-time window`);
  }
  const card = selectQuizCard(quiz, () => undefined);
  if (!zQuizCard.safeParse(card).success)
    err("E3", `quiz "${quiz.id}": selectQuizCard() output is not a QuizCard`);
}

/* ------------------------------------------------------------------ *
 * E11 — the card shelves resolve against the one collection
 *
 * A shelf is the only authored thing left about a card grid: an ordered list of
 * quiz ids. A typo would render an empty carousel, so it fails here instead. The
 * reverse direction matters too: a card-only browse record no shelf shows is a
 * fixture that exists only to satisfy its own type.
 *
 * The ids resolve against `data/quizzes.ts` — the one collection — not against a
 * catalogue of its own. That is the point of the reconciliation: a shelf cannot be
 * right about a quiz the collection does not hold.
 * ------------------------------------------------------------------ */

const collectionIds = new Set(quizzes.map((quiz) => quiz.id));
for (const [shelf, ids] of Object.entries(quizShelves)) {
  for (const id of ids) {
    if (!collectionIds.has(id)) err("E11", `shelf "${shelf}" references unknown quiz "${id}"`);
  }
}
const shelved = new Set(shelvedIds);

for (const quiz of browseQuizzes) {
  if (!shelved.has(quiz.id)) warn("W5", `browse quiz "${quiz.id}" is on no shelf`);
  if (!zQuizAuthoringCard.safeParse(selectQuizAuthoringCard(quiz, () => undefined)).success) {
    err("E3", `quiz "${quiz.id}": selectQuizAuthoringCard() output is not a QuizAuthoringCard`);
  }
}

/* ------------------------------------------------------------------ *
 * E12 — one record per subject
 *
 * The failure mode D2 exists to remove, encoded so it cannot come back: the card
 * grids held 7 cards under ids they invented while the migration held the same
 * cards under the frozen §8 ids. E1 only sees ids, so both trees were "valid" and
 * the collection would have shown two cards with one title.
 *
 * The key is the lifted title, normalised (`&` -> `and`, punctuation and case
 * dropped). It is a *subject* key, not a join key: two records for one card never
 * legitimately share one.
 * ------------------------------------------------------------------ */

const subjectKey = (title: string) =>
  title
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
assertUnique("E12", "quiz subjects", allQuizzes, (row) => subjectKey(row.title));

/** An alias is only evidence while it stays out of the collection: if one is ever
 *  added back as a record, E12 above catches the duplicate title — this catches the
 *  quieter case where the alias record's title was also edited. */
for (const [alias, target] of Object.entries(catalogueAliases)) {
  if (collectionIds.has(alias)) err("E12", `catalogue alias "${alias}" is also a record`);
  if (!collectionIds.has(target))
    err("E12", `catalogue alias "${alias}" points at missing "${target}"`);
}

/* ------------------------------------------------------------------ *
 * E13 — every analytics key names a record
 *
 * Analytics is keyed by record id. A key that names no record is a snapshot of a
 * quiz the collection does not have: the surface renders "no data" forever without
 * failing anything. The card grids keyed `Sports Trivia Challenge` by an invented
 * id exactly once, and that is the case this invariant exists for.
 * ------------------------------------------------------------------ */

for (const quizId of Object.keys(quizAnalytics)) {
  if (!collectionIds.has(quizId)) err("E13", `analytics key "${quizId}" is not a record`);
}

/* ------------------------------------------------------------------ *
 * E14/E15/E16/E28/W6 — the promotion overlays (B-01, P3)
 *
 * The collection rules a single overlay cannot see: the join and the identity
 * (E14), the window and the prize (E15), concurrent overlays agreeing field-wise
 * (E16), the slot actually being a place a shelf renders (E28 — the rule that
 * stops a campaign from silently never running), and a campaign staged outside
 * the quiz's published life (W6, a warning — preparing a campaign against a
 * draft is legitimate).
 *
 * Issue #27 numbered these E11/E12/E13, which are already taken above (shelves,
 * one record per subject, analytics keys), so they continue the set. The checks
 * themselves live in `scripts/data-check-promotions.ts` and every one of them has
 * a negative case in `scripts/__tests__/promotion-invariants.test.ts`.
 *
 * The slot guard was `E17` until issue #103 — the same code this file gives the
 * media registry below, so `grep '[E17]'` could not say which rule fired. It moved
 * to `E28` (the next free code after `E27`) rather than moving `E17`–`E19`; the
 * registry in `scripts/rule-codes.ts` now keeps one code to one rule and
 * `scripts/__tests__/rule-codes.test.ts` is the negative case for that.
 * ------------------------------------------------------------------ */

for (const finding of promotionFindings(promotions, allQuizzes)) {
  diagnostics.push({ code: finding.rule, severity: finding.severity, message: finding.message });
}

/* ------------------------------------------------------------------ *
 * E4 — category scope: a record may only point at its own vocabulary
 * ------------------------------------------------------------------ */

const scopeProblems = assertCategoryScopes(
  [...allQuizzes, ...news, ...tipRecords, ...kbRecords],
  categoryTable,
);
for (const problem of scopeProblems) err("E4", problem);

/* W3 — the tile layer and the taxonomy agree (issue #130); emitted with the media
 * registry below, because a quiz category is drawable when the registry says so. */

const categoryIds = new Set(categoryTable.map((row) => row.id));
for (const row of quizCategoryRows) {
  if (!categoryIds.has(row.id))
    err("E4", `data/categories row "${row.id}" is not in the taxonomy table`);
  if (row.count < 0) err("E4", `data/categories row "${row.id}" has a negative derived count`);
}

/* ------------------------------------------------------------------ *
 * E5/E6 — social referential integrity
 * ------------------------------------------------------------------ */

function resolveRoute(link: string): RouteResolution {
  const normalized = normalizePath(link);
  if (normalized === null) return { ok: false, reason: `"${link}" is not a normalized path` };
  const match = matchRoute(routeManifest, normalized);
  if (!match) return { ok: false, reason: `no route matches ${normalized}` };
  // A dynamic match only counts when the value is a real record, which is what the
  // old `/profile/achievements` link got wrong: it matched `/profile/[username]`
  // and would have rendered the profile of a user named "achievements".
  if (match.kind === "dynamic") {
    const segments = normalized.split("/").filter(Boolean);
    const pattern = match.pattern.split("/").filter(Boolean);
    for (let i = 0; i < pattern.length; i += 1) {
      if (!/^\[.+\]$/.test(pattern[i])) continue;
      const value = segments[i];
      if (pattern[i] === "[username]" && !users.some((user) => user.username === value)) {
        return { ok: false, reason: `"${value}" is not a known username` };
      }
      if (pattern[i] === "[id]" && !knownIds.has(value)) {
        return { ok: false, reason: `"${value}" is not a known record id` };
      }
    }
  }
  return { ok: true, pattern: match.pattern };
}

const knownIds = new Set<string>([
  ...quizzes.map((quiz) => quiz.id),
  ...quizzes.map((quiz) => quiz.slug),
  ...news.map((article) => article.slug),
  ...tipRecords.map((article) => article.slug),
  ...kbRecords.map((article) => article.id),
  ...categoryTable.map((row) => row.slug),
  // #1109 — a template is a record too, and `/dashboard/templates/[id]/create…` carries its
  // **slug** in a segment Next names `[id]` (the create branch shares the editor's segment name,
  // because Next refuses two dynamic names at one level). Both halves are listed: the editor
  // addresses the row by `record.id`, the flow addresses the same position by `record.slug`, so a
  // link whose value is neither still fails here — which is what this set is for.
  ...activeAssessmentRecords.map((template) => template.id),
  ...activeAssessmentRecords.map((template) => template.slug),
]);

for (const issue of checkContactRefs(contacts))
  err("E5", `contact "${issue.id}" ${issue.field}: ${issue.reason}`);
for (const issue of checkConversationRefs(conversations)) {
  err("E6", `conversation "${issue.id}" ${issue.field}: ${issue.reason}`);
}
for (const issue of checkNotificationRefs(notificationRecords, {
  resolveRoute,
  iconKeys: NOTIFICATION_ICON_KEYS,
})) {
  err("E5", `notification "${issue.id}" ${issue.field}: ${issue.reason}`);
}
for (const conversation of conversations) {
  if (!contacts.some((contact) => contact.id === conversation.contactId)) {
    err(
      "E6",
      `conversation "${conversation.id}" references unknown contact "${conversation.contactId}"`,
    );
  }
}

/* ------------------------------------------------------------------ *
 * E7 — the route manifest matches the filesystem, both directions
 * ------------------------------------------------------------------ */

/** A parallel-route slot (`@flow`) or an interception marker (`(.)`, `(..)`, `(...)`): no address. */
const MOUNT_ONLY = /^(?:@|\(\.{1,3}\))/;

function walkRoutes(dir: string, prefix = ""): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith("_") || entry.endsWith(".test")) continue;
    /**
     * **A slot and an interception are mountings, not surfaces (#979 B).** `@flow` draws the create
     * flow over `/dashboard/relationships` without adding an address, and `(...)templates/…` inside
     * it re-renders the stage routes the browser is already on. Both have a `page.tsx` and neither
     * owns a URL, so a manifest row for one would be a row for a screen that has its own.
     */
    if (entry.startsWith("@") || MOUNT_ONLY.test(entry)) continue;
    const full = join(dir, entry);
    if (!statSync(full).isDirectory()) continue;
    // Route groups `(mainlayout)` and `(auth)` do not appear in the URL.
    const segment = /^\(.+\)$/.test(entry) ? "" : `/${entry}`;
    const next = `${prefix}${segment}`;
    const hasPage = readdirSync(full).includes("page.tsx");
    if (hasPage) found.push(next === "" ? "/" : next);
    found.push(...walkRoutes(full, next));
  }
  return found;
}

const filesystemRoutes = walkRoutes(join(process.cwd(), "app")).sort();
const manifestRoutes = [...ROUTE_PATTERNS].sort();
for (const route of filesystemRoutes) {
  if (!manifestRoutes.includes(route))
    err("E7", `app/ has a page at ${route} that content/routes.ts does not list`);
}
for (const route of manifestRoutes) {
  if (!filesystemRoutes.includes(route))
    err("E7", `content/routes.ts lists ${route} but app/ has no page for it`);
}

/* ------------------------------------------------------------------ *
 * E8 — the search index is derived, and every row resolves
 * ------------------------------------------------------------------ */

const indexProblems: string[] = [];
for (const row of searchIndex.quizzes) {
  if (!knownIds.has(row.id)) indexProblems.push(`quiz row "${row.id}" names no quiz`);
}
for (const row of searchIndex.categories) {
  if (!categoryIds.has(row.id)) indexProblems.push(`category row "${row.id}" names no category`);
}
for (const row of searchIndex.pages) {
  if (!routeManifest.pages.some((page) => page.path === row.path)) {
    indexProblems.push(`page row "${row.id}" is not a curated page`);
  }
}
for (const problem of indexProblems) err("E8", problem);

/* ------------------------------------------------------------------ *
 * E9 — exactly one Quiz type
 *
 * D1 was two hand-written `Quiz` interfaces imported under the same name.
 * `content/quiz.ts` is now the only definition; keep the legacy file from
 * coming back, and keep the replacement from being deleted (the positive
 * control: without it this check would pass on an empty tree).
 * ------------------------------------------------------------------ */

const legacyQuizType = join(process.cwd(), "types", "quiz.ts");
if (existsSync(legacyQuizType)) {
  err(
    "E9",
    "types/quiz.ts exists again: a second `Quiz` interface reintroduces drift D1. Import the type from content/quiz.ts instead.",
  );
}
if (!existsSync(join(process.cwd(), "content/quiz.ts"))) {
  err("E9", "content/quiz.ts is missing: the single source of truth for the Quiz type is gone");
}

/**
 * The same drift in one file: a component that declares its own `Quiz` looks like
 * the model but is hand-maintained against it (`components/quiz/quiz-play.tsx` did).
 * Renderer-local *views* stay legal — they just may not be called `Quiz`.
 *
 * The lookahead is load-bearing: a *declaration* is always followed by `{`, `=`, `<`
 * or `extends`, while `import { type Quiz }` / `type Quiz,` inside an import list is
 * a use of the model's type and must stay legal (`lib/quiz-cards.ts` re-exports it).
 */
const QUIZ_DECLARATION =
  /^[ \t]*(?:export[ \t]+)?(?:interface|type)[ \t]+Quiz\b(?=[ \t]*(?:[={<]|extends\b))/m;

function walkSourceFiles(dir: string): string[] {
  const found: string[] = [];
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry.startsWith(".")) continue;
      found.push(...walkSourceFiles(full));
      continue;
    }
    if (/\.tsx?$/.test(entry)) found.push(full);
  }
  return found;
}

for (const root of ["components", "app", "lib", "hooks"]) {
  for (const file of walkSourceFiles(join(process.cwd(), root))) {
    const declaration = QUIZ_DECLARATION.exec(readFileSync(file, "utf8"));
    if (declaration) {
      const where = file.slice(process.cwd().length + 1);
      err(
        "E9",
        `${where}: declares its own \`Quiz\` (${declaration[0].trim()}). Drift D1 — import the type, or name the local view something else.`,
      );
    }
  }
}

/* ------------------------------------------------------------------ *
 * E10 — no route exports a metadata function Next never reads
 *
 * D14 was `export function Metadata(...)` on categories/[slug]: the right body
 * under a name Next ignores, so the route shipped the layout title and the
 * function was dead code. The same bug had already been fixed by hand once
 * (creator-tips/[slug] exported `GenerateMetadata`). Next reads exactly two
 * forms — `generateMetadata` (async) and `metadata` (a value) — so any other
 * metadata-shaped export is dead. The positive control keeps this check from
 * passing on a page that lost its metadata export entirely.
 * ------------------------------------------------------------------ */

const DEAD_METADATA_EXPORT =
  /^export\s+(?:async\s+)?(?:function\s+|const\s+)(Metadata|GenerateMetadata|GetMetadata|getMetadata)\b/m;
const METADATA_EXPORT =
  /^export\s+(?:async\s+)?(?:function\s+|const\s+)(generateMetadata|metadata)\b/m;

function walkRouteFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (entry.startsWith(".") || entry === "node_modules") continue;
    if (statSync(full).isDirectory()) {
      found.push(...walkRouteFiles(full));
    } else if (entry === "page.tsx" || entry === "layout.tsx") {
      found.push(full);
    }
  }
  return found;
}

const routeFiles = walkRouteFiles(join(process.cwd(), "app"));
for (const file of routeFiles) {
  const dead = DEAD_METADATA_EXPORT.exec(readFileSync(file, "utf8"));
  if (dead) {
    err(
      "E10",
      `${relative(process.cwd(), file)} exports \`${dead[1]}\`, which Next never reads (D14). Export \`generateMetadata\` instead.`,
    );
  }
}

const categoryRoute = join(
  process.cwd(),
  "app",
  "(mainlayout)",
  "categories",
  "[slug]",
  "page.tsx",
);
const categoryRouteSource = existsSync(categoryRoute) ? readFileSync(categoryRoute, "utf8") : "";
if (!METADATA_EXPORT.test(categoryRouteSource)) {
  err(
    "E10",
    "app/(mainlayout)/categories/[slug]/page.tsx exports no `generateMetadata` or `metadata`: the D14 fix is missing or regressed",
  );
}

/* ------------------------------------------------------------------ *
 * E10 — the hardcoded references in the shell resolve
 *
 * E5/E6/E8 prove the links the *model* emits. The links a user clicks in the
 * header, sidebar and footer are written inline in components, so nothing saw
 * `/dashboard`, `/signup`, `/earnings` or `/analytics` 404 while every gate
 * stayed green (issue #20). Same for the avatar that pointed at a
 * `public/testimonials/jessica.png` that never existed.
 *
 * Scan every literal `href`, `router.push`/`replace` and `redirect`, resolve it
 * against the route manifest, and scan every `public/` asset literal against the
 * filesystem. Dynamic values (`href={item.href}`, template literals) are skipped:
 * the model already proves those.
 * ------------------------------------------------------------------ */

const UI_ROOTS = ["components", "app"];

function walkSources(root: string, dir = join(process.cwd(), root), files: SourceFile[] = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".datacheck") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walkSources(root, full, files);
      continue;
    }
    if (!entry.endsWith(".tsx") && !entry.endsWith(".ts")) continue;
    // Paths are the repo's spelling — forward slashes — on every OS: route rules split on "/".
    files.push({
      path: full.slice(process.cwd().length + 1).replace(/\\/g, "/"),
      source: readFileSync(full, "utf8"),
    });
  }
  return files;
}

const uiSources = UI_ROOTS.flatMap((root) => {
  const dir = join(process.cwd(), root);
  if (!existsSync(dir)) {
    err("E10", `${root}/ is missing: the hardcoded-reference scan has nothing to read`);
    return [];
  }
  return walkSources(root);
});

/**
 * Files outside `components/` and `app/` that emit destinations, named one by one.
 *
 * `lib/nav-menu.ts` is the alignment rail's descriptor (#542 phase 2): the rows are records with
 * an `href` property rather than JSX attributes, and a menu is exactly the kind of file that must
 * not leave the gate. Naming the file (rather than walking all of `lib/`) keeps this a link scan:
 * `lib/` also holds paths built from constants and database modules, and widening E10 to them
 * would report `lib/`'s own relative imports as dead links.
 *
 * **The rail's rows moved to `data/nav-menu.json` (#861)** and E10 cannot read them there — its
 * extractor matches `href:` as TypeScript source, and a JSON key is a quoted string. The file
 * stays named because a literal `href` written back into the module is still a dead link E10 must
 * catch, and `pnpm nav:menu --check` (a gate step in every lane) is what resolves the document's
 * hrefs against this same manifest.
 */
const LINK_ONLY_SOURCES = ["lib/nav-menu.ts"];

const linkOnlySources: SourceFile[] = LINK_ONLY_SOURCES.flatMap((path) => {
  const full = join(process.cwd(), path);
  if (!existsSync(full)) {
    err("E10", `${path} is missing: the menu descriptor's hrefs are no longer scanned`);
    return [];
  }
  return [{ path, source: readFileSync(full, "utf8") }];
});

const deadLinkRefs = findDeadLinks(
  [...uiSources, ...linkOnlySources],
  (route) => matchRoute(routeManifest, route) !== undefined,
);
for (const dead of deadLinkRefs) {
  err(
    "E10",
    `${dead.file}:${dead.line} links "${dead.value}", which no route in content/routes.ts resolves — point it at an existing page or add the route (app/ + content/routes.ts)`,
  );
}
if (uiSources.length === 0) {
  err("E10", "the hardcoded-reference scan read 0 files: components/ and app/ were not walked");
}

const missingAssets = findMissingAssets(uiSources, (asset) =>
  existsSync(join(process.cwd(), "public", asset)),
);
for (const missing of missingAssets) {
  err(
    "E10",
    `${missing.file}:${missing.line} references "${missing.value}", which is not in public/ — add the file or point at an existing one (a 404 image is invisible to every other gate)`,
  );
}

/* ------------------------------------------------------------------ *
 * E29 — every <Image> has exactly one size source
 *
 * (Numbered E27 by PR #99 until issue #103: E27 is the battle-mode rule in
 * `scripts/mode-invariants.ts`, added earlier by PR #92, so this one moved to the
 * next free code rather than sharing it. `scripts/rule-codes.ts` records the split.)
 *
 * `next/image` validates its own props inside `if (process.env.NODE_ENV !== "production")`,
 * so `next build` never reads the two rules: no `width`/`height` and no `fill` throws E451,
 * and `fill` together with `width`/`height` throws E96 — in `pnpm dev` only. Five tags on
 * `main` were exactly that, and every gate stayed green because no route rendered them:
 * three sat behind tab state, one behind a `||` fallback and one behind a 2FA toggle. The
 * `images.unoptimized: true` decision (issue #6) hides the same mistakes in production, so
 * the failure mode is a landmine rather than a 500 a user can report.
 *
 * Two rules, one per shape, in `scripts/image-refs.ts`:
 *
 *   missing dimension   no `width`/`height`, no `fill`, and `src` is not a static import
 *                       (a static import is a `StaticImageData` and carries its own size —
 *                       `cover` is fine, `cover.src` is the plain string and is not)
 *   fill and dimensions  `fill` wins in production, so the `width`/`height` beside it are
 *                       dead code that throws in dev
 *
 * Scope is the whole UI tree, not just `components/` + `app/`: the card asks for `lib/` and
 * `hooks/` too, and a tag added there tomorrow must be caught by the same run. The census is
 * printed below on both paths, so "0 missing" is a measured number and not a claim.
 * ------------------------------------------------------------------ */

const IMAGE_ROOTS = ["app", "components", "lib", "hooks"];

const imageSources = IMAGE_ROOTS.flatMap((root) =>
  existsSync(join(process.cwd(), root)) ? walkSources(root) : [],
);

for (const problem of imageProblems(imageSources)) {
  err("E29", problem.message);
}

if (imageSources.length === 0) {
  err(
    "E29",
    "the next/image scan read 0 files: app/, components/, lib/ and hooks/ were not walked",
  );
}

/**
 * E34 — a `"use client"` module never reaches a server-only module
 *
 * (issue #228). `next build` completed on the tree the report describes — `header.tsx`, the
 * shell's client component, value-imported a helper from `lib/auth/shell-account.ts`, which reads
 * `lib/db/user-profiles.ts`, which builds the `pg` pool. `pg` has no browser build, so the client
 * module graph failed to resolve and **every route behind the shell answered 500** at request
 * time: `/`, `/settings`, `/assessment`, `/assessment/[slug]`. The gate was green the whole way —
 * `typecheck`, `lint`, `data:check`, `vitest`, `next build` — because nothing in the tree asked
 * the graph question. (On `main` the header imports the *type* only, which is the shape that must
 * stay legal; the crossing this rule refuses is the one an unmerged branch carried, and it is one
 * value import away at all times.)
 *
 * A grep for `lib/db` under `components/` would have been wrong in both directions: the fix
 * keeps `import type { ShellAccount } from "@/lib/auth/shell-account"` (a type is erased before
 * the bundle, and it is what makes the props safe), and the defect was four hops away behind a
 * module whose name says nothing about the database. So the rule is the graph: walk every
 * `"use client"` entry's **runtime** imports, transitively, and fail on the first module the
 * browser cannot load — `lib/db/**` or a package with no browser build (`pg` above all).
 *
 * `scripts/client-graph.ts` owns the extraction (comment stripping, type-only detection, `@/`
 * and relative resolution) and is pure, so `scripts/__tests__/client-graph.test.ts` drives every
 * shape — a value import, a type-only one, a mixed clause, a lazy `import()`, a re-export, the
 * four-hop chain — and its last section asserts the real tree is clean. The census is printed
 * below on both paths, because "0 crossings" is worth nothing without the entry count it was
 * measured over.
 * ------------------------------------------------------------------ */

/**
 * The roots the graph is built over. `data/` and `content/` hold no `"use client"` module, but
 * they do hold the fixtures a client component imports, so they must be *resolvable* for the walk
 * to follow an edge into them and out again (`@/data/notifications` → …).
 */
const CLIENT_GRAPH_ROOTS = ["app", "components", "hooks", "lib", "data", "content"];

const clientGraphSources: Record<string, string> = {};
for (const root of CLIENT_GRAPH_ROOTS) {
  const dir = join(process.cwd(), root);
  if (!existsSync(dir)) continue;
  for (const file of walkSources(root)) clientGraphSources[file.path] = file.source;
}

const clientEntries = Object.keys(clientGraphSources).filter((path) =>
  hasClientDirective(clientGraphSources[path] ?? ""),
);

const clientCrossings = clientGraphFindings({ sources: clientGraphSources });

for (const finding of clientCrossings) {
  err(finding.rule, finding.message);
}

if (clientEntries.length === 0) {
  err(
    "E34",
    'the client-graph scan read 0 `"use client"` entries: app/, components/, hooks/ and lib/ were not walked',
  );
}

/**
 * E35 — every component names the template it varies (#336)
 *
 * The repo is a base core webapp and AlignSynch is a brand variation of it, so a component that
 * was authored from scratch is a component the next brand has to author again. That was not a
 * hypothesis: `docs/specs/ui-divergence.md` read twenty-seven files, named six hand-built surfaces with
 * an ancestor sitting beside each one, and measured **zero** variations actually derived from an
 * ancestor. Docs did not stop it, so the claim is checked: the first comment block of every
 * `components/` file that renders JSX must say either
 *
 *     template-ancestor: components/<path>.tsx   (variation: what changes)
 *     template-ancestor: none — approved #<issue>
 *
 * and the second form is only legal for a file in `TEMPLATE_ANCESTOR_EXEMPTIONS`
 * (`scripts/template-ancestor.ts`), the array that must only shrink.
 *
 * `scripts/template-ancestor.ts` owns the extraction — comment stripping, the header parse, the
 * JSX test, the ancestry graph — and is pure, so `scripts/__tests__/template-ancestor.test.ts`
 * drives every shape and its last section asserts the real tree is clean. The census is printed
 * below on both paths, and the floor is the point: a rule that walks zero files passes every tree.
 *
 * `components/ui/**` is excluded: the vendored shadcn primitives are the bottom of every chain, so
 * requiring them to name an ancestor would only make them name each other. They are legal targets.
 * ------------------------------------------------------------------ */

const repoPath = (path: string) => path.split("\\").join("/");

const componentSources = uiSources
  .map((file) => ({ path: repoPath(file.path), source: file.source }))
  .filter(
    (file) =>
      file.path.startsWith("components/") &&
      file.path.endsWith(".tsx") &&
      !file.path.startsWith("components/ui/"),
  );

const ancestorFiles = componentSources.filter((file) => exportsJsx(file.source));

for (const finding of templateAncestorFindings({
  files: ancestorFiles,
  exemptions: TEMPLATE_ANCESTOR_EXEMPTIONS,
  exists: (path) => existsSync(join(process.cwd(), path)),
})) {
  err(finding.rule, finding.message);
}

if (ancestorFiles.length < TEMPLATE_ANCESTOR_MIN_WALKED) {
  err(
    "E35",
    `the template-ancestor walk found ${ancestorFiles.length} JSX components under components/ and this rule is measured over at least ${TEMPLATE_ANCESTOR_MIN_WALKED} — a walk that quietly found nothing checks nothing`,
  );
}

const ancestorCoverage = ancestorCensus(ancestorFiles);

/* ------------------------------------------------------------------ *
 * E36 — the surface registry is honest about what is wired (#409)
 *
 * `data/surface-registry.ts` is the product's statement about itself: eight relationship
 * surfaces are live, the rest are declared pending with the capability each one is missing.
 * The schema refuses a shape nobody can act on (`strict()`, three statuses) and the const is
 * typed, so a status outside the three literals is already a compile error — this is the half
 * a *valid* row can still get wrong: one route declared twice, a pending surface with no
 * `needs` (a 404 with extra steps), a live surface carrying an excuse, or a live surface whose
 * route the manifest does not carry. `E7` holds the manifest and `app/` to each other, so a
 * live entry that passes here is a route that exists as a page.
 * ------------------------------------------------------------------ */

const surfaceRows = validateCollection("E36", "surface", zSurface, [...surfaceRegistry]);
for (const problem of surfaceRegistryProblems(surfaceRows, (route) =>
  ROUTE_PATTERNS.includes(route),
)) {
  err("E36", problem);
}

const surfaceCensus = `${surfaceRows.filter((row) => row.status === "live").length} live, ${surfaceRows.filter((row) => row.status !== "live").length} declared not wired`;

/* ------------------------------------------------------------------ *
 * E37 — the alignment brand never names the template
 *
 * `BRAND=quizhub` is the start template and a first-class product: its copy says its own name
 * on every page it renders. `BRAND=alignsynch` is the relationship product built on it, and a
 * reader there must never be told they are looking at somebody else's product. `pnpm parity`
 * already asserts that for the seven routes it hashes (`expect(html).not.toContain(otherName)`),
 * which is a claim about *rendered* output; this is the same claim at the copy layer, where the
 * words live, so it covers every surface instead of seven and fails on the fixture rather than
 * on a hash.
 *
 * Which fixtures count is **derived**, not listed. An E23 budget row names the page module and
 * the fixture it renders; a page whose source calls `requireQuizProduct()` answers 404 on this
 * brand (`lib/brand-boundary.ts`), so nothing it renders reaches an alignment reader. The two
 * facts together are the subset of the copy table this brand actually serves — adding a quiz
 * surface means gating its page, and the gate is what exempts the fixture here. `/` is the one
 * override (the alignment composition in `home-alignsynch.ts` replaces the template's front
 * page), and `data/brands/alignsynch.ts` is read because the brand's own name and description
 * are printed in the tab, the metadata and the OG image.
 *
 * `scripts/brand-word.ts` owns the extraction — the AST walk that skips comments (`id`, `href`
 * and object keys along with them) and reads a template literal by its fragments — and is pure,
 * so `scripts/__tests__/brand-word.test.ts` drives every shape and its last section asserts the
 * real tree is clean. The walk reads only the fixtures it resolved: ~40 files, not all of
 * `data/`, because this rule has no business parsing the quiz catalogue.
 * ------------------------------------------------------------------ */

const brandWordSurfaces: CopySurface[] = Object.entries(pageCopyBudget).map(([route, entry]) => ({
  route,
  page: entry.page,
  fixture: entry.fixture,
}));

const brandWordGated = gatedPages(uiSources.filter((file) => /(^|\/)page\.tsx?$/.test(file.path)));

const brandWordFixtures = alignmentFixtures({
  surfaces: brandWordSurfaces,
  gated: brandWordGated,
  overrides: ALIGNMENT_COPY_OVERRIDES,
  extras: ALIGNMENT_COPY_EXTRAS,
});

const brandWordFiles = brandWordFixtures
  .map((fixture) => `${fixture}.ts`)
  .filter((path) => existsSync(join(process.cwd(), path)))
  .map((path) => ({ path, source: readFileSync(join(process.cwd(), path), "utf8") }));

const brandWordResult = brandWordFindings({
  surfaces: brandWordSurfaces,
  gated: brandWordGated,
  overrides: ALIGNMENT_COPY_OVERRIDES,
  extras: ALIGNMENT_COPY_EXTRAS,
  files: brandWordFiles,
  allowances: BRAND_WORD_ALLOWANCES,
});

for (const problem of brandWordResult.problems) err(problem.rule, problem.message);

const brandWordCensus = `${brandWordResult.census.fixtures.length} alignment fixtures, ${brandWordResult.census.strings} reader-visible strings, ${brandWordResult.census.gated} gated pages, ${brandWordResult.census.allowances} allowance${brandWordResult.census.allowances === 1 ? "" : "s"}`;

/* ------------------------------------------------------------------ *
 * E41 — the product says "session", never "instance"
 *
 * The owner has asked for this more than once and it kept coming back, because nothing enforced
 * it: a fixture is prose, so no typecheck, lint rule or parity hash can see the retired noun. The
 * word was the model's (`assessment_session`), the product's is a session — one cycle of
 * answering inside a published relationship — and a reader who is told they have "instances" is
 * reading a database's vocabulary.
 *
 * The render set is E37's, derived from the same two facts rather than listed (an E23 budget row
 * names the page and its fixture; a page calling `requireQuizProduct()` answers 404 here, so
 * nothing it renders reaches an alignment reader — which is also what keeps QuizHub's own words
 * out of scope). `scripts/vocabulary.ts` owns the extraction it shares with `brand-word.ts` and the
 * `{token}` fill masking, and is pure, so `scripts/__tests__/vocabulary.test.ts` drives every shape
 * and its last section asserts the real tree is clean. The same walk is runnable by name:
 * `pnpm vocabulary:census` prints the counts and exits non-zero on a violation.
 *
 * `VOCABULARY_ALLOWANCES` is exact string, exact file, and a row nothing uses is a finding — the
 * same shape as `BRAND_WORD_ALLOWANCES`, so the boundary cannot be pre-widened.
 * ------------------------------------------------------------------ */

const vocabularyResult = vocabularyFindings({
  surfaces: brandWordSurfaces,
  gated: brandWordGated,
  overrides: ALIGNMENT_COPY_OVERRIDES,
  extras: ALIGNMENT_COPY_EXTRAS,
  files: [
    ...brandWordFiles,
    ...VOCABULARY_ALIGNMENT_COPY.map((fixture) => `${fixture}.ts`)
      .filter((path) => existsSync(join(process.cwd(), path)))
      .map((path) => ({ path, source: readFileSync(join(process.cwd(), path), "utf8") })),
  ],
  allowances: VOCABULARY_ALLOWANCES,
});

for (const problem of vocabularyResult.problems) err(problem.rule, problem.message);

const vocabularyCensus = `${vocabularyResult.census.strings} reader-visible strings across ${vocabularyResult.census.fixtures.length} alignment fixtures, ${vocabularyResult.census.naming} naming a retired noun, ${vocabularyResult.census.allowances} allowance${vocabularyResult.census.allowances === 1 ? "" : "s"}`;

/* ------------------------------------------------------------------ *
 * E38 — a brand that names its own mark draws its icon set from it
 *
 * The icon generator is deterministic, and `--check` re-draws every file and compares bytes, so
 * an icon set that disagrees with the generator is impossible to ship. What that could not see is
 * *what the generator draws*: AlignSynch's record pointed at a set built from a generic glyph, so
 * the tab, the home-screen tile and the auth card showed a white person silhouette on the brand's
 * blue while the AS monogram sat unused in `public/`. Every gate was green, because the one thing
 * nobody compared was the icon and the mark.
 *
 * So this is the comparison, at the coarsest useful resolution: a 32×32 fingerprint of the shipped
 * `-icon-512.png` against the mark the record names, composited at the maskable fraction on the
 * icon's own ground, and a distance with a threshold `scripts/icon-fingerprint.ts` documents.
 * A brand with no `mark` is skipped — QuizHub's book *is* its mark, and the template's brand must
 * stay free to draw it.
 *
 * The rule is deliberately perceptual rather than byte-exact: it passes a re-rendered icon, a
 * different encoder and a mark re-exported with different padding, and it fails a different shape.
 * Its negative cases live in `scripts/__tests__/icon-fingerprint.test.ts`, which asserts the old
 * glyph fails (78.8) and the regenerated monogram passes (3.5) on the same fixture.
 * ------------------------------------------------------------------ */

const iconMarkMeasurements: string[] = [];
for (const [id, record] of Object.entries(brands)) {
  if (record.mark === undefined) continue;
  const paths = brandIconPaths(id);
  const markPath = join(process.cwd(), "public", record.mark.src.replace(/^\//, ""));
  const iconPath = join(process.cwd(), "public", paths.icon512.replace(/^\//, ""));
  if (!existsSync(markPath)) {
    err("E38", `${record.name}: the mark ${record.mark.src} does not exist under public/`);
    continue;
  }
  if (!existsSync(iconPath)) {
    err(
      "E38",
      `${record.name}: ${paths.icon512} does not exist — run \`pnpm brand:icons\` (the icon set is generated from the mark)`,
    );
    continue;
  }
  const measurement = measureIconAgainstMark(
    decodePng(readFileSync(iconPath)),
    decodePng(readFileSync(markPath)),
  );
  iconMarkMeasurements.push(
    `${id} ${measurement.distance.toFixed(1)}/${measurement.limit} over ${measurement.cells} ink cells`,
  );
  if (measurement.distance > measurement.limit) {
    err(
      "E38",
      `${record.name}: ${paths.icon512} does not look like its mark ${record.mark.src} — ` +
        `fingerprint distance ${measurement.distance.toFixed(1)} exceeds ${measurement.limit}. ` +
        `The icon set must be generated from the mark (\`pnpm brand:icons\`); an icon drawn from a ` +
        `glyph is a mark belonging to no brand on the one surface a reader sees first.`,
    );
  }
}

/* ------------------------------------------------------------------ *
 * E39 — a link out of the dashboard opens a new tab
 *
 * The dashboard (`app/(mainlayout)/**`) and the public site (`app/(marketing)/**`) are two trees
 * behind one shell. A dashboard link to a public page takes the reader out of the app, and in the
 * same tab it throws away the screen they were on. The rule is `target="_blank"` +
 * `rel="noopener noreferrer"` on that element, with the departure announced — and
 * `components/layout/leaving-link.tsx` is the one component that draws it.
 *
 * Both halves are **derived**. Which files are the dashboard's is a graph question (reachable
 * from `app/(mainlayout)/**`, not reachable from `app/(marketing)/**` or `app/(auth)/**`), and
 * which routes are public is read from the page files under `app/(marketing)` — so `/help` and the
 * support articles, which a hand-kept list would have missed, are in scope by being pages.
 *
 * The second rule covers the one shape the first cannot: a module both trees render (`Footer`)
 * must not carry a `target` unconditionally, because the marketing pages mount it too. A
 * dashboard mount of it must pass `leaving`, and `unmarkedLeavingMounts` fails the mount that
 * forgets. `scripts/leaving-links.ts` owns the extraction and is pure, so
 * `scripts/__tests__/leaving-links.test.ts` drives every shape and its last section asserts the
 * real tree is clean. The floor is the point: a walk that classified zero files checks nothing.
 * ------------------------------------------------------------------ */

const leavingRoutes = marketingRoutes(uiSources.map((file) => file.path));
const leavingDashboard = dashboardFiles(uiSources);
const leavingSurfaces = departureSurfaces({ files: uiSources, routes: leavingRoutes });

for (const finding of [
  ...unmarkedLeavingLinks({
    files: leavingDashboard,
    routes: leavingRoutes,
    sources: uiSources,
    surfaces: leavingSurfaces,
  }),
  ...unmarkedLeavingMounts({
    files: leavingDashboard,
    surfaces: leavingSurfaces,
    sources: uiSources,
  }),
  ...runtimeTableDrift({ routes: leavingRoutes, table: LEAVING_ROUTES }),
]) {
  err(finding.rule, `${finding.file}:${finding.line} ${finding.message}`);
}

if (leavingRoutes.length === 0) {
  err(
    "E39",
    "no page was found under app/(marketing)/ — the public route set is derived from those files, so a walk that read none checks nothing",
  );
}
if (leavingDashboard.length < LEAVING_MIN_WALKED) {
  err(
    "E39",
    `the dashboard walk read ${leavingDashboard.length} file(s) and this rule is measured over at least ${LEAVING_MIN_WALKED} — a walk that quietly found nothing checks nothing`,
  );
}

const leavingCensus = `${leavingDashboard.length} dashboard file(s) against ${leavingRoutes.length} public route(s), ${leavingSurfaces.length} shared departure surface(s)`;

/* ------------------------------------------------------------------ *
 * E40 — rules 6 and 7 of the reference pattern set, measured
 *
 * Rule 6 (numbers right-align in tables and label/value lists) and rule 7 (empty data draws a
 * bordered block plus one action, never blank space) were the two rules of
 * `docs/specs/ux-reference-patterns.md` with no measurement behind them: the only evidence anyone
 * had was a `rg -c tabular-nums` count and a list of files that mentioned no empty state, which is
 * a candidate list somebody then fixes by hand, one grep hit at a time.
 *
 * `scripts/ui-census.ts` owns both derivations — the scope (the console's and the member
 * dashboard's import closure, from the pages that do not gate themselves out of this brand), the
 * numeric-cell vocabulary, the record-list shape, the guard forms and the empty-block/action
 * measurement — and is pure, so `scripts/__tests__/ui-census.test.ts` drives every shape and its
 * last section asserts the real tree is clean. The same walk is runnable by name:
 * `pnpm ui:census` prints the counts and exits non-zero on a violation.
 *
 * The exemption table (`NON_EMPTY_LISTS`) names an exact file and receiver with the invariant or
 * the caller that makes the empty state impossible or somebody else's, and a row nothing used is a
 * finding — the same shape as `BRAND_WORD_ALLOWANCES`, so the boundary cannot be pre-widened.
 * ------------------------------------------------------------------ */

const uiCensusFiles = uiSources.filter(
  (file) => file.path.endsWith(".tsx") && !file.path.startsWith("components/ui/"),
);

const uiCensusResult = censusFindings({ files: uiCensusFiles, exemptions: NON_EMPTY_LISTS });

for (const problem of uiCensusResult.problems) err(problem.rule, problem.message);

const uiCensusSummary = `${uiCensusResult.census.numericCells} numeric cells (${uiCensusResult.census.aligned} right-aligned), ${uiCensusResult.census.listSurfaces} list surfaces (${uiCensusResult.census.bordered} bordered, ${uiCensusResult.census.absent} omitted when empty, ${uiCensusResult.census.zeroAction} with no action, ${uiCensusResult.census.exemptions} exempt) across ${uiCensusResult.census.modules} console/member modules`;

const imageTags = nextImageTags(imageSources);
const imageMeasured = imageCensus(imageTags);

/* ------------------------------------------------------------------ *
 * E17/E18/E19 — the media registry is the only way to address a file
 *
 * E10 proved a literal path was not a 404. It could not prove the *model* owned the
 * asset: 280 literal paths (27 distinct files) sat in JSX while `public/` held 103 files,
 * so a fixture swap could never change what a page showed and nobody noticed, because the
 * paths all resolved. Three checks close that:
 *
 *   E17  no `components/**` or `app/**` file writes a `public/` asset path at all — a
 *        component asks the registry for a key (`media["quiz.q1"].src`).
 *   E18  registry <-> disk is a bijection over the images under `public/`, both directions, plus
 *        the map's own integrity (path-derived key, one key per file, real dimensions). A
 *        non-image file beside the assets it documents is not media and is not counted.
 *   E19  every `ImageRef.src` a fixture carries equals a registry `src` (decision D-P2-1:
 *        the fixture still holds a path in P2, so this is what keeps it honest).
 *
 * The registry is generated (`node scripts/gen-media.mjs`) precisely so E18 stays a
 * zero-config check: adding a file is a one-command fix, and forgetting is a red build.
 * ------------------------------------------------------------------ */

const registry = media as unknown as Record<string, MediaEntry>;
const parsedRegistry = zMediaRegistry.safeParse(registry);
if (!parsedRegistry.success) {
  for (const issue of parsedRegistry.error.issues) {
    err("E0", `media ${issue.path.join(".") || "(root)"}: ${issue.message}`);
  }
}

for (const problem of registryProblems(registry)) err("E18", problem);

for (const problem of danglingEntries(registry, (src) =>
  existsSync(join(process.cwd(), "public", assetOf(src))),
)) {
  err("E18", problem);
}

/**
 * Every **image** under `public/`, so the bijection is over the files the registry can address.
 *
 * The extension filter is `gen-media.mjs`'s (`IMAGE`), and it has to be: that walk emits only
 * images, so a disk walk that counted a `.md` would make the two directions unsatisfiable for
 * any file that is not media — which is why `public/og/README.md`, the provenance record for the
 * three banners beside it, could not exist. A raster's regeneration command belongs next to the
 * raster; a prose file is not something a component addresses through `media[]`.
 */
function walkPublic(dir = join(process.cwd(), "public"), files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry.startsWith(".")) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walkPublic(full, files);
    else if (/\.(?:png|jpe?g|webp|svg|gif|avif|ico)$/i.test(entry))
      files.push(
        full
          .slice(join(process.cwd(), "public").length + 1)
          .split("\\")
          .join("/"),
      );
  }
  return files;
}

const publicFiles = existsSync(join(process.cwd(), "public")) ? walkPublic() : [];
if (publicFiles.length === 0) {
  err("E18", "public/ is empty or missing: the registry<->disk check has nothing to compare");
}
for (const file of unregisteredFiles(registry, publicFiles)) {
  err(
    "E18",
    `public/${file} has no media registry key — run \`node scripts/gen-media.mjs\` so a component can address it, or delete the file if nothing uses it`,
  );
}

for (const literal of assetReferences(uiSources)) {
  err(
    "E17",
    `${literal.file}:${literal.line} writes the media path "${literal.value}" — read it from the registry instead (media["<key>"].src, data/media.ts)`,
  );
}

/**
 * Every `ImageRef` reachable from a fixture, found structurally: the shape is
 * `{ src, alt }` (the strict schema in `content/core.ts`). Walking the imported records
 * rather than grepping `data/` means a ref assembled at runtime is still checked, and a
 * ref inside a nested block (a question's media, a person's avatar) is found too.
 * `data/media.ts` is skipped on purpose: it *is* the registry.
 */
function imageRefs(node: unknown, where: string, found: { where: string; src: string }[] = []) {
  if (Array.isArray(node)) {
    node.forEach((item, index) => {
      imageRefs(item, `${where}[${index}]`, found);
    });
  } else if (node !== null && typeof node === "object") {
    const record = node as Record<string, unknown>;
    if (typeof record.src === "string" && typeof record.alt === "string") {
      found.push({ where, src: record.src });
    }
    for (const [key, value] of Object.entries(record)) {
      if (value !== null && typeof value === "object") imageRefs(value, `${where}.${key}`, found);
    }
  }
  return found;
}

const fixtureImageRefs = [
  ...imageRefs(quizzes, "data/quizzes"),
  ...imageRefs(generatedQuizzes, "data/generated/quizzes"),
  ...imageRefs(news, "data/news-data"),
  ...imageRefs(tipRecords, "data/creator-tips-data"),
  ...imageRefs(kbRecords, "data/knowledge-base-data"),
  ...imageRefs(contacts, "data/chat-data"),
  ...imageRefs(conversations, "data/chat-data"),
  ...imageRefs(notificationRecords, "data/notifications"),
  ...imageRefs(promotions, "data/promotions"),
  /* The category table's `image` is the one a browse tile renders, so a path there is a
   * request the page makes. #130 deleted the 23 duplicates every subject used to point at,
   * and this line is why removing one from the registry cannot leave a dangling `image`. */
  ...imageRefs(taxonomyTable, "content/categories"),
].filter((ref) => ref.src.startsWith("/"));

for (const problem of unregisteredRefs(registry, fixtureImageRefs)) err("E19", problem);

/* ------------------------------------------------------------------ *
 * W3 — the category tile layer and the taxonomy agree (issue #130)
 *
 * #130 made a tile drawable without an image: a quiz subject with no file on disk gets a
 * `generated: true` registry entry and the component draws it from the slug. W3 is the one
 * join between the two sides, because the registry is generated from the taxonomy and
 * nothing else reads a category's generated entry:
 *
 *   - a subject with no `image` and no generated entry renders a blank tile — the defect
 *     the old W3 caught in a different shape (it wanted `image` or `iconKey`; a monogram
 *     tile needs neither);
 *   - a generated entry whose key names no subject is a default no category can ask for.
 *
 * It stays a warning, like the rule it replaces: a tile nobody can draw is a gap, not a
 * record the model cannot parse.
 * ------------------------------------------------------------------ */

for (const problem of assertRenderableCategories(
  quizCategoryTable,
  (key) => registry[key] !== undefined && !isFileMedia(registry[key]),
)) {
  warn("W3", problem);
}

const generatedTileKeys = new Set(quizCategoryTable.map((category) => `category.${category.slug}`));
for (const key of generatedKeys(registry)) {
  if (!generatedTileKeys.has(key)) {
    warn("W3", `media "${key}" is a generated default no quiz category owns — nothing draws it`);
  }
}

/*
 * Five fixture covers retired by E19 when this rule landed, recorded here so the deletion is
 * not mistaken for an accident: `/easy-quiz-1.png`, `/easy-quiz-2.png`, `/easy-quiz-3.png`
 * (data/authored-quizzes.ts), `/history-quiz.png` (data/currentQuiz.ts) and `/quiz/q16.png`
 * (data/browse-quizzes.ts) were paths `public/` never held. `cover` is optional on the schema,
 * so the record keeps its identity and loses a reference that was already a 404. Restoring a
 * cover means adding the file (then `node scripts/gen-media.mjs`); inventing one here would
 * have made the registry describe a file that does not exist, which is what E18 forbids.
 */

/* ------------------------------------------------------------------ *
 * E22/E25 — a rendered number comes from a MetricSnapshot
 *
 * E10/E17 proved a *reference* resolves. A number was invisible to every check: `+4 from last
 * month`, `$124.50`, `Save 20%` resolve by definition, so 69 of them sat in JSX while
 * `data/quiz-analytics.ts` carried per-record completion only (issue #49, WU-4). Two rules close
 * that, and they are deliberately paired — a rule without a fixture is untestable, a fixture
 * without a rule drifts:
 *
 *   E22  no metric literal in `components/**` or `app/**`. A rendered quantity (a percent, an
 *        amount, a signed delta, a compressed count, a count with a unit) is the fixture's to
 *        supply and `content/metrics.ts`'s to format. The scan is AST-based (`metric-refs.ts`),
 *        so `{formatCurrency(cents)}` is invisible to it — that is the shape the fix takes.
 *   E25  the fixture is honest: a key names `owner.name`, every key is rendered somewhere (a
 *        snapshot nothing reads is drift), and the tables add up — a breakdown's cents equal
 *        its total and its shares equal 100, tier bands tile without a gap, streak rewards
 *        climb.
 *
 * The two classes E22 leaves out are counted, not hidden: relative instants (`2 hours ago`)
 * belong to the fixture clock (`DEMO_NOW_ISO` + `formatRelative`) and durations (`Last 30
 * days`, `5 seconds` from a picker) to the window/control that owns them. Both print on the
 * pass line so the gap stays visible in every run instead of being discovered later.
 * ------------------------------------------------------------------ */

const metricLiterals = findMetricLiterals(uiSources);
for (const literal of metricLiterals) {
  err(
    "E22",
    `${literal.file}:${literal.line} renders "${literal.value}" — a metric literal (${literal.kind}). ` +
      "The value belongs in `data/metrics.ts` as a MetricSnapshot and the string in " +
      "`content/metrics.ts` (`formatMetricValue` / `formatMetricDelta` / `formatDeltaWithPeriod`)",
  );
}

const parsedMetrics = zMetricTable.safeParse(metricTable);
if (!parsedMetrics.success) {
  for (const issue of parsedMetrics.error.issues) {
    err("E25", `data/metrics.ts ${issue.path.join(".")}: ${issue.message}`);
  }
}

for (const problem of metricKeyProblems(metricTable)) err("E25", problem);
for (const problem of unusedMetricKeys(
  metricTable,
  uiSources,
  renderedTableKeys(
    [
      { name: "affiliateTiers", keys: affiliateTiers.map((tier) => tier.rate) },
      { name: "earningSources", keys: earningSources.map((source) => source.amount) },
      { name: "streakRewards", keys: [] },
    ],
    uiSources,
  ),
)) {
  err("E25", problem);
}

for (const problem of breakdownProblems(metricTable["dashboard.balance"]?.value ?? 0, [
  ...earningSources.map((source) => ({
    label: source.label,
    amountCents: metricTable[source.amount]?.value ?? 0,
    sharePct: source.sharePct,
  })),
])) {
  err("E25", problem);
}

for (const problem of tierBandProblems(
  affiliateTiers.map((tier) => ({
    id: tier.id,
    from: tier.from,
    to: tier.to,
    ratePct: metricTable[tier.rate]?.value ?? 0,
  })),
)) {
  err("E25", problem);
}

for (const problem of streakRewardProblems(streakRewards)) err("E25", problem);

for (const problem of rangeProblems(
  "the group battle player range",
  battleModes.find((mode) => mode.id === "group")?.playersMin ?? 0,
  battleModes.find((mode) => mode.id === "group")?.playersMax ?? 0,
)) {
  err("E25", problem);
}

if (metricLiterals.length === 0 && Object.keys(metricTable).length === 0) {
  err(
    "E22",
    "the metric scan found 0 literals and data/metrics.ts holds 0 snapshots: the scan walked no sources or the fixture was not parsed",
  );
}

/* ------------------------------------------------------------------ *
 * E27 — a mode is a record, and the record is the one the page renders
 *
 * WU-10 moved `/battle`'s mode list and `/daily-challenge`'s badge set out of the
 * components. A fixture is not a gate: a mode whose `questionCount` is not one of the
 * lengths its `<Select>` offers renders a control showing no selection, and a fixture
 * nothing imports leaves the page rendering the literals it was meant to replace while
 * every other check stays green. So: the mode set has the ids the page branches on,
 * each default is an offered option, the only description placeholder is `{players}`,
 * the badge ids are unique, and each surface imports its fixture.
 *
 * `data/battle-modes.ts` owns the roster range now, so E25's "group battle is a range"
 * check reads it there instead of `metricTable` (see the call above).
 * ------------------------------------------------------------------ */

for (const problem of battleModeProblems(battleModes, battleRoundOptions)) {
  err(MODE_RULE, problem);
}

for (const problem of dailyChallengeRewardProblems(dailyChallengeBadges)) {
  err(MODE_RULE, problem);
}

for (const problem of modeWiringProblems(
  uiSources,
  "components/battle",
  "battleModes",
  "data/battle-modes",
)) {
  err(MODE_RULE, problem);
}

for (const problem of modeWiringProblems(
  uiSources,
  "components/daily-challenge",
  "dailyChallengeBadges",
  "data/daily-challenge",
)) {
  err(MODE_RULE, problem);
}

/* ------------------------------------------------------------------ *
 * E20 — no component types a label the model already owns
 *
 * E17/E18/E19 made a *file path* the registry's business. This is the same rule one
 * layer up: a category name, a quiz title and a badge label are the fixtures' business.
 * The shape it forbids is a whole node — `<span>Science</span>`, `label="Science"` —
 * because that is exactly the copy that drifts: rename the subject in
 * `content/categories.ts` and the page keeps saying the old name while typecheck, lint,
 * data:check and build all stay green (docs/operations/history/P2-INVENTORY.md, DUP tier: 26 hits).
 *
 * The vocabulary is built from the model here, never from the component tree, so the
 * scan cannot agree with the code it is checking. Record-shaped literals inside a
 * component-level mock (`category: "Science"`) are E21's business, not this rule's.
 *
 * Quiz scope only, on purpose: the editorial categories (`news`/`tip`/`kb`) are ordinary
 * prose words — a chat settings tab called "Privacy" is not the `kb-privacy` category, and
 * "Tournaments" is a nav label in three places — so a whole-node rule over them reports
 * chrome, not a duplicated label. Their copy is the editorial work units' business.
 * ------------------------------------------------------------------ */

const taxonomy = taxonomyVocabulary(
  taxonomyEntries({
    categories: quizSubjects,
    quizzes: [
      ...quizRecords,
      ...browseQuizzes,
      ...authoredQuizzes,
      ...mockQuizzes,
      ...createdQuizzes,
      currentQuiz,
    ],
    badges: promotions,
  }),
);

for (const literal of findTaxonomyLiterals(uiSources, taxonomy)) {
  err(
    "E20",
    `${literal.file}:${literal.line} types the ${literal.kind} label "${literal.label}", which "${literal.owner}" already owns — render it from ${literal.from} instead of writing it again`,
  );
}

/* ------------------------------------------------------------------ *
 * E23 — page copy lives in a fixture, and the budget only goes down
 *
 * The inventory found 1,809 page-copy strings with no home. A number in a document
 * is not a gate, so this is the gate: for each route with a `PageCopy` fixture,
 * attribute the files the route actually renders (its page module plus the import
 * closure inside the directories the route declares), extract the literals they
 * still write, and compare against the recorded budget.
 *
 * Two rules, because one cannot do the job:
 *
 *   leaf rule   a literal longer than COPY_LITERAL_MAX chars is a sentence, and a
 *               sentence in a component is an error on its own — the diagnostic
 *               names `file:line` and the fixture, so the fix is mechanical.
 *   budget      the *count* may not rise, including short labels. That is what
 *               makes the ratchet a ratchet: every later copy unit lowers one number
 *               and cannot quietly re-add a label to buy headroom.
 *
 * Attribution is by reachability, not by directory listing: a file in `components/home/`
 * that no page imports is not this route's copy, and counting it would make two cards
 * fight over one number — deleting a dead component would look like a budget regression.
 *
 * The same pass proves the fixture is wired (reachable from the page module) and that
 * every id a component asks for exists in the fixture — `sectionOf(copy, "x")` and
 * `itemLabel(copy, "y")` throw at runtime, so a typo would otherwise be a blank band.
 * ------------------------------------------------------------------ */

const copySources: SourceFile[] = [...uiSources, ...walkSources("data")];

for (const finding of copyProblems({
  copies: pageCopies,
  budget: pageCopyBudget,
  sources: copySources,
  routePatterns: ROUTE_PATTERNS,
  // A query string selects a **state** of a route, not a different route: `?tab=mine` is the
  // templates tab's own parameter (#1109 sends `/templates/relationship/new` there). The pattern is
  // resolved without it — the same reading `tests/route-redirects.test.ts` uses for a destination,
  // and the same one E10 applies to an `href` — so copy is not forced to spell a path that lands on
  // the wrong tab just to satisfy the checker.
  resolves: (href) => resolveRoute(href.split("?")[0] ?? href).ok,
})) {
  err(finding.code, finding.message);
}

/** Measured per route, so the summary prints what the tree actually contains. */
const copyMeasured = Object.entries(pageCopyBudget).map(([route, entry]) => ({
  route,
  budget: entry.budget,
  measured: measureRoute(entry, copySources).literals.length,
}));

/* ------------------------------------------------------------------ *
 * E24 — the quiz activity resolves against the quiz it names
 *
 * The quiz surface (detail page, review screen, discussions feed) reads three
 * collections joined by id: results, comments, reviews. A dangling `quizId` does
 * not throw — it renders an empty page, which is the failure mode that makes a
 * fixture look finished while the page is blank. So the join is checked here.
 *
 *   * every `result.quizId` / `comment.quizId` / `review.quizId` names a `Quiz`;
 *   * every `comment.questionId` names a question of THAT quiz, and a reply's
 *     parent is a top-level comment on the same quiz (one level, like the UI);
 *   * every answer in a sheet names a question of that quiz and, when the player
 *     did not skip, an option of that question — an answer key pointing at a
 *     renamed option is exactly the drift the option-id rule (D4) exists to stop;
 *   * `score.total` never exceeds the quiz's question count, so a 10-answer result
 *     cannot hang off a 5-question record;
 *   * no instant is after the fixture clock — a card dated in the future renders
 *     "in 2 days", the same defect E10 blocks for the social fixtures.
 *
 * Numbering: E20–E23 are reserved by `docs/operations/history/P2-INVENTORY.md` (DUP / MOCK / METRIC /
 * PageCopy), so the next free code is E24 rather than reusing a reserved one.
 * ------------------------------------------------------------------ */

const activityResults = validateCollection("E0", "quiz result", zQuizResult, [...quizResults]);
const activityComments = validateCollection("E0", "quiz comment", zQuizComment, [...quizComments]);
const activityReviews = validateCollection("E0", "quiz review", zQuizReview, [...quizReviews]);

const recordById = new Map(quizzes.map((quiz) => [quiz.id, quiz]));
const questionIdsOf = new Map(
  quizzes.map((quiz) => [
    quiz.id,
    new Map(quiz.questions.map((question) => [question.id, question])),
  ]),
);

const uniqueIds = (code: string, label: string, rows: readonly { id: string }[]) => {
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id)) err(code, `${label}: duplicate id "${row.id}"`);
    seen.add(row.id);
  }
};
uniqueIds("E24", "quiz result", activityResults);
uniqueIds("E24", "quiz comment", activityComments);
uniqueIds("E24", "quiz review", activityReviews);

for (const result of activityResults) {
  const quiz = recordById.get(result.quizId);
  if (quiz === undefined) {
    err("E24", `result "${result.id}" references unknown quiz "${result.quizId}"`);
    continue;
  }
  if (result.score.total > quiz.questions.length) {
    err(
      "E24",
      `result "${result.id}" scores out of ${result.score.total}, but quiz "${quiz.id}" has ${quiz.questions.length} question(s)`,
    );
  }
  const questions = questionIdsOf.get(quiz.id) ?? new Map<string, Question>();
  for (const answer of result.answers ?? []) {
    const question = questions.get(answer.questionId);
    if (question === undefined) {
      err(
        "E24",
        `result "${result.id}" answers "${answer.questionId}", which is not a question of "${quiz.id}"`,
      );
      continue;
    }
    if (
      answer.selectedOptionId !== null &&
      !question.options.some((option) => option.id === answer.selectedOptionId)
    ) {
      err(
        "E24",
        `result "${result.id}" selects option "${answer.selectedOptionId}" on "${question.id}" (options: ${question.options.map((option) => option.id).join(", ")})`,
      );
    }
  }
  if (new Date(result.completedAt).getTime() > new Date(DEMO_NOW_ISO).getTime()) {
    err("E24", `result "${result.id}" completed after the fixture clock (${DEMO_NOW_ISO})`);
  }
}

const commentById = new Map(activityComments.map((comment) => [comment.id, comment]));
for (const comment of activityComments) {
  const quiz = recordById.get(comment.quizId);
  if (quiz === undefined) {
    err("E24", `comment "${comment.id}" references unknown quiz "${comment.quizId}"`);
  } else if (comment.questionId !== undefined) {
    const questions = questionIdsOf.get(quiz.id) ?? new Map<string, Question>();
    if (!questions.has(comment.questionId)) {
      err(
        "E24",
        `comment "${comment.id}" is about "${comment.questionId}", which is not a question of "${quiz.id}"`,
      );
    }
  }
  if (comment.parentId !== undefined) {
    const parent = commentById.get(comment.parentId);
    if (parent === undefined) {
      err("E24", `comment "${comment.id}" replies to unknown comment "${comment.parentId}"`);
    } else if (parent.quizId !== comment.quizId) {
      err(
        "E24",
        `comment "${comment.id}" replies across quizzes ("${parent.quizId}" → "${comment.quizId}")`,
      );
    } else if (parent.parentId !== undefined) {
      err("E24", `comment "${comment.id}" is a reply to a reply — threads are one level`);
    }
  }
  if (new Date(comment.createdAt).getTime() > new Date(DEMO_NOW_ISO).getTime()) {
    err("E24", `comment "${comment.id}" created after the fixture clock (${DEMO_NOW_ISO})`);
  }
}

for (const review of activityReviews) {
  if (!recordById.has(review.quizId)) {
    err("E24", `review "${review.id}" references unknown quiz "${review.quizId}"`);
  }
  if (new Date(review.createdAt).getTime() > new Date(DEMO_NOW_ISO).getTime()) {
    err("E24", `review "${review.id}" created after the fixture clock (${DEMO_NOW_ISO})`);
  }
}

/* ------------------------------------------------------------------ *
 * E21 — no component authors a search result or a chat message
 *
 * The P2 inventory found 68 literals in WU-3 alone: `components/search/search-results.tsx`
 * carried 8 quizzes, 6 categories, 4 creators and 4 pages, and `components/chat/chat-window.tsx`
 * carried 5 contacts and 6 messages. Not one of those rows existed in `data/`, so no fixture
 * edit could reach them — the same failure the media registry (E17) closed for files.
 *
 * Two rules, because the defect has two shapes:
 *
 *   islands   a module-scope array of ≥ 2 record objects in `components/search/**` or
 *             `components/chat/**`. Those are the two surfaces whose collections are derived
 *             (`buildSearchIndex`, `data/chat-data.ts`), so an island there is a second
 *             catalog by construction. The other feature directories still hold islands that
 *             their own work unit removes; this check widens to all of `components/**` when
 *             the last of them lands (E21 in docs/operations/history/P2-INVENTORY.md is the whole-tree rule).
 *   copies    a quiz title from the search index, or a chat message body from
 *             `data/chat-data.ts`, written into one of the components that render them — as a
 *             literal, a JSX text node or a comment. No baseline on these files: the count is
 *             0 now, so every hit is a new copy.
 *
 * The scan itself is repo-wide and the remainder is *counted*, not ignored: 17 quiz titles are
 * still written into `/profile`, `/quiz/*`, `/my-quizzes/*`, `/tournaments` and `/daily-challenge`
 * components that their own units own. The summary line prints that number every run, so it
 * ratchets down instead of disappearing.
 * ------------------------------------------------------------------ */

const E21_ISLAND_SURFACES = ["components/search/", "components/chat/"];

/** The components that render search results or chat rows — the files E21 binds today. */
const E21_COPY_SURFACES = [...E21_ISLAND_SURFACES, "components/layout/header.tsx"];

const searchChatIslands = moduleRecordArrays(uiSources).filter((island) =>
  E21_ISLAND_SURFACES.some((surface) => island.file.startsWith(surface)),
);
for (const island of searchChatIslands) {
  err(
    "E21",
    `${island.file}:${island.line} declares the module-level array "${island.name}" (${island.records} records) — a collection belongs in data/ (or is derived in content/); import it and render it, never paste it`,
  );
}

const fixtureText = [
  ...searchIndex.quizzes.map((row) => row.title),
  ...conversations.flatMap((conversation) =>
    conversation.messages.map((message) => message.body ?? ""),
  ),
];
const fixtureCopies = copiedFixtureText(uiSources, fixtureText);
const ownedCopies = fixtureCopies.filter((copy) =>
  E21_COPY_SURFACES.some((surface) => copy.file === surface || copy.file.startsWith(surface)),
);
for (const copy of ownedCopies) {
  err(
    "E21",
    `${copy.file}:${copy.line} writes "${copy.value}", which is a fixture row — render it from data/searchdata.ts (buildSearchIndex) or data/chat-data.ts instead of copying it`,
  );
}

/** Debt on surfaces another work unit owns: measured and printed, never silently allowed. */
const e21DebtCopies = fixtureCopies.length - ownedCopies.length;

/* ------------------------------------------------------------------ *
 * E24 — the people and leaderboard fixture resolves
 *
 * Six surfaces (`/leaderboard` ×3, `/daily-challenge`, the two home widgets) each authored
 * their own records: 107 literals in eight files, and no fixture could reach one of them.
 * `content/people.ts` now owns `Player`, `LeaderboardRow` and `WinEvent`; this is the half a
 * single record cannot prove — that a row's `playerId` is a player, that a win's `quizId` is
 * a quiz, that a board's ranks match its positions, and that a board carrying movement is
 * ordered by it. Every one of
 * those failures renders a plausible page (a board one person short, a crown on the wrong
 * head, a payout for a quiz nobody can play) which is why they are errors, not warnings.
 *
 * The per-record pass is E0 like every other collection; the rules themselves live in
 * `scripts/data-check-people.ts` so `scripts/__tests__/people-invariants.test.ts` can violate
 * each of them without a filesystem.
 * ------------------------------------------------------------------ */

const playerRecords = validateCollection("E0", "player", zPlayer, [...players]);
const winRecords = validateCollection("E0", "win", zWinEvent, [...winEvents]);
for (const [board, rows] of Object.entries(leaderboards)) {
  validateCollection("E0", `leaderboard "${board}"`, zLeaderboardRow, [...rows]);
}

const leaderboardRowCount = Object.values(leaderboards).reduce(
  (total, rows) => total + rows.length,
  0,
);

for (const finding of peopleFindings({
  players: playerRecords,
  leaderboards,
  wins: winRecords,
  quizIds: new Set(quizzes.map((quiz) => quiz.id)),
  nowIso: DEMO_NOW_ISO,
})) {
  err(finding.rule, finding.message);
}

/* ------------------------------------------------------------------ *
 * E10 — social instants sit at or before the fixture clock
 *
 * The UI renders relative labels against `DEMO_NOW_ISO` (content/core.ts), so an instant
 * dated after it renders `in 1 hour` — the P1 fixtures did. One clock, never the wall clock,
 * is what makes those labels a pure function of their input; React #418 was the server and
 * the browser reading two different clocks.
 * ------------------------------------------------------------------ */

for (const issue of checkSocialInstants(
  { contacts, conversations, notifications: notificationRecords },
  DEMO_NOW_ISO,
)) {
  err("E10", `social "${issue.id}" ${issue.field} ${issue.reason}`);
}

/* ------------------------------------------------------------------ *
 * E42 — the project spec's register is generated, valid and quote-free
 *
 * `data/spec/validation.json` is the reader's whole content (#1252): every row, its
 * Definition of Done, its release map and its citations. It is *generated* by
 * `scripts/spec-validation-json.py` from `spec-scope-v2/VALIDATION.csv`, a register that
 * lives outside this repo because it carries one agreement quote per row — so the file in
 * this tree is the quote-free projection, and the properties that make it publishable
 * are gated here rather than trusted:
 *
 *   schema        `zSpecValidation` (`content/spec.ts`) validates it, and that schema
 *                 pins `quotesIncluded: false` and `quote: null` — a file written with
 *                 `--with-quotes` is refused by name, which is the AS-10 rule as code.
 *   data          `specRegisterProblems` refuses an ID twice, a group no story and no
 *                 `Beyond the Agreement` claims, and a story with no row — the three
 *                 defects a schema cannot see and a reader would meet as a blank page.
 *   derivation    the generator runs again over the CSV and the file must reproduce **byte
 *                 for byte** — the only check that can tell a regenerated register from a
 *                 hand-edited one.
 *
 * **The third one is the correction (#1441).** Until it existed this rule was decorative:
 * its docstring said the register "cannot be hand-edited" while every assertion under it
 * held for a file that had been. PR #1432 proved it — it wrote APP-20's two cells straight
 * into the JSON, `csvSha256` still described the untouched CSV, and schema + structure were
 * perfectly happy. Only re-deriving can see that, so `--check` re-derives.
 *
 * **It skips, loudly, where the source is not on the machine.** The CSV is deliberately not
 * in this checkout (Exhibit C quotes), so CI has nothing to compare against and a step that
 * demanded it would be red on every clone that is not the owner's. The run therefore looks
 * for the register (env `SPEC_VALIDATION_CSV`, a `project-spec/` above the checkout, or the
 * project folder under `$HOME`) and, finding none, prints `○ … skipped` with the reason —
 * the contract `demo:verify` already has. What it cannot do is stay silent.
 *
 * The *counts* (28 / 20 / 13 / 27 and 44 of 76 met) are deliberately not asserted here:
 * they are the register's own figures, they move when the agreement moves, and
 * `tests/admin-spec.test.ts` pins the current ones so a regeneration that changes them is
 * a reviewed diff rather than a silent one.
 * ------------------------------------------------------------------ */

/**
 * The register's source, or `null` when this machine does not hold it.
 *
 * The env var wins, so a workstation can point at any copy; then the project folder, where
 * `spec-register-coverage.mjs` looks for the same file; then every ancestor of the checkout,
 * because a worktree under `.worktrees/` sits three levels deeper than the tree that was
 * cloned and a fixed `../../project-spec` would silently miss it there.
 */
function specRegisterSource(): string | null {
  const named = process.env.SPEC_VALIDATION_CSV;
  if (named && existsSync(named)) return named;
  const candidates = [
    join(homedir(), "Desktop/dev.local/alignsynch/project-spec/spec-scope-v2/VALIDATION.csv"),
  ];
  let directory = process.cwd();
  for (let depth = 0; depth < 6; depth += 1) {
    candidates.push(join(directory, "project-spec/spec-scope-v2/VALIDATION.csv"));
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

const specRegisterPath = join(process.cwd(), "data/spec/validation.json");
let specRegisterCensus = "E42 source compare did not run";
if (!existsSync(specRegisterPath)) {
  err(
    "E42",
    "data/spec/validation.json is missing — the project spec's pages have nothing to read",
  );
} else {
  let specRegister: unknown;
  try {
    specRegister = JSON.parse(readFileSync(specRegisterPath, "utf8"));
  } catch {
    err(
      "E42",
      "data/spec/validation.json is not JSON — it is generated, so re-run scripts/spec-validation-json.py",
    );
  }

  const specParsed = zSpecValidation.safeParse(specRegister);
  if (!specParsed.success) {
    for (const issue of specParsed.error.issues.slice(0, 8)) {
      err(
        "E42",
        `data/spec/validation.json: ${issue.path.join(".") || "the document"} — ${issue.message}`,
      );
    }
  } else {
    for (const problem of specRegisterProblems(specParsed.data)) {
      err("E42", `data/spec/validation.json: ${problem}`);
    }
  }

  // The derivation. `--check` writes nothing: it rebuilds the document from the CSV and
  // compares it with the file, naming the row and field of every difference.
  const source = specRegisterSource();
  const digest = specParsed.success ? specParsed.data.register.csvSha256.slice(0, 8) : "????????";
  if (source === null) {
    specRegisterCensus =
      "E42 source compare skipped — VALIDATION.csv is not on this machine (set SPEC_VALIDATION_CSV to point at the register)";
  } else {
    const checked = spawnSync(
      "python3",
      [
        join(process.cwd(), "scripts", "spec-validation-json.py"),
        source,
        specRegisterPath,
        "--check",
      ],
      { encoding: "utf8" },
    );
    if (checked.error) {
      // A missing python3 is not a register defect — the same reason
      // `spec-register-coverage.mjs` stays out of the gate. Say which check did not run,
      // never that it passed.
      specRegisterCensus = `E42 source compare skipped — ${checked.error.message}, so the register was not re-derived`;
    } else if (checked.status !== 0) {
      const lines = `${checked.stdout ?? ""}${checked.stderr ?? ""}`
        .split("\n")
        .map((line) => line.replace(/^E42\s*/, "").trim())
        .filter(Boolean);
      for (const line of lines) err("E42", line);
      specRegisterCensus = `E42: ${source} does not reproduce data/spec/validation.json`;
    } else {
      specRegisterCensus = `register reproduced byte for byte from VALIDATION.csv@${digest} (E42)`;
    }
  }
}

/**
 * E43 — every route under the shell is accounted for in the rail's document (#862)
 *
 * The rail's rows are authored (`data/nav-menu.json`, #861) and the tree is not: a page can be added
 * and nobody's rail changes, which is exactly how `/admin/console` was URL-only for two releases
 * (#542 phase 2). So the document is checked against a **derived inventory** — `scripts/nav-inventory.ts`
 * reduces every `page.tsx` under `app/` to a route with its brand boundary and its role floor, and
 * `lib/nav-reconcile.ts` subtracts what the document says:
 *
 *   placed      a row in a group, drawn or `hidden` (with a reason — `/admin/growth`'s shape)
 *   unlisted    an address in the document's `unlisted` list, with the reason the rail does not owe it
 *   unaccounted everything else — a finding, and this rule fails on it
 *
 * Jurisdiction is two derived facts, not a list: a surface is the document's business when it lives
 * under the shell (`(mainlayout)` — the group that mounts the rail) **and** its brand boundary does
 * not exclude this product (`requireQuizProduct()` answers 404 on the alignment build, so a row
 * would advertise a door this build does not sell). The census prints all four numbers on pass as
 * well as fail: `0 unaccounted` is worth nothing without the count it was measured against.
 *
 * The committed inventory (`data/nav-inventory.json`) is compared with this walk on every run,
 * because the shell reconciles at import time and cannot walk `app/` itself — a stale copy would be
 * a rail that quietly disagrees with the tree. It is the *only* generated file this rule trusts.
 */
const NAV_SHELL_PAGES = walkSources("app");
const navInventory = inventoryFrom(NAV_SHELL_PAGES);

const navDocumentRaw = existsSync(join(process.cwd(), "data/nav-menu.json"))
  ? (JSON.parse(readFileSync(join(process.cwd(), "data/nav-menu.json"), "utf8")) as unknown)
  : undefined;
const navDocumentParsed =
  navDocumentRaw === undefined ? undefined : zNavDocument.safeParse(navDocumentRaw);

if (navDocumentParsed === undefined) {
  err("E43", "data/nav-menu.json is missing: the rail's document cannot be reconciled");
} else if (!navDocumentParsed.success) {
  err(
    "E43",
    "data/nav-menu.json does not satisfy content/nav.ts — `pnpm nav:menu --check` names the row",
  );
}

const navDocumentView =
  navDocumentParsed?.success === true
    ? {
        rows: navDocumentParsed.data.groups.flatMap((group) => group.items),
        unlisted: navDocumentParsed.data.unlisted ?? [],
      }
    : { rows: [], unlisted: [] };

const navCoverage = coverageOf(navInventory, navDocumentView);
const navCensusLine = coverageLine(navCoverage);

for (const problem of navCoverage.unjustified) {
  err("E43", problem);
}

/**
 * The committed copy of the walk. A surface that changed (a boundary gate added, a rung moved) is as
 * stale as an added page, so the comparison is the whole document, not the href set.
 */
const navInventoryPath = join(process.cwd(), "data/nav-inventory.json");
if (!existsSync(navInventoryPath)) {
  err("E43", "data/nav-inventory.json is missing — run `pnpm nav:menu --inventory`");
} else {
  const committed = JSON.parse(readFileSync(navInventoryPath, "utf8")) as unknown;
  const fresh = inventoryDocument(navInventory) as unknown;
  if (JSON.stringify(committed) !== JSON.stringify(fresh)) {
    err(
      "E43",
      "data/nav-inventory.json disagrees with app/** — run `pnpm nav:menu --inventory` (the tree is the truth, the file is the copy)",
    );
  }
}

/* ------------------------------------------------------------------ *
 * E44 — the update ledger owes one entry per feat/fix PR (the spec's E-updates)
 * ------------------------------------------------------------------ */
/**
 * The rule the spec `alignsynch-admin-updates-spec.md` calls **E-updates**, stored under `E44` so it
 * shares the diagnostic vocabulary with every other rule.
 *
 * Two halves, and they fail for different reasons. The ledger on disk is validated whatever the
 * change is: every `data/changelog/updates/<pr>.json` parses, names its own PR, carries an ISO date
 * and one sentence each of summary and reader impact, and lists at least one `docs/specs/` path that
 * really exists. The coverage half asks the question a reader cares about: a `feat` or `fix` commit
 * in `<base>..HEAD` must have added an entry. `scripts/updates-check.ts` owns both and says so out
 * loud when the base ref cannot be read, because a check that quietly skips is not a check.
 */
const updateLedger = updatesCheck({ root: process.cwd() });
for (const problem of updateLedger.problems) err("E44", problem);

/* ------------------------------------------------------------------ *
 * report
 * ------------------------------------------------------------------ */
const errors = diagnostics.filter((diagnostic) => diagnostic.severity === "error");
const warnings = diagnostics.filter((diagnostic) => diagnostic.severity === "warn");

/**
 * Measured, not asserted: the two counts the summary line used to claim as string
 * literals. Both are already gated above (E4 scope, E5 route resolution); printing
 * the real numbers means the line can never congratulate a tree it did not check.
 */
const unknownCategoryRefs = [...allQuizzes, ...news, ...tipRecords, ...kbRecords]
  .flatMap((record) => record.categoryIds)
  .filter((categoryId) => !categoryIds.has(categoryId)).length;
const deadLinks = notificationRecords.filter((record) => !resolveRoute(record.link).ok).length;

const counts = [
  `${quizzes.length} quizzes`,
  `${questionOwners.size} questions`,
  `${activeAssessmentRecords.length} assessment${activeAssessmentRecords.length === 1 ? "" : "s"}${store.kind === "valid" ? " (from the imported store)" : " (fixtures)"}, ${activeSessionRecords.length} assessment session${activeSessionRecords.length === 1 ? "" : "s"}`,
  `${news.length} news`,
  `${tipRecords.length} tips`,
  `${kbRecords.length} kb`,
  `${categoryTable.length} categories`,
  `${contacts.length} contacts`,
  `${conversations.length} conversations`,
  `${notificationRecords.length} notifications`,
  `${promotions.length} promotions`,
  `${activityResults.length} quiz results, ${activityComments.length} comments, ${activityReviews.length} reviews`,
  `${Object.keys(registry).length} media entries`,
  `${Object.keys(pageCopies).length} page-copy routes`,
  `${battleModes.length} battle modes, ${dailyChallengeBadges.length} daily-challenge badges`,
  `${playerRecords.length} players`,
  `${leaderboardRowCount} leaderboard rows`,
  `${winRecords.length} wins`,
  `${searchIndex.quizzes.length + searchIndex.categories.length + searchIndex.creators.length + searchIndex.pages.length} search rows`,
  ...(generatedQuizzes.length > 0 ? [`${generatedQuizzes.length} generated quizzes`] : []),
].join(", ");

/** Printed on both paths: a validator that only reports its coverage when it passes
 *  is telling you the same number either way. */
const coverage = `${ROUTE_PATTERNS.length} routes match app/, ${unknownCategoryRefs} unknown category ids, ${deadLinks} dead links, ${imageMeasured.tags} next/image tags (${imageMeasured.missingDimension + imageMeasured.fillWithDimension} with a dev-only dimension bug)`;

if (warnings.length > 0) {
  // A fixture-wide gap (the catalogue is 40 card records with no questions) would
  // otherwise print the same sentence 40 times and bury the individual findings.
  // Group by code + message template, printing each distinct id when the group is
  // small and a count when it is not.
  const groups = new Map<string, Diagnostic[]>();
  for (const warning of warnings) {
    const template = warning.message.replace(/"[^"]*"/g, '"…"');
    const key = `${warning.code}\u0000${template}`;
    const group = groups.get(key);
    if (group) group.push(warning);
    else groups.set(key, [warning]);
  }
  console.log(`WARN  ${warnings.length}`);
  for (const group of groups.values()) {
    if (group.length === 1) {
      console.log(`  [${group[0].code}] ${group[0].message}`);
      continue;
    }
    const ids = group.map((warning) => warning.message.match(/"([^"]*)"/)?.[1] ?? "?");
    const shown = ids.length <= 3 ? ids.join(", ") : `${ids.slice(0, 3).join(", ")}, …`;
    const template = group[0].message.replace(/"[^"]*"/g, '"<id>"');
    console.log(`  [${group[0].code}] ×${group.length} ${template}  (${shown})`);
  }
}

if (errors.length > 0) {
  console.log(`FAIL  ${errors.length} error(s) across ${counts}`);
  for (const error of errors) console.log(`  [${error.code}] ${error.message}`);
  console.log(`      ${coverage}`);
  process.exit(1);
}

const navRefs = navigationReferences(uiSources);
const assetRefs = assetReferences(uiSources);

console.log(`PASS  ${counts}`);
console.log(`      ${coverage}`);
console.log(
  `      ${copyMeasured.map((row) => `${row.route} ${row.measured}/${row.budget} page-copy literals`).join(", ")} (measured/budget, E23; a literal longer than ${COPY_LITERAL_MAX} chars is an error on its own)`,
);
console.log(
  `      ${navRefs.length} hardcoded links + ${assetRefs.length} asset refs resolve in components/ and app/ (${missingAssets.length} known-missing assets)`,
);
console.log(
  `      ${imageMeasured.tags} next/image tags: ${imageMeasured.dimensioned} width+height, ${imageMeasured.fill} fill, ${imageMeasured.staticImport} static import, ${imageMeasured.fillWithDimension} fill+width/height, ${imageMeasured.missingDimension} with no size source (E29); ${imageMeasured.fill} fill tags, ${imageMeasured.fillWithSizes} of them with sizes`,
);
console.log(
  `      ${clientEntries.length} "use client" entries walked, ${clientCrossings.length} reaching a server-only module (E34)`,
);
console.log(
  `      ${ancestorCoverage.walked} components walked, ${ancestorCoverage.withAncestor} with an ancestor, ${ancestorCoverage.approved} approved exceptions (E35; components/ui/** is vendored and excluded from the walk)`,
);
console.log(`      ${surfaceRows.length} surfaces declared: ${surfaceCensus} (E36)`);
console.log(`      ${navCensusLine} (E43)`);
console.log(
  `      ${updateLedger.entries} update entr${updateLedger.entries === 1 ? "y" : "ies"}, ${updateLedger.subjects} commit subject(s) classified (E44, the spec's E-updates)${updateLedger.skipped === null ? "" : ` — coverage skipped: ${updateLedger.skipped}`}`,
);
console.log(`      ${brandWordCensus} (E37)`);
console.log(`      ${vocabularyCensus} (E41)`);
console.log(`      ${specRegisterCensus}`);
console.log(`      ${leavingCensus} (E39)`);
console.log(`      ${uiCensusSummary} (E40)`);
console.log(
  `      ${iconMarkMeasurements.length} icon set(s) drawn from the brand's own mark (E38${iconMarkMeasurements.length > 0 ? `: ${iconMarkMeasurements.join(", ")}` : " — no record names a mark"})`,
);
console.log(
  `      ${searchChatIslands.length} module-scope record arrays on the search/chat surfaces + ${ownedCopies.length} fixture rows copied into a search/chat component`,
);
console.log(
  `      ${e21DebtCopies} fixture title(s) still written into components another work unit owns (E21 debt, counted not allowed)`,
);
console.log(`      0 social instants after the fixture clock ${DEMO_NOW_ISO}`);
console.log(
  `      ${metricLiterals.length} metric literals in components/ and app/, ${Object.keys(metricTable).length} metric snapshots (${relativeLabels(uiSources).length} relative-instant and ${durationLabels(uiSources).length} duration labels declared out of E22 — see scripts/metric-refs.ts)`,
);
