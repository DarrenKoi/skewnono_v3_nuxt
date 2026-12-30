# DESIGN.md — SKEWNONO Design System

> This document is the **single source of truth** for the SKEWNONO frontend's visual language. Code follows this document; where they disagree, the code is corrected. It is implemented in `frontend/app/assets/css/main.css` (tokens, role classes) and `frontend/app/app.config.ts` (NuxtUI mapping). It states current rules only — why a rule changed is in `git log -- DESIGN.md`.
>
> **Teammates building a page to merge into SKEWNONO:** start at [Building a Page That Merges Cleanly](#building-a-page-that-merges-cleanly).

## Overview

SKEWNONO is a calm, warm, data-first metrology tool. The page is a **warm paper canvas** at hue ≈ 80°, deliberately not the cool gray dashboards default to; cards sit one shade lighter in the same hue, so the UI reads as one material instead of white islands on gray. Dark mode inverts into a **walnut** palette that keeps the same canvas → card step.

Three surfaces carry every page: the canvas (`--sk-canvas`), cards on it (`--sk-surface` + `.dashboard-surface`), and insets inside cards (`--sk-muted-surface`).

**The litmus test for every selected state** — *does pressing this change the view, or narrow the data?*

| Answer | Family | Active fill | Component |
| --- | --- | --- | --- |
| Goes to another place, or picks the subject the page is about | NAVIGATE | near-black ink (`--sk-ink`) | `<SkNavPill>`, or `<SkChip tone="ink">` for one subject among peers |
| Swaps what is shown in the same place | NAVIGATE | 2px ink underline, no fill | `<SkNavPillGroup>`, or the `.sk-tab` class on a link or a real tab |
| Narrows the data on the same view | FILTER | terracotta (`--sk-brand`) | `<SkChip>` |

The two never mix on one control. **The litmus test for text** is the same kind of question — *is this a value the user came to read, or a label describing it?* Values are full ink, labels are muted.

## Building a Page That Merges Cleanly

This section is for a teammate building a page **outside** SKEWNONO's Nuxt app — a standalone Vite app under `apps/<slug>/`, or a tool on its own server — that should look like it belongs here and be promotable into `frontend/app/` later without a redesign. It is self-contained: everything in it is plain CSS and plain HTML, with no Tailwind, NuxtUI or Vue assumed. Where and how such a page is hosted is covered by `docs/contributing/README.md`; this section covers only how it looks.

### What you have, by where you build
| You are building | You get for free | You bring yourself |
| --- | --- | --- |
| Inside `frontend/app/` (after promotion) | Tokens, fonts, the app shell, `<SkNavPill>` / `<SkChip>`, `EbeamMetaBar`, `AppLoadingState` / `AppEmptyState`, and NuxtUI components themed by the bridge | Nothing — use the components named in §Components |
| A Vite app in `apps/<slug>/`, or your own stack | Nothing. No header, no tokens, no NuxtUI | Steps 1–4 below |

### 1. Tokens — copy this block verbatim

Every color, radius and the focus ring, identical to `frontend/app/assets/css/main.css`. Do not add a hue that is not here. Dark mode is the class `dark` on `<html>` — the page never reads `prefers-color-scheme` directly.

```css
:root {
  --sk-canvas: oklch(0.96 0.012 80);
  --sk-surface: oklch(0.99 0.006 80);
  --sk-muted-surface: oklch(0.97 0.01 80);
  --sk-border: oklch(0.91 0.014 80);
  --sk-border-soft: oklch(0.94 0.01 80);
  --sk-nav-bg: oklch(0.97 0.01 80 / 0.82);
  --sk-nav-border: oklch(0.90 0.014 80);
  --sk-ink-muted: oklch(0.47 0.014 60);
  --sk-ink-subtle: oklch(0.54 0.012 70);
  --sk-chip-bg: oklch(0.95 0.014 80);
  --sk-chip-text: oklch(0.45 0.014 60);
  --sk-field: oklch(0.21 0.008 70);
  --sk-field-ink: oklch(0.94 0.008 80);
  --sk-field-core: oklch(0.40 0.014 60);
  --sk-accent: oklch(0.58 0.13 35);
  --sk-accent-soft: oklch(0.95 0.025 60);
  --sk-accent-border: oklch(0.58 0.13 35 / 0.22);
  --sk-accent-tint: oklch(0.58 0.13 35 / 0.06);
  --sk-ok: oklch(0.62 0.13 145);
  --sk-ok-soft: oklch(0.94 0.05 145);
  --sk-ok-border: oklch(0.62 0.13 145 / 0.32);
  --sk-ok-ink: oklch(0.48 0.11 145);
  --sk-bad: oklch(0.58 0.18 28);
  --sk-bad-soft: oklch(0.94 0.04 30);
  --sk-bad-border: oklch(0.58 0.18 28 / 0.32);
  --sk-bad-ink: oklch(0.51 0.17 28);
  --sk-bad-soft-hover: oklch(0.91 0.06 30);
  --sk-bad-tint: oklch(0.58 0.18 28 / 0.06);
  --sk-warn: oklch(0.70 0.15 75);
  --sk-warn-soft: oklch(0.94 0.06 85);
  --sk-warn-border: oklch(0.70 0.15 75 / 0.32);
  --sk-warn-ink: oklch(0.50 0.10 70);
  --sk-ink: #15110D;
  --sk-ink-fg: #F8F4EC;
  --sk-brand: #B54F33;
  --sk-brand-fg: #FFF7F1;
  --sk-brand-soft: #F3DCD2;
  --sk-brand-ink: #8A3D27;
  --sk-corp-red: #EA002C;
  --sk-corp-orange: #FF7A00;
  --sk-r-sidebar: 6px;
  --sk-r-chip: 8px;
  --sk-r-nav: 10px;
  --sk-r-card: 14px;
  --sk-focus-ring: oklch(0.58 0.13 35 / 0.45);
}

.dark {
  --sk-canvas: oklch(0.21 0.008 70);
  --sk-surface: oklch(0.245 0.008 70);
  --sk-muted-surface: oklch(0.225 0.008 70);
  --sk-border: oklch(0.295 0.008 70);
  --sk-border-soft: oklch(0.265 0.008 70);
  --sk-nav-bg: oklch(0.225 0.008 70 / 0.78);
  --sk-nav-border: oklch(0.30 0.008 70);
  --sk-ink-muted: oklch(0.74 0.008 70);
  --sk-ink-subtle: oklch(0.66 0.008 70);
  --sk-chip-bg: oklch(0.285 0.008 70);
  --sk-chip-text: oklch(0.74 0.008 70);
  --sk-accent: oklch(0.74 0.14 38);
  --sk-accent-soft: oklch(0.34 0.05 38);
  --sk-accent-border: oklch(0.74 0.14 38 / 0.32);
  --sk-accent-tint: oklch(0.74 0.14 38 / 0.10);
  --sk-ok: oklch(0.78 0.14 150);
  --sk-ok-soft: oklch(0.32 0.06 150);
  --sk-ok-border: oklch(0.78 0.14 150 / 0.32);
  --sk-ok-ink: oklch(0.78 0.14 150);
  --sk-bad: oklch(0.72 0.17 28);
  --sk-bad-soft: oklch(0.32 0.06 28);
  --sk-bad-border: oklch(0.72 0.17 28 / 0.32);
  --sk-bad-ink: oklch(0.72 0.17 28);
  --sk-bad-soft-hover: oklch(0.34 0.08 28);
  --sk-bad-tint: oklch(0.72 0.17 28 / 0.10);
  --sk-warn: oklch(0.80 0.15 78);
  --sk-warn-soft: oklch(0.34 0.06 78);
  --sk-warn-border: oklch(0.80 0.15 78 / 0.32);
  --sk-warn-ink: oklch(0.80 0.15 78);
  --sk-ink: #F4EFE6;
  --sk-ink-fg: #15110D;
  --sk-brand: #C4422D;
  --sk-brand-fg: #FFF7F1;
  --sk-brand-soft: oklch(0.30 0.05 38);
  --sk-brand-ink: oklch(0.74 0.13 38);
  --sk-focus-ring: oklch(0.74 0.14 38 / 0.45);
}
```

`--sk-field*` has no `.dark` value on purpose (§Colors → Dark Field).

### 2. Fonts — copy the files, never link a CDN

Production is an offline internal network, so a `<link>` to Google Fonts renders as a fallback font there. Copy the eleven woff2 files from `frontend/public/fonts/` and the matching `@font-face` blocks from the top of `main.css`; if you received only this document, ask the SKEWNONO maintainer for both, and until then the stacks below fall back to system fonts. Only the Medium face is unusual: Spoqa Han Sans Neo has no 600, so its 500 file declares `font-weight: 500 600`.

```css
:root {
  --font-sans: 'Spoqa Han Sans Neo', 'Public Sans', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Segoe UI', sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, 'Cascadia Code', 'Segoe UI Mono', 'SFMono-Regular', Menlo, Consolas, monospace;
}
```

### 3. Base and the recipes you will actually need

These restate the app's own rules in plain CSS. Class names match the app's so a promoted page keeps its markup.

```css
html { scrollbar-gutter: stable; }
body {
  margin: 0;
  background: var(--sk-canvas);
  color: var(--sk-ink);
  font-family: var(--font-sans);
  font-size: 14px;
}
:focus-visible { outline: 2px solid var(--sk-focus-ring); outline-offset: 2px; }
button:not(:disabled) { cursor: pointer; }

/* Page container — 1280px, centered. Do not go full-bleed. */
.sk-page { box-sizing: border-box; max-width: 1280px; margin: 0 auto; padding: 32px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }

/* Card — the only elevated surface. One border, one loose shadow, 14px radius. */
.dashboard-surface {
  border: 1px solid var(--sk-border);
  border-radius: var(--sk-r-card);
  background: var(--sk-surface);
  box-shadow: 0 1px 0 rgba(0, 0, 0, 0.02), 0 8px 22px -18px rgba(0, 0, 0, 0.18);
  padding: 16px;
}
.dark .dashboard-surface {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.02), 0 8px 22px -18px rgba(0, 0, 0, 0.6);
}

/* NAVIGATE — anything that changes the view. Active = ink. */
.sk-nav-pill {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 9px 16px; font: 500 14px var(--font-sans); white-space: nowrap;
  border: 1px solid var(--sk-border); border-radius: var(--sk-r-nav);
  background: transparent; color: var(--sk-ink-muted);
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.sk-nav-pill:hover { background: var(--sk-muted-surface); color: var(--sk-ink); }
.sk-nav-pill[aria-pressed='true'] {
  background: var(--sk-ink); color: var(--sk-ink-fg); border-color: var(--sk-ink); font-weight: 600;
}

/* FILTER — anything that narrows the data on the same view. Active = terracotta. */
.sk-chip {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 7px 12px; font: 500 13px var(--font-sans); white-space: nowrap;
  border: 1px solid var(--sk-border); border-radius: var(--sk-r-chip);
  background: var(--sk-surface); color: var(--sk-ink-muted);
  transition: background-color 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}
.sk-chip:hover { background: var(--sk-muted-surface); color: var(--sk-ink); }
.sk-chip[aria-pressed='true'] {
  background: var(--sk-brand); color: var(--sk-brand-fg); border-color: var(--sk-brand); font-weight: 600;
}

/* ACTION — a button that does something. Primary = ink fill; everything else is quiet. */
.sk-btn {
  display: inline-flex; align-items: center; gap: 8px;
  padding: 10px 16px; font: 500 14px var(--font-sans);
  border: 1px solid var(--sk-border); border-radius: var(--sk-r-nav);
  background: var(--sk-surface); color: var(--sk-ink);
}
.sk-btn:not(.sk-btn--primary):not(:disabled):hover { background: var(--sk-muted-surface); }
.sk-btn--primary { background: var(--sk-ink); color: var(--sk-ink-fg); border-color: var(--sk-ink); }
.sk-btn:disabled { opacity: 0.5; cursor: not-allowed; }

/* Inputs share the button's radius and the card's border. */
.sk-input {
  padding: 8px 12px; font: 400 14px var(--font-sans);
  border: 1px solid var(--sk-border); border-radius: var(--sk-r-nav);
  background: var(--sk-surface); color: var(--sk-ink);
}

/* Type roles — values are ink, labels are muted. A value is never below 12px. */
.sk-page-title { font-size: 30px; font-weight: 700; line-height: 1.2; letter-spacing: -0.01em; color: var(--sk-ink); }
.sk-heading    { font-size: 18px; font-weight: 600; line-height: 1.4; color: var(--sk-ink); }
.sk-body       { font-size: 14px; font-weight: 400; line-height: 1.5; color: var(--sk-ink); }
.sk-meta       { font-size: 12px; font-weight: 400; line-height: 1.4; color: var(--sk-ink-muted); }
.sk-label      { font-size: 11px; font-weight: 600; line-height: 1.35; color: var(--sk-ink-muted); }
.sk-value      { font-size: 12px; font-weight: 500; line-height: 1.35; color: var(--sk-ink); }
.sk-value-num  { font: 500 12px/1.35 var(--font-mono); font-variant-numeric: tabular-nums; color: var(--sk-ink); }
.sk-eyebrow    { font: 600 10px/1.4 var(--font-mono); letter-spacing: 0.06em; text-transform: uppercase; color: var(--sk-ink-muted); }

/* Table — quiet. Headers are labels, cells are values, numbers are mono and right-aligned. */
.sk-table { width: 100%; border-collapse: collapse; }
.sk-table th { text-align: left; padding: 8px 12px; white-space: nowrap; border-bottom: 1px solid var(--sk-border);
               font-size: 11px; font-weight: 600; color: var(--sk-ink-muted); }
.sk-table td { padding: 8px 12px; border-bottom: 1px solid var(--sk-border-soft); font-size: 12px; color: var(--sk-ink); }
.sk-table td.num { text-align: right; font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.sk-table tbody tr:hover { background: var(--sk-muted-surface); }

/* Status — always with a text label, never color alone. */
.sk-status { display: inline-flex; align-items: center; padding: 2px 8px; border: 1px solid; border-radius: var(--sk-r-sidebar);
             font-size: 12px; font-weight: 600; }
.sk-status--ok   { background: var(--sk-ok-soft);   border-color: var(--sk-ok-border);   color: var(--sk-ok-ink); }
.sk-status--warn { background: var(--sk-warn-soft); border-color: var(--sk-warn-border); color: var(--sk-warn-ink); }
.sk-status--bad  { background: var(--sk-bad-soft);  border-color: var(--sk-bad-border);  color: var(--sk-bad-ink); }
```

`.sk-page`, `.sk-btn`, `.sk-input`, `.sk-table` and `.sk-status` exist only in this starter: inside the Nuxt app those jobs are done by the layout, `UButton`, `UInput`, `UTable` and `UBadge` through the token bridge. On promotion they are swapped for the components, which is a mechanical change because the values are the same.

### 4. Page skeleton

Every page opens with the same one-line header — mono eyebrow, a Korean `<h1>` that never changes when a tab does, then the subject switch — followed by cards at a 24px rhythm.

```html
<main class="sk-page">
  <header style="display: flex; align-items: center; gap: 12px;">
    <span class="sk-eyebrow">E-BEAM · R3</span>
    <h1 class="sk-page-title">페이지 제목</h1>
    <nav style="display: flex; gap: 4px; margin-left: 12px;">
      <button class="sk-nav-pill" aria-pressed="true">CD-SEM</button>
      <button class="sk-nav-pill" aria-pressed="false">HV-SEM</button>
    </nav>
  </header>

  <section class="dashboard-surface" style="display: flex; flex-wrap: wrap; gap: 12px;">
    <button class="sk-chip" aria-pressed="true">DRAM</button>
    <button class="sk-chip" aria-pressed="false">NAND</button>
  </section>

  <section class="dashboard-surface" style="overflow-x: auto;">
    <table class="sk-table">
      <thead><tr><th>장비</th><th>상태</th><th style="text-align: right;">CD (nm)</th></tr></thead>
      <tbody><tr><td class="sk-value-num">ECD101</td><td><span class="sk-status sk-status--ok">정상</span></td><td class="num">24.18</td></tr></tbody>
    </table>
  </section>
</main>
```

### 5. Before you ask for a merge

- [ ] No hex, `rgb()` or named color outside the token block — search the source for `#` and `rgb(`. Chart series are the one exception (§Colors → Charts).
- [ ] Every selected state passes the litmus test in §Overview, and crimson (`--sk-accent`) is never a fill.
- [ ] Data values are `--sk-ink` and at least 12px; only labels are `--sk-ink-muted`. Numbers and IDs are mono with `tabular-nums`.
- [ ] Every radius is one of `--sk-r-sidebar / chip / nav / card` (6 / 8 / 10 / 14px). No `border-radius: 9999px`, no other value.
- [ ] One shadow only — the card's.
- [ ] Checked in **both** themes by toggling `class="dark"` on `<html>`. A color that did not come from a token is the usual reason dark mode breaks.
- [ ] No network fonts, icon CDNs or external images. Icons are Lucide, bundled.
- [ ] UI copy is Korean with the endings in §Voice & Accessibility; identifiers and keys stay English.
- [ ] Loading shows a spinner and a `~중입니다.` line, an empty result shows a `~없습니다.` line. No skeletons or shimmers.
- [ ] Content stays within 1280px at 1920×1080.

Read next: §Colors, §Typography → Semantic type classes, §Components → Selection Primitives, §Voice & Accessibility. §Layout → Pages that ask before they answer and §Known Gaps describe SKEWNONO's own pages and can be skipped.

## Colors

Exact light and dark values are in the [token block](#1-tokens--copy-this-block-verbatim); this section says what each token is *for*. Consume them only through the variables (`bg-(--sk-surface)`, `text-(--sk-ink)`), never as inline hex. Paper, walnut, ink, terracotta and crimson trim are the complete palette.

### Brand & Accent

| Token | Use |
| --- | --- |
| `--sk-ink` / `--sk-ink-fg` | Fill and text of active NAVIGATE states and primary buttons. Inverts to cream in dark mode |
| `--sk-brand` / `--sk-brand-fg` | Fill and text of active FILTER chips |
| `--sk-brand-soft` | Terracotta tint behind `category-tag` and filter rows |
| `--sk-brand-ink` | Terracotta as **text**, on a card or on `--sk-brand-soft`. `--sk-brand` is a fill, border or mark, never text |
| `--sk-accent` | Crimson **trim only**: the 2px underline of `.sk-nav-accent`, the 2px left edge of `.sk-fab-active` and the active menu row, and the `.dashboard-bg-layer` page wash. Never a fill, never text (that is `--sk-brand-ink`) |
| `--sk-accent-tint` / `--sk-accent-border` | Wash plus border on one emphasised *data* cell (`rules/CapCell.vue`); wash alone on a newly arrived row (live alarm). The value inside stays `--sk-ink` |
| `--sk-accent-soft` | Tint of the picked row in 스큐보아's rail and selection list |

### Corporate

`--sk-corp-red` / `--sk-corp-orange` are the SK CI colors (Pantone 186C / 158C), fixed by the CI and therefore without a `.dark` value. **One sanctioned use:** the landing slogan (`home/Slogan.vue`, `home/SloganDo.vue`). They are not a selection family and not a substitute for `--sk-accent`.

The published lockup, and what the landing renders from it (light / dark):

![We Do Technology | SK hynix — published lockup](docs/design/slogan/we-do-technology-lockup.png)

![Landing slogan, light](docs/design/slogan/landing-slogan-light.png)
![Landing slogan, dark](docs/design/slogan/landing-slogan-dark.png)

### Surface

| Token | Use |
| --- | --- |
| `--sk-canvas` | The page floor |
| `--sk-surface` | Cards |
| `--sk-muted-surface` | Insets and secondary surfaces inside cards |
| `--sk-border` / `--sk-border-soft` | Default 1px edge / hairline between nav rows and stat cells |
| `--sk-chip-bg` / `--sk-chip-text` | The recessed track of a segmented control (`sk/SegmentedToggle.vue`), and the hover fill of a bare icon button |
| `--sk-nav-bg` / `--sk-nav-border` | The translucent sticky header, with `backdrop-blur-md` |

### Text

- **`--sk-ink`** — headings, body, and all data values (ID, model, vendor, IP, version, measurements). The one exception is `.sk-field-value` on a row card, which steps back so the card's own identifier leads.
- **`--sk-ink-muted`** — labels, captions, meta text. Never a value in a table: in dark mode it washes out next to full-ink columns.
- **`--sk-ink-subtle`** — disabled and de-emphasised text, and the track of a switch that is off.

### Semantic

- **`--sk-ok` / `--sk-warn` / `--sk-bad`** — healthy / degraded / down, for **marks**: dots, bars, strokes. Each has a `-soft` fill and a `-border` at 32% alpha, so a badge reads as a label and not a button.
- **`--sk-ok-ink` / `--sk-warn-ink` / `--sk-bad-ink`** — the same three as **text**, at least 4.5:1 on a card and on the `-soft` fill. NuxtUI's `success` / `warning` / `error` point here. Where one element draws both a dot and a label, each takes its own token.
- **`--sk-bad-tint`** — washes a whole row or card because something in it is bad, under the `-soft` badge that names it.
- **`--sk-bad-soft-hover`** — the `-soft` fill when a bad-state element is clickable (the outlier badge in `LotTable.vue`). Only `bad` has a hover value; add one for `ok` or `warn` when a clickable member exists, not before.
- **Error message lines** — `text-rose-600 dark:text-rose-400`, and only there.
- **`--sk-focus-ring`** — `outline: 2px solid; outline-offset: 2px` on `:focus-visible`, one ring for both selection families.

### Dark Field (SEM imagery only)

Real CD-SEM images are dark-field, so a simulated micrograph must not invert with the theme. `--sk-field` (canvas), `--sk-field-ink` (sidewall rim) and `--sk-field-core` (line top) are therefore declared in `:root` and **deliberately omitted from `.dark`**. Scope is exactly `magpixel/PatternSchematic.vue` and `magpixel/SemSimulation.vue`; captions and legends around the image stay on the normal tokens, and margin hatching over it is terracotta because the margin is a filter's result. `SemSimulation.vue` hard-codes the sRGB of these three because it interpolates between them in JS — change both together.

### Charts

ECharts paints to a canvas, where CSS variables and classes do not apply, so three modules restate the system for it. They are the only place raw color values are allowed; a page built outside the app asks the SKEWNONO maintainer for `chartPalette.ts` rather than picking its own.

- `utils/chartPalette.ts` — `SK_SCALE` for a measured value on a scale, `SK_SEQ` for a quantity with no good or bad end, `SK_STATE` for a verdict, `SK_SITE` for the identity of selected points. An ECharts-theme series color may also be used on the DOM marks of the same series, so one series keeps one color.
- `utils/chartType.ts` — `CHART_AXIS_LABEL` (mono 13px) and `CHART_LEGEND_LABEL`.
- `components/cdsem/comparison/healthTokens.ts` — the whole health-color mapping. A `null` verdict (no rule to judge by) is neutral grey, never green.

A failed or invalid reading is a state mark, never a low value on the scale. A band computed from measurements the user picked is a `그룹 기준 범위`, or a `고정 기준 범위` once a baseline is pinned — never 관리선 / UCL / LCL. A projection states how much variance it explains (or its stress) and what its axes are made of; an index layout says it is not the shape of the wafer. A selected mark takes an ink border. On the lab page a trend of a dozen tools is a scatter, no line is dashed, and BM and PM markers differ by color and width.

### NuxtUI Token Bridge

NuxtUI themes itself from its own tokens. Two pieces map those onto this system, so **a bare `<UCard>`, `<UButton>`, `<UInput>`, `<USelect>` or `<UTable>` is on-system with no classes at the call site**:

1. **`paper` ramp** (`--color-paper-50…950` in `main.css`) — a warm neutral ramp that `app.config.ts` assigns to NuxtUI's `primary` and `neutral`.
2. **Semantic bridge** (`main.css`) — `--ui-*` → `--sk-*`. It is declared outside `@layer` so it outranks NuxtUI's defaults, and in `:root` only: the `--sk-*` tokens already invert, so a `.dark` copy would be a bug.

Do not restate a themed default at the call site. A `bg-` / `text-` / `border-` / `rounded-` class on a NuxtUI component is either redundant or overriding the bridge, so the fix for a stray `border-zinc-200` or `text-zinc-900` is to delete it. Zinc is allowed in two places: table-row hover and the empty-state message.

## Typography

### Font Family

- **Spoqa Han Sans Neo** 400 / 500 / 700 (`--font-sans`) — all UI text, Hangul and Latin from one file per weight. It ships no 600; the 500 face declares `font-weight: 500 600`, so `font-semibold` renders as Medium.
- **Public Sans** — Latin fallback.
- **JetBrains Mono** (`--font-mono`) — every number and ID column, code, eyebrows. Always with `tabular-nums`.

All fonts are self-hosted woff2 in `frontend/public/fonts/`. No CDN, ever.

### Semantic type classes

Style type by *role*, not with ad-hoc `text-[…]` utilities. Each class bundles size, weight, family and color; spacing and layout stay as utilities at the call site.

| Class | Role | Size · weight · color |
| --- | --- | --- |
| `.sk-page-title` | Page title (`<h1>`) on a page without a meta bar | 30px · 700 · ink |
| `.sk-heading` | Card / section heading | 18px · 600 · ink |
| `.sk-title` | Compact panel title (dense dashboards) | 13px · 600 · ink |
| `.sk-body` | Descriptions, empty states, help | 14px · 400 · ink |
| `.sk-value` | A data **value** (table cell, stat text) | 12px · 500 · ink |
| `.sk-value-num` | A **numeric** value or ID | 12px · 500 · mono tabular · ink |
| `.sk-meta` | Supporting text (helper, timestamp, stat caption) | 12px · 400 · ink-muted |
| `.sk-label` | Field / column **label** (table headers) | 11px · 600 · ink-muted |
| `.sk-eyebrow` | Mono uppercase kicker above a title, never a table header | 10px · 600 · mono +0.06em · ink-muted |

- **A data value never renders below 12px.** `.sk-label` and `.sk-eyebrow` name things and are the only two tiers under 12px. If a value does not fit, the column is too narrow; if a label does not fit, shorten it.
- **Weight carries hierarchy, not color:** 400 body → 500 labels and buttons → 600 section titles → 700 page titles and big numbers. Step up one weight before reaching for a color.
- Korean header cells take `whitespace-nowrap`; Korean paragraphs take `leading-relaxed`.
- The landing slogan is the one display tier above `.sk-page-title`: `We Do Metrology` at `clamp(32px, 4vw, 44px)` · 500 under the company lockup at 20px. SK hynix's slogan typeface is not publicly distributed, so it is set in the system sans, `Do` is drawn as one orange stroke with the word kept as `sr-only`, and the butterfly symbol is not redrawn.

### The row-card tier

The classes above assume a real table, where a column header carries the field name. On screens where one record is one card (디바이스 통계, 디바이스 분석), every value carries its own inline label, so a larger set applies:

| Class | Role | Size · weight · color |
| --- | --- | --- |
| `.sk-card-id` | The identifier the card is about (`lot_cd`, `recipe_id`) | 18px · 700 · mono tabular · ink |
| `.sk-panel-title` | Title of a panel holding cards | 16px · 700 · ink |
| `.sk-card-desc` | Prose on a card — wraps, never truncated | 15px/1.45 · 400 · ink |
| `.sk-hint` | Short guidance beside a panel title | 14px · 400 · ink-muted |
| `.sk-field-value` | The number a field label points at | 14px · 500 · mono tabular · ink-muted |
| `.sk-field-label` | Inline label on a meta line | 13px · 400 · ink-subtle |
| `.sk-field-name` | A raw backend field name (`prod_catg_cd`), never a Korean label | 13px · 400 · mono · ink-subtle |
| `.sk-caption` | Footnote under a card stack | 13px/1.5 · 400 · ink-muted |

Nothing here goes below 13px. Emphasise the one number that matters at the call site (`font-semibold text-(--sk-ink)`), not with a new class. `.sk-badge` (24px tall, mono 13px; `.sk-badge-lg` 26px / 14px) is the tag beside a card headline: geometry only, the caller supplies the color.

## Layout

### Spacing System

4px base. Card padding is 16px (`p-4`), the rhythm between cards is 24px (`space-y-6`), control groups use 8–12px gaps. The lab page runs its result cards at 12px so the pairwise matrix stays on a 1080px screen.

### Grid & Container

The target is one screen: FHD, 1920×1080, with a mouse. Widths below `lg` (1024px) are not a target. Buttons aim for 40px tall, pills and chips for 32px or more.

| Width | Pages |
| --- | --- |
| 1280px (`max-w-7xl`) at most | Landing, 시스템 상태, App 정보 and admin pages (공지사항 and the admin forms are narrower), and every page built outside the app |
| 1440px | 장비간 스큐 관리 (`tttm.vue`), Recipe 비교 (`RecipeCompareView.vue`), Mag/Pixel 가이드 (`mag-pixel.vue`) |
| 1600px | 스큐보아 search (`skewvoir/SearchLanding.vue`) |
| Shell width | Every other e-beam and AFM page. `layouts/default.vue` owns the padding; the page carries no `max-w-*` and no `px-*` of its own |

A page moves to a wider row only by agreement. The header follows the page: shell width on e-beam and AFM routes, 1280px everywhere else (`nav/AppHeader.vue`).

- Beside a sidebar, the main pane takes `min-w-0`. Numbers never wrap; the table scrolls inside its card.
- `html { scrollbar-gutter: stable }` keeps centered content from shifting between pages.
- A wrapper that becomes a grid needs `grid-cols-1`: a bare `grid` has an `auto` track that grows to its widest child and pushes the page sideways.
- A breakpoint between Tailwind's own is written in rem (`min-[112.5rem]:`). In px it loses the cascade to `lg:`.

### One-screen pages

AFM 측정 상세 fits the window from `lg` up: the page is `h-full` over a `min-h-[760px]` floor, its cards share the height, and each card scrolls inside itself (`AfmCard fill`). Under the floor the shell scrolls. **The thing people come to see gets the middle and the most room** — there the measurement image, in full frame (`object-contain`, never cropped), with values and the height map beside it. What is said about an image stands under or beside it, never on it.

AFM 시계열 비교 fits the same way, with the rail rule below and one question per tab. **Each tab opens with its answer** (`AfmTrendAnswer`): one 16px sentence that states what was computed and never why, its basis in `sk-meta` beside it, the controls that change the view at its right end. Charts that must be read against each other share one x axis in one chart, stacked as lanes, with a rule through all of them where the tip changed.

AFM 측정 검색, 팁 모니터링, 가동 현황 and Recipe 현황 fit it too, over floors of 640–820px. On these pages the conditions, the order and the pick outlive the page (`useState` keyed by tool), so coming back from a measurement finds the list as it was left; and **a pick that a filter hides is let go of with the reason, never swapped for another**. A confirmation goes inside the bar it belongs to when a toast would cover that bar's own buttons.

### Pages that ask before they answer

**The rail rule.** On a list-plus-detail page, every control that changes *what is being analysed* lives in the rail, and the results column may only switch *which view of the same answer* it shows. A results column that re-filters the data is not list-plus-detail and goes back to one column; a filter that only narrows one table's own rows stays in that table. (One agreed exception: 미완료 · 무효 행 on AFM 시계열 비교 sits on the matrix it fills, though the 조사 묶음 export follows it; the file states the choice.) Members: Mag/Pixel 가이드 (392px rail), AFM 시계열 비교 (344px rail: block, statistic and column over the measurement list), AFM 측정 상세 (point rail, about 340px at FHD; the block, lap and measured column its cards read sit in the summary bar above all three columns).

**The scope-bar rule.** Where results mean nothing until the user has chosen, the choice is one full-width card *above* the results, its parts in the order the data flows: what to fetch, which tools, then the request. Members: 장비간 스큐 관리 (`ebeam/LabView.vue`) and H/W 관리 (장비 선택, gated on the model).

- **Gate the results.** Until the choice is made the results area is an `AppEmptyState` naming what is missing — never a skeleton, never a zeroed card.
- **Name the missing step.** Every part is mounted from the start, and one line says what is still missing. Only a control whose choices come from the answer (파라미터) waits for it.
- **Fold after the answer.** The card on 장비간 스큐 관리 folds to one line that states the conditions of the *answer*, not of the form. When the two differ it stays open and says so, and the results keep to the answer until the next request.
- **Never refuse a click silently.** 전체 해제 may leave zero tools; the results area answers with "2대 이상 고르세요".
- **Default only what is honest.** Within a chosen model the first tool may auto-select. A fold across every recipe or model that nobody chose may not.
- A subject picked from a chart is picked on the chart: clicking a dot on 장비 그룹 배치도 selects the tool, clicking it again clears it.

## Elevation & Depth

Material first, shadow rare: depth comes from the canvas → surface → muted-surface steps, not from shadows.

| Level | Treatment | Use |
| --- | --- | --- |
| Flat | No shadow, no border | Page body |
| Hairline | 1px `--sk-border-soft` | Dividers between nav rows and stat cells |
| Bordered | 1px `--sk-border` | Default card and input edge |
| Paper card | `.dashboard-surface` | Tables, stat cards, panels — the only shadow in the system |
| Accent trim | `.sk-nav-accent`, `.sk-fab-active` | Active nav underline; selected fab row |

NuxtUI's dialog and dropdown shadows stay on its defaults. The sticky header has no shadow. `.dashboard-bg-layer` is a fixed radial wash of the accent at 5–6%, one per page shell.

## Shapes

### Border Radius Scale

| Token | Value | Use |
| --- | --- | --- |
| `--sk-r-sidebar` | 6px | Fab sidebar cells, fine notices, status tags |
| `--sk-r-chip` | 8px | Filter chips, badges |
| `--sk-r-nav` | 10px | Nav pills, buttons, inputs |
| `--sk-r-card` | 14px | Cards, panels |

Nothing else, and no `rounded-full` — a status dot is the one exception.

NuxtUI derives every `rounded-*` utility from one base by fixed multipliers, so no base value can produce 6 / 8 / 10 / 14. `app.config.ts` therefore pins the scale per component, and hand-written markup uses the variables (`rounded-(--sk-r-card)`), never `rounded-lg` or `rounded-2xl`. **`.dashboard-surface` carries no radius**: a `<UCard>` gets 14px from the theme, a plain `<div>` must state `rounded-(--sk-r-card)` itself.

### Iconography & Imagery

No photography, no illustration. One icon set, **Lucide**, as `icon="i-lucide-<name>"`: `search`, `rotate-ccw` (reset), `download` (Excel), `info`, `settings`, `loader-circle` + `animate-spin` (loading), `star` / `star-off` (favorites), `arrow-up-narrow-wide` / `arrow-down-wide-narrow` / `arrow-up-down` (sort), `construction` (not built yet). One icon means one thing in the header.

## Components

### Selection Primitives

When a control has a selected state it is one of these three, not a `UButton`.

**`sk-nav-pill`** (`<SkNavPill>`) — NAVIGATE to a place: the feature tabs in the header, a tool or a page. It is a toggle button (`aria-pressed`), or a route link (`aria-current`) when given `to`.

**`sk-tab`** (`.sk-tabs` around `.sk-tab`, or `<SkNavPillGroup>` for a panel's own switch) — NAVIGATE within a place: sub-tabs, lenses, the items of one panel. The class reads its state from the markup, `aria-current="page"` on a link and `aria-selected` on a real tab, so there is no active class to keep in step.

**`sk-chip`** (`<SkChip>`) — FILTER: Fab, Category, Lot, Tech, Status. With `tone="ink"` it picks the one subject the page is about — the tool on H/W 관리, the measured column on AFM 측정 상세.

### Buttons (NuxtUI)

| Role | Component |
| --- | --- |
| The one action a panel exists for (데이터 요청, submit) | `UButton color="primary"` |
| Plain action (reset, export, close) | `UButton color="neutral"`, `outline` or `subtle` |
| Incidental action (info, settings) | `UButton color="neutral" variant="ghost"` |
| Destructive (revoke, delete) | `UButton color="error"` in `ghost` or `soft`, behind an explicit confirm (`AdminConfirmButton` on admin pages and 게시판) |

**Table downloads are `.xlsx`, always** — through `utils/xlsx.ts` (`downloadTable`, `downloadWorkbook`), with `Excel` in the label. Do not add a CSV button: CSV needs a BOM for Korean headers and turns `0012` into `12`. The clipboard copy stays TSV (`copyTableToClipboard`) and goes through `guardFormulaCell`.

**A trend on an admin page downloads both ways.** Its card header carries `ActivityExportButtons`: `Excel 다운로드` for the days behind the chart and `그림 저장` for the PNG, always visible, with the chart's hover button off (`disableDownload`). A ranking card has the first only, and its sheet holds every row, not the ten drawn.

### Cards & Containers

**`dashboard-surface`** — the card for tables, stats and panels. **`card`** — a plain `UCard` for ordinary groups; header is `flex items-center justify-between gap-3` with the title and a count badge.

**`meta-bar`** (`EbeamMetaBar`) — the one-line header that opens an e-beam or AFM page (스큐보아 search opens with its search card instead): mono eyebrow (`CD-SEM · R3`) over a Korean `<h1>` (20px · 700 when `flat`, 18px · 800 on the card), a `#toggle` slot, then stats, data freshness and `#actions` on the right.

- **Use `flat`.** No card: a 1px line under the title, the `.sk-tab` underline sitting on that line, stats as `label value`. No subtitle — a sentence that explains the page belongs in 소개. Pages without `flat` still show the older card with large stats and move over one at a time.

- **The title never changes when a tab does**; scope belongs in the eyebrow.
- The toggle slot holds NAVIGATE controls only.
- Stats that depend on a period or device stay in cards below, never flattened into the bar. The bar never filters: a count that narrows the list is a `<SkChip>` above the table.
- 디바이스 통계 puts its 장비 모델 row (`devstat/ToolFamilyNav.vue`) above the bar, the one exception to "first on the page": the model decides which screen this is.

**`service-card`** (`home/ServiceCard.vue`) — one card per service on the landing: a 38px icon tile, the name (16px · 600) and one muted line (13px) that truncates. Cards sit in a grid of 88px rows, three to a row once there are more than two services. A card with links of its own takes two rows, a single-link card one; a lone single-link card beside taller ones takes two as well, with an 열기 row at its foot. `utils/services.ts` lists the services, so a registered one gets its card without an edit; the page names only E-Beam and AFM, to fill in their links.

**`status-card`** (`home/StatusCard.vue`) — the summary of 시스템 상태 beside the slogan, two lines and as tall as the slogan. A data store gets a verdict; tools only get a count, because a few being off is normal and nothing here knows how many are not. A count that could not be read is a dash, never 0.

**`filter-bar` / `stat-bar`** — a `dashboard-surface` with `flex flex-wrap gap-3`; cells separate with `divide-x`, not borders, to avoid doubled edges.

### Navigation

**`top-nav`** (`nav/AppHeader.vue`) — sticky and translucent: logo, `feature-tabs`, then two labelled menus. The active tab is ink plus `.sk-nav-accent`.

**`feature-tabs`** (`nav/FeatureTabs.vue`) — 4–7 tabs per tool type; they scroll sideways rather than wrap.

**`header-menu`** (`nav/LabMenu.vue`, `nav/AccountMenu.vue`) — 실험실 and App 정보, never a row of unlabelled icons. Both draw from `utils/headerNav.ts`, which the feature tabs also read, so a page in a menu always keeps its tabs. A trigger takes the active nav pill (ink plus `.sk-nav-accent`) when the current page is inside it. The active row is a crimson left edge on `--sk-muted-surface`, and a hairline marks a change of kind inside a menu.

**`fab-sidebar`** (`nav/FabSidebar.vue`) — a rail (`w-52` ↔ `w-16`) with the 장비모델 list above the fab list. The active row is `.sk-fab-active`.

Two pill groups that answer different questions never share a line without a separator.

### Tables

**`data-table`** (`UTable`, cell classes from `utils/tableUi.ts` through `:ui` — `:meta` carries only `tr`) — sticky header on `--sk-surface`; sort icons with `aria-sort` (UTable adds it only to columns with `enableSorting: true`); numbers `font-mono tabular-nums text-right`, IDs `font-mono`, every value in ink. 1px borders and a row hover, nothing else. In a ranking the sorted column draws its own bar, scaled to the largest value of the whole list, so a search never stretches it and no second chart repeats the table. In a status column the normal state stays quiet (a dot and its word); only a problem gets a badge, a `--sk-bad-tint` row and the first place in the default order. A sort the user picks wins over that order. The empty state is a message in the `empty` prop or `#empty` slot; pagination sits in the card footer (`이전 / 페이지 N/M / 다음`). Where a detail view exists, the whole row is clickable. A table read row by row rather than scanned may run one step up, 14px cells under 12px headers (AFM 측정 포인트 표).

### Inputs & Forms

`<UInput icon="i-lucide-search">`, `<USelect>`, `<USelectMenu>` with no border, radius or focus classes — the theme supplies them. A short multi-select filter is a row of `sk-chip`s, not a dropdown.

**`switch`** (`<USwitch label="…">`) — turns one option on or off at once. The default `md` on a page's control row, `sm` or `xs` in a panel header. The track is `--sk-ink-subtle` when off and ink when on, from `app.config.ts`, so a call site passes no colors; a border tone would vanish on the canvas.

### Tags / Badges

**`badge-count`** — `<UBadge color="neutral" variant="subtle">`.

**`pill-on` / `pill-off`** — equipment status.

**`category-tag`** — a tag naming which *kind* a row is, where the kinds are peers and none is a status (`ebeam/rules/MemoryChip.vue`). Do not give each value a hue: the semantic colors carry a verdict and crimson is trim, which leaves one tint. A binary is **tinted vs plain** (`--sk-brand-soft` + `--sk-brand-ink` against `--sk-muted-surface` + `--sk-border` + `--sk-ink-muted`). Three or more values get no color at all — use the label, or a column of their own.

## Loading States

Loading is never hand-rolled: a page that fetches uses one of these four. There
are no skeletons or shimmers.

| Case | Use | Renders |
| --- | --- | --- |
| A panel that has not rendered yet | `<AppLoadingState>` (default `variant="block"`) | Own `dashboard-surface` card, indeterminate `UProgress`, centered title + optional `description` |
| A row *inside* a card that already exists | `<AppLoadingState variant="inline">` | `loader-circle` + `animate-spin` and the title on one centered line, no second surface |
| A page whose view `await`s its data in setup | `<AppAsyncBoundary title="…">` wrapping the view | A `<Suspense :timeout="0">` whose fallback is the block variant |
| The app shell, before the identity gate resolves | `app/spa-loading-template.html` | Full-viewport spinner + title; the only loading state outside Vue |

Rules:

- **Never nest surfaces.** `variant="inline"` exists because a block variant
  inside a `UCard` renders a card within a card. When the inline row *is* the
  top-level panel, pass `dashboard-surface rounded-(--sk-r-card)` to it instead.
- **Don't fight the padding.** The variants own their padding; pass sizing
  (`h-72`, `flex-1`) rather than a competing `py-*`, which is a specificity
  coin-flip. Tailwind v4 has no `!py-*` prefix escape hatch.
- **A page-level boundary is required whenever the view awaits.** Without it the
  suspension bubbles up to Nuxt's `<NuxtPage>` boundary and the router holds the
  *previous* page on screen with no feedback at all.
- Copy is Korean and ends in `~중입니다.`; match the wording between a view's
  first-load and refetch states so the two don't read as different events.
- Bare-spinner overlays on an image (gallery thumbnails, the lightbox, the
  evidence drawer) are deliberately **not** `AppLoadingState` — they carry no
  text and sit on a non-card surface.

## Voice & Accessibility

- UI copy is Korean; tokens, keys and backend field names stay English (`prod_catg_cd`).
- Page titles are nouns (`디바이스 통계`), buttons are verb forms (`Excel 다운로드`, not `다운로드`), empty states end `~없습니다.`, errors `~못했습니다.`, loading `~중입니다.`, help text `~입니다 / ~합니다.`
- `aria-pressed` on toggles, `aria-current` on links, `aria-selected` on tabs, `aria-disabled` with `disabled`, `aria-label` on icon-only buttons, `aria-sort` on sorted columns.
- Status always carries a text label, never color alone.
- Motion is `transition-colors duration-200`, `animate-spin` and `sk-pulse`. New animation handles `prefers-reduced-motion`.

## Changing This Document

This document changes first; `main.css` and `app.config.ts` follow in the same change. A token added, removed or retoned also changes the copy-paste block above, because teammates build from that block. State the new rule in the one section that owns it and delete the old one; the reason goes in the commit message.

## Known Gaps

Code that does not follow this document yet. Do not copy it.

- **Crimson used as a fill.** `chipClass(active)` (`utils/chipClass.ts`; grep `chipClass(` for its callers around 디바이스 통계) paints active filters crimson on `bg-white` / zinc instead of using `<SkChip>`. Also `CompareCart.vue`, `SavePresetDialog.vue`, `devstat/StepHeading.vue`, `skewvoir/workspace/LeftRail.vue`, `chat/ChatSidebar.vue`, `chat/ChatFeedbackControls.vue`.
- **The `info` color is NuxtUI's stock blue**, 3.24:1 as badge text on 배너 공지, and has no token.
- **Joined pill strips.** The switches inside the MDC, SCE and Sharpness panels and the 기간 row of the VeritySEM / Provision H/W page weld ink pills into one bordered strip. A view switch should be `.sk-tab`, a period a chip.
- **Zinc and off-scale corners.** `zinc-*` remains in 65 components and `rounded-2xl / 3xl / full` in 57, including `nav/FabSidebar.vue`, `endpoints.vue`, and `AppLoadingState`'s block variant (16px against a card's 14px). Deleting `rounded-2xl` is safe on a `<UCard>` only (§Shapes).
- **Raw status colors.** `rose` / `amber` / `emerald` survive where the `--sk-ok / warn / bad` families belong.
- **No `aria-sort` on the 디바이스 통계 table**, which sorts outside UTable.
- **Toolbar buttons are 28–32px tall**, under the 40px target.
- **English copy** on several pages: placeholders, chart titles, table headers, stat captions.
- **A browser `confirm()`.** API 토큰 revoke (`settings/ApiTokens.vue`) asks through the browser instead of a dialog of ours.
