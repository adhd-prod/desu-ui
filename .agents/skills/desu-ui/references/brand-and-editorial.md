# Brand, Storefront & Editorial Direction Guide

Load this single reference for **Brand, Storefront, Entertainment, Media, and Editorial** web screens. Every rule here is concrete and verifiable in code or screenshots — zero filler.

## 1. Pre-Code Concept Lock (5 One-Line Decisions)
1. **Product Voice (3–4 Tactile Adjectives):** Name 3–4 concrete sensory traits specific to the subject (e.g., *crunchy, sunlit, creamy, bold*). Ban empty fluff (*modern, clean, sleek, minimal, dynamic, professional, user-centric*). If a generic B&W SaaS grid could pass your 4 adjectives, rewrite them.
2. **Visual Territory & Anti-Cliché:** Avoid overcrowded category defaults (IT = dark-blue neon, eco = lime leaf). Derive hues and textures from the physical materials of the product unless a tokenized brand palette overrides.
3. **One Unexpected Reference + Authentic Details:** Anchor the layout in a real-world medium or tactile reference (e.g., craft packaging, vinyl sleeve, print menu, receipt) and include **1–2 authentic domain details** (batch stamp, printed spec/nutrition block, weight mark, edition code) instead of generic icon circles.
4. **One Concrete CSS Constant:** Express personality in geometry — pick one consistent structural signature (e.g., a distinct organic arch/card radius, crisp `1.5px` ink rules, or an asymmetric editorial offset).
5. **Expression Cap (Anti-Christmas-Tree Rule):** Pick **1–2 signature visual moves per page** (e.g., organic arch photo mask + 1 contrasting anomaly card, OR an asymmetric Golden-Ratio spotlight + oversized display numerals). Never stack every CSS trick onto one screen — if the technique shouts louder than the product, strip it back.

## 2. Color Blocking & Screen Optics (`OKLCH`)
- **Intrinsic Lightness:** Pure hues peak at very different `OKLCH` lightness (`L`): Yellow ~`0.85–0.90`, Orange ~`0.70–0.75`, Red/Green ~`0.55–0.65`, Blue/Violet ~`0.38–0.50`. Never swap hues at a fixed `L` — darkening pure yellow turns it muddy olive; switching a theme from violet to yellow requires inverting the light-dark hierarchy (e.g., dark ink `--on-accent` on yellow buttons).
- **Area Reciprocity (`60 / 30 / 10` Scaled by Luminance):** Visual loudness = `Chroma × Lightness × Area`. Deep low-luminance hues (`Blue`, `Violet`, `Forest`) work calmly at `30%` surface area; high-luminance hues (`Yellow`, `Vivid Red`) scream `2–3×` louder and must occupy `2–3×` less area (or drop chroma on large bands).
- **No Muddy Neutral Grays:** Pure achromatic gray (`C = 0`) next to a strong saturated surface looks optically tinted by the opposite hue (e.g., gray on purple looks yellowish). Tint borders and secondary surfaces slightly (`C = 0.010–0.025`) toward the brand hue and keep clear `L` separation.
- **Cross-Band & Boundary Control:**
  - The same raw hex/token on a light band and a deep brand band reads as two different shades — adjust `L`/`C` subtly across contrasting bands when visual match matters.
  - Adjacent colors with identical `L` dissolve their seam (avoid on buttons/cards).
  - **Color Groups Stronger Than Shape:** Never paint a static decorative badge in `--accent-fill` — users will visually link it to the Primary CTA.
  - **OLED / Media-Player Exception:** Pure `#000000` is allowed for fullscreen video/cinema letterboxes and true-black OLED media surfaces.
  - **Visual Audit Mode (screenshot/asset review only):** Flag cold blue/cyan tints or overlays on food photography (kills appetite).

## 3. Editorial Composition & Non-Boilerplate Grids
- **Ban Jumbotron Boilerplate:** Avoid *centered headline + full-width banner + 4 equal icon cards*. Give the primary product or story the **physically largest grid area**.
- **Asymmetric Proportions & Pacing:**
  - Favor 6- or 8-track grids and intentional asymmetric ratios (`1 : 1.41`, `1 : 1.61` flipped across stacked sections, `1fr 3fr 2fr 2fr`), leaving 1–2 tracks empty as breathing corridors where helpful.
  - **Anomaly:** One deliberately contrasting cell (e.g., a deep brand-colored promo card inside a light catalog grid) captures focus cleanly without neon or heavy shadows.
  - **Structural Alignment:** Align elements cleanly on clear vertical/horizontal axes OR offset them decisively — tiny accidental off-center shifts look like broken CSS.
  - Create controlled editorial overlap using shared CSS Grid `grid-column`/`grid-row` spans + `z-index` (never fragile `position: absolute`).
- **Imagery & Organic Shapes:**
  - **Eyeline Direction (Visual Audit Mode — screenshot review only):** Flag faces, gazes, or strong photo diagonals pointing off-screen away from the headline or CTA.
  - Re-crop hero imagery per breakpoint (`object-position` / `<picture>`) so mobile keeps visual weight.
  - Break monotonous rectangles selectively with organic arch/capsule masks, asymmetric color-blocked sections, or `clip-path: polygon()` / `shape-outside` (never squeeze wrapped text to 1–2 words per line).
- **Narrative Scroll Arc & Finale:** Pace the scroll from strong visceral hook -> clear product proof -> decisive action -> strong brand finale (never leave the footer or post-purchase confirmation as a neglected grey afterthought).

## 4. Emotional Posture Switch
- **Discovery & Browsing:** Lead with sensory desire, large appetizing/authentic photography, and distinctive display typography (`>= 3×` body size; rounded/wide forms feel soft/sweet/friendly, sharp/angular forms feel crisp/bold/technical). Where fitting, offer one light tactile interaction (weight toggle, tasting box, live preview) built from simple combinable options rather than bloated settings.
- **Checkout, Errors & Destructive Flows:** Stress narrows user focus. Immediately drop visual cleverness inside carts, forms, payment steps, and error states — switch to unmistakable 1-column clarity, visible labels, and instant feedback.
