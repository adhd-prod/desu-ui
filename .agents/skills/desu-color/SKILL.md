---
name: desu-color
description: Enforces web UI color palettes in oklch(), 2-tier semantic tokens with split accent roles, Light/Dark elevation surfaces, Utility vs Expressive App (85/12/3) vs Brand Color Blocking (60/30/10) modes, chromatic optics, WCAG 2.2 + APCA verification via contrast.mjs, and non-color redundancy. Use when creating or auditing design tokens, CSS/Tailwind themes, Dark Mode, glass surfaces, badges, buttons, or charts. If a request is vague/buzzword-only, contradictory, or missing artifacts for an audit, load desu-ui first. Do not use for print CMYK, logo illustration, or backend logic.
metadata:
  suite: desu-ui
  version: "1.0.0"
---

# UI Color & Theme Architecture Ruleset

Apply these defaults unless an **explicit, tokenized brand system** (exact hex/oklch tokens or existing design system variables) overrides them. **Input Gate:** If an audit request lacks concrete artifacts (code, tokens, or screenshot), or contains buzzword-only, contradictory, or accessibility-hostile demands, load **`desu-ui`**'s Taste Firewall first—never fabricate an audit or disable safety defaults.

## 1. Workflow, Modes & Hierarchy
- **Grayscale First:** Build layout, spacing, and typographic hierarchy in monochrome before adding color.
- **Emphasize by De-emphasizing:** If a primary element does not stand out, fade competing panels or strip adjacent backgrounds instead of cranking saturation.
- **Semantics Are Secondary:** Hierarchy outranks semantic hue. Demote destructive actions on working screens to Secondary/Tertiary; reserve solid red fill strictly for confirmation dialogs where deletion is Primary.
- **Choose Color Mode Explicitly:**
  - **`Utility Mode`** *(dashboards, admin, forms, settings)* — Strict **1-Interactive-Accent Rule**: reserve `--accent-fill` and `--accent-text` exclusively for interactive controls (CTAs, active tabs, links). Never paint non-interactive headings or decorative icons in brand color.
  - **`Expressive App Mode`** *(consumer apps, media players, spatial tools)* — Brand hue may appear in restrained ambient glow, media accents, or 1 focal module, **capped by the `85 / 12 / 3` Chroma Budget** (85% low-chroma neutral base `C <= 0.010`, 12% muted tinted wells `C <= 0.045`, 3% high-chroma interactive accent). Never style non-interactive containers like buttons.
  - **`Brand / Storefront Mode (60 / 30 / 10 Color Blocking)`** *(e-commerce shops, food/craft brands, editorial launches)* — Pair 60% airy light mineral canvas with 30% rich deep brand-hue sections or sculptural color blocks (e.g., deep plum/cobalt/terracotta surfaces with high-contrast light ink `>= 4.5:1`) and 10% vivid accent CTAs/highlights. Never dilute a bold brand brief into a sterile grey page; verify every color-blocked pair via `scripts/contrast.mjs`.
- **Semantic Conflict & Low-Contrast Fallback:** If the brand hue is red, green, or amber—or fails `3:1`/`4.5:1` (e.g., yellow on white)—map interactive accent tokens to an accessible brand shift or crisp monochrome, keeping raw brand strictly for non-interactive accents/badges.

- **Chromatic Optics & Area Reciprocity** *(full Brand optics in `desu-ui/references/brand-and-editorial.md`)*:
  - Never swap hues at a flat `L` (yellow peaks ~`0.85–0.90`, blue/violet ~`0.40–0.50` — adjust the light-dark hierarchy when switching to high-luminance hues).
  - Scale `60 / 30 / 10` area inversely to luminance (`Yellow/Red` read 2–3× louder than `Violet/Blue`).
  - Avoid pure achromatic gray (`C = 0`) beside vivid color blocks (looks optically muddy); tint neutrals slightly (`C = 0.01–0.025`), never paint static decorative badges in `--accent-fill`, and avoid cold blue/cyan casts on food photography.

## 2. OKLCH Scales & Temperature
- **Color Space:** Author palettes in **`oklch(L C H)`** inside the sRGB gamut (verify no gamut-clamping warnings via `scripts/contrast.mjs`; fall back to `hsl()` only if legacy browser targets forbid `oklch`).
- **Avoid Harsh Pure Extremes:** Never pair `#000000` on `#FFFFFF` or use pure `#000000` for dark surfaces. For apps and editorial surfaces, anchor light-mode ink around `oklch(0.18 0.015 H)`, light surfaces around `0.938–0.996`, dark base around `0.17`, and dark ink around `oklch(0.96 0.006 H)`. **E-commerce exception:** pure `#FFFFFF` (`oklch(1.0 0 0)`) is allowed on product cards/canvases hosting isolated white-background product photography so items blend seamlessly without boxed cutouts.
- **Tinted Greys:** Subtle hue tinting avoids dead grey (`H ~220–255°` cool slate, `H ~45–80°` warm stone, or subtly tinted toward `--hue-brand` at `C <= 0.010`).
- **9-Shade Scale (`100–900`):** Predefine deliberate steps rather than naive darken/lighten math. Shift hue slightly (`<= 20–30°`) toward perceptual bright peaks (`60°` yellow, `180°` cyan, `300°` magenta) when lightening, or valleys (`0°/120°/240°`) when darkening.

## 3. 2-Tier Tokens, Split Accents & State Layers
Never reference primitive colors directly inside components (verified starter CSS in `references/oklch-tokens-template.css`):
1. **Primitives:** `--[hue]-[step]` (e.g., `--ink-light`, `--accent-fill-light`).
2. **Semantic Tokens:** `--[element]-[tone]-[emphasis]` (`bg`, `text`, `stroke`, `fill`, `state`, `accent`, `status`).

- **Never Overload One Accent Token:** Always split interactive accent into distinct roles so Dark and Light modes both pass WCAG 2.2 AA (`>= 4.5:1` text) AND WCAG 1.4.11 (`>= 3:1` control boundary):
  - `--accent-fill` — Primary CTA / active solid indicator background. In Dark Mode, prefer a bright `--accent-fill` (`L ~0.74–0.78`) with dark `--on-accent` (`var(--ink-light)`) so the button boundary also passes `>= 3:1` against `--bg-overlay` while keeping `|Lc| >= 60` inside the button.
  - `--on-accent` — Text/icon inside `--accent-fill`.
  - `--accent-text` — Text links and Secondary/Tertiary button text/border against `bg-base`, `bg-overlay`, and `--accent-surface`.
  - `--accent-surface` — Low-alpha (`10–12%`) tinted fill for active nav items or focus badges.
- **Transparent Foreground Overlays:** Keep card/page backgrounds solid (or `>= 78%` opaque for light glass) and apply foreground ink/borders using `color-mix(in oklch, var(--ink) X%, transparent)`:
  - **Light Mode (`oklch(0.18 0.015 H)`):** `text-strong 90%`, `text-weak 66%`, `stroke-strong 52%`, `stroke-weak 12%`, `fill-subtle 4%`.
  - **Dark Mode (`oklch(0.96 0.006 H)`):** `text-strong 92%`, `text-weak 74%`, `stroke-strong 68%`, `stroke-weak 12%`, `fill-subtle 6%`.
- **Translucent State Layers:** `Hover` `5–6%` neutral fill (`8–12%` on solid accents); `Press` `10–12%`; `Focus` outer ring `>= 3:1` (`:focus-visible`); `Disabled` *(avoid per `desu-components`)* `~38–42%` opacity.

## 4. Light & Dark Mode Elevation
- **Light = Closer, Dark = Deeper:** Raised surfaces sit brighter than their parent; inset wells/inputs sit darker (`bg-sunken < bg-base < bg-raised < bg-overlay`).
- **Light Mode Elevation (Distinct Separation):**
  - Declare `color-scheme: light` on `:root` and `color-scheme: dark` on `[data-theme="dark"]` (or `color-scheme: light dark` with `light-dark()` when auto-adapting) so native scrollbars and controls match the theme; preserve system borders/focus under `@media (forced-colors: active)`.
  - `Sunken` (inputs/wells): `oklch(0.938 0.007 H)` | `Base` (page): `oklch(0.962 0.005 H)` | `Raised` (cards): `oklch(0.986 0.003 H)` + hairline `--stroke-weak` | `Overlay` (modals): `oklch(0.996 0.002 H)` *(pair with two-part shadow + hairline border so modals separate cleanly from raised cards)*.
  - Tint shadows with `text-strong` hue at low alpha (`<= 0.08`), never pure `#000` and never bright brand neon.
- **Dark Mode Elevation (`L` rises, `C` tapers):**
  - `Sunken`: `0.12` | `Base`: `oklch(0.17 0.020 255)` | `Raised`: `oklch(0.215 0.017 255)` | `Overlay`: `oklch(0.26 0.014 255)`.
  - **Dark Mode Test Matrix:** Verify dark-mode foreground tokens, `--stroke-strong` (`>= 3:1` / `|Lc| >= 45`), `--accent-fill` boundaries, `--accent-text`, and status badges across **all dark surfaces** (`--bg-sunken`, `--bg-base`, `--bg-raised`, `--bg-overlay`), not a single anchor.

## 5. Statuses, Badges & Colored Surfaces
- **System Hues:** `Red` (error/destructive), `Amber` (warning), `Emerald-Teal` (`H ~165–175°`, success). Separate status lightnesses by `>= 0.06` so error, warning, and success remain distinguishable under red-green colorblindness.
- **Flip Contrast for Badges & Alerts:** Pair high-contrast saturated text (`--status-*-text`) with a low-alpha tinted fill (`10–16%`, `--status-*-fill`) instead of white text on dark saturated pills.
- **Top Edge Highlights:** For subtle 3D/glass bevels (`inset 0 1px 0`), use a hue-matched high-lightness `oklch` tint (e.g., `oklch(0.88 0.02 H / 0.16)` on dark glass, `oklch(0.995 0.002 H / 0.92)` on light glass) rather than flat grey/white opacity on saturated cards.

## 6. Contrast Verification & Data Accessibility
- **WCAG 2.2 AA Floor:** `>= 4.5:1` normal text, `>= 3:1` large text (`>= 24px` or `>= 19px` bold) AND functional UI controls/borders/icons (WCAG 1.4.11, including Primary button `--accent-fill` vs `--bg-base`/`--bg-overlay`).
- **APCA Targets (Tool-Verified Only):** `|Lc| >= 75` body, `>= 60` UI labels & secondary text, `>= 45` display (`>= 36px`) and non-text UI controls.
  - **Never guess WCAG/APCA numbers in-head.** Run `node scripts/contrast.mjs "<fg>" "<bg>" ["<canvas>"]` *(from the `desu-color` skill root, e.g., `.agents/skills/desu-color/scripts/contrast.mjs`)*.
  - Pass the 3rd `<canvas>` argument whenever `<bg>` is translucent (e.g., status badges over `--bg-overlay`, `--accent-text` over `--accent-surface`, or frosted glass over ambient gradients/media). Without shell access, stick to low-chroma neutrals (`|L_fg - L_bg| >= 0.48` for body text) and explicitly state that exact WCAG/APCA & sRGB-gamut checks await CLI verification.
- **Non-Color Redundancy:** Pair status hues with icons, arrows (`↑`/`↓`), border weight, and labels. Keep prose links underlined. Encode numeric chart intensity with single-hue `L` ramps.
- **Gradients & Photos:** Keep adjacent gradient hues within `30°`. Protect text over photos with a `90% -> 0%` dark scrim, `>= 50%` overlay, blur, or solid caption pill.

## 7. Pre-Output Verification Checklist
1. Semantic tokens only; `--accent-fill` / `--on-accent` / `--accent-text` split; zero pure `#000` (and `#FFF` reserved strictly for isolated white-background product photography).
2. Color mode (`Utility`, `Expressive App 85/12/3`, or `Brand 60/30/10`) enforced; `color-scheme` set; Light Mode has visible `base -> raised -> overlay` steps; Dark Mode tested across `--bg-sunken`, `--bg-base`, and `--bg-overlay`.
3. Contrast & sRGB gamut verified via `scripts/contrast.mjs` (using 3rd `<canvas>` arg for badges/glass); statuses use flipped contrast and non-color cues.
