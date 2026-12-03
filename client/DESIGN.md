---
name: Corporate Translator
description: A warm, flat, friendly consumer app where one orange marks only what you can press or select, and humour lives in the copy.
colors:
  action-orange: "#c2480a"
  action-orange-hover: "#9a3a0b"
  action-orange-deep: "#7c310c"
  action-tint: "#ffe6d0"
  action-ring: "#ffcda3"
  action-light: "#fb8a3c"
  action-focus: "#f2701a"
  ground: "#fbf4ec"
  surface: "#ffffff"
  wash: "#f3eadf"
  line: "#e7dccd"
  line-strong: "#d2c4b3"
  ink-muted: "#7e7165"
  ink-secondary: "#6b5f54"
  ink-body-soft: "#54493f"
  ink-body: "#352e29"
  ink: "#2b2622"
  ink-deepest: "#1b1714"
  danger: "#e11d48"
typography:
  display:
    fontFamily: "Nunito, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Nunito, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Nunito, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.55
  body:
    fontFamily: "Nunito, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.43
  label:
    fontFamily: "Nunito, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.33
rounded:
  sm: "12px"
  md: "16px"
  lg: "24px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.action-orange}"
    textColor: "{colors.surface}"
    rounded: "{rounded.full}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.action-orange-hover}"
  button-primary-disabled:
    backgroundColor: "{colors.line}"
    textColor: "{colors.ink-muted}"
  button-accent:
    backgroundColor: "{colors.action-light}"
    textColor: "{colors.ink-deepest}"
    rounded: "{rounded.full}"
    padding: "10px 16px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-body-soft}"
    rounded: "{rounded.full}"
    padding: "10px 16px"
  button-ghost:
    textColor: "{colors.ink-body-soft}"
    rounded: "{rounded.full}"
    padding: "10px 16px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    rounded: "{rounded.full}"
    padding: "10px 16px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "20px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-body}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
  nav-item-active:
    backgroundColor: "{colors.action-tint}"
    textColor: "{colors.action-orange-deep}"
    rounded: "{rounded.full}"
    padding: "10px 16px"
  segmented:
    backgroundColor: "{colors.wash}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.full}"
    padding: "6px 16px"
  segmented-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.full}"
---

# Design System: Corporate Translator

## Overview

**Creative North Star: "The Friendly Front Desk"**

A warm, flat, approachable consumer surface. The page ground is a tinted cream, content sits on white cards with generous radii and soft warm shadows, and everything you can press is a pill. One saturated colour, orange, is reserved for things you press or have selected, so the eye always knows where the next step is; meters, rank numbers, icons and labels are ink. The satire lives in the copy, not in decoration, and there are no gradients and no emoji anywhere: icons are lucide line icons, ranks are plain numerals.

**Key Characteristics:**
- Cream ground (#fbf4ec) with white cards, warm-brown ink, never pure black or cool grey.
- Flat fills only. The single `linear-gradient` in the build is the skeleton shimmer sweep.
- One action colour, and only on pressables: primary button, links, selected states, active nav.
- Pill controls (fully rounded), 24px cards, 16px fields.
- Nunito throughout, extrabold-to-bold headings with tight tracking; sentence-case labels, 12px text floor.
- Semantic colour (categories, personalities, avatars) is separate from the action orange and lives only in small tinted badges and chips.
- Dark ink-900 is used for selected pills and for the flat Community promo and Auth left panel; translation results and Phrase of the Day are light cards.

## Colors

A warm neutral field with a single burnt-orange action colour; every other hue is semantic and small.

### Primary
- **Burnt Action Orange** (#c2480a, accent-600): primary button fill, links (accent-600 or accent-700), the solid input focus border, spinner head in AILoading.
- **Pressed Orange** (#9a3a0b, accent-700): primary hover fill, active bottom-bar label, active nav icon, inline link text.
- **Deep Orange** (#7c310c, accent-800): active nav label on the tint.
- **Orange Tint** (#ffe6d0, accent-100): active nav pill, active bottom-bar icon pill, AILoading track.
- **Orange Ring** (#ffcda3, accent-200): input focus ring (4px), button focus rings, text selection.
- **Light Orange** (#fb8a3c, accent-400): the "accent" button fill, always with ink-950 text; hover accent-300 (#ffad70).
- **Focus Orange** (#f2701a, accent-500): the 3px global focus outline and the Spinner icon. Never a fill behind small text.

### Neutral
- **Cream Ground** (#fbf4ec, ink-50): page background, disabled input fill, result panel on the dashboard.
- **Paper White** (#ffffff): cards, sidebar, inputs, modals, secondary buttons.
- **Oat Wash** (#f3eadf, ink-100): skeletons, ghost hover, segmented track, chips, hidden-meaning panel.
- **Oat Line** (#e7dccd, ink-200) and **Dune Line** (#d2c4b3, ink-300): borders, empty meter cells, the flat disabled-button fill (ink-200).
- **Warm Ink** (#2b2622, ink-900): headings, selected pills (segmented, direction toggle, category filter), flat promo panels. **Body Ink** (#352e29): page text. **Soft Ink** (#463d36 / #54493f / #6b5f54 / #7e7165): secondary text, captions, placeholders, in descending strength; meters fill with #463d36 (ink-700).
- **Deepest Ink** (#1b1714, ink-950): label on the accent button.
- **Rose Danger** (#e11d48): destructive button (rose-600) and error notice (rose-50 ground, rose-800 title).

### Semantic (not part of the action palette)
Category badges, personality tones and avatar colours use sky, blue, rose, emerald, amber, teal, fuchsia and orange (Tailwind hues, not the accent ramp) as tinted pairs (50 ground, 700 text, 200 ring; avatars 100 ground, 700 text). They label content; they never mark an action.

### Named Rules
**The Pressables-Only Orange Rule.** Orange appears only on things you can press or have selected: primary button, links, selected and active nav states, focus. Meters, rank numbers, icons and labels are ink.

**The Flat Disabled Rule.** A disabled primary is flat ink-200 with ink-500 text and no shadow; it never keeps orange and never relies on opacity.

**The No Gradient, No Emoji Rule.** Fills are flat; icons come from lucide and ranks are numerals.

**The Warm Ink Rule.** Text and borders are tinted toward brown. No cool greys, no pure black.

## Typography

**Display Font:** Nunito (with ui-sans-serif, system-ui, sans-serif)
**Body Font:** Nunito (same stack)

**Character:** A rounded humanist sans that reads friendly and conversational without being cute. One family carries every role; hierarchy comes from weight and size.

### Hierarchy
- **Display** (700, 1.875rem on sm and up, 1.2): page titles via PageHeader; tracking -0.025em.
- **Headline** (700, 1.5rem, 1.33): page titles on mobile.
- **Title** (600, 1.125rem): modal titles, card headings (base layer sets h1-h3 to 800 with tight tracking unless a size class overrides). Translation text itself is 600 at 1.25rem, 1.5rem on sm.
- **Body** (400, 0.875rem, 1.43): default UI copy, inputs, subtitles in ink-500.
- **Label** (600, 0.75rem): badges (500), small buttons, captions, bottom-nav labels. Sentence case, no uppercase tracking; 12px (text-xs) is the floor, no 10 or 11px text.

### Named Rules
**The One Family Rule.** Nunito only. Weight and size build hierarchy; do not introduce a second face.

## Layout

Fixed 256px side rail on desktop (lg and up), replaced on mobile by a sticky white top bar and a persistent five-slot bottom bar (Home, Translate, Dictionary, Community, More) with a 56px minimum touch height and safe-area padding. Content sits in a centred column capped at 72rem (max-w-6xl) with 16px gutters on mobile, 24px at sm, 40px at lg, and 112px bottom padding on mobile to clear the bar. The toast stacks above the bottom bar below lg (`bottom-[calc(4.5rem+env(safe-area-inset-bottom))]`) and sits at 16px from the bottom at lg. The dashboard translate card is two panels at lg: the textarea form beside a cream result panel. Page sections enter with a 0.3s fade-up. Spacing follows a 4px base with common steps of 8, 12, 16, 20, 24 and 40.

## Elevation & Depth

Tonal layering first, shadow second. White cards on a cream ground read as raised by colour; a soft warm shadow adds lift.

### Shadow Vocabulary
- **Card** (`0 1px 2px rgba(80,50,20,0.05), 0 10px 28px -14px rgba(80,50,20,0.18)`): resting cards.
- **Button** (`shadow-sm` with accent-900 at 15% on primary): primary button only; removed when disabled.
- **Overlay** (`shadow-2xl` modal, `shadow-xl` mobile drawer, flat scrim ink-900 at 40% with no blur): dialogs and the mobile menu.

### Named Rules
**The Warm Shadow Rule.** Shadows are tinted brown and diffuse. No hard offset shadows.

## Shapes

Generously rounded. Pills (9999px) for every button, nav item, badge, segmented control and toggle; 24px for cards; 16px for inputs, empty-state panels and result sub-panels; 12px for notices and skeletons; circles for avatars and spinners. Hairline borders at ink-200 (cards at 70% opacity) define edges; the empty state uses a dashed ink-200 border.

## Components

### Buttons
- **Shape:** full pill; sizes sm 12px text / 6px 12px, md 14px / 10px 16px, lg 16px / 12px 20px; 600 weight; gap 8px.
- **Primary:** Burnt Action Orange fill, white text, soft shadow. Hover is Pressed Orange (accent-700); active scales to 0.98; focus adds a 4px accent-200 ring. Disabled is flat ink-200 with ink-500 text.
- **Accent:** Light Orange fill, ink-950 text, hover accent-300.
- **Secondary:** white fill, ink-200 border, ink-700 text; hover cream fill and darker border.
- **Ghost:** no fill, ink-600 text; hover oat wash.
- **Danger:** rose-600 fill, white text, only for destructive confirmation.
- **Loading:** spinner replaces the icon and the button is disabled.

### Cards / Containers
- **Corner Style:** 24px. **Background:** white. **Border:** 1px ink-200 at 70%. **Shadow:** Card shadow. Padding commonly 20-24px. Phrase of the Day is a light card. Community promo and the Auth left panel are flat ink-900 blocks.

### Inputs / Fields
- **Style:** white, 1px ink-200 border, 16px radius, 12px by 16px padding, 14px text, ink-400 placeholder.
- **Focus:** solid accent-600 border with a 4px accent-200 ring. **Disabled:** cream fill. Labels are 14px, 600, ink-700, sentence case, 6px above.

### Navigation
- **Rail item:** pill, 14px semibold, ink-600; hover oat wash with ink-900; active is Orange Tint fill with Deep Orange text and Pressed Orange icon. Logout hovers rose-50 with rose-700 text.
- **Mobile bottom bar:** white, top hairline; active item shows an accent-100 pill behind the icon and accent-700 label; inactive ink-500; labels 12px.
- **User chip:** 16px-radius cream card with avatar, name and job title at the rail's foot.

### Chips and badges
Category badge: pill, 12px medium, tinted 50 ground, 700 text, inset 200 ring, with a leading lucide category icon (CATEGORY_ICON, 12px). Personalities carry a lucide icon (PERSONALITIES[].icon). Avatar: circle with tinted 100 ground and initials (sizes 28, 36, 48, 80px). Rank and intensity chips are ink: ink-100 circles with numerals, or ink-900 pills with white numerals.

### Segmented control and toggles
Full pill, oat wash track with 4px padding; selected segment is ink-900 with white text, others ink-500 with ink-800 hover. The translator direction toggle and the dictionary category filter use the same ink-900 selected pill.

### Loading, empty, error
Skeleton: oat wash with a white shimmer sweep (1.6s). AILoading: 48px ring, accent-100 track with accent-600 head, rotating satirical status line in ink-600; reduced motion keeps a static ring. EmptyState takes a lucide `icon` prop shown in a 56px ink-100 circle, with a title, optional body and action. Error notice: rose-50 ground, rose-200 border, 12px radius, rose title, retry as a small secondary button.

### Meters
Humour meter: ten 8px-tall pill cells (10px wide, 6px compact); filled cells ink-700, empty ink-200, caption in ink-500. Jargon meter: 96px by 8px ink-200 track with an ink-700 fill. Meters are never orange.

## Do's and Don'ts

### Do:
- **Do** reserve orange for pressables and selected or active states: primary button, links, active nav.
- **Do** use pill shape for every button, badge and toggle, 24px for cards, 16px for fields.
- **Do** use lucide icons or plain numerals wherever a glyph is needed.
- **Do** keep meters, rank numbers, icons and labels in ink.
- **Do** keep semantic category/personality hues in small tinted badges, distinct from the action orange.
- **Do** tint shadows warm brown and keep them diffuse.
- **Do** honour `prefers-reduced-motion` and keep the 3px focus outline.
- **Do** keep text at 12px or larger, in sentence case.

### Don't:
- **Don't** use gradient fills or a cool purple accent.
- **Don't** use emoji as icons, category markers, medals or empty-state art.
- **Don't** use orange as a decorative, meter or category colour.
- **Don't** add uppercase tracked kicker labels or text under 12px.
- **Don't** put small white text on the lighter orange tones (accent-500 and lighter).
- **Don't** introduce cool greys, pure black, hard offset shadows, backdrop blur on scrims, or a second typeface.
- **Don't** signal disabled with opacity on an orange fill; use the flat ink-200 state.
