# DESIGN.md: Consent

The single source of truth for how every Consent surface looks, moves and reads. Every UI change follows this file. Where a design tool or skill disagrees with it (see `docs/tooling.md`), **this file wins**. Change the file first, then the UI.

Structure follows the Awesome DESIGN.md format: theme → colour → type → space → components → motion → copy → responsive → accessibility → do/don't → quality loop → agent prompt guide.

---

## 1. The bar

"Clean and modern" is a failure here. The target is work a design-literate stranger would screenshot and share, **while** staying fast, accessible and readable by a stressed patient on a cheap Android phone. If a screen could belong to any SaaS template, it isn't done.

Every screen passes four tests before it ships:

1. **Recognisable with the logo hidden.** It looks like a registry, a receipt or a vital-signs monitor, not "a dashboard".
2. **One detail of obvious craft:** physics, a material texture, a typographic decision or a meaningful micro-interaction.
3. **Every motion explains something** (state, cause, evidence). Nothing moves to decorate.
4. **It holds up** with reduced motion, without JS (where feasible), in Hindi, and at 390px and 320px.

## 2. Concept: "The Registry"

A public registry that is **official without being bureaucratic**: the calm authority of a well-kept register, the warmth of a good doctor explaining something in plain words. Trust is the product, so **clarity is the aesthetic**.

Each surface is its own medium. Never one card grid for everything.

| Surface                  | Medium                                                       | Signature moment                                                                                             |
| ------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Privacy Centre (citizen) | A clear public notice                                        | Plain-language headline statements; a **purpose ledger** of rows, each with a weighted **consent switch**    |
| Consent receipt          | A carbon-copy receipt slip (perforated edge, duplicate tint) | The receipt **prints**; a **hash fingerprint** that visibly changes if one byte changes; live chain verify   |
| Request tracker          | A legal-clock day strip                                      | Stages land as **rubber stamps**; partial erasure itemised as **Erased / Kept (legal basis, erase-by date)** |
| Operator console         | A case board: dense, keyboard-first, precise                 | Deadline heat across cases; evidence drawer; ⌘K command bar                                                  |
| Integration health       | A vital-signs monitor                                        | The hourly heartbeat drawn as an **ECG trace**: steady, arrhythmic, flatline                                 |
| Marketing landing        | An editorial explainer                                       | An architecture diagram that draws itself: personal data **bounces off** the account boundary                |
| Demo clinic (fictional)  | A believable, ordinary patient portal                        | It's the _customer's_ site: deliberately plain, so our embedded consent UI is what stands out                |

## 3. Principles

1. **Withdrawing is as easy as giving** (DPDP s.6). The withdraw control is the same size, position and effort as grant. No dark patterns, no confirm-shaming, no pre-ticked boxes. This is a law _and_ a design rule.
2. **Plain language first.** Notices read at about grade 8. Precise legal wording sits behind "Read the exact wording".
3. **Bilingual by design.** Hindi (Devanagari) isn't a translation pass: layouts hold both scripts, and every screen is checked in EN and HI.
4. **Evidence is visible.** Hashes, signatures, timestamps and legal bases are shown with care, never hidden. Trust comes from what people can check.
5. **Calm, not clinical.** No hospital-blue, no stock "health" imagery, no stethoscopes, no smiling-doctor photos.

## 4. Colour

Paper and ink, with one strong accent. Colour carries **meaning** (state), never decoration.

### Light (default, all public surfaces)

| Token           | Hex       | Role                                                                     | On paper   |
| --------------- | --------- | ------------------------------------------------------------------------ | ---------- |
| `--paper`       | `#F6F4EE` | Page ground                                                              | n/a        |
| `--paper-2`     | `#EFECE3` | Recessed ground (receipt slot, table stripes)                            | n/a        |
| `--ink`         | `#14212B` | Body text, rules at strength                                             | 14.9 ✓     |
| `--muted`       | `#5B6770` | Secondary text, captions of data (never body copy)                       | 5.3 ✓      |
| `--line`        | `#D9D4C7` | Hairlines, dividers, table rules (non-text only)                         | 1.35       |
| `--seal`        | `#C8442B` | **Fills only:** stamps, the deadline cell, focus ring, primary button bg | 4.4 ✗ text |
| `--seal-ink`    | `#A8361F` | Vermilion **text** (deadlines, overdue labels)                           | 5.9 ✓      |
| `--granted`     | `#2E7D4F` | Granted fill (switch track, stamp)                                       | 4.6        |
| `--granted-ink` | `#276B43` | Granted text                                                             | 5.8 ✓      |
| `--neutral`     | `#7A8288` | Withdrawn / not-given fill                                               | 3.6 ✗ text |
| `--neutral-ink` | `#626A70` | Withdrawn text                                                           | 5.0 ✓      |
| `--warning`     | `#B7791F` | Warning fill (approaching deadline, degraded health)                     | 3.3 ✗ text |
| `--warning-ink` | `#8A5A12` | Warning text                                                             | 5.4 ✓      |

**Rule:** a state colour's base token is for fills, strokes and large graphics (≥3:1 non-text). Text uses the `-ink` variant. White text on `--seal` is 4.86 ✓. Text on `--granted` is 5.05 ✓.

**State is never colour alone.** Every state also has a word and/or a shape: "Granted ✓", "Withdrawn", a stamp label, a cell pattern.

### Dark (console only, optional for v1)

| Token       | Hex       | On graphite |
| ----------- | --------- | ----------- |
| `--paper`   | `#0F1418` | n/a         |
| `--ink`     | `#E8ECEF` | 15.6 ✓      |
| `--muted`   | `#9AA5AD` | 7.4 ✓       |
| `--seal`    | `#E0664B` | 5.4 ✓       |
| `--granted` | `#5FB884` | 7.7 ✓       |
| `--warning` | `#D9A040` | 8.0 ✓       |

Dark mode sets `color-scheme: dark` on `<html>` and a matching `<meta name="theme-color">`.

### Banned colour

Violet, lavender and indigo anywhere in our own design. Blue-purple gradients. Glows. Hospital blue (`#0077C8`-family) as a brand colour.

## 5. Typography

Type is the main design material. Trust and precision come from type, not from boxes.

### Families

| Role                         | Latin                           | Devanagari                             | Where it loads                                         |
| ---------------------------- | ------------------------------- | -------------------------------------- | ------------------------------------------------------ |
| UI and body                  | **IBM Plex Sans** (400/500/600) | **IBM Plex Sans Devanagari** (400/600) | Latin everywhere (preloaded); Devanagari on `/hi` only |
| Evidence: hashes, IDs, times | **IBM Plex Mono** (400/500)     | n/a (IDs are never translated)         | Only on routes that show evidence                      |
| Headline statements          | **Newsreader** (400)            | **IBM Plex Sans Devanagari** (D44)     | Only on routes with headline statements                |

### Scale (fluid, 390 → 1440)

| Token         | Size                                     | Line height | Use                                               |
| ------------- | ---------------------------------------- | ----------- | ------------------------------------------------- |
| `--t-display` | `clamp(2.25rem, 1.4rem + 3.4vw, 4.5rem)` | 1.04        | Headline statements (serif), one per screen       |
| `--t-h1`      | `clamp(1.75rem, 1.3rem + 1.9vw, 3rem)`   | 1.1         | Page title (serif on public, sans on console)     |
| `--t-h2`      | `clamp(1.375rem, 1.15rem + 0.9vw, 2rem)` | 1.2         | Section titles                                    |
| `--t-h3`      | `1.125rem`                               | 1.35        | Row titles, purpose names                         |
| `--t-body`    | `1.0625rem` (17px)                       | 1.55        | Privacy Centre body (larger for stressed reading) |
| `--t-ui`      | `0.9375rem` (15px)                       | 1.45        | Console body, controls                            |
| `--t-small`   | `0.8125rem` (13px)                       | 1.4         | Metadata, legal bases. Never below 13px           |
| `--t-mono`    | `0.875em` of context                     | inherit     | Hashes, IDs, timestamps                           |

### Rules

- `text-wrap: balance` on headings; `text-wrap: pretty` on paragraphs. Measure 60–72ch.
- `font-variant-numeric: tabular-nums` on every number that sits in a column or changes (counts, times, days left).
- **Devanagari:** line height +0.15 over the Latin value (body 1.7). No letter-spacing, no all-caps logic, no faux italics. Hindi headline statements use Plex Sans Devanagari at about 0.92× the Latin size to match x-height (D44: a Devanagari serif cost a third ~55 KB face). **Font stacks are set by role** (`--sans`, `--mono`, `--serif` in `globals.css`); on Hindi pages Plex Sans Devanagari is slotted into every stack ahead of any generic family, so Devanagari never lands on a system fallback. Hindi receipt slips set words in sans; serial and hash stay mono. Set `lang="hi"` on Hindi blocks so the right font and hyphenation apply.
- Hashes display shortened with middle ellipsis (`9f2c…a41e`) and the full value one tap away with a copy button. Group long hex in blocks of 4 when shown in full.
- No all-caps labels (tracking-heavy caps read as "SaaS"). Small caps are allowed for the receipt's printed headers only.
- Typographic punctuation: `…`, curly quotes, `–` for ranges, `&nbsp;` between number and unit.

### Font budget (D17)

`next/font/google` with `subsets`, `display: "swap"`, `adjustFontFallback`. Preload only Latin Plex Sans. **Budget: font bytes on first load < 150 KB on English pages, < 200 KB on Hindi pages (D44); CLS < 0.05.** Measured and reported at every UI milestone. Measured 9 Dec 2026: English 81 KB, Hindi 192 KB, CLS ≤ 0.002.

## 6. Space, grid, shape and depth

- **Spacing scale (4px base):** 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Section rhythm uses 64/96/128; nothing in between.
- **Grid:** 12 columns at ≥1024 (gutter 24), 8 at 768 (gutter 20), 4 at 390 (gutter 16). Content max-width 1200px; reading column 68ch. **Equal left and right content edges** on every section.
- **Radii:** 2px (inputs, cells), 4px (buttons, chips), 6px (drawers, sheets). Nothing rounder. No pills except the consent switch's physical track.
- **Rules over boxes.** Structure comes from hairlines (`1px solid var(--line)`), whitespace and alignment. **At most two boxes deep.** No card-in-card, no giant rounded section wrappers.
- **Depth:** the page is flat. **The receipt slip is the only paper object** with a shadow and grain. The evidence drawer and ⌘K sheet get one shadow level (`0 12px 32px rgb(20 33 43 / 0.14)`). Nothing else floats.
- **Textures:** a subtle paper grain (SVG `feTurbulence`, ≤ 3% opacity, static) on the receipt only. The page ground stays clean.
- `body { overflow-x: clip }`. Animated starting transforms must never widen the page.

## 7. Components

Every component has designed **empty, loading and error** states. Loading text ends with `…`.

### 7.1 Consent switch (the rocker)

- A physical rocker with **travel and a sprung detent**, about 56×32px, hit area ≥ 44px.
- Drag past halfway commits; release early and it springs back. A 1–2px overshoot gives a haptic-like settle. Tap or click toggles with the same spring.
- **Withdraw is the exact same gesture as grant.** Same size, same position, same number of steps. No "Are you sure?" on withdraw that grant doesn't also have.
- `role="switch"`, `aria-checked`, a visible label (the purpose name) and a state word ("Given" / "Not given"). Space and Enter toggle. Focus ring is a 2px `--seal` outline offset 2px.
- Physics: Verlet or a damped spring at a fixed 1/120s step; the loop sleeps when still. Reduced motion: an instant state change with a 120ms colour cross-fade.
- After a change, the receipt prints (7.2). The switch itself never shows a toast.

### 7.2 Receipt slip

- The blank slip feeds out of a slot (about 240ms), then **prints line by line from the top, like a thermal printer** (a stepped ratchet, about 0.8s): serial number, purpose, action, time (IST, `Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata' })`), notice version, ledger entry, then the hash and fingerprint. Both moves are `transform` only.
- A perforation line just under the slot (each hole with a faint punched rim, so it reads against the paper). Duplicate-copy tint: the slip ground is `--paper-2`, and a printed small-caps header "Citizen's copy · नागरिक प्रति" marks it. Ink on paper only: no blue carbon offsets.
- **Save receipt** downloads the receipt as JSON evidence: the ledger entry, the ledger's public key and how to check it, so anyone can verify it offline. **Print receipt** prints only the slip (and the browser's print dialog saves it as PDF). Both are always visible. Dragging the perforation to tear the slip off is planned polish, with these buttons as its keyboard and touch alternative.
- In the prototype, entries made in the browser are hashed and chained but unsigned (signing belongs to the data plane, ADR 0001). The slip says "Signature pending in this prototype" rather than pretending.
- The only element with shadow and grain.
- Reduced motion: the full slip appears at once.

### 7.3 Hash fingerprint

- The receipt's SHA-256 drawn **bit for bit**: 256 bits, 256 cells (16×16), each bit draws its cell's diagonal (`/` for 1, `\` for 0), with printer's registration marks at the corners. The glyph _is_ the hash, not decoration seeded by it: any change to an entry gives a new hash that redraws about half the strokes, and one flipped bit of a stored hash flips exactly one stroke (tested in `lib/fingerprint.test.ts`).
- SVG, ink on paper, 96px default, crisp at 1×.
- `role="img"` with `aria-label="Fingerprint of receipt 9f2c…a41e"`.
- "Verify the chain" recomputes every hash, link and signature in the browser (Web Crypto, shared code in `packages/contracts/src/chain.ts`) and stamps each link in sequence (160ms apart). A broken link turns `--seal` with "Broken at entry 2…", and every entry after it reads "Can’t be trusted". A test button ("Edit entry 2 to test it") changes one entry in the page only, so anyone can watch the chain break.

### 7.4 Legal clock (day strip)

- **No invented deadlines.** The period is the fiduciary's own published response period, carried in the notice (`responsePeriods`, DPDP Rules 2025, Rule 14(1), 14(3)). Only grievances have a legal ceiling: 90 days (Rule 14(3)), enforced by the contract. The page says which is which: "…the DPDP Rules, 2025 cap it at 90 days (Rule 14(3))" or "…its own published period, not a number set by law".
- **Days are calendar days in IST, excluding the day of receipt** (General Clauses Act, 1897, s.9; `VERIFY` with counsel). Day 0 is the day the request arrived; the deadline is the end of day N, and the due date shown is day N. Compressed demo time has no calendar: day 0 starts at receipt. All of this lives in `packages/legal-clock`.
- A horizontal strip of day cells (receipt day + the period), like a wall calendar torn into a ribbon: month labels where a month starts, narrow weekday, date. Elapsed days fill with ink; today is outlined; the **deadline cell carries a vermilion seal**; days a stage was stamped carry small seal marks; after a request closes, the closing day has a check and the unused days are hatched like a cancelled stub. Overdue requests grow cells past the deadline.
- The strip is one `role="img"` with the full summary as its label and `tabindex="0"` so it can be scrolled by keyboard; a legend sits under it.
- Stages land as **rubber stamps** (Received → Identity checked → Sent to systems → Evidence back → Closed) that press with a spring (~350ms, 160ms apart, in order) and leave slightly imperfect ink: a per-stamp SVG turbulence filter and tilt seeded from request and stage (FNV-1a), so they're the same on every render. Pending stages are dashed outlines reading "Not yet". Reduced motion: no press.
- Days-left count is text, not only visual: "28 of 30 days left", "Closed on day 9 of 30", "3 days late".
- When `LEGAL_DAY_SECONDS ≠ 86400`, a persistent "Simulated time: 1 day = 60 s" marker shows.
- At 390px the strip scrolls horizontally inside its own container (never the page) with today in view.

### 7.5 Purpose ledger row

- One row per purpose: purpose name (h3), plain-language why (one sentence), the data items as a comma list (not chips), retention, then the consent switch aligned to the row's end.
- Rows are separated by hairlines, not boxed. "Read the exact wording" opens with native `<details>`.

### 7.6 Erased / Kept list

- Two columns at ≥768, stacked at 390. **Erased** items struck through in `--muted` with the erase timestamp; **Kept** items in ink with the legal basis and "erase by" date in `--warning-ink`.

### 7.7 Case board (console)

- A dense table: 36px rows, sticky header, `j/k` to move, Enter opens the evidence drawer, `/` focuses filter, ⌘K opens the command bar.
- **Deadline heat column:** a cell whose fill steps paper → `--warning` → `--seal` as the deadline nears, with the days-left number always printed.
- Filters, sort and the open case live in the URL (query params). Lists over 50 rows virtualise.

### 7.8 Evidence drawer

- Slides from the right (6px radius on the leading edge only), 480px at ≥1024, full-screen opaque sheet at 390 with Close always visible. `overscroll-behavior: contain`. Focus is trapped while open and returns to the row on close. Deep-linked (`?case=…`).

### 7.9 Vital-signs monitor

- The data plane's real hourly self-test history drawn as an **ECG trace** on canvas: steady rhythm when healthy, arrhythmia on a degraded self-test, flatline when IAM breaks.
- The alarm tone is **muted by default**, with an explicit unmute control.
- A text summary always sits beside it ("Last heartbeat 14:00 IST · all checks passed"). Reduced motion: a static trace of the last 24 hours.

### 7.10 Language switch (EN ⇄ हिन्दी)

- Deep-linked routes (`/` ↔ `/hi`, `/requests/x` ↔ `/hi/requests/x`), each language with its own root layout (`<html lang>`; Devanagari fonts load only under `/hi`). Every page has `hreflang` alternates and a canonical.
- The switch is a cross-document View Transition: the new language **wipes in left to right** (mask, 320ms). `LanguageTransition.tsx` skips the transition on every other navigation, so moving between pages never animates. Reduced motion: no wipe. **The layout must not jump** (metric-matched fallbacks; measured CLS ≤ 0.002 on Hindi pages).
- Labels are always in their own script: "English" and "हिन्दी", never flags.

### 7.11 Buttons, links and fields

- **One button pair:** primary (white on `--seal` fill, 4px radius) and secondary (ink text, 1px ink border). Hover steps the fill darker; active presses 1px. No ghost-button zoo.
- Links: ink with a 1px underline offset 3px; hover draws the underline to 2px. Visited is not styled differently.
- Fields: visible label above, 2px radius, 1px ink border at 60%, focus ring as the switch. Correct `type`, `autocomplete`, `inputmode`; `spellcheck={false}` on email and OTP. Errors sit under their own field, name the field and say what to do. The OTP field is one input with `autocomplete="one-time-code"` and `inputmode="numeric"`; paste always works.

## 8. Motion

Motion explains state, cause or evidence. If it doesn't, cut it.

| Token            | Value                             | Use                        |
| ---------------- | --------------------------------- | -------------------------- |
| `--dur-fast`     | 120ms                             | Colour, hover              |
| `--dur-base`     | 200ms                             | Drawers, fades             |
| `--dur-stamp`    | ~350ms (spring)                   | Stamp press, switch settle |
| `--ease-out`     | `cubic-bezier(0.2, 0.8, 0.2, 1)`  | Entrances                  |
| `--ease-in-out`  | `cubic-bezier(0.6, 0, 0.2, 1)`    | Drawer, mask wipe          |
| Spring (default) | stiffness 420, damping 26, mass 1 | Switch, stamp              |

- Animate **transform and opacity only**. Never `transition: all`; list properties.
- The spring is stepped at 1/120 s. Damping 26 is measured to give the switch its 1–2 px settle (1.4 px on 24 px travel, at rest in about 0.44 s); 28 gave only 0.86 px. `apps/privacy-centre/lib/spring.test.ts` guards this.
- **Physics beats easing** for signature moments (switch, receipt tear): fixed step 1/120s, about 14 constraint iterations for rope/paper, sleep when still.
- View Transitions API for big state changes; call `skipTransition()` on the running one for rapid toggles.
- Every animation is interruptible and responds to input mid-flight.
- `prefers-reduced-motion: reduce` → static end states, everything visible. Muted loops stop.
- **Never:** fade-in on scroll for every section, parallax on text, scroll-jacking, tilt, carousels, timed tabs, random blinking. The landing's architecture diagram is the **one** scroll-driven moment, inside its own section.
- Anything moving longer than 5s next to other content gets a pause control.

## 9. Copy and voice

The voice of a good doctor explaining a form: plain, specific, unhurried, never cute.

- **The h1 names the thing.** Landing: "DPDP consent and data-rights tooling for healthtech teams on AWS" (category first, then who it's for). Privacy Centre: "Your data at <customer>: what we use and why".
- **Headline statements** are facts with numbers: "We use 4 kinds of your data. Here's exactly why." Numbers come from the actual notice, never invented.
- **Every heading has a noun.** No questions as headlines (FAQ excepted), no colon headings, no riddles.
- **Buttons are a verb + what you get,** 1–5 words: "Withdraw consent", "Request my data", "Save receipt", "Verify the chain". Never "Learn more", "Click here", "Submit", "Continue".
- **Sentence case** for headings and buttons ("Withdraw consent", not "Withdraw Consent"). It reads plainer, and Devanagari has no case, so both languages look alike. This overrides the Title Case rule in the Vercel guidelines.
- **Second person,** active voice. Errors say what to do next.
- **Banned words:** seamless, effortless, elevate, unlock, unleash, supercharge, reimagine, revolutionise, next-gen, cutting-edge, game-changing, powerful, robust, transformative, empower, journey (in UI copy), "simply", "just". No exclamation marks. No metaphors in headings.
- **Nothing invented:** no testimonials, customer logos, ratings, counts or metrics unless they come from a real simulation run or the code (and say so).
- **Legal honesty:** we are not a "Consent Manager" (a registered entity under DPDP), not ABDM, not legal advice. Every public surface carries the "not legal advice" line in the footer. Unverified legal facts are marked `VERIFY` in code and never shown as settled.
- **Hindi copy is written, not machine-translated,** and reviewed by a fluent reader before it ships. Keep English loanwords Hindi readers actually use ("डेटा", "OTP").
- Dates and numbers use `Intl.DateTimeFormat` / `Intl.NumberFormat` with `en-IN` / `hi-IN` and `Asia/Kolkata`. Brand names and code tokens get `translate="no"`.

## 10. Layout and responsive

- **Check widths:** 1440, 1024, 768, 390, plus 320 for overflow. Taste's checker adds 820.
- 390: one column, full-width primary buttons, opaque full-screen sheets, Close and secondary actions always visible, nothing hidden behind the on-screen keyboard.
- Touch targets ≥ 44×44px with ≥ 8px between targets. `touch-action: manipulation`.
- Safe-area insets (`env(safe-area-inset-*)`) on fixed bars and sheets.
- No horizontal page scroll at any width. Wide things (day strip, tables) scroll inside their own container with a visible edge cue.
- Server-render every fact. JS enhances; it never gates content. `:target` / `:has(:target)` overlays and native `<details name>` for disclosure, so Back closes things and no-JS works.

## 11. Accessibility

- WCAG 2.2 AA minimum. Contrast per the tables above.
- Skip link first in tab order, visible on focus, never under a sticky header.
- `:focus-visible` ring on everything interactive; never `outline: none` without a replacement.
- Semantic HTML first (`button`, `a`, `label`, `table`, `details`), ARIA only to fill gaps. One `h1` per page; headings never skip a level.
- Live regions (`aria-live="polite"`) for receipt printed, request filed, verification result.
- Every gesture (drag to commit, tear to save) has a click and keyboard equivalent.
- No zoom blocking (`user-scalable=no` is banned).

## 12. Do and don't

| Do                                                                  | Don't                                                          |
| ------------------------------------------------------------------- | -------------------------------------------------------------- |
| Hairlines, whitespace, alignment                                    | Uniform card grids, card-in-card, giant rounded wrappers       |
| One accent (vermilion) with a meaning                               | Purple/indigo gradients, glows, glassmorphism                  |
| Type as the main material                                           | Emoji as icons, stock 3D blobs, stock health photos            |
| Real data shapes from `packages/contracts`                          | Lorem ipsum, fake testimonials, invented metrics, "Acme" names |
| A word + shape for every state                                      | Colour-only state, tiny status pills everywhere                |
| Evidence shown with care (mono, fingerprints, legal bases)          | Decorative "system" labels and fake operator jargon            |
| Same effort to withdraw as to grant                                 | Confirm-shaming, pre-ticked boxes, buried withdraw             |
| If a headless library (Radix, React Aria) is used, restyle it fully | Library defaults left unstyled                                 |

## 13. Quality loop (definition of done for UI)

Run for every UI milestone, in order. Tools are described in `docs/tooling.md`.

1. **Moment first:** build the surface's signature moment as a standalone prototype before the page around it.
2. **Look in a real browser** with Playwright CLI: 1440 / 1024 / 768 / 390 (+320 overflow), EN and HI, reduced motion, JS off where feasible. No console errors. No horizontal overflow.
3. **Web Design Guidelines review** on the changed files: zero open findings.
4. **Taste checker:** on the marketing landing, the full gate (`--kind software`). On other surfaces, its consistency checks only. On the landing, a FAIL judged false is waived in `.taste-skill/waivers.json` (the gate allows at most 5). On app surfaces, rules that clash with this file (nav bars, full-screen heroes, photographs, "one section per screen", captions on evidence) conflict by category, so every FAIL is triaged in `docs/design/taste-triage.md` as fixed or waived, with the "DESIGN.md §n" that overrides it.
5. **Self-critique:** list three things that still look generic; fix at least two.
6. **Measure:** CLS < 0.05, font bytes < 150 KB (English) / < 200 KB (Hindi), accessibility 100, no layout shift on the language switch.
7. **Show:** screenshots at 4 widths × EN/HI, with the craft decisions named.

## 14. Agent prompt guide

Short prompts that produce on-system work:

- "Build the purpose ledger for the Privacy Centre per DESIGN.md §7.5 and §7.1, with mock data shaped exactly like `packages/contracts`. Hairline rows, no cards."
- "Build the receipt slip per §7.2 and §7.3. Printing motion with reduced-motion fallback. The fingerprint must change visibly when one byte of the hash changes; add a test."
- "Build the legal-clock strip per §7.4 with stamps. Show simulated-time marker when LEGAL_DAY_SECONDS ≠ 86400."
- "Review <files> against DESIGN.md and the web-design-guidelines skill. Output file:line findings."

## 15. Lessons carried over (from earlier builds)

- **Give every surface its own medium.** The single biggest anti-generic move.
- **Condense, then reveal.** Big lists become a few strong objects that open into detail, deep-linked.
- **GSAP gotchas:** `gsap.set(el, { y: 0, yPercent: 110 })` first (GSAP stacks a CSS `translateY` with `yPercent`); ScrollTrigger callbacks can fire during `create()`, so declare arrays and functions before creating triggers; never trigger on an element that starts at `scaleY(0)` (trigger on its parent); kill looping tweens when their container leaves.
- **Pre-animation transforms widen pages** (a stamp starting at scale 1.5 caused overflow). Use `overflow-x: clip` and softer start scales; test all widths.
- **React Compiler is strict:** don't mutate `useMemo` values (use refs); no `setState` in effects without reason.
- **Mobile sheets:** opaque, full-screen, Close always visible, prompts never under the keyboard.
