---
name: desu-color
description: "Web UI color systems in oklch(): 2-tier split-accent tokens, Light/Dark elevation, 3 Axis-A modes, tag chroma caps, and WCAG 2.2 + APCA verification via contrast.mjs. Use for themes, tokens, or contrast. Not for print CMYK."
metadata:
  suite: desu-ui
  version: "1.1.2"
---

# UI Color & Theme Architecture Ruleset

Apply these defaults unless an **explicit, tokenized brand system** or root `DESIGN.md` overrides them. **Input Gate:** If artifacts are missing or the prompt is buzzword-only/hostile, load `desu-ui` first.

## 1. Workflow, Modes & Hierarchy
- **Never copy hue `255` verbatim** from `references/oklch-tokens-template.css`: synthesize a contrast-verified palette via `.agents/skills/desu-ui/scripts/direction-seed.mjs`.
- **Grayscale First:** Lock layout, spacing, and type hierarchy in monochrome before adding color.
- **Emphasize by De-emphasizing:** Fade competing panels or strip adjacent fills instead of cranking saturation.
- **Semantics Are Secondary:** Hierarchy outranks semantic hue. Keep destructive triggers on working screens Secondary/Tertiary; reserve solid red fill for confirmation dialogs where deletion is Primary.
- **3 Color Modes (Aligned 1:1 with `desu-ui` Axis A):**
  1. **`Utility Mode`** *(`App / Utility Tool`)* — Strict **1-Interactive-Accent Rule**: reserve `--accent-fill` and `--accent-text` exclusively for interactive controls (CTAs, active tabs, links). Never paint static headings or decorative icons in brand color.
  2. **`Expressive App Mode (85/12/3)`** *(`Community / Hybrid Interactive App`)* — Brand hue may appear in the wordmark, restrained ambient accents, or 1 focal module, capped at `85%` low-chroma neutral base (`C <= 0.010`), `12%` muted tinted wells (`C <= 0.045`), and `3%` high-chroma interactive accent. Never style static containers like buttons.
  3. **`Brand / Storefront Mode (60/30/10)`** *(`Brand / Storefront / Editorial`)* — Pair `60%` airy light mineral canvas with `30%` rich deep brand-hue blocks (`>= 4.5:1` ink) and `10%` vivid CTA/highlight accents. Never dilute a bold brand brief into sterile grey.
- **Semantic Conflict Fallback:** If the brand hue is red/green/amber or fails `3:1`/`4.5:1` (e.g., yellow on white), shift interactive accent tokens to an accessible value or crisp monochrome while keeping raw brand strictly for non-interactive accents.
- **Chromatic Optics:** Single source of truth lives in `desu-ui/references/brand-and-editorial.md` (intrinsic lightness, luminance-scaled `60/30/10` area reciprocity, muddy pure-gray ban, cross-band contrast, appetite check).

## 2. Multi-Category Tag & Status Discipline
- **Max `1` chromatic tag per card** in feed/grid lists (`0` if the card already carries a colored status pill).
- **No saturated `1px` borders** around sibling category chips.
- **Cap simultaneous view hues at `<= 3`** (avoid rainbow pill soup).
- **For `4–6+` categories:** render neutral chips (`--fill-subtle`) with a `6px` hue-coded dot, keeping total chromatic area `<= 3%` and `tinted fills C <= 0.07; 6px dots C <= 0.12`.
- **Statuses:** Use `Red` (error/destructive), `Amber` (warning), and teal-shifted `Emerald` (`H ~165–175°`, success), separated by `>= 0.06` lightness for red-green colorblind distinction. Use **flipped contrast** (saturated `--status-*-text` on low-alpha `10–16%` `--status-*-fill`), paired with icons/labels.

## 3. OKLCH Scales, Extremes & Elevation
- **Color Space:** Author palettes in `oklch(L C H)` inside sRGB gamut (check warnings via `contrast.mjs`; use `hsl()` only if legacy targets forbid `oklch`).
- **Avoid Pure Extremes:** Do not pair `#000000` on `#FFFFFF` or use pure `#000000` for app backgrounds. **Exceptions** *(annotate with `/* desu-allow */` where linted)*: pure `#000000` for fullscreen video/OLED media surfaces; pure `#FFFFFF` on e-commerce cards hosting isolated white-background product cutouts.
- **Tinted Greys & 9-Shade Scale:** Tint neutrals subtly (`C <= 0.010`, or `0.010–0.025` beside vivid blocks) toward brand hue. For `100–900` scales, shift hue slightly (`<= 20–30°`) toward bright peaks (`60°`/`180°`/`300°`) when lightening or valleys (`0°`/`120°`/`240°`) when darkening.
- **2-Tier Tokens & Elevation:** Never use raw primitives in components. Canonical light/dark `L` anchors, `color-scheme: light`/`dark`, and `Sunken < Base < Raised < Overlay` stepping live in **`references/oklch-tokens-template.css`**:
  - `--accent-fill` — Primary CTA / solid active indicator (`>= 3:1` boundary vs surface; in Dark Mode use bright `L ~0.74–0.78` with dark `--on-accent`).
  - `--on-accent` — Text/icon inside `--accent-fill` (`>= 4.5:1`).
  - `--accent-text` — Links and Secondary/Tertiary text/borders against surfaces and `--accent-surface`.
  - `--accent-surface` — `color-mix(in oklch, var(--accent-fill) 10%, transparent)` (light) / `12%` (dark) so overrides cascade automatically.
- **State Layers & Shadows:** Light shadows use `text-strong` hue at `<= 0.08` alpha (never `#000` or neon). Hover `5–6%` (`8–12%` on solid accents), press `10–12%`, `:focus-visible` ring `>= 3:1`. Support `@media (forced-colors: active)`. Top bevel highlights (`inset 0 1px 0`) use hue-matched high-`L` tints.
- **Dark Mode Test Matrix:** Verify dark foreground tokens, `--stroke-strong`, `--accent-fill`, `--accent-text`, and status badges across **all** dark surfaces (`--bg-sunken`, `--bg-base`, `--bg-raised`, `--bg-overlay`).

## 4. Verification & Data Accessibility
- **Floors:** WCAG 2.2 AA `>= 4.5:1` normal text, `>= 3:1` large text (`>= 24px` or `>= 19px` bold) and UI controls/borders/icons (WCAG 1.4.11). APCA targets (tool-verified): `|Lc| >= 75` body, `>= 60` UI labels, `>= 45` display (`>= 36px`) and controls.
- **CLI Verification (Canonical):** Never guess contrast math in-head. Run:
  `node .agents/skills/desu-color/scripts/contrast.mjs "<fg>" "<bg>" ["<canvas>"]`
  Always pass `<canvas>` (3rd arg) for translucent fills (status pills, `--accent-surface`, frosted glass).
- **Non-Color Redundancy & Media:** Pair status hues with icons/arrows/labels. Underline prose links. Use single-hue `L` ramps for numeric chart intensity. Keep adjacent gradient hues within `30°`. Protect text over photos with a `90% -> 0%` scrim, `>= 50%` overlay, blur, or solid caption pill.
