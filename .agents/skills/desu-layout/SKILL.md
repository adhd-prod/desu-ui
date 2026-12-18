---
name: desu-layout
description: Enforces web UI spatial architecture, non-linear spacing scales in px/rem, concentric radii, Gestalt grouping, responsive CSS Grid/Flexbox/Subgrid/Container Query layouts, elevation depth, hit-target sizing, and unbreakable overflow rules. Use when structuring web pages, app shells, card grids, spacing tokens, responsive breakpoints, shadows, or image containers. If a request is vague/buzzword-only, contradictory, or missing artifacts for an audit, load desu-ui first. Do not use for color math, font rules, or interactive ARIA behavior.
metadata:
  suite: desu-ui
  version: "1.0.0"
---

# UI Layout, Spacing & Spatial Architecture Ruleset

Apply these defaults unless an **explicit, tokenized design system** overrides them. **Input Gate:** If an audit request lacks concrete artifacts (code, tokens, or screenshot), or contains buzzword-only, contradictory, or accessibility-hostile demands, load **`desu-ui`**'s Taste Firewall first—never fabricate an audit or disable safety defaults. Always express layout dimensions in **CSS `px` or `rem`** (never print/iOS `pt`).

## 1. Workflow, Density & Structural Tokens
- **Design Sequence:** Structure a core feature in grayscale at mobile width (`~390–400px`) before designing the outer nav shell or scaling to desktop.
- **UI Density Modes:** Choose density intentionally:
  - `Comfortable` (default app UI): generous whitespace; start spacious and tighten selectively.
  - `Compact` (SaaS tables, dashboards, pro tools): tighter gaps for high scanability while preserving desktop WCAG AA `24 × 24px` target minimums.
  - `Spacious` (marketing/editorial): wide section breaks (`64–128px`).
- **Non-Linear Spacing Scale (`>= 25%` step delta):** `4, 8 (XS), 12, 16 (S), 24 (M), 32 (L), 48 (XL), 64, 80/96 (XXL), 128px`. When torn between two adjacent tokens, pick the larger one.
- **Concentric Border Radius Formula:** Pick one cohesive outer radius personality (`0px` sharp, or `12–24px` rounded) and compute every nested child radius mathematically so corners share the same center:
  `If R_outer === 0 -> R_inner = 0; otherwise R_inner = max(4px, R_outer - padding)` (never slap `24px` or `32px` uniformly on both cards and inner buttons).

## 2. Grouping, Borders & Hierarchy
- **Outer > Inner Spacing Rule:** Without borders, **outer spacing around any group MUST visibly exceed inner spacing inside it** (e.g., `8px` metadata -> `24px` card padding -> `32px` grid gap -> `80px` section break).
- **4 Gestalt Grouping Tools:**
  1. **Common Region (Containers):** Overrides uneven proximity, but do not wrap every list row or nav group in cards when alignment + proximity already read cleanly.
  2. **Proximity:** Tighter = related; wider = distinct.
  3. **Similarity:** Items sharing visual appearance must share interactive behavior (never style static badges like buttons).
  4. **Continuity:** Keep rows along clean axes; break continuity only for deliberate emphasis.
- **Fewer Borders (With Visible Light Elevation):** Replace repetitive `1px` dividers with spacing or distinct surface elevation (`bg-base -> bg-raised` per `desu-color`). On light surfaces, pair subtle surface contrast with a crisp hairline (`--stroke-weak`) so cards never vanish on office monitors.
- **De-emphasize Shells & Labels:** Strip heavy backgrounds from competing sidebars. Drop redundant `Label: Value` prefixes when format makes meaning obvious (`12 left in stock`). Separate DOM headings (`h1`–`h3`) from visual scale.
- **Squint Check:** Blur/squint at the layout; group boundaries and the primary CTA must remain unmistakable.

## 3. Responsive Grid Architecture & Modern CSS
*(For **Brand, Storefront, Entertainment, and Editorial** screens, load `desu-ui/references/brand-and-editorial.md` for asymmetric grids, anomaly cards, overlapping CSS Grid flow, organic shapes, and eyeline signposting.)*
- **Avoid Naive Fluid `%` Grids:**
  - **App Shells:** Give sidebars and media thumbnails a **fixed width** sized to content (`240–280px`) and let the main workspace fill the rest (`flex: 1` / `1fr`). Never size sidebars in `%`.
  - **Standalone Cards, Modals & Forms:** Constrain with **`max-width`** (`480–600px`) instead of fluid column spans. On wide settings pages, you may split the *section* into 2 columns (section title/description left, **single-column** inputs right).
  - **Multi-Column Grids:** Use `12` columns (`32px` gutters, `80px` margins) -> `4` columns (`16px` gutters/margins) on mobile for editorial shells, or intrinsic CSS Grid **`repeat(auto-fit, minmax(min(100%, 280px), 1fr))`** for adaptive card grids without horizontal overflow.
- **Layout Mode Decision Tree:**
  - **1D row/column (content-first):** `Flexbox`.
  - **2D rows + columns (layout-first):** `CSS Grid`.
  - **Cross-card nested alignment:** **`CSS Subgrid`** (`grid-template-rows: subgrid`) so titles, descriptions, and footers align across sibling cards without `min-height` hacks.
  - **Reusable component adaptation:** **`@container` (`container-type: inline-size`)** so components adapt to parent container width, not viewport breakpoints.
- **Non-Linear Scaling:** Display headings shrink faster on mobile than body text, and large buttons require disproportionately more padding than compact ones—never rely blindly on uniform `em` scaling.

## 4. Depth, Media & Modern Viewport Mechanics
- **Elevation & Top-Down Light:**
  - `Raised`: subtle hue-matched top bevel (`inset 0 1px 0`) + tight low-alpha ink shadow.
  - `Floating/Overlay`: **two-part shadow** (large soft direct + faint tight ambient). In Dark Mode, use `Base < Raised < Overlay` lightness (`desu-color`).
  - `Inset`: `bg-sunken` or subtle top inner shadow. Reduce shadow on press; increase shadow on drag.
- **Media & Icons:** Reserve media slots with CSS **`aspect-ratio`** + `object-fit: cover` to prevent CLS. Prevent rectangular editorial photos from bleeding into light cards with a subtle **`inset 0 0 0 1px oklch(0.18 0.015 255 / 0.10)`** hairline (omit the hairline for isolated white-background e-commerce cutouts placed on a `#FFFFFF` card surface). Enclose `16–24px` icons inside `40–48px` tinted badges rather than upscaling strokes. Give image containers a `--bg-sunken` background fallback and meaningful `alt` text so slow or failed media loads never collapse or flash empty space.
- **Modern CSS Guardrails:**
  - Use **logical properties** (`margin-inline`, `padding-block`, `inset-inline-start`).
  - Use **`100svh`** for static hero sections (prevents mobile URL-bar jump) and **`100dvh`** for fullscreen app shells/drawers instead of `100vh`; respect **`env(safe-area-inset-*)`**.
  - Add **`scrollbar-gutter: stable`** on primary scroll containers and **`scroll-margin-top`** on anchor targets under sticky headers.

## 5. Ergonomics & Unbreakable Edge Cases
- **Targets & Spacing (Single Source of Truth for `desu-ui`):**
  - **Touch / Mobile / Primary CTAs:** minimum **`44 × 44px`** (`48px` ideal for mobile primary CTAs & numeric steppers), `>= 8px` gaps.
  - **Desktop Fine-Pointer / `Compact` Density (Tables, Dense Toolbars):** minimum **`24 × 24px`** per WCAG 2.2 SC 2.5.8 (`28–36px` comfortable compact rows) with adequate spacing so adjacent `24px` exclusion circles never overlap.
- **Placement & Overflow:** Left-align desktop workspace CTAs (screen magnifier safety); stack full-width CTAs at bottom thumb reach on mobile; place drawer close (`X`) near trigger origin; peek off-screen horizontal card edges; wrap (`flex-wrap`, `min-width: 0`, `overflow-wrap: anywhere`) or apply **middle truncation** (`Report...2026.pdf`).

## 6. Tier-3 Craft Polish (Apply After Core Layout Locks)
- Hold one straight left edge across text and icon+text rows; align mixed font sizes by **`baseline`**; never mix `left`, `center`, and `right` alignment inside one card.
- Optically center asymmetric icons (play triangles, chevrons, stars) by visual weight; give circles/triangles slightly larger bounds than adjacent squares; shave `2–4px` off padding on the icon side of icon+label buttons (or use `text-box: trim-both cap alphabetic` where supported for optical text centering).
- Use intentional overlap sparingly (focal cards crossing section seams, stacked avatars with `3–4px` surface-matched border).

## 7. Pre-Output Verification Checklist
1. Dimensions use CSS `px`/`rem`; sidebars fixed + `flex: 1`; cards/forms use `max-width`; grids use `auto-fit` + `subgrid` + `@container`.
2. Concentric radii (`R_outer === 0 -> 0; else max(4px, R_outer - padding)`); outer group gaps > inner gaps; Squint Check passes.
3. `aspect-ratio` + `--bg-sunken` image fallback, `100svh` (heroes) / `100dvh` (app shells), `scrollbar-gutter: stable`, `scroll-margin-top`, `min-width: 0` + `overflow-wrap: anywhere`, and context-appropriate hit targets (`>= 44px` touch / `>= 24px` compact desktop).
