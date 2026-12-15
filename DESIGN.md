# "Mint Connection" — Design Language

Portable design spec for dashboards and admin UIs. Stack-agnostic in spirit; the reference implementation is React 19 + Tailwind v4 (CSS variables + `@theme inline`) with shadcn-style components. Copy the tokens and utilities below into any project's global CSS.

**Character:** deep teal-black glass surfaces, a single mint/green accent that signals "connection / alive", hairline borders, generous radii, soft corner glows, light-weight oversized numerals. Calm, premium, data-first.

Inspired by a dark "glass dashboard" reference (floating icon rail, glowing line chart, gauge card, pill list rows), recoloured from lavender to green.

---

## 1. Principles

1. **One accent.** Green is the brand and the "healthy" signal. Never introduce a second decorative hue; other hues are reserved for status.
2. **Glass, not boxes.** Cards are translucent with a hairline border and a faint glow pooling at a corner or the bottom edge. Glow is atmosphere, never a border.
3. **Status is never colour alone.** Always pair a status colour with a dot/icon and a text label (the success colour and the primary accent are close in hue).
4. **Big light numbers.** KPIs use large, light-weight (300) tabular numerals; labels stay small and muted.
5. **Pills for controls.** Filters, toggles, range selectors and search are fully rounded; cards are 20px; the floating shell is 28px.
6. **Blur is expensive.** Use `backdrop-filter` only on a handful of large surfaces (page cards, the rail, header, KPI cards). Never per list item.
7. **Both themes.** Dark is the hero; light uses the same hues at low chroma and must remain readable.

---

## 2. Tokens (OKLCH)

Hue map: surfaces 170–200 (teal-black), accent 165, success 150, glow 162.

### Dark (`.dark`)

| Token | Value |
|---|---|
| `--background` | `oklch(0.135 0.018 200)` |
| `--sidebar` | `oklch(0.165 0.02 195)` |
| `--card` | `oklch(0.185 0.022 190)` |
| `--popover` | `oklch(0.21 0.024 190)` |
| `--foreground` | `oklch(0.96 0.01 175)` |
| `--muted-foreground` | `oklch(0.72 0.03 185)` |
| `--primary` | `oklch(0.84 0.15 165)` |
| `--primary-foreground` | `oklch(0.18 0.04 175)` |
| `--secondary` / `--muted` / `--accent` | `oklch(0.23–0.25 0.025 190)` |
| `--border` | `oklch(0.85 0.07 170 / 11%)` |
| `--border-strong` | `oklch(0.85 0.07 170 / 22%)` |
| `--input` | `oklch(0.85 0.07 170 / 15%)` |
| `--ring` | `oklch(0.8 0.14 165)` |
| `--glow` | `oklch(0.72 0.17 162)` |
| `--sidebar-active` | `var(--primary)` |
| `--chart` | `var(--primary)` |
| `--empty` | `oklch(0.26 0.02 195)` |
| `--grid-line` | `oklch(0.85 0.07 170 / 0.06)` |

### Light (`:root`)

| Token | Value |
|---|---|
| `--background` | `oklch(0.978 0.008 170)` |
| `--foreground` | `oklch(0.22 0.03 200)` |
| `--card` / `--popover` | `oklch(1 0 0)` |
| `--primary` | `oklch(0.55 0.14 165)` |
| `--primary-foreground` | `oklch(0.99 0.005 170)` |
| `--border` | `oklch(0.89 0.02 175)` |
| `--ring` | `oklch(0.6 0.13 165)` |
| `--glow` | `oklch(0.72 0.17 162)` |

### Status (semantic, never decorative)

| Meaning | Dark | Light |
|---|---|---|
| up / success | `oklch(0.8 0.17 150)` | `oklch(0.58 0.14 150)` |
| down / error | `oklch(0.71 0.2 15)` rose | `oklch(0.6 0.21 15)` |
| pending / warning | `oklch(0.82 0.14 75)` amber | `oklch(0.7 0.15 68)` |
| maintenance / info | `oklch(0.75 0.13 235)` blue | `oklch(0.58 0.13 235)` |
| paused / neutral | `oklch(0.64 0.03 220)` | `oklch(0.58 0.03 220)` |

### Shape, shadow, type

- Radius base `0.75rem`; cards `rounded-2xl` (20px); floating shell `rounded-[1.75rem]`; controls `rounded-full`.
- Shadows are inset top highlight + deep black drop in dark (`--shadow-card: inset 0 1px 0 oklch(1 0 0 / .05), 0 18px 44px -30px oklch(0 0 0 / .85)`); tinted (hue 180) soft drops in light.
- Fonts: Geist (sans), Geist Mono for live/tabular numbers.

### Background atmosphere

Fixed body gradient: a large glow bleeding from the **top-left** corner and a fainter one at the **bottom-right**.

```css
.dark body {
  background-image:
    radial-gradient(56rem 42rem at 4% -12%, color-mix(in oklch, var(--glow) 28%, transparent), transparent 66%),
    radial-gradient(48rem 38rem at 104% 106%, color-mix(in oklch, var(--glow) 14%, transparent), transparent 70%);
  background-attachment: fixed;
}
```
Light mode uses 16% / 10%.

---

## 3. Utilities (copy as-is)

```css
@layer utilities {
  /* Translucent surface. Blur sparingly. */
  .glass { background-color: color-mix(in oklch, var(--card) 74%, transparent);
           backdrop-filter: blur(18px) saturate(1.15); }

  /* Corner / edge glows (background-image, so they compose with .glass) */
  .glow-br { background-image: radial-gradient(22rem 12rem at 100% 105%, color-mix(in oklch, var(--glow) 22%, transparent), transparent 70%); }
  .glow-bl { background-image: radial-gradient(22rem 12rem at 0% 105%,  color-mix(in oklch, var(--glow) 20%, transparent), transparent 70%); }
  .glow-b  { background-image: radial-gradient(60% 70% at 50% 120%,     color-mix(in oklch, var(--glow) 30%, transparent), transparent 70%); }

  /* Pill chip: filters, range selectors, sort. Active via aria-pressed / aria-selected. */
  .chip { display: inline-flex; align-items: center; gap: .375rem; height: 1.75rem; padding-inline: .75rem;
          border-radius: 9999px; border: 1px solid var(--border);
          background: color-mix(in oklch, var(--card) 60%, transparent); font-size: .75rem; }
  .chip[aria-pressed="true"], .chip[aria-selected="true"] { background: var(--primary); color: var(--primary-foreground); border-color: transparent; }

  /* Two-part list row: [icon tile | name+sub | value chip] */
  .pill-row { display: flex; align-items: stretch; gap: .375rem; }
  .pill-seg { border: 1px solid var(--border); background: color-mix(in oklch, var(--card) 70%, transparent); border-radius: 1rem; }

  /* Big light KPI numerals in the accent */
  .display-num { font-weight: 300; letter-spacing: -.035em; color: var(--primary); font-variant-numeric: tabular-nums; }

  /* Solid accent KPI card with a dark glow pooling bottom-right */
  .kpi-solid { background: radial-gradient(120% 90% at 100% 110%, oklch(0.22 0.05 175 / .85), transparent 60%), var(--primary);
               color: var(--primary-foreground); }

  /* Glowing chart strokes */
  .chart-glow { filter: drop-shadow(0 0 6px color-mix(in oklch, var(--chart) 65%, transparent)); }
}
```

---

## 4. Components

**Floating icon rail (desktop ≥ lg).** `fixed inset-y-3 left-3 w-[4.5rem] glass glow-bl rounded-[1.75rem] border`. Items are `size-11 rounded-2xl` icon tiles, label only as `sr-only` + `title`/`aria-label`. Active tile is solid `bg-primary text-primary-foreground` with a soft glow shadow. Section headings become a short `h-px w-8` divider. Settings and user menu pin to the bottom; menus open to the right. Content gets `lg:pl-[6rem]`. Mobile keeps a labelled drawer.

**Header.** Sticky, translucent (`bg-background/65 backdrop-blur-xl`), pill search field with a keyboard hint, icon buttons for notifications and the user.

**Card.** `glass rounded-2xl border border-border shadow-card`, optional `glow-br`/`glow-b`. Title small and regular-weight; the number is the hero.

**KPI tile.** Label small + muted, value `display-num text-3xl`. The "healthy" tile may become `kpi-solid` (text switches to `primary-foreground`). Non-healthy tiles keep their own status colour on the number. Delta shown as a small pill with an arrow.

**Chips / toggles / range tabs.** `.chip`, with `aria-pressed` (button groups) or `aria-selected` (tabs). Selects use the same pill shape.

**List rows.** `.pill-row` with a `size-10 pill-seg` icon tile, a name + muted subtitle segment, and a right-aligned value/time pill. Rows are flat (no blur).

**Line chart.** Smooth monotone-cubic path (no overshoot), 2px stroke + `chart-glow`, area fill gradient 0.4 → 0 opacity, a dashed average line (`stroke-dasharray: 4 4`, `muted-foreground/50`), 1px solid crosshair with a rounded-full tooltip pill at its top, downtime bands in the error colour. Keep gaps as gaps.

**Gauge.** SVG semicircle, track `--empty`, arc `--primary` with a soft glow, large `display-num` percentage centred, `glow-b` behind the card, graceful "—" for no data.

**Tables / heatmaps.** Sticky first column stays opaque (`bg-card`) so scrolled cells don't show through glass.

---

## 5. Motion & accessibility

- Easing `cubic-bezier(0.32, 0.72, 0, 1)`, 200ms for hover/active; pulse (`live-dot`) only for the live indicator.
- Respect `prefers-reduced-motion` (collapse durations).
- Visible focus ring (`ring-[3px] ring-ring/50`) on every interactive element, including icon-only rail tiles.
- Icon-only controls need `aria-label`/`title`.
- Check contrast of `display-num` (accent on card) in light mode and of `.glass` over the body glow.

## 6. Porting checklist

1. Copy sections 2 and 3 into global CSS; map the tokens in `@theme inline` (`--color-*: var(--*)`, plus `--color-glow`).
2. Set the `.dark` class strategy (`@custom-variant dark (&:is(.dark *));`).
3. Build `Card`, `Button`, `Badge`, `Input`, `Select` on the tokens; add a `chip` badge variant and `rounded-full` outline buttons at small sizes.
4. Build the rail shell + header, then KPI tiles, charts, gauge.
5. Verify both themes at 375 / 1024 / 1440 px; confirm blur is only on page-level surfaces.
6. To re-theme to another colour, change only `--primary`, `--glow`, the surface hue (170–200) and `--border*`; keep status hues.
