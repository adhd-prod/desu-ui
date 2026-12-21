# Brand, Storefront & Editorial Direction Guide

Single reference for **Brand, Storefront, Entertainment launches/campaigns, Media, and Editorial** screens (and Chromatic Optics shared across the suite). Every rule is concrete and verifiable in code or screenshots.

## 1. Pre-Code Concept Lock (5 Decisions)
1. **Product Voice (3–4 Tactile Adjectives):** Name sensory traits tied to the subject (e.g., *crisp, sunlit, roasted, bold*). Avoid filler (*modern, clean, sleek, minimal, dynamic, professional*).
2. **Visual Territory:** Skip category clichés (IT = neon blue, eco = lime leaf). Derive hues and textures from the product's physical materials unless a tokenized brand palette or `DESIGN.md` overrides.
3. **Real-World Reference + Domain Details:** Anchor layout in a tactile medium (packaging, vinyl sleeve, print menu, receipt) with **1–2 authentic details** (batch stamp, spec/nutrition block, weight mark, edition code) instead of generic icon circles.
4. **One Structural CSS Constant:** Pick one consistent geometric signature (distinct arch/card radius, crisp `1.5px` ink rules, or asymmetric offset).
5. **Expression Cap:** Limit each page to **1–2 signature visual moves**. Do not stack every CSS trick onto one screen.

## 2. Chromatic Optics (`OKLCH` — Single Source of Truth)
- **Intrinsic Lightness:** Pure hues peak at different `OKLCH` lightness (`L`): Yellow ~`0.85–0.90`, Orange ~`0.70–0.75`, Red/Green ~`0.55–0.65`, Blue/Violet ~`0.38–0.50`. Never swap hues at a fixed `L` — darkening pure yellow turns it muddy olive; switching violet -> yellow requires inverting light/dark ink (dark `--on-accent` on yellow buttons).
- **Area Reciprocity (`60 / 30 / 10`):** Visual loudness = `Chroma × Lightness × Area`. Low-luminance hues (`Blue`, `Violet`, `Forest`) hold calmly at `30%` area; high-luminance hues (`Yellow`, `Vivid Red`) read `2–3×` louder and must shrink area `2–3×` or lower chroma on large bands.
- **No Muddy Neutral Grays:** Pure achromatic gray (`C = 0`) next to saturated surfaces reads tinted by the opposite hue. Tint borders and secondary surfaces slightly (`C = 0.010–0.025`) toward the brand hue with clear `L` separation.
- **Multi-Category Tag Chroma Cap (Expressive & Community Apps):** When displaying multiple category/topic tags, cap tint chroma at `tinted fills C <= 0.07; 6px dots C <= 0.12` (pastel/muted fills or neutral chips with 1 small hue dot) and avoid `>= 4` high-chroma pill hues side by side. Record exact ceilings in `DESIGN.md`.
- **Cross-Band & Boundary Control:** Adjust `L`/`C` subtly when placing the same token on both light and deep bands. Avoid identical `L` across adjacent buttons/cards. Never paint static non-interactive badges in `--accent-fill` (color groups stronger than shape).
- **Pure `#000` / `#fff` Exceptions:** Pure `#000000` is permitted for fullscreen video/cinema letterboxes and true-black OLED media surfaces; pure `#ffffff` is permitted behind isolated e-commerce product cutouts to match studio photography seamlessly.
- **Appetite Check (Screenshot Audit):** Flag cold blue/cyan tints or overlays on food photography.

## 3. Editorial Composition & Non-Boilerplate Grids
- **Ban Jumbotron Boilerplate:** Avoid *centered headline + banner + 4 equal icon cards*. Give the primary product or story the largest grid area.
- **Asymmetric Proportions:** Favor 6- or 8-track grids (`1 : 1.41`, `1 : 1.61` flipped across sections, `1fr 3fr 2fr 2fr`), leaving 1–2 empty tracks as breathing corridors where helpful.
- **Anomaly & Alignment:** Use one deliberately contrasting cell (e.g., deep brand card inside a light grid) to anchor focus. Align sharply on clear axes or offset decisively — avoid accidental near-misses. Build controlled overlap with CSS Grid spans + `z-index` (never fragile `position: absolute`).
- **Imagery & Organic Shapes:** Flag gazes/diagonals pointing away from the headline or CTA during screenshot audits. Re-crop heroes per breakpoint (`object-position` / `<picture>`). Break rectangles selectively with arch/capsule masks or `clip-path`/`shape-outside` (never squeeze wrapped text to 1–2 words per line).
- **Scroll Arc & Finale:** Pace *hook -> proof -> decisive action -> deliberate brand finale* (do not leave the footer as a neglected grey bar).

## 4. Emotional Posture Switch
- **Discovery & Browsing:** Lead with sensory photography, distinctive display typography (`>= 3×` body size), and at most one light tactile interaction (weight toggle, tasting box, live preview).
- **High-Stress Flow Clarity:** Drop expressive flourishes inside checkout, forms, errors, and destructive flows — see **`desu-components/SKILL.md`**.
