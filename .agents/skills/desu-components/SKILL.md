---
name: desu-components
description: Enforces web UI component architecture, split-accent button hierarchy, icon accessibility, responsive navigation and command palettes, CLS-safe 1-column forms and validation, data tables, overlays, notifications, loading/empty states, and WCAG 2.2 / WAI-ARIA keyboard behavior. Use when building web buttons, forms, inputs, tables, tabs, menus, modals, drawers, toasts, skeletons, or empty states. If a request is vague/buzzword-only, contradictory, or missing artifacts for an audit, load desu-ui first. Do not use for typography scales, color palette math, or page-level grid/spacing tokens.
metadata:
  suite: desu-ui
  version: "1.0.0"
---

# UI Components, Interaction States & Accessibility Ruleset

Apply these defaults unless an **explicit, tokenized design system** overrides them. **Input Gate:** If an audit request lacks concrete artifacts (code, tokens, or screenshot), or contains buzzword-only, contradictory, or accessibility-hostile demands, load **`desu-ui`**'s Taste Firewall first—never fabricate an audit or disable safety defaults. Every interactive control must define `Default`, `Hover`, `Active`, and visible `:focus-visible` states (plus `prefers-reduced-motion` fallback). Hit-target sizing follows **`desu-layout`** (`>= 44px` touch/CTAs, `>= 24px` compact desktop).

## 1. Buttons, Icons, Action Hierarchy & Destructive Friction
- **Hierarchy Over Semantics:** Never color-code working-screen buttons by meaning (`Publish` green, `Delete` red). Use `desu-color`'s split accent tokens:
  - `Primary`: Solid `--accent-fill` background + `--on-accent` text/icon (`>= 3:1` boundary vs surface). **Max 1 per screen/context** (demote repeated row actions like `Follow` to Secondary).
  - `Secondary`: Unfilled + `>= 3:1` `--accent-text` (or `--stroke-strong`) border/text — never faint grey mimicking `Disabled`.
  - `Tertiary`: Transparent + underlined `--accent-text` text (or clear link style).
- **Anti-Disabled Default:** Keep form submit buttons enabled and validate on submit; hide unavailable actions with an explanation (or pair a lock icon on an active-contrast button for gated features). If forced to disable, keep focusable (`aria-disabled="true"`), **explicitly block click/Enter/Space/submit in JS** (unlike native `disabled`, `aria-disabled` does not suppress events), and display why adjacent to the control.
- **Order, Copy & Icons:**
  - *Forms & Workspaces (Desktop):* `Primary -> Secondary -> Tertiary` **left-aligned** (`Back` Tertiary top-left in multi-step forms; inline search/newsletter submit may attach to input's right).
  - *Mobile:* Stack `100%` full-width buttons vertically, `Primary` first.
  - *Confirmation Modals:* Keep `Primary -> Cancel` left-aligned consistently, or place `Cancel` left + `Confirm/Destructive` right inside narrow modal footers.
  - Label buttons `Verb + Noun` (`Save draft`, `Delete invoice`), never `OK`/`Yes`. Pair icons with matching stroke weight (`outline` default, `filled` = selected); set `aria-hidden="true"` on decorative icons and mandatory `aria-label` (or `sr-only` text) on icon-only buttons.
- **Destructive Friction Ladder:** (1) Keep card/list triggers Secondary/Tertiary (never solid red); (2) Light: confirmation modal; (3) Moderate: solid red primary CTA **only inside the confirmation dialog** + explicit consequence copy; (4) Heavy: mandatory confirmation checkbox/phrase before execution; (5) Prefer soft-delete + persistent **Undo** where recoverable.

- **High-Stress Flow Clarity:** Keep expressive visceral craft in discovery/browsing, but **drop all visual cleverness inside high-stress flows** (checkout, payment, form errors, destructive confirmations, urgent alerts) where stress induces tunnel vision — keep required info visible, paths unmistakable, and feedback instant.

## 2. Forms, Control Selection & Validation
*(Full control & ARIA matrix in `references/aria-and-forms-matrix.md`)*
- **Single-Column Fields:** Keep form inputs 1-column (only tightly coupled pairs like `MM/YY` + `CVC` share a row). Even inside a 2-column page layout (title/description left, form right per `desu-layout`), keep inputs in the right column strictly 1-column. Place labels **above** inputs (`4px` gap), never left-aligned or placeholder-as-label; strip instructional verbs (`Enter email` -> `Email`) and `my/your`.
- **Hints & Errors (CLS-Safe):** Keep labels `4px` above inputs. Render inline errors **below** the input (preserving tight label-to-input coupling) or above the input **only** by swapping an existing helper hint line in-place (never add an empty reserved gap above every field). Clear errors immediately once valid on edit.
- **Required vs Optional:** Mark **only the minority** of fields — typically `(optional)` when most fields are required, or non-red `*` (+ native `required`/`aria-required`) when most fields are optional. Prefer **opt-in progressive disclosure** (checkbox revealing a required field) over optional fields.
- **Control Defaults:** `<= ~10` choices -> **Stacked Radios** (or **Selectable Cards** backed by native `<input type="radio" class="sr-only">` / `<input type="checkbox" class="sr-only">` inside `<label>`, or full WAI-ARIA APG arrow-key + roving `tabindex` support — never bare `<button role="radio">` without arrow keys); long known list -> **Autocomplete** (`<= 10` matches); long unfamiliar list -> **2 dependent selects**; small integers -> horizontal `- / +` **Stepper**; binary -> **Checkbox** (positive wording tested via `"Yes, <label>"`, applies on submit) vs **Toggle Switch** (immediate effect). Enforce `>= 3:1` border contrast on all inputs.
- **Long Forms & Error Summary:** Split long flows into `~5`-question steps with progress + up-front requirements + **Review & Change** summary. On failed submit, focus a top **Error Summary** with error count + anchor links to invalid fields/fieldsets (`aria-invalid="true"`, `aria-describedby`).

## 3. Data Tables, Lists & Pagination
- Use **Tables** for multi-row comparison (`> ~10–15` rows); **Cards** for reading one rich item at a time.
- Put record ID in col 1, freeze headers (`position: sticky`), keep primary filters visible, provide multi-select checkboxes + contextual bulk action bar. Combine non-sortable paired fields into composite cells (`Name / Role`), use flipped-contrast status pills (`desu-color`), **right-align numeric quantities/currencies** (`tabular-nums`), and **left-align dates, nominal IDs, and codes** (consistent with `desu-typography`).
- **Pagination:** *Numbered Pagination* for tables/admin/search; *Load More* for mobile/catalog browsing; *Infinite Scroll* strictly for passive discovery feeds with no footer dependency (never in sensitive/high-trust workflows).

## 4. Navigation, Overlays & Feedback
- **Responsive Navigation & Command Palette:** Match Product Type: for `App / Utility`, keep desktop `<nav>` visible and collapse to a **Bottom Tab Bar** (`3–5` routes) or **Drawer** on mobile (`< 768px`). For `Brand / Storefront / Editorial`, **do not** add SPA tabs or mobile Bottom Tab Bars — use a clean sticky top bar with anchor links, mobile menu drawer, and cart button. Enforce **`>= 44 × 44px`** hit targets on all touch/mobile buttons, steppers, filter pills, and close/dismiss icons. For keyboard-heavy `Precision Dark Utility` apps, provide a `Cmd/Ctrl+K` command palette (`role="combobox"` + `listbox` dialog) as a fast shortcut—not a replacement for discoverable nav.
- **Tabs & Accordions:** In-page tabs switch views (`role="tablist"`, roving `tabindex`, `ArrowLeft/Right`, `Home/End`); route tabs use `<nav>` + `<a aria-current="page">`; accordions use `<details>/<summary>` or disclosure button + caret (never split buttons).
- **Menus:** Separate **Command Menus** (`role="menu"` with `menuitem`) from **Navigation Dropdowns** (`<nav>` + `<button aria-expanded>` + `<a>`). Split rich dropdowns into 2+ columns with descriptions and footer links. Never lock essential actions solely in right-click menus.
- **Overlays:** Use native **`<dialog>`** (`showModal()`) or existing framework accessible primitives (Radix/Ark/Headless UI) for high-criticality decisions or short forms (`<= 4–5` fields); **Drawers/Sheets** for secondary workspaces/filters without losing list context; **`[popover]`** (and declarative `commandfor`/`command` triggers where supported) for click-triggered interactive popups; **`tooltip`** strictly for non-essential short hover/focus labels.
- **Notifications:** *Toast* (`aria-live="polite"`) auto-dismisses (`~5–6s`) **only when purely informational** — **toasts with `Undo`/`Retry` MUST persist** until acted on or dismissed. Use *Inline Alerts / Banners* (left accent border + icon + tint) for persistent warnings.

## 5. Async Loading, Empty & Error States
- **Latency Thresholds:** `< 100ms` instant; `100ms–1s` **delay** spinners/skeletons by `>= 300ms` so fast loads never flash; `1–10s` **Skeleton** (known shape) or **Spinner** (actions/buttons), plus optimistic toggles for low-risk actions; `> 10s` determinate **Progress Bar** + **Cancel**.
- **Empty States:** *First-Use (0 records)* shows visual + benefit + 1 Primary CTA and **hides dead tabs/filters/duplicate header buttons**; *Zero-Results (filtered)* explains why and exposes **`Clear all filters`**.
- **Errors:** State what failed + why + recovery CTA (`Retry`), stripping `Oops/Sorry/Please` and never blaming the user.

## 6. Pre-Output Verification Checklist
1. `<= 1` Primary CTA (`--accent-fill` + `--on-accent`); Secondary/Tertiary use `--accent-text`; icons have matching stroke + `aria-hidden` / `aria-label`; no unexplained disabled traps.
2. 1-col fields; `4px` label-to-input gap with CLS-safe inline errors (below input or swapping an existing hint line); minority fields marked; `<fieldset>`/`<legend>` + top Error Summary.
3. Sticky-header tables with composite cells, right-aligned quantities, left-aligned dates/IDs, and task-matched pagination.
4. Responsive nav (desktop visible / mobile bottom bar or drawer); accessible modals/popovers; persistent actionable toasts; `>= 300ms` loader delay; clean empty states; `<button>` vs `<a>`, ARIA roles, and `desu-layout` hit targets verified.
