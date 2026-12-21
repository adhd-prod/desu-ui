# Material Directions, Motion Craft & Tailwind Mapping

Derive `--hue-brand` and lightness fresh per product. Canonical light/dark `L` anchors live in `desu-color/references/oklch-tokens-template.css`. Verify foreground/background pairs via `node .agents/skills/desu-color/scripts/contrast.mjs`.

## 1. Material Recipes (Axis B)
1. **Brand Color Blocking (`60/30/10`):** Alternate light mineral bands with deep brand-hue sections (ink `>= 4.5:1`, `|Lc| >= 75`). High-chroma accents (`10%`) stay on CTAs, cart badges, and focal tags. Full-bleed/asymmetric photography (`50–65%` width).
2. **Liquid / Organic & Spatial Glass:** Arch/capsule masks, asymmetric seams, tonal mesh backdrops (text in high-contrast zones or `>= 78%` opaque glass). Light glass: `alpha >= 0.78`, `blur(20px) saturate(140%)`, `1px` `10–14%` ink border, `inset 0 1px 0` top lip, ink shadow `<= 0.10`. Dark glass: `alpha >= 0.80`, hue-matched lip `alpha 0.16`. Concentric inner radii (`desu-layout`). Verify glass text with 3-arg `contrast.mjs "<fg>" "<glass-bg>" "<canvas>"`.
3. **Mineral & Crisp Utility:** `Sunken < Base < Raised < Overlay` stepping, hairline `--stroke-weak`, 1 deep `--accent-fill` on controls.
4. **Obsidian / Dark Precision:** Deep canvas, `Sunken < Base < Raised < Overlay`, `0.10–0.12` alpha hairlines, `tabular-nums`, split `--accent-fill` / `--accent-text`.

## 2. Community / Hybrid Interactive App
- Pair an expressive display wordmark with **`Expressive App 85/12/3`** (`oklch-tokens-template.css`).
- Persistent SPA nav or mobile Bottom Tab Bar (`3–5` routes). No sterile SaaS KPI strips or oversized mastheads burying the CTA/feed.
- Cap multi-category tag chroma (see `references/brand-and-editorial.md` and `desu-color/SKILL.md`) to prevent rainbow pill soup.

## 3. Motion Tokens & Physics
- **Ban `ease-in`** on UI transitions. Keep micro-transitions `<= 300ms`; **exception:** mobile drawers/sheets decelerate `350–500ms` with `--ease-drawer`.
- **Exiting overlays:** Apply `pointer-events: none` so rapid clicks pass through closing backdrops.
- **Drag perf:** Animate `transform` directly during pointer/touch drags — never update inherited parent CSS variables (causes style recalc storms).

```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --dur-micro: 140ms; --dur-panel: 220ms; --dur-drawer: 420ms;
}
.pressable { transition: transform var(--dur-micro) var(--ease-out); }
.pressable:active { transform: scale(0.97); }
.overlay-exiting { pointer-events: none; }

@media (hover: hover) and (pointer: fine) {
  .hover-lift { transition: transform var(--dur-micro) var(--ease-out), opacity var(--dur-micro) var(--ease-out); }
}

/* Safe reduced-motion: drop spatial transforms/parallax; keep subtle fades & spinners */
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .pressable, .hover-lift, [data-motion="spatial"], [data-motion="parallax"] {
    transition-property: opacity, color, background-color, border-color;
    transform: none !important;
  }
  .pressable:active { transform: none !important; }
}
```
Avoid wildcard `*:not(...) { animation-duration: 0.01ms !important }` — it kills third-party spinners (e.g., `animate-spin`) and pure-opacity fades.

## 4. Tailwind v4 `@theme` Bridge
```css
@theme inline {
  --color-sunken: var(--bg-sunken); --color-base: var(--bg-base);
  --color-raised: var(--bg-raised); --color-overlay: var(--bg-overlay);
  --color-ink-strong: var(--text-strong); --color-ink-weak: var(--text-weak);
  --color-stroke-strong: var(--stroke-strong); --color-stroke-weak: var(--stroke-weak);
  --color-fill-subtle: var(--fill-subtle);
  --color-state-hover: var(--state-hover); --color-state-press: var(--state-press);
  --color-accent-fill: var(--accent-fill); --color-on-accent: var(--on-accent);
  --color-accent-text: var(--accent-text); --color-accent-surface: var(--accent-surface);
  --color-status-error-text: var(--status-error-text); --color-status-error-fill: var(--status-error-fill);
  --color-status-warning-text: var(--status-warning-text); --color-status-warning-fill: var(--status-warning-fill);
  --color-status-success-text: var(--status-success-text); --color-status-success-fill: var(--status-success-fill);
}
```
