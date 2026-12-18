# UI Audit Rubric

## 1. Mandatory Audit Lenses
1. **3-Second First-Screen Test:** Is *what this is / what I can do / where to start* obvious immediately without reading marketing fluff?
2. **Deep-Page Orientation:** On any subpage, verify 6 markers: `Site ID`, `Page Name` (`<h1>` matching the clicked trigger), `Primary Nav`, `Local Nav`, unmistakable `"You are here"` (`>= 2` visual cues), and `Search` (where applicable).
3. **Art Direction & Anti-SaaS-Slop:**
   - **Brand-Swap Test:** Replace the copy with *"CloudDB Analytics"* — if a consumer storefront, entertainment site, or editorial page still looks logical, flag as `P1`.
   - **Expression Cap:** Flag both sterile `Inter`/Jumbotron boilerplate AND cluttered "Christmas-tree" pages where visual tricks upstage the product.
   - **High-Stress Clarity:** Keep expressive visuals in discovery/browsing, switching immediately to zero-ambiguity clarity in checkout, errors, and destructive flows.
4. **Signal-to-Noise, Color Optics & Taste Firewall:** Treat every border, card box, icon circle, background tint, and helper line as *guilty until proven useful*. Flag `Utility` chroma-budget blowouts (neon blobs under text, colored drop shadows), `Brand` sterilization (diluting bold brand briefs into grey-white with 1 tiny button), muddy pure-gray (`C = 0`) next to vivid blocks, unscaled loud high-luminance `30%` yellow/red blocks, non-interactive badges painted in `--accent-fill`, and eyeline-breaking crops.
5. **Friction, CLS & Domain Gates:** Verify contrast via `desu-color/scripts/contrast.mjs "<fg>" "<bg>" ["<canvas>"]` (check sRGB gamut warnings and test dark tokens across `--bg-sunken`, `--bg-base`, and `--bg-overlay`), verify `>= 44px` mobile/CTA/stepper/dismiss targets and `>= 24px` compact desktop targets, native `sr-only` inputs (or full arrow-key ARIA) on selectable cards, CLS-free inline errors without empty label gaps, `tabular-nums`, semantic `<button>`/`<a>`/`<dialog>`, and overflow wrapping (`min-width: 0`, `overflow-wrap: anywhere`).

## 2. Severity Mapping
- **`P0 — Blocker / Catastrophe`:** Broken contrast (`< 4.5:1` text / `< 3:1` controls), sRGB-clipped or unreadable accent CTAs, keyboard focus traps or broken radio/tab arrow navigation, hidden/covered form errors, misleading data visualization, horizontal overflow/cutoff, dead task flows.
- **`P1 — Major Friction / Art Direction Failure`:** Failed Brand-Swap Test (SaaS-ified storefront/entertainment site, SPA tabs/bottom tabbar on a shop, Jumbotron boilerplate), competing Primary CTAs, weak light-mode card elevation, muddy pure-gray next to vivid color or unscaled loud color blocks, CLS jumps on inline validation, `< 44px` touch steppers/filters/close buttons, wrong form control, missing empty/loading states.
- **`P2 — Craft & Polish`:** Concentric radii (`R_outer === 0 -> 0; else max(4px, R_outer - padding)`), optical centering, `tabular-nums`, micro-typography (`—`, `…`, Sentence case), dark-mode halation tracking/line-height tuning, eyeline signposting, off-GPU transitions, `scale(0)`/center-origin popovers, gratuitous decoration.
