---
name: Vendora
description: A calm, fast multi-vendor storefront template where products, prices and trust signals do the talking.
colors:
  paper: "#eff1f4"
  surface: "#ffffff"
  sunk: "#e7eaef"
  ink: "#11151b"
  ink-2: "#333a44"
  muted: "#59626e"
  line: "#dde1e7"
  line-strong: "#c3cad3"
  field: "#7d8693"
  brand-50: "#fff3ec"
  brand-100: "#ffe3d3"
  brand-500: "#e0541b"
  brand-600: "#c2410c"
  brand-700: "#9a330a"
  good: "#157a3c"
  star: "#e19a0c"
typography:
  display:
    fontFamily: "Bricolage Grotesque, Hanken Grotesk, ui-sans-serif, sans-serif"
    fontWeight: 700
    letterSpacing: "-0.02em"
    lineHeight: 1.05
  body:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Hanken Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.3
rounded:
  inner: "10px"
  surface-flush: "16px"
  surface: "26px"
spacing:
  pad: "16px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.inner}"
    height: "40px"
  button-brand:
    backgroundColor: "{colors.brand-600}"
    textColor: "{colors.surface}"
    rounded: "{rounded.inner}"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.inner}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.inner}"
    padding: "10px 14px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.surface}"
    padding: "{spacing.pad}"
---

# Design System: Vendora

## Overview

**Creative North Star: "The Quiet Counter"**

Vendora is the shop counter after the crowd has gone: clean, well lit, everything within reach. Product photography is the loudest thing on any page; chrome recedes into cool grey and white so white-background packshots read as crisp objects. One warm accent (a burnt orange) marks the few moments that move money or commitment: buy, pay, sell.

The system is built to be rebranded. Every colour, radius and font is a token, and page structure never depends on a particular hue. Trust is shown, not decorated: real prices, real stock, "Verified purchase" only where a paid order exists.

**Key Characteristics:**
- Cool neutral ground, white surfaces, a single warm accent used sparingly.
- Concentric corners: every nested control shares its card's corner centre.
- Dense but calm grids that fill the viewport at every width (2 to 6 columns by container query).
- Display type only for page and section headings; everything else is the UI sans.

## Colors

Cool neutrals carry the page; burnt orange is reserved for commitment.

### Primary
- **Counter Orange** (#c2410c, `brand-600`): primary purchase and payment actions, active links in the seller and admin surfaces, selection highlights (via `brand-100`). Holds 5.1:1 with white text.
- **Ember** (#e0541b, `brand-500`): focus rings and input focus borders only.

### Neutral
- **Paper** (#eff1f4): the page ground.
- **Surface** (#ffffff): cards, menus, inputs.
- **Sunk** (#e7eaef): wells inside surfaces (image backdrops, segmented controls).
- **Ink** (#11151b) and **Ink 2** (#333a44): headings and body text.
- **Muted** (#59626e): secondary text; 5.5:1 on paper.
- **Line** (#dde1e7) and **Line Strong** (#c3cad3): decorative dividers and card borders.
- **Field** (#7d8693): borders of form controls, which must reach 3:1.

### Semantic
- **Good** (#157a3c): in-stock, savings, success.
- **Star** (#e19a0c): rating stars only.

**The One Warm Thing Rule.** Burnt orange appears on at most one control per view region. If two things are orange, one of them is wrong.

## Typography

**Display:** Bricolage Grotesque (self-hosted, 500–800), tight tracking (-0.02em). **UI and body:** Hanken Grotesk (self-hosted, 300–800) at a 15px base. Numbers use tabular figures (`.tabular`) wherever they line up: prices, counts, totals.

### Hierarchy
- **Display** (700, 32–56px, line-height ~1.05): page titles and the home hero only.
- **Headline** (700, 20–24px display face): section headers such as "Ratings & reviews" and rails.
- **Title** (500–600, 14–16px): product card names (two-line clamp), table headers.
- **Body** (400, 15px, 1.5): descriptions and reviews, 65–75ch measure.
- **Label** (600, 12px): facet group labels, badges, metadata.

## Layout

Content lives in `.container-x` (max 1440px; 16/24/32px gutters at mobile/sm/lg). Product grids use container queries (`.product-grid`, `.product-rail`) to go from 2 to 6 columns, so cards always fill the row. Listing pages are a 220px facet rail plus content on `lg`, collapsing to category chips and a Filters disclosure below it. Space follows a 4px grid; groups sit tight (8–12px) and sections are separated by 40–64px.

## Elevation & Depth

Mostly flat, with tonal layering (paper → surface → sunk). Shadows only signal that something floats or responds:

- **pill** (`0 1px 2px rgb(17 21 27 / .12)`): the selected segment in segmented controls and active nav items.
- **lift** (`0 8px 24px -10px rgb(17 21 27 / .22)`): product card hover.
- **pop** (`0 16px 40px -14px rgb(17 21 27 / .3)`): dropdown menus.

## Shapes

**The Concentric Rule.** A padded surface's radius is `--r-inner + --pad` (default 10 + 16 = 26px). Buttons, inputs and inset images use `--r-inner`, so their corners are concentric with the card's. Padding variants (`.pad-2`…`.pad-8`) recompute the outer radius automatically. Edge-to-edge surfaces (tables, media) use `--r-surface-flush` (16px). Borders are 1px; no one-sided accent bars.

## Components

- **Buttons:** confident, rectangular-soft. Variants: primary (ink), brand (orange, checkout and pay only), secondary (white with border), ghost, danger. Hover changes colour only, never size or position. While pending they keep their width and overlay a spinner.
- **Inputs:** white, `field` border, ink-2 border on hover, ember border plus a soft ring on focus, a red border and message on error.
- **Cards:** `.surface`, 1px line border; product cards lift on hover.
- **Badges:** small tinted pills keyed to status (green, blue, amber, red, ink, brand).
- **Stars:** an authored SVG star row clipped to the exact rating, never font glyphs.
- **Menus:** native `<details>` disclosures, closed on outside click, Escape and route change.

## Do's and Don'ts

### Do:
- **Do** put new colours in `@theme` tokens first; components reference tokens, not hex.
- **Do** derive nested radii from `--r-inner` and `--pad`.
- **Do** use `field` for any form control border.
- **Do** show prices in INR with tabular figures, GST-inclusive, as the server computed them.

### Don't:
- **Don't** use cream or beige grounds, purple accents, gradient text or glass effects.
- **Don't** add a second accent colour for decoration.
- **Don't** fabricate testimonials, press logos, metrics or review counts.
- **Don't** use emoji or Unicode glyphs as icons; use `components/icons.tsx`.
