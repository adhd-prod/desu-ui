---
name: desu-typography
description: Enforces production web UI typography, type scale, spacing, readability, tabular data formatting, and Tier-3 micro-typography rules. Use when designing, building, auditing, or refactoring web UI screens, CSS typography, design system type tokens, editorial layouts, data tables, or interface copy. If a request is vague/buzzword-only, contradictory, or missing artifacts for an audit, load desu-ui first. Do not use for print prepress, logo lettering, or backend logic.
metadata:
  suite: desu-ui
  version: "1.0.0"
---

# UI & Web Typography Ruleset

Apply these defaults unless an **explicit, tokenized brand system** overrides them. **Input Gate:** If an audit request lacks concrete artifacts (code, tokens, or screenshot), or contains buzzword-only, contradictory, or accessibility-hostile demands, load **`desu-ui`**'s Taste Firewall first—never fabricate an audit or disable safety defaults. Color contrast, scrim overlays, and pure `#000`/`#FFF` bans are governed by **`desu-color`** (verify via `desu-color/scripts/contrast.mjs`).

## 1. Font Selection & Pairing
- **App / Utility Baseline:** Default to 1 clean sans-serif with tall `x-height`, open apertures, and unambiguous glyphs (`1/I/l`, `0/O`, `B/8`, `p/q`).
- **Brand / Storefront / Editorial Pairing (Anti-Inter-Monoculture):** Avoid defaulting to bare `Inter` alone on consumer brands or shops unless brand guidelines require it. Pair a distinctive **Display typeface** (editorial serif, expressive rounded/wide/craft grotesque, or high-contrast display face) for `h1–h2` with a crisp UI sans-serif for body/prices/controls, achieving **`>= 3×` scale contrast** between hero display (`52–84px`) and body (`16–18px`).
- **Weight Budget:** Stick to 2–3 active weights (`400`, `500`/`600`, `700`). Never use `100–300` (Thin/Light) below `24px` — thin strokes lose legibility even when passing contrast math.
- **Pairing (Max 2 Typefaces):** Start with the dominant role (body for apps, display for marketing). Pair contrasting faces sharing structural DNA (`x-height` / proportions) or use one superfamily. Never mix two fonts inside one paragraph.
- **UI & Interactive States:** Prefer **Uniwidth (multiplexed)** fonts where hover/active weight changes must not shift layout; prefer **Variable Fonts** (`wght`, `opsz`); never shrink display-only faces into body text.
- **Display Character Fit:** Match display letterform geometry to the product — rounded, wide, soft shapes feel *warm, sweet, friendly*; sharp, angular, high-contrast cuts feel *crisp, technical, bold, editorial*.
- **Banned Distortion:** Never apply faux bold, faux italic, faux small caps, or vertical/horizontal font stretching.

## 2. Type Scale, Sizing & Hierarchy
- **Body Baseline:** Dense web apps/dashboards: `14px–16px`; long-form reading/editorial/marketing: `18px` (`16px–20px` range).
- **Modular Scale Ratios:**
  - Dense UI / apps: `1.125`–`1.200`; Marketing / landing pages: `1.250`–`1.500` (avoid `1.618` in UI). Tighten ratio on mobile viewports.
- **Units & Rhythm:** Round `font-size` to whole pixels, expressed in `rem`. Declare CSS `line-height` as **unitless** numbers, aligning common combinations to a `4px` step where practical (`16/24`, `20/28`, `24/32`, `32/40`). Match mixed fonts by `x-height`, not raw pixel equality. Limit screens to 2–3 heading levels.

## 3. Line Height, Measure, Tracking & Alignment
- **Line Height (Inverse to Size):**
  - Body text: `1.4–1.6` (`>= 1.5` for long reading); Headings/Display: `1.05–1.25` (tighter as size grows). Set explicit unitless `line-height` per role.
- **Line Length (Measure):** Target **45–75 characters** including spaces (`40–80` hard ceiling). Use **`52ch–62ch`** (`~30–38rem` at `16px`).
- **Kerning & Tracking:**
  - Keep `font-kerning: normal` for body text. Tighten large display headings slightly (`-0.01em` to `-0.03em`).
  - `ALL CAPS` / small caps: restrict to short `< 1`-line labels with **`+0.05em` to `+0.12em` tracking** and medium/bold weight.
  - Never add positive tracking to lowercase body text in light mode (exception: light text on dark backgrounds may use `+0.01em` to `+0.015em` to counter halation); never track out italics.
- **Alignment:**
  - Default to **left-aligned** (`flush-left`); **never justify** body copy on screens. Reserve center alignment for short headings, empty states, or toasts.
  - Prevent single-word heading/short-copy orphans with `text-wrap: balance` / `pretty`; set `hyphens: none` on URLs and emails.

- **Dark / Inverted Mode Optics:** Light text on dark grounds optically expands (*halation*). Keep body copy at `400` (still never `100–300` below `24px`), avoid heavy `600–700` body walls (step `500 -> 400` on labels/subheads), open `line-height` (`1.5 -> 1.6`), and add `+0.01em` to `+0.015em` tracking.
- **Editorial & Expressive Display Moves (Brand / Storefront / Entertainment):**
  - Match scale steepness to voice: shallow (`1.067–1.125`) = calm/documentary; steep (`1.25+`, `>= 3×` hero-to-body) = bold/expressive.
  - Treat numerals as graphic art (oversized prices/dates/indices, optional serif numerals paired with sans copy — never `scaleX` stretch).
  - Break flat headings selectively via `display: grid` headline spans, outdented standfirsts, `writing-mode: vertical-rl`, or split-seam `clip-path` color inversion (`data-title` + `::before`).
  - Pull-quotes must add standalone meaning rather than echoing adjacent copy (hide redundant quotes on mobile).

## 4. Paragraphs, Proximity & Data Tables
- **Paragraph Spacing:** Use vertical spacing (`0.5em–1em`) in UI—never combine vertical spacing and first-line indents.
- **Proximity & Dividers:** Space **above** a heading must exceed space **below** it. Place section dividers above headings, never between a heading and its body.
- **Tabular Numbers & Data Grids (Consistent with `desu-components`):**
  - Enable `font-variant-numeric: tabular-nums lining-nums` across tables, prices, timers, and counters (reserve `oldstyle-nums` for editorial prose).
  - **Right-align** numeric quantities, counts, percentages, and currencies (consistent thousands separators, consistent decimals, leading zero `0.49`).
  - **Left-align** dates, nominal IDs, account/order codes, and phone strings.
  - Keep tables borderless by default without zebra striping (`horizontal >= vertical` cell padding, e.g. `10px 16px`; thin `1px` row dividers only if scanning needs help).

## 5. UI Microcopy Discipline
- Use **Sentence case** as the default for UI controls (use Title Case only when brand or platform conventions require it). Keep UI copy `< 20` words, active voice, front-loaded, without trailing periods on single-clause UI strings.
- Keep inline prose links underlined; button/link labels must make sense out of context (`Verb + Noun`, never `"Click here"`/`"Learn more"`).

## 6. Tier-3 Micro-Typography Polish (Apply After Core Hierarchy Locks)
- Smart quotes (`“ ”`, `« »`) in prose and straight quotes only inside code; real apostrophes (`’70s`), en dash `–` for ranges (`1880–1912`), em dash `—` for breaks, single-glyph `…`, real `×` (`1920 × 1080`), and inline ordinals (`1st`, `2nd`, not `<sup>`).
- Disable programming ligatures (`font-variant-ligatures: none`) in code blocks.

## 7. Pre-Output Verification Checklist
1. Body `14–16px` (apps) / `>= 18px` (reading); no `< 24px` light weights (`100–300`); unambiguous `1/I/l` & `0/O`.
2. Unitless `line-height`; `52ch–62ch` measure; gap above headings > gap below; `desu-color` contrast verified.
3. `tabular-nums` + right-aligned quantities + left-aligned dates/IDs; underlined prose links; Sentence case copy.
