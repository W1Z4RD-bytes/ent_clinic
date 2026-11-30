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

Admin (send header `x-admin-key: <ADMIN_KEY>`):
- `GET /api/appointments`, `GET /api/referrals`, `PATCH .../:id` with `{ "status": "contacted" }`
- `PUT /api/settings`, and `POST/PUT/DELETE` on `/api/services`, `/api/team`, `/api/articles`

## Going live

See [docs/GO-LIVE.md](docs/GO-LIVE.md): MongoDB Atlas + one Render service (`render.yaml`). The Express server serves the built React site, so there's one address and no CORS setup.

## Staff page

`/admin` lists booking requests and referrals (password = `ADMIN_KEY`). New requests are also emailed to `NOTIFY_EMAIL` when the `SMTP_*` settings are filled in.
