---
name: Medical Record Keeper
description: A kept account book of care — time-limited access, visits, and prescriptions in one ruled ledger.
colors:
  paper: "#F7F5F0"
  paper-raised: "#EFECE4"
  ink: "#1E2422"
  muted: "#6D6A61"
  rule: "#CBC5B8"
  rule-strong: "#8F887A"
  oxide: "#B4432A"
  moss: "#4F6B52"
  ochre: "#7D5723"
  print-sheet: "#FFFDF8"
typography:
  display:
    fontFamily: "Archivo, sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Archivo, sans-serif"
    fontSize: "1.1rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "Archivo, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "DM Mono, monospace"
    fontSize: "11px"
    fontWeight: 400
    letterSpacing: "0.12em"
rounded:
  none: "0px"
spacing:
  page: "3rem 1.5rem 5rem"
  panel: "1.5rem"
  row: "0.9rem 0"
  group: "1.5rem"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.none}"
    padding: "0.55rem 1rem"
  button-ghost:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0.55rem 1rem"
  input:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0.5rem 0"
  panel:
    backgroundColor: "{colors.paper-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "{spacing.panel}"
---

# Design System: Medical Record Keeper

## Overview

**Creative North Star: "The Kept Ledger"**

A medical record presented as an account book kept by hand: warm paper, ruled lines, tabular dates, and one red rule for access that is about to expire. The interface does not decorate care — it records it. Every screen reads as a continuation of the same ledger, whether the visitor is a patient checking who may read their history or a provider adding an entry within a granted window.

Density is low but information is precise. Panels are quiet containers for ledgers, not cards competing for attention. The page leads with the state of access, then shows the entries that produced it. Color is almost entirely ink on paper; oxide red appears only where access expires or is revoked, so the eye learns it as a status, never as decoration.

**Key Characteristics:**
- Append-only ledgers over card grids
- Hairline rules as the primary spatial device
- Tabular dates, codes, and times in mono
- Oxide red reserved for access status
- No gradients, no rounded cards, no clinical imagery

## Colors

Ink on warm paper, with a single reserved status accent.

### Primary
- **Oxide Red** (#B4432A): Expired, revoked, and destructive actions. Its rarity carries the warning.
- **Moss Green** (#4F6B52): Active and approved states. Used only as a status word, never as a fill.

### Secondary
- **Ochre** (#7D5723): Demo banners and pending states; dark enough for body text on paper.

### Neutral
- **Paper** (#F7F5F0): Page ground.
- **Paper Raised** (#EFECE4): Panel ground.
- **Ink** (#1E2422): Text, primary buttons, heavy rules.
- **Muted** (#6D6A61): Metadata and secondary text.
- **Rule** (#CBC5B8): Hairline dividers.
- **Rule Strong** (#8B857A): Ledger top rules and input underlines.
- **Print Sheet** (#FFFDF8): Prescription paper.

### Named Rules

**The One Red Rule.** Oxide appears only on expiry, revocation, or removal. It is never a brand accent or a decorative line.

## Typography

**Display Font:** Archivo (self-hosted via `next/font/google`)
**Body Font:** Archivo (self-hosted via `next/font/google`)
**Label/Mono Font:** DM Mono (self-hosted via `next/font/google`)

**Character:** Archivo is sturdy and unshowy — the weight of a bound register. DM Mono supplies ledger numerals and codes without the usual tech-console swagger.

### Hierarchy

- **Display** (600, 2rem, 1.15, -0.02em): Page title — patient name, organization name, "Prescription".
- **Title** (600, 1.1rem, 1.4): Panel titles and ledger row titles.
- **Body** (400, 15px, 1.55): Everything else; prose stays under 75ch where it occurs.
- **Label** (400, 11px, DM Mono, 0.12em, uppercase): Summary labels, ledger heads, field labels, button text, status words.
- **Mono data** (DM Mono, tabular numerals): Dates `YYYY-MM-DD`, times `HH:mm`, phone numbers, codes, verification codes.

### Named Rules

**The Ledger Date Rule.** Dates are always ISO `YYYY-MM-DD`; times are always 24-hour `HH:mm`. Never locale slashes or AM/PM.

## Layout

The page is one column with a max width of 72rem (44rem for narrow forms). A page head holds the title and the single primary action; a summary strip reports active access, pending requests, and next expiry; the rest of the page is a sequence of panels containing ledgers. Panels are containers, not peer cards — they share one ruled language.

Desktop ledgers use a three-column grid: date/code, entry, status/actions. Below 720px the ledger head disappears, the date spans the row, and actions drop to a full-width line. Page padding shrinks from `3rem 1.5rem 5rem` to `1.75rem 1rem 4rem`. Nothing reflows fluidly in type; only structure collapses.

Credential forms sit in a centered stage (`.page--center`) rather than starting at the top of the viewport. The front page is a Persuade surface in the same Ledger world, split into four sections of at least `100svh` with centered headings: an opening plate with the authored SVG ledger sheet; a simple step-progress ledger through Request / Approve / Record with clickable steps and Recorded / Pending states; a feature rail with a six-item index, mono counter, arrow controls, and a progress rule; and two centered portal tiles with authored SVG marks and a masked hover-reveal circle. Portal links belong only in the final section. Design demands are not part of the front page. Daily users go straight to their portal.

The patient dashboard is a lean Operate front: a small section nav, an access summary, a Latest visit panel with tests from the latest prescription, and a compact Record details panel. Full consent, prescriptions, test results, and reception guidance live behind their nav destinations.

## Elevation & Depth

Flat by default. Hierarchy comes from hairlines and the paper/paper-raised difference, not shadow. The only lifted surface is the consent modal, which uses a soft blurred shadow (`0 12px 30px rgba(30,36,34,0.18)`) to separate it from the page. No hard offset shadows, no glowing halos.

## Shapes

No rounded corners anywhere (`0px`). Controls use bottom rules instead of boxes: inputs have a 1px strong rule that turns oxide on focus. Buttons are square, 1px ink outline; primary is ink-filled. Panels are square with a slightly stronger top rule. The only circle is the letterpress-style attribution mark in the print footer is deliberately avoided — the prescription uses rules and type instead.

## Components

- **Summary strip:** Three mono facts above the ledgers: Active access, Pending requests, Next expiry. Never identity demographics.
- **Ledger:** One hairline top rule, a mono head row, then ruled rows with date, entry, and status/action columns. Requests and grants share one access ledger on the patient dashboard, limited to five latest entries with View all leading to the full page.
- **Panel:** Paper-raised container with a panel title; holds one ledger or one form.
- **Button primary:** Ink fill, paper text, mono uppercase label. Used once per viewport for the canonical action.
- **Button ghost:** Paper fill, ink outline; used for secondary actions and the demoted Log out link-button in the page subline.
- **Input / select / textarea:** Transparent with a strong bottom rule; mono for codes and numbers.
- **Banner:** Ochre 1px border on paper with ochre text; error variant uses oxide. Carries the demo warning.
- **Status word:** Mono uppercase. Active uses moss, pending ochre, expired/revoked oxide with a struck rule.
- **Patient nav:** A ruled strip of mono section links — Latest visit, Access, Prescriptions, Test results — patient-contextual only. Above 720px they sit inline; below 720px they collapse into a Menu button that reveals the same links as a vertical list. The active link underlines in ink, never oxide.
- **Portfolio entry:** A large ruled row pairing a portal name, its purpose, and an Open link; used only at the bottom of the front page.
- **Print sheet:** White-paper article with a 2px ink header rule, patient/prescriber grid, ℞ medications ledger, and verification footer.

## Do's and Don'ts

**Do**
- Lead every portal with the state of access.
- Keep one primary action at the top right of each dashboard.
- Use hairlines and spacing to separate groups.
- Write dates and times in the ledger language.
- Let status words carry meaning without color fills.

**Don't**
- Add rounded cards, gradients, glass, or decorative shadows.
- Use a stethoscope, cross, or clinical blue/teal imagery.
- Put identity facts in the summary strip — they belong in detail ledgers.
- Use locale date formats, AM/PM, or mixed numeral styles.
- Spend oxide red on anything except expiry, revocation, or removal.

### Landing-page alternative

**Open Index.** Start with the existing Ledger illustration and move both portal entrances directly below it. A continuous ruled directory and compact content sections make the entrance useful for returning visitors. The page uses the existing paper, ink and Archivo tokens.
