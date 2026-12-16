# HabitFlow Multi-Material Theme & UI/UX Design System

**Status:** Validated Design Specification (Web + Android Mobile Parity)  
**Scope:** Full overhaul across Web (`apps/web`) and Android Mobile (`apps/mobile`), backed by shared tokens in `@habitflow/ui-tokens` (`packages/ui-tokens`) and persistence in `@habitflow/controllers` (`packages/controllers`)  
**Date:** 2026-12-16  

---

## 1. Understanding Summary

- **What is being built:** A next-generation **Multi-Material Theme & UI/UX Design System** for HabitFlow Web (`apps/web`), backed by an expanded `@habitflow/ui-tokens` catalog, featuring **4 flagship Material Styles** (*Liquid Glass*, *Frosted Glass / Aurora*, *Material 3 Expressive*, *Precision Craft*), **10 OKLCH Color Palettes** (6 refined existing + 4 new showcase palettes), **8 curated 1-click Signature Themes**, crafted **Light & Dark Mode** variants, a **Layered Role Tier + Domain Signature** identity system across every card and UI primitive, an interactive **Settings Theme Studio**, and a **Header Quick Theme Picker**.
- **Why it exists:** HabitFlow currently swaps only flat color variables — every theme shares the same flat card surfaces, radii, and uniform widget chrome. This overhaul makes HabitFlow look genuinely spectacular, tactile, and bespoke in both Dark and Light modes, where every card and component feels purposeful and distinct.
- **Who it is for:** Daily HabitFlow users on desktop and mobile web who want an ultra-premium, joyful, fast personal Life-OS they can personalize effortlessly from Settings or the Header.
- **Key Constraints & Non-Functional Requirements:**
  - **Performance (60fps+ Smart Glass Budget):** Real GPU `backdrop-filter` is strictly limited to floating chrome (Header, MobileNav, Modals, Popovers, Quick Capture, Floating AI Coach — max 2–4 simultaneous active layers). Scrolling content cards use GPU-cheap layered translucent/satin fills, specular rim highlights, and static CSS ambient canvas meshes (zero JS animation loops). Zero-FOUC load via the `beforeInteractive` init script in `apps/web/src/app/layout.tsx`.
  - **Accessibility & Contrast:** Minimum WCAG AA contrast (4.5:1 text / 3:1 interactive controls) in both Light & Dark modes across all 4 Material Styles × 10 palettes, plus automatic `@media (prefers-reduced-transparency: reduce)` and `@media (prefers-reduced-motion: reduce)` fallbacks and a manual Settings performance/effects toggle.
- **Cross-App Compatibility:** `@habitflow/ui-tokens` serves both `apps/web` (OKLCH CSS custom properties) and `apps/mobile` (`oklchToHex` via `resolveNativeTheme`), while `packages/controllers` persists `themeId`, `designStyle`, `accentId`, `mode`, and `reducedEffects` cleanly.
- **Explicit Non-Goals:**
  - No Supabase database schema migrations or backend API changes (appearance preferences remain instant client-side `localStorage` on web with zero-FOUC hydration and SQLite/Async KV on mobile).
  - No functional or business-logic changes to Habits, Finance, Fitness, Tasks, Goals, or Analytics calculations — pure UI/UX, theming, and visual craft.

---

## 2. Explicit Assumptions

1. **Default Theme for Fresh Users:** Brand-new sessions default to **Liquid Glacier** (`liquid-glass` + `glacier-prism`), while preserving any existing user's saved `localStorage` color palette and light/dark choice (and upgrading their material style to `liquid-glass` unless overridden).
2. **Typography:** Keep HabitFlow's `Geist` + `Geist Mono` fonts (zero layout shift via `next/font/google`) and sharpen typographic hierarchy (`tabular-nums` for finance/metrics, refined display tracking, uppercase micro-labels) rather than adding heavy extra font families.
3. **Mobile Web (`< 768px`):** Replace the blanket `* { backdrop-filter: none !important }` rule in `apps/web/src/app/styles/utilities.css` with targeted chrome-only blur (`blur(12px)`) on `Header`, `MobileNav`, and modals so mobile web achieves the real Liquid/Frosted feel without scrolling lag.
4. **Persistence:** Appearance state continues using `localStorage` keys + synchronous `beforeInteractive` DOM hydration with zero database migrations.

---

## 3. Decision Log

| # | Decision | Alternatives Considered | Rationale |
|---|---|---|---|
| 1 | Web-first overhaul (`apps/web`), keep `@habitflow/ui-tokens` synced for `apps/mobile` | Full native Android parity; Web-only disconnected | Delivers max visual craft on Web while keeping monorepo tokens unified and mobile build green |
| 2 | Hybrid: 1-click Signature Themes + independent Material / Palette / Accent axes | Pure all-in-one locked themes; Pure raw axes only | Instant art-directed perfection in one click + full mix-and-match freedom |
| 3 | 4 Flagship Material Styles (*Liquid Glass, Frosted Aurora, Material 3 Expressive, Precision Craft*) | 5 styles (+Editorial); 3 styles + legacy flat | Deeply crafts every style in Light & Dark without diluting quality |
| 4 | Layered Role Tiers + 7 Domain Signatures (Balanced Luxury) | Bold micro-textured diversity; Quiet neutral only | Distinct per-card & per-module identity with guaranteed readability |
| 5 | 10 OKLCH Palettes (6 refined existing + 4 new showcase palettes) + 8 Signature Presets | Keep 6 only; Replace all 6 | Preserves user familiarity while unlocking palettes tuned for Liquid, Frost & M3 |
| 6 | Smart 60fps Glass Budget (blur on floating chrome only, GPU-free satin/specular on scrolling cards) | Desktop card blur; Zero-blur everywhere | Real glass feel on desktop + mobile web at locked 60fps+ |
| 7 | Interactive Settings Theme Studio + Header Quick Theme Picker | Settings-only studio; Minimal settings update | Makes theme discovery effortless and rewarding from any screen |
| 8 | Full App Sweep across all main feature pages | Core pages only; Shared primitives only | Ensures consistent, bespoke card identity across the whole Life-OS |
| 9 | CSS-First Multi-Axis Token Engine (`data-style` / `data-theme` / `data-surface` / `data-domain`) | React context variant branching; Per-theme DOM rewrites | O(1) zero-re-render theme switches, SSR/FOUC-safe, low maintenance |

---

## 4. Architecture & Token Specification (Approach A — CSS-First Multi-Axis Material Token Engine)

### 4.1 Single Source of Truth
- Eliminate the current theme catalog duplication between `packages/ui-tokens/src/themes.ts` and `apps/web/src/lib/themes.ts` by making `@habitflow/ui-tokens` the canonical source of truth and re-exporting from `apps/web/src/lib/themes.ts`.
- Extend `ThemeTokenMap` cleanly (while keeping all existing keys and `resolveNativeTheme` hex conversion intact for `apps/mobile`) with:
  - **5 Tonal Surface Container Tokens** (for Material 3 Expressive & layered depth): `surfaceLowest`, `surfaceLow`, `surfaceContainer`, `surfaceHigh`, `surfaceHighest`.
  - **2 Ambient Mesh Hues** (for Liquid Glass & Frosted Aurora canvas washes): `meshPrimary`, `meshSecondary`.

### 4.2 Root DOM Attributes (`<html>`)
`ThemeProvider` and the `beforeInteractive` script in `apps/web/src/app/layout.tsx` apply lightweight attributes directly on `document.documentElement` for O(1) zero-re-render CSS switching:
- Brightness class: `.light` | `.dark` (resolved from `light` | `dark` | `system`)
- Color Palette: `data-theme="<color-theme-id>"`
- Material Style: `data-style="liquid-glass" | "frosted-aurora" | "material-expressive" | "precision-craft"`
- Accent Override: `data-accent="<accent-override-id>"` (removed when set to `'theme'`)
- Effects Mode: `data-effects="reduced"` (when reduced glass/motion effects toggle is enabled)

### 4.3 The 10 OKLCH Color Palettes (Light & Dark Modes)
**6 Refined Existing Palettes:**
1. `obsidian-mint` — Fintech calm · Graphite & Mint
2. `warm-stone-forest` — Editorial paper · Espresso & Pine
3. `monochrome-cobalt` — Pitch zinc · Ink & Electric Blue
4. `nordic-amber` — Cool mist · Slate & Burnished Gold
5. `sandstone-terracotta` — Soft linen · Umber & Clay
6. `deep-sea-cyan` — Ice white · Abyssal Navy & Cyan

**4 New Showcase Palettes:**
7. `glacier-prism` — Crystal ice-alabaster light / midnight sapphire dark, luminous sky-azure primary, silver-mist rim tones *(tuned for Apple Liquid Glass)*
8. `velvet-aurora` — Soft pearl-lavender light / deep cosmic-indigo dark, electric violet + cyan aurora accents *(tuned for Frosted Glass Aurora)*
9. `botanical-sage` — Warm alabaster-sage light / deep eucalyptus dark, expressive sage green + warm coral-gold tertiary *(tuned for Material 3 Expressive)*
10. `rose-quartz` — Silk blush-ivory light / velvet plum-obsidian dark, refined rose-gold primary + warm bronze secondary

### 4.4 The 8 One-Click Signature Themes
| ID | Name | Material Style | Color Palette | Notes |
|---|---|---|---|---|
| `liquid-glacier` | Liquid Glacier | `liquid-glass` | `glacier-prism` | **Default** fresh-session Signature Theme |
| `liquid-obsidian` | Liquid Obsidian | `liquid-glass` | `obsidian-mint` | Signature fintech glass |
| `frosted-aurora` | Frosted Aurora | `frosted-aurora` | `velvet-aurora` | Spatial aurora frost |
| `frosted-deep-sea` | Frosted Deep Sea | `frosted-aurora` | `deep-sea-cyan` | Crisp oceanic frost |
| `material-sage` | Material Sage | `material-expressive` | `botanical-sage` | Expressive M3 botanical tones |
| `material-terracotta` | Material Terracotta | `material-expressive` | `sandstone-terracotta` | Warm expressive M3 clay |
| `precision-craft` | Precision Craft | `precision-craft` | `monochrome-cobalt` | High-craft architectural bento |
| `velvet-quartz` | Velvet Quartz | `frosted-aurora` | `rose-quartz` | Warm silk & plum frost |

---

## 5. The 4 Flagship Material Styles (`apps/web/src/app/styles/materials.css`)

Each Material Style transforms surface recipes, corner geometry, border/specular highlights, shadows, interactive controls, and canvas atmosphere across **both Light and Dark modes**:

1. **`liquid-glass` (Apple Liquid Glass)**
   - **Geometry:** Concentric squircle corners (`22px` hero cards, `18px` standard cards, `12px` inset items, `9999px` capsule pills for primary buttons, tabs, badges, and floating nav).
   - **Floating Chrome (Real GPU Blur):** Header, MobileNav, Dialogs, Popovers, and Quick Capture float as detached pill/bar layers with `backdrop-filter: blur(20px) saturate(180%)`, directional top-edge refraction highlight (`inset 0 1px 0.5px rgba(255,255,255,0.65)` light / `0.22` dark), and soft ambient drop shadow.
   - **Content Cards (Zero-Blur Fast Satin):** High-opacity luminous satin fills (`0.84` light / `0.78` dark) over a gentle static top-lit radial ambient canvas wash, specular top rim, and crisp translucent hairline stroke so scrolling stays locked at 60–120fps.

2. **`frosted-aurora` (Frosted Glass / Spatial)**
   - **Geometry:** Balanced modern corners (`20px` hero, `16px` cards, `12px` controls).
   - **Canvas & Surfaces:** Multi-stop **static CSS aurora mesh** (two soft radial color pools driven by `--mesh-primary` and `--mesh-secondary`) behind GPU-cheap translucent frosted cards (`color-mix` satin fills + dual specular bevel `inset 0 1px 0` + luminous colored hairline hover glow). Light Mode uses `80–86%` frosted white tint so text stays strictly ≥ 4.5:1 contrast.
   - **Floating Chrome:** `blur(18px) saturate(160%)` frosted bars with subtle prism edge stroke.

3. **`material-expressive` (Material 3 Expressive)**
   - **Geometry:** Expressive shape contrast — bold `24px–28px` outer cards paired with `9999px` capsule chips/buttons, tighter `10px` inner rows, and active shape-morphing on press (`rounded-2xl` → `rounded-xl`).
   - **Surfaces:** Pure **zero-blur** 5-step tonal container ladder (`surfaceLowest` → `surfaceHighest`), minimal tonal elevation shadows, vibrant `primaryContainer`/`accent` fills for active tabs & pills, and snappy tactile press feedback (`scale(0.98)`).

4. **`precision-craft` (Linear / Raycast / Vercel)**
   - **Geometry:** Tight architectural bento corners (`14px` cards, `8px` controls).
   - **Surfaces:** Ultra-disciplined solid luminance steps, crisp `1px` studio hairlines, subtle top-edge inner studio highlight in dark mode, localized subtle radial spotlight on Hero cards only, and crisp `blur(12px)` chrome bars.

---

## 6. Card & Component Identity System (`apps/web/src/app/styles/domains.css` + UI Primitives)

Every card and component expresses two orthogonal identities: **what role it plays** (`data-surface`) and **which life domain it belongs to** (`data-domain`).

### 6.1 Five Surface Role Tiers (`data-surface`)
- **`hero` (`surface-hero`):** Primary showcase cards (*Daily Momentum, Safe-to-Spend, Fuel Overview, Analytics Hero*). Elevated material depth, soft directional corner radial tint (`6–10%` of domain hue), larger concentric radius, and top specular rim.
- **`metric` (`surface-metric`):** KPI & stat tiles. Compact proportions, crisp `2px` top domain accent hairline on hover/focus, `tabular-nums` rhythm, and subtle micro-lift hover.
- **`card` (`surface-card`):** Standard interactive module cards (Habits list, Tasks, Budgets, Goals, Bills). Clean neutral chrome with domain-tinted icon plinths and hover border resonance.
- **`subtle` (`surface-subtle`):** Inset rows, callouts, and sub-items (`innerRadius = cardRadius - padding`). Recessed cleanly without competing borders.
- **`chrome` (`surface-chrome`):** Floating Header, MobileNav, Modals/Dialogs, Popovers, Quick Capture, and Floating AI Coach — the **only** surfaces using real GPU `backdrop-filter`.

### 6.2 Seven Domain Signatures (`data-domain`)
Each domain binds a semantic `--domain-accent` token (harmonized for both Light & Dark modes) plus a distinct visual signature applied across `Dashboard`, `Habits`, `Tasks`, `Goals`, `Finance`, `Fitness`, and `Analytics`:
- **`habits`:** Emerald/vitality streak accent, glowing completion ring/pill plinth, energetic micro-bounce.
- **`finance`:** Crisp teal/cobalt ledger accent, `font-mono tabular-nums` figures, clean hairline ledger dividers.
- **`fitness`:** Warm amber/coral energy accent, segmented macro/fuel progress bars, high-contrast badge pills.
- **`goals`:** Violet/indigo milestone accent, vertical progress rail highlight, structured milestone chips.
- **`tasks`:** Cobalt/sky focus accent, crisp priority edge indicators, compact actionable row density.
- **`analytics`:** Cyan/chart-harmonized accent, subtle hairline grid framing around Recharts visualizations.
- **`ai`:** Iridescent primary-to-info gradient rim on Floating AI Coach and Insights callouts.

### 6.3 Adaptive Shared UI Primitives & Full App Sweep
- **Shared Primitives:** `Card`, `BentoGridItem`, `Button`, `Badge`, `Tabs`, `Input`, `Select`, `Dialog`, `Popover`, `Progress`, `Header`, and `MobileNav` read CSS material variables automatically — adapting geometry, surface recipes, and highlights across all 4 Material Styles.
- **Full App Sweep:** Explicitly wire `data-surface` and `data-domain` across all main pages: `Dashboard`, `Habits`, `Tasks`, `Goals`, `Finance`, `Fitness`, `Analytics`, and `Settings`.

---

## 7. Settings Theme Studio, Header Quick Picker & Accessibility

### 7.1 Interactive Settings Theme Studio (`AppearanceSettingsCard` Redesign)
- **Live Mini-Dashboard Preview Strip:** Real-time interactive preview inside Settings showing a mini Hero card, KPI metric tile, Habit check pill, and floating chrome bar — updating instantaneously as Surface Mode, Signature Theme, Material Style, Palette, Accent, or Effects change.
- **1-Click Signature Themes Gallery:** 8 bespoke cards styled to reflect each theme's real visual personality (specular rim for Liquid Glass, subtle aurora wash for Frosted, expressive tonal pill for Material, crisp hairline for Precision) in both Light & Dark modes.
- **Fine-Tune Studio Controls:** Surface Mode (*Light / Dark / System*), Material Style (4 tactile geometry cards), 10 Color Palettes, Accent Override chips, **Glass & Motion Effects** toggle (*Full / Reduced Transparency*), and one-click Reset.

### 7.2 Header Quick Theme Picker
- Upgrade the theme control in `apps/web/src/components/layout/header.tsx` (`HeaderRightActions`) into a sleek `surface-chrome` popover offering instant **Light / Dark / System** switching, 1-click **Signature Theme** swaps, and a direct link to the Settings Theme Studio.

### 7.3 Hydration, Backdrop-Root & Accessibility Safeguards
- **Zero-FOUC Hydration:** Update the `beforeInteractive` script in `apps/web/src/app/layout.tsx` to synchronously restore `theme`, `habitflow_color_theme`, `habitflow_design_style`, `habitflow_accent_override`, and `habitflow_reduced_effects` before first paint.
- **Backdrop-Root Safety:** Ensure ancestors of `surface-chrome` elements never set `opacity < 1`, `filter`, or `clip-path` so `backdrop-filter` never silently breaks.
- **System Preference Fallbacks:** Honor `@media (prefers-reduced-transparency: reduce)` and `@media (prefers-reduced-motion: reduce)` cleanly; gracefully fall back on corrupted or legacy `localStorage` values.

---

## 8. Verification Strategy

1. **Token & Unit Tests:**
   - Update `packages/ui-tokens` tests to validate all 10 palettes × 2 modes × 8 accents, 4 material styles, 8 signature presets, and `oklchToHex` conversions.
   - Update `apps/web/src/providers/__tests__/theme-provider.test.tsx` to cover `designStyle`, `applySignatureTheme`, `reducedEffects`, DOM attributes (`data-style`, `data-theme`, `data-accent`, `data-effects`), storage persistence, and legacy migration.
2. **Static & Build Gates:** Run `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build:web` to confirm both `apps/web` and `apps/mobile` remain error-free.
3. **Live Visual Verification:** Inspect the running web app in the browser across **both Light and Dark modes** and **all 4 Material Styles** (Dashboard, Habits, Finance, Fitness, Settings Theme Studio, and Header Quick Picker) to verify contrast, card identity, chrome blur budget, and layout polish.

---

## 9. Android Mobile Parity Architecture (`apps/mobile` + `@habitflow/controllers`)

- **Shared Persistence (`packages/controllers/src/stores/user-settings-store.ts`):**
  - Persists `habitflow_theme_id` (default `'glacier-prism'`), `habitflow_design_style` (default `'liquid-glass'`), `habitflow_accent_id` (default `'theme'`, supporting all 11 accent overrides while keeping legacy Supabase `UserSettings.accent` constrained to `'mint' | 'cobalt' | 'forest' | 'ink'`), `habitflow_theme_mode` (`'light' | 'dark' | 'system'`), and `habitflow_reduced_effects`.
- **Native Multi-Material Engine (`apps/mobile/theme/material-engine.ts` + `ThemeProvider.tsx`):**
  - Pure-TypeScript `resolveMaterialRecipe()` translates all 4 Material Styles (`liquid-glass`, `frosted-aurora`, `material-expressive`, `precision-craft`), 5 Surface Roles (`hero`, `metric`, `card`, `subtle`, `chrome`), 7 Domain Accents (`resolveDomainAccent()`), specular rim colors, hero radial glows, AI iridescent rim stops, and floating vs docked tab bar geometry into zero-re-render native style specs derived from `resolveNativeTheme()` hex tokens.
  - `ThemeProvider` resolves `'system'` brightness dynamically via `useColorScheme()`, exposes `applySignatureTheme()`, `resetAppearance()`, `setDesignStyle()`, and `setReducedEffects()`, and syncs Android `StatusBar` / `NavigationBar`.
- **Zero-Native-Bloat GPU Rendering (`apps/mobile/components/ui/`):**
  - `AmbientCanvas` renders a static single-SVG Skylight or dual-pool Aurora radial gradient mesh (sanitized `useId()` IDs) behind Liquid Glass / Frosted Aurora screens, and renders zero SVG nodes in Material 3 Expressive, Precision Craft, or Reduced Effects modes.
  - `Card`, `SectionHeader`, `DomainPlinth`, `DomainBadge`, `Button`, `Chip`, `ProgressBar`, `ModalSheet`, `ScreenHeader`, `EmptyState`, Floating Chrome Tab Dock (`(tabs)/_layout.tsx`), `FloatingQuickActions`, `MoreSheet`, `ToastBanner`, `QuickThemeSheet`, and the interactive mobile Settings Theme Studio (`AppearanceThemeStudioCard` + `LiveThemePreviewStrip` + `SignatureThemeGallery` + `MaterialStyleSelector`) mirror all web interactions natively across every main screen.
