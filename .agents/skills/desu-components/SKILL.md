---
name: desu-components
description: "Web UI components, split-accent buttons, 1-column forms, tables, responsive nav, overlays, toasts, and WAI-ARIA keyboard patterns. Use for interactive UI controls. Not for color math or page grids."
metadata:
  suite: desu-ui
  version: "1.1.0"
---

# UI Components, Interaction States & Accessibility Ruleset

Apply these defaults unless an **explicit, tokenized design system** or root `DESIGN.md` overrides them. **Input Gate:** If artifacts are missing or the prompt is buzzword-only/hostile, load `desu-ui` first. Define `Default`, `Hover`, `Active`, and visible `:focus-visible` states (never bare `outline: none`) on every interactive control. Hit-target sizing lives in **`desu-layout`**; numeric formatting in **`desu-typography`**; error/button wording in **`desu-copy`**; full ARIA/control contracts in **`references/aria-and-forms-matrix.md`**.

## 1. Buttons, Gestalt Metadata & Destructive Friction
- **Hierarchy Over Semantics:** Never color-code working-screen buttons by meaning. Use `desu-color` split tokens:
  - `Primary`: solid `--accent-fill` + `--on-accent` (`>= 3:1` boundary). **Max 1 per screen/context** (demote repeated row actions to Secondary). On action/voting feeds, keep the **Primary CTA visible above the fold**.
  - `Secondary`: unfilled + `>= 3:1` `--accent-text` (or `--stroke-strong`) border/text.
  - `Tertiary`: transparent + underlined `--accent-text`.
- **Gestalt Similarity Contract (Static Metadata vs Interactive Controls):** Render static counts, tags, and timestamps as plain `--text-weak` text (optional `14px` icon or `6px` dot) — never bordered boxes or pills styled identically to clickable buttons.
- **Anti-Disabled Default & Explicit Reasons:** Keep form submits enabled and validate on submit. Hide unavailable actions with an explanation. When disabling is required, use `aria-disabled="true"` (details in `references/aria-and-forms-matrix.md`) and show the reason via adjacent text, `title`, or `aria-describedby`.
- **Semantics, Touch & Icon Buttons:** Use native `<button type="button">` (never `<div onClick>`). Icon-only buttons/card-footer actions require `aria-label` (or `sr-only` text) plus `44px` touch hitbox (padding or `::before`, see `desu-layout`). Pair `-webkit-tap-highlight-color: transparent` with clear `:active` feedback. Match icon stroke weight (`outline` default, `filled` selected); set `aria-hidden="true"` on decorative icons.
- **Order:** Desktop forms/workspaces `Primary -> Secondary -> Tertiary` left-aligned; mobile `100%` stacked `Primary` first; confirmation modals consistent `Primary -> Cancel` (or `Cancel` left / `Confirm` right in narrow footers).
- **Destructive Friction Ladder:** (1) List/card triggers stay Secondary/Tertiary; (2) Light: confirmation modal; (3) Moderate: solid red CTA **only inside the confirmation dialog** + consequence copy; (4) Heavy: confirmation checkbox/phrase; (5) Prefer soft-delete + persistent **Undo**.
- **High-Stress Flow Clarity:** Drop expressive flourishes inside checkout, payments, form errors, destructive confirmations, and urgent alerts — keep required fields visible, paths unmistakable, and feedback instant.

## 2. Forms & Validation
*(Control selection & ARIA matrix: `references/aria-and-forms-matrix.md`)*
- **1-Column Fields:** Keep inputs single-column (only tightly coupled pairs like `MM/YY` + `CVC` share a row). Labels `4px` **above** inputs (never placeholder-as-label). Set `inputmode` and `enterkeyhint` on mobile inputs.
- **CLS-Safe Errors:** Render inline errors below the input, or swap an existing helper hint line in-place (never reserve empty vertical gaps). Clear errors immediately when valid.
- **Required vs Optional:** Mark **only the minority** (`(optional)` or non-red `*` + `required`). Prefer progressive disclosure over optional fields.
- **Borders, Multi-Step & Error Summary:** Input borders require `>= 3:1` contrast. Split long flows into `~5`-question steps with **Review & Change**. On failed submit, focus a top Error Summary with error count + anchor links (`aria-invalid="true"`, `aria-describedby`).

## 3. Data Tables, Lists & Pagination
- **Tables** for multi-row comparison (`> ~10–15` rows); **Cards** for reading rich items. Record ID col 1, sticky headers, visible primary filters, multi-select + bulk bar, composite cells (`Name / Role`), flipped-contrast status pills (`desu-color`), right-aligned numbers (`desu-typography`), left-aligned dates/IDs.
- **Pagination:** Numbered (tables/admin/search); Load More (mobile/catalog); Infinite Scroll only for passive discovery feeds without footer dependency.

## 4. Navigation, Overlays & Feedback
- **Responsive Navigation (Axis A Fit):**
  - `App / Utility Tool` & **`Community / Hybrid Interactive App`**: keep desktop `<nav>` visible; collapse to a **Bottom Tab Bar** (`3–5` routes) or Drawer on mobile (`< 768px`).
  - `Brand / Storefront / Editorial`: **strict ban** on SPA tabs and mobile Bottom Tab Bars — use a sticky top bar, menu drawer, and cart button.
  - Keyboard-heavy dark utility apps may add `Cmd/Ctrl+K` (`role="combobox"` + `listbox` dialog) as a shortcut, never replacing discoverable nav.
- **Overlays:** Native `<dialog>` (`showModal()`) or existing Radix/Ark/Headless primitives for critical decisions / short forms (`<= 4–5` fields); Drawers/Sheets for secondary filters/workspaces; `[popover]` (`commandfor`/`command` where supported) for click-triggered popups; tooltips strictly for short non-essential labels. Follow `references/aria-and-forms-matrix.md` for `tablist`, `menu`, `dialog`, and roving `tabindex`.
- **Notifications:** Informational toasts (`aria-live="polite"`) auto-dismiss (`~5–6s`). **Toasts with `Undo`/`Retry` MUST persist** until acted on or dismissed. Use inline banners for persistent warnings.

## 5. Async Loading, Empty & Error States
- **Latency:** `< 100ms` instant; `100ms–1s` delay spinners/skeletons `>= 300ms`; `1–10s` Skeleton/Spinner (+ optimistic low-risk toggles); `> 10s` determinate Progress Bar + Cancel.
- **Empty States:** First-use shows visual + benefit + 1 Primary CTA (hide dead filters/tabs); zero-results explains why + `Clear all filters`.
- **Errors:** Follow `desu-copy` formula (`what failed + why + recovery CTA`).
