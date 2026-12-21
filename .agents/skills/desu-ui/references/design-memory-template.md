# `DESIGN.md` — Design Memory Template

Copy to repo root as `DESIGN.md` during `init` or explicit confirmation. Read at Step 0 as the active tokenized override; audits respect `## Ratified Exceptions` unless a new `P0` a11y/overflow regression is introduced.

---

# Project Design System (`DESIGN.md`)

- **Project:** `<name>` · **Updated:** `<YYYY-MM-DD>`
- **Product Type (Axis A):** `app-utility | community-hybrid | brand-editorial`
- **Material Direction (Axis B):** `<Mineral & Crisp Utility | Brand Color Blocking (60/30/10) | Liquid / Organic & Spatial Glass | Obsidian / Dark Precision>`
- **Primary Task:** `<#1 user task in one sentence>`
- **Expression Cap:** `<1–2 signature structural/visual moves>`
- **Feature Budget (Omitted):** `<banned widgets/sections>`

## Layout, Density & Geometry
- **Density:** `<compact | comfortable | spacious>` · **Spacing Scale:** `<4/8/12/16/24/32/48/64px>`
- **Radius Personality Constant:** `<controls / cards / inner = max(4px, R_outer - pad); no mixed radii per bar>`
- **Fold Budget:** Header+filters `<= 240px` desktop / `<= 180px` mobile
- **Nav Shell:** `<sidebar | top-nav | bottom-tab-bar (3–5 routes, app/community only)>`

## Color Palette (`oklch()`)
- **Mode:** `<light | dark | light+dark>` · **Budget:** `<Utility | Expressive App 85/12/3 | Brand 60/30/10>` · **`--hue-brand`:** `<0–360>`

| Token | Light `oklch()` | Dark `oklch()` | Role |
| :--- | :--- | :--- | :--- |
| `--bg-sunken` | `oklch(...)` | `oklch(...)` | Recessed tracks/wells |
| `--bg-base` | `oklch(...)` | `oklch(...)` | Page canvas |
| `--bg-raised` | `oklch(...)` | `oklch(...)` | Cards/panels |
| `--bg-overlay` | `oklch(...)` | `oklch(...)` | Dialogs/menus/popovers |
| `--text-strong` | `oklch(...)` | `oklch(...)` | Primary copy (`>= 4.5:1`) |
| `--text-weak` | `oklch(...)` | `oklch(...)` | Secondary copy (`>= 4.5:1`) |
| `--stroke-weak` | `oklch(...)` | `oklch(...)` | Subtle hairlines |
| `--accent-fill` | `oklch(...)` | `oklch(...)` | Primary CTA (`>= 3:1` edge) |
| `--on-accent` | `oklch(...)` | `oklch(...)` | CTA ink (`>= 4.5:1`) |
| `--accent-text` | `oklch(...)` | `oklch(...)` | Accent links/text (`>= 4.5:1`) |

- **Category-Tag Ceiling:** Max fill chroma `tinted fills C <= 0.07; 6px dots C <= 0.12`; max `<3>` category hues per card/view.
- **Contrast Check:** `node .agents/skills/desu-color/scripts/contrast.mjs` (`<YYYY-MM-DD>`, `<status>`).

## Typography & Script Check
- **Display:** `<Family, weights, fallback>` (`h1 >= 3×` body for Brand/Editorial)
- **Body / UI:** `<Family, weights, fallback>` (`tabular-nums` for aligned numbers)
- **Mono:** `<Family, weights, fallback>` (optional)
- **Cyrillic Glyph Verification:** `[ ]` Verified native shapes for `И Й Д Л Ф Б Ё №` across active weights (no fallback jumps/faux bold).
- **Copy Locale(s):** `<en | ru | kk | ...>` (Sentence case, `<tone>`).

## Motion
- **Micro:** `150–250ms` (`<= 300ms`), `--ease-out` (no `ease-in`).
- **Drawer/Sheet:** `350–500ms`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`.
- **Exiting Overlays:** `pointer-events: none`; safe `prefers-reduced-motion`.

## Steering History
| Date | Command | Scope | Summary |
| :--- | :--- | :--- | :--- |
| `<YYYY-MM-DD>` | `init` | Root | Initial `DESIGN.md` lock |

## Ratified Exceptions
Deviations approved by the user (skipped in audits unless a new `P0` a11y/overflow regression appears):
- `<Exception>` — `<selector/route>` · `<reason>` · `<YYYY-MM-DD>`
