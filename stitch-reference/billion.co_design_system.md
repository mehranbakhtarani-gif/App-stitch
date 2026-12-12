---
name: "Billion.co — Spatial Dark ERP"
description: "Dark spatial glassmorphism design system for Billion.co, a Persian (RTL) enterprise accounting and ERP platform."
---

## Overview

Billion.co is an enterprise accounting and ERP command center designed for Iranian CFOs, financial controllers, and treasury teams. The interface embodies a frosted spatial OS aesthetic with **Dark Mode** as the default polarity (deep midnight obsidian and slate-blue atmospheric depth behind smoked, translucent glass panels) paired with full **Light Mode** support (crisp daylight frosted glass over `#F8F9FF` atmospheric surfaces) toggled via `.dark` on `<html>`. Every surface, chart, and tabular figure is engineered for calm, high-precision financial clarity in strict Right-to-Left (`dir="rtl"`) Persian layout.

## Colors

The palette anchors on a deep midnight obsidian canvas (`#0B131E` to `#132030`) layered with smoked glass containers (`#121C2A` at 65% opacity) and illuminated by crisp ice-cyan (`#67E8F9` / `#38BDF8`) for active states, telemetry highlights, and primary actions. Soft emerald (`#34D399`) communicates positive financial trends and balanced ledgers, while warm amber-coral (`#F59E0B` / `#FB7185`) flags upcoming or overdue cheques. Pure crisp white (`#F8FAFC`) carries primary tabular figures, paired with muted cool-gray (`#94A3B8`) for labels.

```yaml
colors:
  ice-cyan: "#67E8F9"
  sky-accent: "#38BDF8"
  emerald: "#34D399"
  amber-warn: "#F59E0B"
  coral-alert: "#FB7185"
  obsidian: "#0B131E"
  slate-backdrop: "#132030"
  glass-surface: "#121C2A"
  crisp-white: "#F8FAFC"
  cool-gray: "#94A3B8"
  light:
    primary: "#00668A"
    on-primary: "#FFFFFF"
    primary-container: "#38BDF8"
    on-primary-container: "#004965"
    secondary: "#42617C"
    on-secondary: "#FFFFFF"
    secondary-container: "#BDDEFD"
    on-secondary-container: "#43627D"
    tertiary: "#855300"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#F1A02B"
    on-tertiary-container: "#613B00"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    success: "#047857"
    warning: "#92400E"
    background: "#F8F9FF"
    on-background: "#141C27"
    surface: "#F8F9FF"
    surface-container-low: "#EFF3FF"
    surface-container: "#E7EEFE"
    surface-container-high: "#E1E8F9"
    surface-container-highest: "#DBE3F3"
    on-surface: "#141C27"
    on-surface-variant: "#3E484F"
    outline: "#6E7980"
    outline-variant: "#BDC8D1"
  dark:
    primary: "#67E8F9"
    on-primary: "#00354A"
    primary-container: "#38BDF8"
    on-primary-container: "#002B3D"
    secondary: "#AACAE9"
    on-secondary: "#0F334C"
    secondary-container: "#294A64"
    on-secondary-container: "#CCE5FF"
    tertiary: "#FFC176"
    on-tertiary: "#472A00"
    tertiary-container: "#F1A02B"
    on-tertiary-container: "#3B2200"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#0B131E"
    on-background: "#F8FAFC"
    surface: "#0B131E"
    surface-container-lowest: "#070F19"
    surface-container-low: "#121C2A"
    surface-container: "#162233"
    surface-container-high: "#1D2C40"
    surface-container-highest: "#26374E"
    on-surface: "#F8FAFC"
    on-surface-variant: "#94A3B8"
    outline: "#64748B"
    outline-variant: "#334155"
```

## Typography

All Persian and Latin UI copy uses **Vazirmatn**, a clean geometric sans-serif with balanced Persian letterforms and crisp tabular numerals (`tabular-nums`). **Source Code Pro** is reserved for document hashes, voucher codes, or technical identifiers where monospace alignment is required. Set `dir="rtl"` and `lang="fa"` on `<html>`.

```yaml
typography:
  display-lg:
    fontFamily: "Vazirmatn"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Vazirmatn"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Vazirmatn"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
  headline-md:
    fontFamily: "Vazirmatn"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
  title-md:
    fontFamily: "Vazirmatn"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
  body-md:
    fontFamily: "Vazirmatn"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
  body-sm:
    fontFamily: "Vazirmatn"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
  label-lg:
    fontFamily: "Vazirmatn"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 18px
  label-sm:
    fontFamily: "Vazirmatn"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
```

## Layout & Spacing

Every desktop and mobile screen locks onto a **subtle, invisible `8px` structural alignment grid** (paired with `48px` macro guide intervals) so all headers, bento cards, navigation rails, and bottom docks share exact spatial cadence:

- **Desktop (`>= 1024px`):** 12-column asymmetric spatial bento grid (`1440px` max-width container, `20px` outer padding, `16px` grid gutters) paired with a detached floating top header bar and a `96px` right-hand vertical icon-and-label navigation rail (`dir="rtl"`).
- **Mobile (`< 1024px`):** Single-column and 2×2 bento subgrids (`390px` base viewport, `12px` outer padding, `12px` grid gutters, `96px` bottom clearance above the floating 5-item navigation dock).
- **Padding Hierarchy:** Outer shell (`20px` desktop / `12px` mobile) → Primary glass panels (`16px`–`20px`) → Nested subcards (`12px`) → Pills and chips (`8px`–`12px` horizontal, `4px` vertical). All spacing adheres strictly to the `4px` / `8px` base rhythm.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  2xl: 24px
  3xl: 32px
```

## Elevation & Depth

Hierarchy is established through **spatial glassmorphism**: translucent frosted panels floating above a dynamically adaptive atmospheric backdrop—deep midnight obsidian (`#0B131E` to `#132030`) in Dark Mode and soft frosted light-gray (`#F8F9FF` to `#E7EEFE`) in Light Mode—with smooth `280ms` polarity transitions, subtle cyan and emerald luminous ambient light corridors bridging screens on the canvas, and a `48px` architectural grid. Every glass container carries a razor-thin `1px` luminous inner border (`rgba(255, 255, 255, 0.12)` in dark, `rgba(255, 255, 255, 0.95)` specular rim in light) and soft ambient drop shadows. Active cards, selected list rows, and active navigation pills feature **adaptive glowing borders**: luminous ice-cyan (`#67E8F9`, `0 0 26px rgba(103, 232, 249, 0.32)`) in Dark Mode and vibrant electric blue (`#0284C7`, `0 0 22px rgba(2, 132, 199, 0.30)`) in Light Mode, maintaining crisp visual hierarchy and high contrast across both themes.

## Shapes

Containers use generous spatial curvature: `24px` (`xl`) for primary bento glass cards and floating navigation capsules, `16px` (`lg`) for nested 2x2 sub-cards and quick-peek popovers, `12px` (`md`) for action buttons and inputs, and `9999px` (`full`) for status pills, search bars, and capsule bar chart tops.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are crisp, tactile, and GPU-composited (`transform`, `opacity`, `box-shadow`, and `border-color` only). Interactive buttons, pills, dock items, and clickable glass cards respond with a gentle luminous lift (`translateY(-1px) scale(1.012)` with heightened specular rim and cyan depth glow) on hover, a soft tactile press (`scale(0.975)`) on active click/tap, and an ice-cyan focus ring on keyboard navigation, completing in `150ms–180ms` using `cubic-bezier(0.2, 0, 0, 1)`. Popover cards and sheets enter in `220ms` with a subtle deceleration curve.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Copy is concise, authoritative, and written in natural, modern Persian financial terminology:
- **Currency & Numerals:** Use Persian digits (`۰۱۲۳۴۵۶۷۸۹`) with `tabular-nums` for all Rial/Toman amounts, invoice IDs, and Jalali dates (`۱۴۰۵`).
- **Status Labels:** Keep status pills to 2–3 words (`رو به رشد`, `در جریان`, `تراز`, `همگام‌سازی آفلاین فعال`).
- **Action Verbs:** Direct, outcome-oriented Persian verbs (`تایید و صدور سند`, `مشاهده همه`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
