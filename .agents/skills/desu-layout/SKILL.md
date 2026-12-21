---
name: desu-layout
description: "Web UI spatial architecture: spacing scales, concentric radii, border nesting, grid hygiene, mobile-native baseline, and hit targets. Use for page/card layout. Not for color or ARIA."
metadata:
  suite: desu-ui
  version: "1.1.2"
---

# UI Layout, Spacing & Spatial Architecture Ruleset

Apply these defaults unless an **explicit, tokenized design system** or root `DESIGN.md` overrides them. **Input Gate:** If artifacts are missing or the prompt is buzzword-only/hostile, load `desu-ui` first. Express dimensions in **CSS `px` or `rem`** (never `pt`).

## 1. Workflow, Density & Radius SSOT
- **Design Sequence:** Structure a core feature in grayscale at mobile width (`~390–400px`) before designing the outer shell or scaling to desktop.
- **Density Modes:** `Comfortable` (default app UI), `Compact` (tables/dashboards/pro tools; preserves `>= 24×24px` desktop targets), `Spacious` (editorial sections, `64–128px` breaks).
- **Non-Linear Spacing Scale (`>= 25%` delta):** `4, 8 (XS), 12, 16 (S), 24 (M), 32 (L), 48 (XL), 64, 80/96 (XXL), 128px`. When torn between two steps, pick the larger.
- **Concentric Border Radius (SSOT):** Choose one outer radius personality (`0px` sharp, or `12–24px` rounded) and derive every child radius mathematically:
  `If R_outer === 0 -> R_inner = 0; else R_inner = max(4px, R_outer - padding)`.
- **No Mixed Radius Families in One Bar/Card:** Never mix `9999px` pill chips next to `4–24px` rounded-rect tabs, selects, or buttons inside the same toolbar or card footer.

## 2. Grouping, Nesting & Fold Hygiene
- **Outer > Inner Spacing:** Without borders, outer spacing around any group must visibly exceed inner spacing (`8px` meta -> `24px` card pad -> `32px` grid gap -> `80px` section break).
- **Max Border Nesting:** Max `1` nested bordered box inside a card (= `2` total visible bordered layers; flag depth `>= 3`). Inside a card, separate deeper regions with whitespace, `--bg-sunken`, or a single hairline divider.
- **Gestalt Grouping:** Common region (don't box every row), proximity, similarity (same look = same behavior), continuity (clean axes). Pair light surface elevation (`bg-base -> bg-raised`) with hairline `--stroke-weak`.
- **Above-the-Fold Action & Content Budget:** On `App / Utility` and `Community / Hybrid`, keep combined header + masthead + filter bar `<= 240px` desktop / `<= 180px` mobile so the Primary CTA and first content row render above the fold.
- **Squint Check:** When blurred, group boundaries and the Primary CTA must stay unmistakable.

## 3. Responsive Grid Architecture
*(For **Brand / Storefront / Editorial** asymmetric grids and organic shapes, load `desu-ui/references/brand-and-editorial.md`.)*
- **Shells & Widths:** Fixed-width sidebars (`240–280px`) + `flex: 1` main workspace (never `%` sidebars). Constrain standalone cards/modals/forms with `max-width` (`480–600px`). Use `12` col (`32px` gutter) -> `4` col (`16px` gutter) for editorial, or intrinsic `repeat(auto-fit, minmax(min(100%, 280px), 1fr))`.
- **Layout Mode Tree:** 1D content-first -> `Flexbox`; 2D layout-first -> `CSS Grid`; cross-card alignment on uniform catalogs -> `CSS Subgrid`; reusable component adaptation -> `@container` (`container-type: inline-size`).
- **Zero Dead Empty Voids in Grids:** Use `align-items: start` for heterogeneous UGC/feed cards. Reserve `subgrid` for uniform catalog cards — never stretch sibling cards into `> 30%` empty bottom voids.

## 4. Depth, Media & Icon Scale
- **Elevation:** `Raised` = hue-matched top bevel (`inset 0 1px 0`) + tight low-alpha ink shadow; `Overlay` = two-part shadow + hairline; `Inset` = `--bg-sunken` or subtle inner top shadow.
- **Media:** Reserve slots with `aspect-ratio` + `object-fit: cover` + `--bg-sunken` fallback + meaningful `alt`. Add `inset 0 0 0 1px oklch(0.18 0.015 255 / 0.10)` hairline on light rectangular photos (omit for isolated `#FFFFFF` e-commerce cutouts).
- **Optical Icon-to-Display-Heading Scale:** Never place a tiny `16–20px` thin outline icon directly beside a `>= 32px` display `<h1>`. Drop it, enclose it in a `40–48px` tinted badge, or match `~0.8–1.0em` cap height and stroke weight.

## 5. Mobile-Native Baseline & Ergonomics
- **Viewport & Zoom:** Use `viewport-fit=cover` + `interactive-widget=resizes-content`. Never set `user-scalable=no` or `maximum-scale=1`. Set `input, textarea, select { font-size: max(1rem, 16px) }` to prevent iOS auto-zoom.
- **Touch & Scroll Guardrails:** Use `touch-action: manipulation`, `overscroll-behavior: contain` on drawers/modals, `100svh` for static heroes, `100dvh` for fullscreen shells/drawers, `env(safe-area-inset-*)`, `scrollbar-gutter: stable`, `scroll-margin-top` under sticky headers, and logical properties (`margin-inline`, `padding-block`).
- **Hit Targets (SSOT for `desu-ui`):**
  - **Touch / Mobile / Primary CTAs:** minimum **`44×44px`** (`48px` ideal for primary CTAs & steppers), `>= 8px` gaps. Compact visual icons may expand their hit area via `position: relative` + `::before { content: ""; position: absolute; inset: -10px; }`.
  - **Desktop Fine-Pointer / `Compact` Density:** minimum **`24×24px`** (WCAG 2.2 SC 2.5.8; `28–36px` comfortable rows) without overlapping exclusion circles.
- **Overflow & Alignment:** Left-align desktop workspace CTAs; full-width stacked bottom CTAs on mobile; place drawer close (`X`) near trigger origin. Prevent overflow with `min-width: 0` (`min-w-0` on flex truncated children), `flex-wrap`, `overflow-wrap: anywhere`, or middle truncation.
- **Tier-3 Polish:** One straight left edge; align mixed font sizes on `baseline`; optically center asymmetric icons (play triangles, chevrons); shave `2–4px` padding on icon side of icon+label buttons.
