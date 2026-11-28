---
name: Breathable Minimalism
colors:
  surface: '#f8f9ff'
  surface-dim: '#cbdbf5'
  surface-bright: '#f8f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#eff4ff'
  surface-container: '#e5eeff'
  surface-container-high: '#dce9ff'
  surface-container-highest: '#d3e4fe'
  on-surface: '#0b1c30'
  on-surface-variant: '#3e4947'
  inverse-surface: '#213145'
  inverse-on-surface: '#eaf1ff'
  outline: '#6e7977'
  outline-variant: '#bdc9c6'
  surface-tint: '#006a63'
  primary: '#005c55'
  on-primary: '#ffffff'
  primary-container: '#0f766e'
  on-primary-container: '#a3faef'
  inverse-primary: '#80d5cb'
  secondary: '#006b5f'
  on-secondary: '#ffffff'
  secondary-container: '#6df5e1'
  on-secondary-container: '#006f64'
  tertiary: '#445267'
  on-tertiary: '#ffffff'
  tertiary-container: '#5c6a80'
  on-tertiary-container: '#dfeaff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#9cf2e8'
  primary-fixed-dim: '#80d5cb'
  on-primary-fixed: '#00201d'
  on-primary-fixed-variant: '#00504a'
  secondary-fixed: '#71f8e4'
  secondary-fixed-dim: '#4fdbc8'
  on-secondary-fixed: '#00201c'
  on-secondary-fixed-variant: '#005048'
  tertiary-fixed: '#d5e3fd'
  tertiary-fixed-dim: '#b9c7e0'
  on-tertiary-fixed: '#0d1c2f'
  on-tertiary-fixed-variant: '#3a485c'
  background: '#f8f9ff'
  on-background: '#0b1c30'
  surface-variant: '#d3e4fe'
typography:
  display:
    fontFamily: Plus Jakarta Sans
    fontSize: 3.5rem
    fontWeight: '700'
    lineHeight: 4rem
    letterSpacing: -0.03em
  display-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 2.5rem
    fontWeight: '700'
    lineHeight: 3rem
    letterSpacing: -0.025em
  headline-lg:
    fontFamily: Plus Jakarta Sans
    fontSize: 2rem
    fontWeight: '700'
    lineHeight: 2.5rem
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Plus Jakarta Sans
    fontSize: 1.625rem
    fontWeight: '700'
    lineHeight: 2.125rem
    letterSpacing: -0.015em
  headline-md:
    fontFamily: Plus Jakarta Sans
    fontSize: 1.375rem
    fontWeight: '600'
    lineHeight: 1.875rem
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: Plus Jakarta Sans
    fontSize: 1.125rem
    fontWeight: '600'
    lineHeight: 1.625rem
    letterSpacing: -0.01em
  body-lg:
    fontFamily: Inter
    fontSize: 1.125rem
    fontWeight: '400'
    lineHeight: 1.75rem
    letterSpacing: -0.01em
  body-md:
    fontFamily: Inter
    fontSize: 1rem
    fontWeight: '400'
    lineHeight: 1.5rem
    letterSpacing: 0em
  body-sm:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: '400'
    lineHeight: 1.25rem
    letterSpacing: 0em
  label-lg:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: '600'
    lineHeight: 1.25rem
    letterSpacing: 0.01em
  label-md:
    fontFamily: Inter
    fontSize: 0.75rem
    fontWeight: '600'
    lineHeight: 1rem
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 0.6875rem
    fontWeight: '500'
    lineHeight: 0.875rem
    letterSpacing: 0.03em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-tablet: 1.5rem
  gutter-desktop: 2rem
  margin: 1rem
  margin-tablet: 2rem
  margin-desktop: 3rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.5rem
---

## Brand & Style

This design system expresses pure environmental clarity, empathetic guidance, and life-saving utility. Built for families, vulnerable populations, and civic communities confronting winter smog and acute urban air pollution, the interface functions as an ambient, calming sanctuary rather than an alarming dashboard. 

The aesthetic is "Breathable Minimalism"—a philosophy grounded in generous negative space, crisp physical legibility, and atmospheric weightlessness. By pairing structured clinical clarity with natural deep teal hues and organic, protective forms, the UI transforms intimidating environmental sensor telemetry into actionable, reassuring GenAI foresight. The visual language conveys immediate safety, grounded authority, and frictionless readability under high stress or low-light winter conditions.

## Colors

The palette balances airy, atmospheric freshness with resolute contrast to ensure compliance with WCAG AAA accessibility standards across varying visibility conditions.

### Palette Construction
- **Primary & Supporting Teals:** The anchor tone is Deep Forest Teal (`#0F766E`), reinforced by Deep Teal Shade (`#115E59`) for active touch states and focus indicators, Lighter Mint Teal (`#14B8A6`) for accents and telemetry graphics, and a Soft Mint Tint (`#F0FDFA`) for ambient highlight containers and selected states.
- **Canvas & Surface Architecture:** Base app canvas rests on Soft Slate-White (`#F8FAFC`). Interactive cards and elevateable surfaces use pure White (`#FFFFFF`). Structural division is maintained via hairline outlines in Crisp Slate Border (`#E2E8F0`).
- **Text & Content Hierarchy:** Text adheres to strict slate steps: `#0F172A` (Primary Headline/Body for absolute contrast), `#334155` (Secondary guidance and metadata), and `#64748B` (Muted labels and static placeholders).

### Semantic AQI Status Tiers
Air quality data requires immediate cognitive recognition using a dual-state badge system (solid tone for indicators/text paired with 8%–12% low-saturation tinted backings):
- **Good (0–50 AQI):** Emerald `#10B981` on `#ECFDF5`
- **Moderate (51–100 AQI):** Amber `#F59E0B` on `#FFFBEB`
- **Unhealthy / Poor (101–200 AQI):** Warm Orange `#F97316` on `#FFF7ED`
- **Severe / Hazardous (201+ AQI):** Crimson `#EF4444` on `#FEF2F2`

## Typography

The typography pairs the open, welcoming geometry of Plus Jakarta Sans for titles and environmental readings with the neutral, analytical precision of Inter for data metrics and continuous GenAI guidance.

- **Scale and Legibility:** Numerical AQI reads leverage the `display` and `display-mobile` definitions to anchor dashboards immediately. Metrics must never truncate; layout cards adapt dynamically around display indices.
- **Micro-Copy & Accessibility:** All analytical labels (`label-md`, `label-sm`) default to Medium or Semi-Bold weights with extended letter-spacing to prevent ink-trapping and ensure effortless parsing on outdoor mobile displays under glare.

## Layout & Spacing

The layout embraces a fluid-column structural grid paired with fixed rhythm bounds to sustain the airy "breathable" atmosphere. 

- **Grid Model:** A 4-column structure drives mobile screens (`margin: 1rem`, `gutter: 1rem`), expanding to an 8-column layout on tablets (`margin: 2rem`, `gutter: 1.5rem`), and settling on a 12-column layout capped at a maximum width of `1280px` on desktop viewports (`margin: 3rem`, `gutter: 2rem`).
- **Rhythm & Safe Insets:** Component clusters adhere strictly to an 8-point geometric scale. High-density data points (PM2.5, PM10, Humidity, Ozone) must use `space-sm` internal padding, while diagnostic advisory cards mandate `space-lg` to create clear visual separation between analytical readings and lifestyle advice.

## Elevation & Depth

Spatial layering relies on a hybrid of crisp hairline borders and ultra-diffused, ambient drop shadows. Heavy blurs and skeuomorphic bevels are eliminated in favor of clean, cloud-like buoyancy.

- **Surface Layer 0 (Canvas):** Base background tone `#F8FAFC`, flat with zero elevation.
- **Surface Layer 1 (Resting Cards & Navigation):** Solid white surface (`#FFFFFF`) bound by a 1px uniform structural border (`#E2E8F0`) and softened with an ambient shadow: `box-shadow: 0 1px 3px 0 rgba(15, 23, 42, 0.04), 0 8px 24px -4px rgba(15, 23, 42, 0.03)`.
- **Surface Layer 2 (Interactive Floating Elements, Flyouts, Popovers):** Elevated contextual cards, search inputs, and dropdown panels use an amplified ambient shadow tinted with slate: `box-shadow: 0 4px 6px -1px rgba(15, 23, 42, 0.04), 0 16px 32px -6px rgba(15, 23, 42, 0.06)`.
- **Surface Layer 3 (Critical Modals & Emergency Smog Advisories):** Urgent interventions, inhaler reminders, and safe-route maps feature a sharp outline and high-diffusion shadow: `box-shadow: 0 20px 40px -12px rgba(15, 23, 42, 0.12)`.

## Shapes

The design system employs a refined rounded language (`roundedness: 2`, matching base `0.5rem / 8px`, `rounded-lg: 1rem / 16px`, and `rounded-xl: 1.5rem / 24px`).

- **Base Cards & Surfaces:** Standard dashboard tiles, GenAI conversational blocks, and metric containers leverage `rounded-lg` (16px) to communicate gentleness, modern ergonomics, and safety.
- **Controls & Micro-Elements:** Buttons, inputs, and interactive chips use either `rounded` (8px) for structured tooling or full pill shapes (`9999px`) for contextual quick-filters and status tags.
- **Severe Hazard Alerts:** Alert surfaces drop corner radii to `rounded` (8px) to introduce subtle angular tension, signaling urgent awareness without disrupting design cohesion.

## Components

### Buttons
- **Primary:** Deep Forest Teal background (`#0F766E`), white text (`#FFFFFF`), `rounded` (8px) or pill geometry, minimum touch target of 44px. Hover state shifts to `#115E59`. Active focus triggers an offset ring of 2px (`#14B8A6`).
- **Secondary:** Surface white background (`#FFFFFF`), border 1px solid `#E2E8F0`, text `#0F172A`. Hover shifts background to `#F8FAFC`.
- **Tertiary / Ghost:** No border, transparent background, text `#0F766E` (`label-lg`). Hover applies `#F0FDFA`.

### AQI Status Chips & Badges
- Pill-shaped (`rounded-full`), padding `0.25rem 0.75rem`.
- Font: `label-md` (Inter Semi-Bold).
- Dynamic pairing: Text and iconography utilize the primary tier color (e.g., `#EF4444` for Hazardous), placed atop a non-distracting background tint (`#FEF2F2`) with an optional 1px border matching 20% alpha of the primary stroke.

### AI Assistant Chat & Insight Cards
- Conversational output containers render in pure white with a vertical left accent stroke (3px) in `#14B8A6`.
- Internal spacing uses `space-md` (16px) with an ambient mint chip reading `"ClearBreath GenAI Insight"` set in `label-sm`.

### Input Fields & Search Bars
- Background `#FFFFFF`, border 1px solid `#E2E8F0`, height 48px, inner padding `0.75rem 1rem`, corner radius `rounded` (8px).
- Placeholder text in `#64748B`. Focus transitions border to `#0F766E` with a soft outline `0 0 0 3px rgba(20, 184, 166, 0.15)`.

### Checkboxes & Radio Buttons
- 20px x 20px control target. Checked state fills `#0F766E` with a crisp white tick/indicator.
- Unchecked state features an `#E2E8F0` border and pure `#FFFFFF` fill. Focus rings mirror standard input fields.

### Environmental Sensor Metric Cards
- White background (`#FFFFFF`), border 1px solid `#E2E8F0`, corner radius `rounded-lg` (16px), inner padding `space-md` (16px).
- Clear internal layout: Category label (`label-sm`, `#64748B`) top-left, primary numerical metric (`headline-lg`, `#0F172A`) centered or bottom-left, comparative trajectory indicator (e.g., `+12% vs last hr`) set in `body-sm` using the appropriate semantic color.