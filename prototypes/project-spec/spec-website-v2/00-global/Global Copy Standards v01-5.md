# Global Copy Standards v01-5 (draft)

**To:** Jaden Black  **From:** Walt Johnson  **Date:** 12/15/2026

These standards apply to every screen in the Review Hub and to the live build.  If a note on any individual screen conflicts with this document, this document wins.

The latest mission statement, "AlignSynch Goal Mission Objective v01-7", is attached to this pull request.  Please read it first.

## 1. Glossary Wording

AlignSynch is an ongoing, open channel for sharing Opinions about Aspects.  It is not a quiz, a test, or a grade.

- Never show users the words "question", "answer", "quiz", "test", "assessment", "round", or "reveal".
- Use the Glossary terms, always capitalized: Relationship, Aspect (a topic), Opinion, Opinion Gap, Feel, Wish, Left Value, and Right Value.
- Wherever a generic gap or gaps would appear, write Opinion Gap or Opinion Gaps.  A gap is a difference of Opinion.  Say "an Aspect with an Opinion Gap", never "Aspect Gap" or "Relationship Gap".
- The eight named Gap Types keep their Glossary names: Feel Gap, Wish Gap, Initiator Gap, Counterparty Gap, Initiator Think Gap, Initiator Guess Gap, Counterparty Think Gap, and Counterparty Guess Gap.  Do not prefix them with Opinion.
- Call the results screen **Alignment View** instead of "assessment", everywhere.  Call the list of Opinion Gaps on it **Talking Points**.
- Internal code, route, and file names such as `assessment` may stay.  This rule covers only what users read.
- Keep the tone soft.

## 2. Opening Opinions and Privacy

Each person's first Opinions are private until both people have shared.  After that, the channel is open permanently.  There is no second round and no later lock.

- Name this step **Opening Opinions**.
- It is fine to repeat the privacy message on every screen.
- Put the two lines below in the footer of every screen, in place of any single privacy message.  Show the line that matches the Relationship's current state.
  - Before both have shared: "Your Opening Opinions are private until the Counterparty shares theirs."
  - After both have shared: "Your channel is open and you can change Opinions at any time, and the Counterparty is notified."

## 3. Category and Subcategory

- Category is the existing CategoryID: 1 = Business, 2 = Personal.  It stays.  It sets the tone of the Relationship, the variety of emails, and the type of analysis.  Every template keeps its CategoryID.
- Subcategory is a new field with 7 values: Work, Couples, Commercial, Family, Home and Housing, Friends, and School and Care.  A Subcategory can hold templates from both Categories.
- Both fields are required.  Several screens currently treat Subcategory as if it were the Category, and no Business or Personal level appears anywhere.  Do not merge the two fields, and do not drop Category.

## 4. Payment Plans

- Three payment plans are required.  Show all three, not a single plan.
- The $9.99 Basic price is hard-coded on many screens.  Remove every hard-coded price from screen copy.
- Plans, names, prices, and limits come from a single source, and every screen reads from it.  The Pricing page v01-3 (PR #1474) is the reference for the plan structure.

## 5. Tolerances

- The three tolerances are approved.  Thank you for adding the third.
- About two-thirds of the screens show three tolerances, and about one-third of the Settings pages still show two.  Update every Settings page, every Setting description, and every help text to match.
- Please send me a list of every screen that shows tolerances, with the count on each, so I can confirm the rollout is complete.

## 6. Wish Wording

A Wish is how a person would like an Aspect to change slowly.  It is never a demand, and it is never how they want the Aspect to be right now.  A demand for immediate change will not be well received by the Counterparty.

### Why this matters

"How do you wish it to slowly change?" says something very different.  It admits that where things stand now is real, and it asks only for a hope: a direction and a gentle pace.  There is no blame and no deadline, and the Counterparty has room to respond at their own speed.  That is what makes people willing to share a true Wish, because here a Wish is a hope, not a demand.

The current copy, "how you want it", sounds like a demand about right now.  When the Counterparty reads it, they hear that they are failing today and have to fix it today.  People get defensive, and they either argue or stop being honest.  Nobody wants to be handed a deadline.

It also changes what the Opinion Gap means.  Under the old copy, the distance between a person's Feel and their Wish reads as dissatisfaction.  Under the new copy, it reads as a hope to move gently.  That matches the Soft Setting, where a small Opinion Gap is fine, and it keeps AlignSynch an open channel instead of a list of grievances.

### What to change

Use these exact replacements wherever the current copy appears:

| # | Current copy | Replacement |
|---|---|---|
| 1 | Wish - How You Want It | Wish - How You Wish It to Slowly Change |
| 2 | Wish is how you each want it. | Wish is how you each wish it to slowly change. |
| 3 | Wish (how you want it) | Wish (how you wish it to slowly change) |
| 4 | How Each Wants It | How Each Wishes It to Slowly Change |

Then apply these general points to any other Wish text:

- Everywhere the Wish text says how you wish it to be, or how you wish it now, replace it with: "How do you wish it to slowly change?"
- Keep the word "slowly" visible on every screen that asks for a Wish.  This includes the Opinion entry screens, the template demos, the Settings descriptions, the help text, and the marketing pages.
- Feel is the present.  Wish is the gentle, gradual change.  Do not blur the two.
- The Guess Opinion in Advanced Mode follows the same rule: how you guess they wish it to slowly change.
- Please send me a list of every screen where the Wish text currently reads as a wish for how things are now, so I can confirm the fix is complete.
