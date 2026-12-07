# Dispensary Records (Kirinyaga University project)

Offline-first health records for Level 2 dispensaries. React Native (Expo SDK 58) + TypeScript.
Data is stored **on the phone first** (SQLite) and synced to **Firebase Firestore** when there is internet.

## What it does
| Screen | What staff do there |
|---|---|
| Setup (first launch) | Enter dispensary name, MFL code, and create the in-charge account with a PIN |
| Login | Tap your name, enter your PIN. Locks after 5 min in the background; 5 wrong PINs = 30 s wait |
| **Today** | Who is overdue, due today, and due in the next 7 days. Send an SMS reminder per patient. Pull down to sync |
| Patients | Search by name, phone, village or card number. Register patients (duplicate check, age-only option) |
| Patient record | Details, next visits, vaccine checklist with missed doses (under 5), visit history, record a visit |
| Record visit | Outpatient, Immunization (KEPI schedule), Antenatal (8-contact schedule, EDD), TB follow-up. Next visit date is suggested and can be changed |
| Reports | Monthly summary (MOH 705 / 710 / 711 style, TB), export as CSV to share or open in Excel |
| More | Sync status, edits to review (conflicts), SMS language (English / Kiswahili), staff, lock |

**Roles:** facility in-charge (everything + staff), nurse / clinical officer (record visits), records clerk
(register, reminders, reports; cannot record clinical visits or see diagnoses).

**SMS reminders** open the phone's SMS app with the message filled in, using the facility's airtime. No internet
needed, no gateway account. The message only has the date and dispensary name, never a diagnosis.

## Run it on your phone
1. Install Node.js 20+ and Git on your PC, and **Expo Go** on your Android phone.
2. In this folder: `npm install`, then `npx expo start`.
3. Scan the QR code with Expo Go (same Wi-Fi; otherwise `npx expo start --tunnel`).

## Connect Firebase (free Spark plan)
1. https://console.firebase.google.com → Add project.
2. Build → Firestore Database → Create database (production mode, `africa-south1` or nearest).
3. Build → Authentication → Sign-in method → **Anonymous** → Enable.
4. Project settings → Your apps → Web (`</>`) → register → copy the config.
5. Copy `.env.example` to `.env`, paste the values, then restart with `npx expo start -c`.
6. Firestore → Rules → paste `firestore.rules` → Publish.

## Checks
```
npm test            # schedules, dates, sync merge, migrations, due-list SQL
npm run typecheck   # TypeScript
npx expo lint       # lint
```

## Project layout
```
src/app/              screens (Expo Router): setup, login, (tabs)/index|patients|reports|more,
                      patient/new, patient/[id], patient/[id]/edit, visit/new, staff, conflicts
src/components/       due row, patient form, visit history text, sync status line
src/db/               SQLite: schema + migrations, patients, encounters, due-list, reports, users, audit
src/domain/           dates, clinical schedules (KEPI vaccines, ANC contacts, TB)
src/sync/             hybrid logical clock, per-field merge, push/pull to Firestore, auto-sync
src/sms/              reminder text (EN/SW) and sending
src/ui/               design tokens (maroon/white), text, buttons, fields, layout, toast
docs/design.md        design decisions
tests/                npm test
firestore.rules       Firestore security rules (encounters are append-only)
```
