# Forms Control Matrix & WAI-ARIA Patterns

## Control Selection Matrix
| Scenario | Default Control | Notes |
| :--- | :--- | :--- |
| `2–10` exclusive choices | Stacked Radio buttons | Single click, all options visible |
| Flagship exclusive choice (pricing) | Selectable Cards | Retain visible radio circle or checkmark + `role="radio"` / `aria-checked` |
| Long familiar list (Country) | Autocomplete | Cap visible matches (`<= 10`), bold diff |
| Long unfamiliar list (Occupation) | 2 dependent `<select>`s | `Industry -> Role` |
| Small numeric range (Guests/Qty) | Horizontal `- / +` Stepper | `>= 44–48px` touch targets; use `- / +`, not chevrons |
| Binary setting (applies on submit) | Checkbox | Positive phrasing ("Yes, [label]" test) |
| Binary setting (instant effect) | Toggle Switch | Immediate state mutation (`role="switch"` + `aria-checked`) |

## Required HTML & WAI-ARIA Guardrails
- **`<button>` vs `<a href>`:** `<button>` for actions/submissions/toggles; `<a href>` strictly for navigation/URL changes (underline prose links; omit underline only inside obvious nav/card/table containers).
- **Form Groups:** Wrap radio/checkbox clusters in `<fieldset>` + `<legend>`; bind inline errors via `aria-invalid="true"` + `aria-describedby`. Focus the top Error Summary (`tabindex="-1"`) on failed submit.
- **Modals:** Native `<dialog>` via `.showModal()` provides top-layer stacking, `Esc` close, `inert` background, and focus return (`aria-labelledby` + `aria-describedby`; `role="alertdialog"` for destructive confirmations).
- **Tabs & Menus:** In-page tabs use `role="tablist"` + roving `tabindex` (`ArrowLeft/Right`, `Home/End`); navigation bars use `<nav>` + `<a aria-current="page">`. Command menus (`role="menu"`) use arrow navigation; nav dropdowns use `<button aria-expanded aria-controls>` + `<a>`.
- **History & Announcements:** Push/pop history state on mobile full-screen sheets/wizards so browser Back closes the overlay instead of exiting the app. Announce async changes via `aria-live="polite"`.
