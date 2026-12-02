# The ENT Head & Neck Clinic website

MERN stack website: **MongoDB, Express, React (Vite) and Node**.

```
client/   React website (pages, components, styles)
server/   Express API + MongoDB models
```

## Run it locally

You need Node 18+ and MongoDB (local install or a free MongoDB Atlas cluster).

```bash
npm run install:all
cp server/.env.example server/.env    # then edit MONGODB_URI and ADMIN_KEY
npm run seed                          # loads placeholder content (replaces existing content)
npm run dev:server                    # API on http://localhost:5000
npm run dev:client                    # website on http://localhost:5173
```

## Clickable preview (no server needed)

`npm run build:demo --prefix client` builds the site into `client/dist-demo` using the placeholder content, with forms that don't send. Useful for showing the design to others.

## Where to change things

| What | Where |
|---|---|
| Clinic address, phone, WhatsApp, hours, medical aids, "we're moving" banner | `Settings` document in MongoDB (starts from `server/src/data/seedData.js`) |
| Conditions we treat | `Service` collection |
| Team bios and photos | `TeamMember` collection |
| Articles, guides and FAQs | `Article` collection (`type`: article, guide or faq) |
| Colours and fonts | top of `client/src/styles.css` |
| Logo | `client/public/logo.png` (header) and `favicon.png` (browser tab) |
| Team photos | put images in `client/public/images/` and set `photoUrl` to e.g. `/images/name.jpg` |

Text in `[square brackets]` is placeholder content that needs real details. Medical text is general patient information and should be reviewed by a surgeon before launch.

**When the clinic moves:** update the `Settings` address and map link. Set `movingNotice` to show a banner across the site beforehand.

## API

Public:
- `GET /api/settings`, `/api/services`, `/api/services/:slug`, `/api/team`, `/api/articles?type=`, `/api/articles/:slug`
- `POST /api/appointments`: appointment requests from the Contact page
- `POST /api/referrals`: referrals from the For doctors page

Staff sign-in (send header `Authorization: Bearer <token>` from login):
- `GET /api/auth/status` (is first-time setup needed?), `POST /api/auth/setup` (first manager, needs `setupKey` = `ADMIN_KEY`)
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/password`
- Any staff role: `GET /api/appointments`, `GET /api/referrals`, `PATCH .../:id` with `{ "status": "contacted" }`
- Manager only: `GET/POST /api/users`, `PATCH /api/users/:id` (name, role, `active`, temporary `password`)
- Register: `GET /api/register?day=YYYY-MM-DD`, `GET /api/patients?q=`, `PATCH /api/patients/:id`, `GET /api/medical-aids`
- Visits: `POST /api/visits`, `PATCH/DELETE /api/visits/:id`
- Surgeries: `GET /api/surgeries?show=upcoming|open|settled|cancelled|all`, `PATCH /api/surgeries/:id/booking` (`day`, `time`, `status`: booked, done or cancelled), `POST /api/surgeries`, `PATCH/DELETE /api/surgeries/:id`, `GET /api/patients/:id/surgeries`
- Both (`visits` or `surgeries`): `PATCH /api/:kind/:id/claim`, `POST /api/:kind/:id/payments`, `DELETE /api/:kind/:id/payments/:paymentId`, `POST /api/:kind/:id/waivers` (manager), `DELETE /api/:kind/:id/waivers/:waiverId`
- `GET /api/owing`: everything still owed, with age totals
- `GET /api/reports?from=YYYY-MM-DD&to=YYYY-MM-DD`: the report (money out and profit only for managers)
- Money out: `POST /api/expenses` (`kind`: expense, drawing or salary), `DELETE /api/expenses/:id`

Content editing (a signed-in manager, or header `x-admin-key: <ADMIN_KEY>` for scripts):
- `PUT /api/settings`, and `POST/PUT/DELETE` on `/api/services`, `/api/team`, `/api/articles`

## Going live

See [docs/GO-LIVE.md](docs/GO-LIVE.md): MongoDB Atlas + one Render service (`render.yaml`). The Express server serves the built React site, so there's one address and no CORS setup.

## Staff page

`/admin` is the staff page. Each staff member has their own account with a role:

| Role | Can do |
|---|---|
| Manager | Everything: day register, payments, waiving all or part of what a patient owes (with a reason), expenses, cash drawings, salaries, full reports with profit, correcting any record, staff accounts, site content |
| Receptionist | Day register: records visits, books procedures, takes patient payments (deposits and surgery copayments), medical aid claim progress and expenses. Sees who owes. Can only correct or remove their own entries on the same day. Never sees salaries |
| Doctor | Views the day register, surgeries, who owes and reports (without money out), books procedures and opens surgery accounts. Doesn't take payments or see expenses |

The roles are defined in `server/src/lib/permissions.js`.

**Day register** (first tab): pick a day to see patients seen (and how many were new), money in by method (cash, EcoCash, bank, swipe, medical aid) and money out (expenses, cash drawings, and salaries for managers only). USD and ZiG are always kept apart, never converted. Each visit records the fee, any medical aid claim (not claimed, submitted, paid, part paid or rejected) and the patient's payments; a rejected claim moves that amount onto what the patient owes. A payment for an earlier visit counts towards the day it was received. Days use Harare time (`CLINIC_TZ` to change).

**Surgeries**: book a procedure by giving it a future date (with time, hospital, surgeon and the aid authorisation number). Bookings show under **Upcoming**, grouped by day, and can be rescheduled, cancelled or marked done. A booking doesn't count as owing until it's marked done, but any deposit taken counts as money in that day. A surgery account holds the total fee, the medical aid portion and the patient's copayment (fee minus aid portion), with a deposit and part payments over time until settled. Payments and aid money count in the day register on the day received.

**Reports** (managers and doctors): any week (Monday to Sunday) or month, with the previous period for comparison. Patients per day, new vs returning, money in by method, billed, medical aid claims by aid, surgeries, and what's still owed. Managers also see expenses by category, salaries, cash drawings and profit. **Print or save as PDF** gives a clean printout.

**Who owes**: every visit and surgery where the patient or the medical aid still owes, oldest first, with totals for 0–30, 31–60 and over 60 days, per currency. Open any row to record a payment or update the claim. Visits and surgeries store `patientOwes` and `aidOutstanding`, updated on every save, so this list stays quick.

**First time:** open `/admin`. With no accounts yet it asks for the setup key (`ADMIN_KEY`) and creates the first manager. After that the setup key only works for content scripts.

Managers add staff under **Staff accounts** with a temporary password; staff choose their own the first time they sign in. Accounts are switched off rather than deleted, so records keep showing who entered them. Sign-in lasts 12 hours or until the browser tab is closed, and repeated wrong passwords are blocked for 15 minutes.

New requests are also emailed to `NOTIFY_EMAIL` when the `SMTP_*` settings are filled in.
