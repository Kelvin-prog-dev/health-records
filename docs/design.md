# Design plan

## Subject, audience, job
- **Subject:** the patient register of a Level 2 dispensary in rural Kenya.
- **Audience:** one or two nurses / clinical officers, often sharing one low-end Android phone,
  working in bright daylight, between patients, with limited IT experience.
- **Primary job:** "Who must I see or remind today?" Second job: record a visit in under a minute.

## Concept: the register book
Dispensaries run on hardback MOH registers: a coloured cover, white ruled pages, a date column on
the left, one row per patient. The app borrows that structure instead of a generic card kit.
- The **maroon** is the register cover: used for the top band of a screen, primary actions and
  the overdue state. It is never used as decoration.
- **White** is the page. Content sits in **ruled rows** (hairline dividers), not floating cards.
- The **date column** is the memorable element: on the Today list and in patient history, the
  day number is set large on the left like a register's date column. Everything else stays quiet.

## Colour (light only, white page)
| Token        | Hex      | Use |
|--------------|----------|-----|
| maroon       | #7A1F2B  | cover band, primary buttons, overdue |
| maroonDeep   | #561520  | pressed state, text on maroon tint |
| maroonTint   | #F7EBED  | selected chip, today highlight |
| ink          | #201A1B  | body text |
| inkMuted     | #6E6467  | secondary text (4.9:1 on white) |
| rule         | #E8E1E2  | hairline row dividers, input borders |
| amber        | #9A5B00  | due soon (≤ 7 days) |
| green        | #2E6B45  | done, synced |

## Type
**Atkinson Hyperlegible** (Braille Institute): designed so similar letters (I/l/1, O/0, 5/S)
cannot be confused. That matters for names, phone numbers and doses read in sunlight on a cheap
screen. One family, two weights (400, 700).
Scale (sp): 32 date numeral · 24 screen title · 19 heading · 16 body · 14 label · 13 caption.
Line-height ≈ 1.4–1.5 for body. Labels are sentence case, never all caps.

## Layout
```
┌──────────────────────────────┐
│ maroon band: facility, title │  <- cover
├──────────────────────────────┤
│ 12 │ Wanjiru Kamau        ●   │  <- date column | name, reason, action
│ Jan│ Penta 2 · 10 weeks       │
├────┼─────────────────────────┤  <- hairline rule
│ 14 │ Achieng Otieno           │
└──────────────────────────────┘
│ Today  Patients  Reports  More│  <- tab bar, white, maroon active
```
- Left-aligned everywhere; numbers right-aligned in report tables.
- Touch targets ≥ 48dp, primary buttons 52dp, one primary action per screen, at the bottom.
- Forms are single column, label above field, the visit date and next visit date are always the
  first and last fields.

## Principles
1. Answer "who is due" before anything else: the Today tab is the home screen.
2. Every save works offline and says so plainly. Sync is reported, never blocking.
3. Words a nurse uses: "Register patient", "Record visit", "Send reminder", "Overdue".
4. SMS text never contains a diagnosis.
5. Restraint: no gradients, no shadows on rows, no decorative motion. The only motion is
   feedback (pressed states, the saved toast).

## Review against the brief
First draft used rounded white cards with soft shadows for every list item: that is the generic
card kit and fights the "register" idea, so it was replaced by ruled rows. A second draft used a
serif display face for names; it read as editorial rather than clinical and loses legibility on
low-DPI screens, so it was replaced with a single highly legible family.
