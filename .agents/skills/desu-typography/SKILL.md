---
name: desu-typography
description: "Web UI typography: type scales, font pairing, Cyrillic glyph checks, line-height, 52ch–62ch measure, dark-mode halation, and tabular data formatting. Use for CSS type systems or tables. Not for microcopy or print."
metadata:
  suite: desu-ui
  version: "1.2.0"
---

# UI & Web Typography Ruleset

Apply these defaults unless an **explicit, tokenized brand system** or root `DESIGN.md` overrides them. **Input Gate:** If artifacts are missing or the prompt is buzzword-only/hostile, load `desu-ui` first. Color contrast is governed by **`desu-color`** (`contrast.mjs`); UI microcopy, punctuation, and quotation marks live in **`desu-copy`**.

## 1. Font Selection, Pairing & Cyrillic Check
- **Live Font Entropy (Anti-Slop):** Never default to `Inter`/`Roboto`/`Rubik`/`Golos Text`/`Playfair Display`/`JetBrains Mono`. Pull verified Cyrillic pairings + weight/italic caps from `.agents/skills/desu-ui/scripts/direction-seed.mjs`.
- **App / Utility Baseline:** 1 clean sans-serif with tall `x-height`, open apertures, and unambiguous glyphs (`1/I/l`, `0/O`, `B/8`, `p/q`).
- **Display Scale by Product Type (Axis A):**
  - `Brand / Storefront / Editorial`: avoid bare `Inter` monoculture. Pair a distinctive Display face for `h1–h2` with a crisp UI sans for body/controls at **`h1 >= 3×` body** (`52–84px` vs `16–18px`).
  - `Community / Hybrid Interactive App`: expressive display wordmark or brand mark allowed; cap page **`<h1>` at `28–40px` (`1.75–2.5×`)** so feeds/CTAs stay above the fold.
- **Cyrillic Glyph Verification:** Before locking any expressive/display font for RU/Cyrillic UI, verify an explicit `cyrillic` subset and weight parity across upright + italic for **`И Й Д Л Ф Б Ё №`** (no fallback font jumps or faux bold/italic). Record status in `DESIGN.md`.
- **Weight & Pairing Limits:** Max 2 typefaces, 2–3 active weights (`400`, `500`/`600`, `700`). Never use `100–300` below `24px`. Match paired fonts by `x-height`; prefer variable (`wght`, `opsz`) and uniwidth fonts on interactive labels to prevent layout shift. Never apply faux bold/italic/small-caps or stretching.

## 2. Type Scale, Line Height & Measure
- **Body Baseline:** Apps/dashboards `14px–16px`; reading/editorial `16px–20px` (`18px` default).
- **Modular Ratios:** Apps `1.125–1.200`; marketing/editorial `1.250–1.500` (avoid `1.618` in UI). Tighten ratio on mobile. Express whole-pixel sizes in `rem`.
- **Line Height (Unitless):** Body `1.4–1.6` (`>= 1.5` long reading); headings/display `1.05–1.25`.
- **Measure:** Target `45–75` chars/line (`40–80` ceiling), **`52ch–62ch`** (`~30–38rem` at `16px`).
- **Tracking & Alignment:**
  - Keep `font-kerning: normal`. Tighten large display headings (`-0.01em` to `-0.03em`).
  - Short `ALL CAPS` / small caps labels only: `+0.05em` to `+0.12em` tracking, medium/bold weight.
  - Never add positive tracking to lowercase light-mode body text or italics.
  - Default **flush-left** (never justify body copy on screens). Use `text-wrap: balance` / `pretty` on headings/short copy; `hyphens: none` on URLs/emails.

## 3. Dark-Mode Optics & Expressive Moves
- **Dark-Mode Halation:** Light text on dark grounds optically expands. Keep body at `400` (still never `100–300` below `24px`), step labels/subheads `500 -> 400`, open `line-height` (`1.5 -> 1.6`), and add `+0.01em` to `+0.015em` tracking.
- **Editorial Moves (Brand/Editorial):** Oversized graphic numerals (no `scaleX`), grid-span headlines, outdented standfirsts, `writing-mode: vertical-rl`, or split-seam `clip-path` inversion. Pull-quotes must add standalone meaning (hide redundant quotes on mobile).

## 4. Proximity, Tabular Numbers & Code
- **Spacing & Dividers:** Vertical paragraph gaps `0.5em–1em` (never combine with first-line indents). Space **above** a heading must exceed space **below** it; dividers go above headings.
- **Tabular Numbers (SSOT for `desu-ui`):** Enable `font-variant-numeric: tabular-nums lining-nums` on tables, prices, timers, and counters (`oldstyle-nums` for editorial prose only).
  - **Right-align** quantities, counts, percentages, and currencies (consistent separators/decimals, leading zero `0.49`).
  - **Left-align** dates, nominal IDs, order codes, and phone strings.
  - Borderless tables by default (no zebra striping; `horizontal >= vertical` cell padding, e.g., `10px 16px`).
- **Code Blocks:** Set `font-variant-ligatures: none`.
- **Microcopy & Punctuation:** Governed by **`desu-copy/SKILL.md`**.
