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
