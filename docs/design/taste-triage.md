# Taste checker triage for app surfaces

DESIGN.md §13 runs the full Taste gate only on the marketing landing. On app surfaces (Privacy Centre, console, demo clinic) we run `consistency.mjs` and triage every FAIL here: **fix it**, or **waive it** with the DESIGN.md section that overrides it. The gate's own `.taste-skill/waivers.json` (one finding each, at most 5) stays reserved for the landing page.

Command (from `.agents/skills/design-taste-frontend`, dev server running):

```bash
node scripts/consistency.mjs http://localhost:3001/ --widths 1440,1024,820,768,390 \
  --profile <temp>/taste-profile --out <temp>/taste-out \
  --page service --category "privacy centre" --primary "Withdraw consent" --known-brand
```

## Privacy Centre (`apps/privacy-centre`), 6 Dec 2026

| Check                                     | Decision               | Reason                                                                                                                                                                                              |
| ----------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `focus-ring`, `focus-visible`             | **Fixed**              | The ring was drawn on the switch's inner track. It is now on the focused button itself (2px `--seal`, offset 2px), and the button is the track's size with an invisible band for the 44px hit area. |
| `empty-area` (WARN)                       | **Fix next**           | The right half of the intro is empty at ≥1024. The receipt slot (§7.2) moves into that column in the next milestone.                                                                                |
| `nav`, `cta`, `copy-actions`              | Waived: §2, §9         | A citizen's notice, not a sales page: no nav bar of section links, no repeated call to action. The actions are the switches.                                                                        |
| `hero-fill`, `hero-screen`, `one-section` | Waived: §13            | "One section per screen" and a full-screen hero are landing-page rules. Here the register must start on the first screen.                                                                           |
| `no-visual`, `text-only`, `moment-none`   | Waived: §3, §5         | Type is the main material, and the signature moment is the switch (and next, the receipt). No stock or decorative pictures.                                                                         |
| `section-height`                          | Waived: §3, §7.5       | "Read the exact wording" is a native `<details>`: plain language first, legal text one tap away.                                                                                                    |
| `section-air`                             | Waived: §6             | The 2px ink rule over the register is the ledger's signature ("rules over boxes").                                                                                                                  |
| `container-edges`                         | Waived: false positive | Every section uses the same `.wrap`; the checker reads hashed CSS-module names as "no .wrap" and measures to the short brand line's end.                                                            |
| `copy-headline`, `copy-headings`          | Waived: §9             | The h1 follows §9 ("Your data at <customer>…"). Purpose names are the notice's content, not section labels.                                                                                         |
| `placeholder`                             | Waived: fictional      | `grievance@nimbus-care.example` uses a reserved `.example` domain on purpose: the customer is fictional (journey.md §10).                                                                           |
| `sample-label`                            | Waived: §9             | "Prototype with sample data" is the legal-honesty rule: nothing is presented as real that isn't.                                                                                                    |
| `focus-ring` on `#choices`                | **Fixed**              | The skip-link target no longer takes `tabIndex={-1}` with `outline: none`; browsers move the focus start point to the anchor by themselves.                                                         |
| `focus-visible` on `nextjs-portal`        | Waived: dev only       | Next's development overlay; it doesn't exist in production builds.                                                                                                                                  |

### Milestone B (receipt desk and chain check), 7 Dec 2026

| Check                                                                    | Decision               | Reason                                                                                                                                                                                            |
| ------------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `heading-scale`, `heading-align`                                         | **Fixed**              | "Your latest receipt" was a small, centred h2 above the printer. It is now a label that names the aside; the slip's own title is the heading inside it.                                           |
| `split-pair`                                                             | **Fixed**              | The receipt's evidence row now reads text first (hash, signature, copy), fingerprint on the right.                                                                                                |
| `empty-area` (intro, 1440)                                               | **Fixed**              | The receipt desk now fills the right column beside the intro (the milestone A "fix next").                                                                                                        |
| `flush`, `section-air`, `section-height`, `empty-area` (aside), `pinned` | Waived: §7.2           | At ≥1280 the receipt desk is a sticky column beside the whole page, so a change visibly prints while the ledger scrolls. The checker reads a tall side column as overlapping, over-tall sections. |
| `row-lines`                                                              | Waived: false positive | The chain rows start with the link node at the container's edge; the checker skips the node and measures from the entry number.                                                                   |
| `copy-buttons` (WARN)                                                    | Waived: false positive | "Print receipt" and "Verify the chain" start with verbs outside the checker's list.                                                                                                               |
| `copy-length` (WARN)                                                     | Waived: §9             | The h1 carries the headline statement, a fact with a number, set large on purpose.                                                                                                                |
| `share-meta` (WARN)                                                      | **Fix at launch**      | Open Graph and Twitter tags are §21 launch-checklist items (OG images), done with the landing page.                                                                                               |

### Milestone C (request tracker), 9 Dec 2026

Page checked: `/requests/RQ-2611-0042` (closed partial erasure). Categories already triaged above (nav, hero and one-section rules, text-only, placeholder, sample-label, container-edges, share-meta, dev overlay) are not repeated.

| Check                                  | Decision        | Reason                                                                                                                         |
| -------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `row-lines`                            | **Fixed**       | The five stamps bunched left; the grid now uses `auto-fit`, so they share the full width.                                      |
| `empty-area` (intro)                   | **Fixed**       | At ≥1024 the request's facts and period note sit beside the statement.                                                         |
| `run-on`                               | **Fixed**       | "Erased · 3": a separator between the column title and its count.                                                              |
| `text-contrast`                        | Waived: §4, §11 | Taste asks 7:1 (AAA) for grey text; DESIGN.md targets WCAG AA. `--muted` is 5.3:1 and only used for metadata, never body copy. |
| `tilt`                                 | Waived: §7.4    | The stamps' seeded tilt is the rubber-stamp signature.                                                                         |
| `off-grid`                             | Waived: §3      | The period note is indented behind a rule on purpose: it's the legal small print.                                              |
| `heading-scale` (WARN), `hover` (WARN) | Waived          | The h3 column titles are close to the h2 only at 390px; "English" is the current page, so it doesn't change on hover.          |
