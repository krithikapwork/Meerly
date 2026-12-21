# Design

**Status: Implemented.** Finalized Dec 18–19, 2026. Screens must match
the finalized design exactly; verify side by side on every build.

## Purpose

A quiet, temple-like frame for practice: Kerala kasavu ivory and gold,
a dark maroon border, and Mirabai present on the home screens. Very
few words — the app should feel finished, never like a prototype.

## Rules

- Name **Meerly** (M E E R L Y), tagline stacked underneath:
  **"More than just practice"**.
- Palette (CSS variables, both stylesheets): ink `#3d1a12`, ink-dim
  `#7a5a4a`, maroon `#9c2b2e`, maroon-deep `#6d1220`, maroon-soft
  `#f3ddba`, line `#d9b98a`, marigold `#d9a441`, marigold-soft
  `#f6e7c3`, alert `#8f323b`, brass `#c79a3b` / `#e8c877`, card
  ivory gradient `#fffdf6 → #fdf3dc`, button maroon gradient
  `#8a1f2d → #5c0f1c`, radius 26px.
- Every screen sits inside a phone-width frame (max 480px) with a dark
  maroon border, a fine gold hairline inside it, rounded corners, and
  a kasavu gold band along the bottom edge — like the maroon edge of
  a kasavu sari.
- Background: warm ivory gradient with soft gold glows and a faint dot
  texture. Light colour scheme only (`color-scheme: light`),
  theme colour `#6d1220`.
- Type: Cormorant Garamond / Newsreader for titles and the brand,
  Figtree for UI text (Google Fonts).
- **Mirabai + Meerly + tagline always on home** (student Lessons and
  teacher Your lessons): a real Kangra miniature Mirabai in a round
  medallion, also a faint watermark. Never an AI-looking substitute.
  No diya, flowers, arch, or gopuram.
- **Minimal words.** No phrases, captions, or helper text beyond the
  exact labels in these specs. No "demo"/"pilot" wording anywhere.
  The one added control is the quiet देवनागरी | English (Devanagari left) pill
  toggle under the lesson title, only when Devanagari captions
  exist — small, quiet, never a banner.
- Home is icon-only where the design says so (home and gear icons, no
  words). Play / Stop / Settings are the three big bottom buttons on
  the practice page.
- Teacher-link screens carry one straight top row: the current
  view ("Teacher view" / "Student view") quiet at top-left and
  the switch ("Switch to student view" / "Switch to teacher
  view") quiet at top-right, same baseline, in normal flow so
  they can never overlap or cover the tagline. The standalone
  student page has neither.
- Saved-state icons are tiny and inline (see
  [teacher view](teacher-view.md)); their legend sits at the very
  bottom of the screen, dimmer than everything else.
- iPhone safe areas: a single top inset (never double-counted),
  `viewport-fit=cover`, no horizontal scroll at 390px or narrower,
  headers wrap instead of overwriting controls.
- Disabled buttons are visibly dimmed. Focus is a 3px marigold
  outline. `prefers-reduced-motion` disables animation.
- Home-screen install: student app named "Meerly", teacher app
  "Meerly Teacher", distinct icons and manifests, standalone display,
  background `#fffaf0`. Static favicon, no first-launch flash.
  Adding to the home screen from a `?folder=` link (or with a folder
  already connected) preserves that folder via a dynamic manifest —
  see google-drive.md.

## Acceptance checks

- Brand block (Mirabai medallion + Meerly + tagline) present on both
  home screens; teacher sign-in shows Meerly + tagline.
- No demo/pilot wording in any HTML/JS/CSS.
- Teacher header never covers the tagline; single safe-area inset;
  stylesheet cache-bust version bumped when CSS changes.
