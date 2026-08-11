# Reference Assets

| File | Subject | Kind | Source | Captured | Extracted |
|------|---------|------|--------|----------|-----------|
| `logos/favicon.svg` | Cremería app icon — teal square with "C" wordmark | `brand-asset` | `artifacts/cremeria/public/favicon.svg` (adapted to teal palette) | 2026-08-11 | Primary logo mark used in preview header |

## Source

Tokens were extracted directly from `artifacts/cremeria/src/index.css` (Tailwind v4 CSS-first config, `@theme inline` block + `:root` / `.dark` custom property values). No external site was scraped.

## Usage guidelines (derived from source)

- **Primary (Dairy Teal `#248f8f`)** — reserve for interactive elements: buttons, active nav items, focus rings, links, progress bars. Never use it as a background for large areas.
- **Secondary (Sage Green `#dbf0e2`)** — use for low-emphasis backgrounds, selected row highlights, and secondary action chips.
- **Accent (Golden `#f5c73d`)** — use sparingly for badges, "New" labels, and emphasis on non-interactive content. Never use as a primary CTA.
- **Muted (`#efece7`)** — preferred over white for sub-sections within cards; keeps visual hierarchy without hard borders.
- **Destructive** — red `#d92626`; only for errors, delete actions, and irreversible warnings. Never tint or lighten for decorative use.
- **Spacing** — 4 px base grid (`--spacing: 0.25rem`). Standard page padding is `p-6` (24 px); card internal padding is `p-4` (16 px). Don't break the grid with arbitrary values.
- **Radius** — `0.5 rem` base. Use `rounded-lg` (base) for cards and containers; `rounded-md` for inputs and buttons; `rounded-full` only for pill badges and avatars.
- **Type** — Inter for all UI text; no decorative display typefaces in the POS context. Keep font sizes at or above `text-sm` (14 px) for data-dense tables.
- **Dark mode** — switches background to deep navy (`#0d1a26`), not pure black. Card surfaces lift to `#0f1f2e`. Primary brightens to `#2eb8b8`; accent dims slightly to `#f2b90d`.
- **Print** — pages that need print support (`@media print`) should hide sidebars, reset backgrounds to white, and use black text. The cremeria app's `index.css` already sets this pattern.
