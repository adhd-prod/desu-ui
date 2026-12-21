# UI Audit Rubric

Respect **`DESIGN.md` `## Ratified Exceptions`** (pass `--design-md` to `audit-render.mjs` to suppress `P1`/`P2` only — never `P0` a11y or overflow regressions).

## 1. Mandatory Lenses
1. **3-Second First-Screen:** *What / what can I do / where to start* obvious above the fold.
2. **Deep-Page Orientation:** `Site ID`, `Page Name` (`<h1>` matching trigger), `Primary Nav`, `Local Nav`, `"You are here"` (`>= 2` cues), `Search` (if applicable).
3. **Art Direction & Product Fit:**
   - **Brand-Swap Test:** If replacing copy with *"CloudDB Analytics"* still fits a consumer/editorial screen, flag `P1`.
   - **Nav Fit:** Flag Bottom Tab Bar / SPA tabs as `P1` **only** on pure `Brand / Storefront / Editorial` (**exempt:** `Community / Hybrid Interactive App`, `3–5` routes).
   - **Expression Cap:** Flag both sterile `Inter`/Jumbotron boilerplate and "Christmas-tree" clutter.
4. **Signal, Optics & Hygiene:** Treat every border, box, icon circle, tint, and helper line as guilty until proven useful. Flag `Utility` chroma blowouts, `Brand` sterilization, muddy pure-gray (`C = 0`) next to vivid blocks, unscaled yellow/red `30%` blocks, non-interactive badges in `--accent-fill`, and eyeline-breaking crops.
5. **Friction & Tech Gates:** Run `node .agents/skills/desu-color/scripts/contrast.mjs "<fg>" "<bg>" ["<canvas>"]` (test dark tokens across `--bg-sunken`, `--bg-base`, `--bg-overlay`), and `audit-render.mjs --color-scheme both` when theming light + dark. Check `>= 44px` mobile/CTA/stepper/close targets (`>= 24px` compact desktop), `sr-only` native inputs or arrow-key ARIA, CLS-free errors, `tabular-nums`, semantic `<button>`/`<a>`/`<dialog>`, and wrapping (`min-width: 0`, `overflow-wrap: anywhere`).

## 2. Severity Mapping
- **`P0 — Blocker / A11y / Overflow`:** Contrast `< 4.5:1` text / `< 3:1` controls, clipped/unreadable CTAs, focus traps/broken arrow nav, hidden errors, misleading charts, horizontal overflow, dead flows.
- **`P1 — Major UX / Hierarchy / Taste`:**
  - Failed Brand-Swap Test or Bottom Tab Bar/SPA tabs on pure `Brand / Storefront / Editorial`.
  - Primary CTA or first content item buried below fold (`> 240px` desktop / `> 180px` mobile header+filter stack).
  - Border nesting: max `1` nested bordered box inside a card (= `2` total visible bordered layers; flag depth `>= 3`).
  - Rainbow pill soup (`>= 4` hues on category/status pills).
  - Mixed radii inside one control bar.
  - Stretched grid dead voids (`> 30–40%` empty card bottom).
  - Competing Primary CTAs, weak light elevation, muddy gray next to vivid blocks, unscaled loud blocks, CLS jumps, `< 44px` touch targets, missing empty/loading states.
- **`P2 — Craft & Motion`:** Concentric radii (`desu-layout`), optical centering, `tabular-nums`, micro-typography (`—`, `…`, Sentence case), dark halation tuning, eyeline cues, off-GPU transitions, `ease-in` on UI, missing `pointer-events: none` on exiting overlays, `scale(0)`/center-origin popovers.

## 3. Output Format
Group findings by severity (`P0`, `P1`, `P2`):

| Severity | Location | Before | After | Why |
| :--- | :--- | :--- | :--- | :--- |
| `P0/P1/P2` | `file:line` / selector | Current defect | Concrete fix | Violated rule / impact |
