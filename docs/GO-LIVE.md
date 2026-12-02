# Going live: The ENT Head & Neck Clinic website

The whole site (website + server) runs as **one service on Render**, with the database on **MongoDB Atlas**.
Expect about 45 minutes the first time. Costs: Atlas free plan, Render Starter (about $7/month), plus your domain.

## 1. Database: MongoDB Atlas (free)

1. Sign up at mongodb.com/atlas and create a **free (M0) cluster**. Pick a region in Europe or South Africa if offered.
2. **Database Access** → Add a database user with a username and a long password. Save them.
3. **Network Access** → Add IP address → **Allow access from anywhere** (0.0.0.0/0). Render's addresses change, so this is needed; the password protects the data.
4. **Connect** → Drivers → copy the connection string. Put your password in it and add the database name `ent_clinic` before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/ent_clinic?retryWrites=true&w=majority`

## 2. Email alerts (so bookings reach you)

Ask whoever runs the **medicineinc.co.zw** email for the **SMTP settings** of the `entsurgery@medicineinc.co.zw` mailbox:
SMTP host, port (usually 587), username and password. If that's not possible, a free Brevo or Gmail account with an app password also works.

## 3. Website and server: Render

1. Sign up at render.com **with your GitHub account**.
2. **New → Blueprint** → choose the `ent_clinic` repository. Render reads `render.yaml` and sets everything up.
3. Fill in the values it asks for:
   - `MONGODB_URI`: the connection string from step 1
   - `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: from step 2 (`SMTP_FROM` is usually the same mailbox)
   - `CLIENT_ORIGIN`: your web address, e.g. `https://www.entclinic.co.zw` (use the `onrender.com` address until the domain is ready)
4. Click **Apply**. The first build takes a few minutes. You'll get an address like `ent-clinic.onrender.com`.
5. Load the content once: open the service → **Shell** → run `npm run seed --prefix server`.
   (Only do this once. Running it again resets services, team, articles and clinic details to the defaults in `server/src/data/seedData.js`.)

## 4. Staff page and clinic records

1. Go to `/admin` on the site (e.g. `ent-clinic.onrender.com/admin`).
2. The first time, it asks for the **setup key**. That's the `ADMIN_KEY` value in Render → your service → **Environment** (Render generated it). Use it to create the first manager account with your own username and password.
3. Go to **Staff accounts** and add each receptionist and doctor with a temporary password. They pick their own password when they first sign in.
4. Keep the setup key private. After the first manager exists, it can't be used to sign in to the staff page.

Before relying on it, do one practice day:

- [ ] Reception records three or four test visits (cash, EcoCash, medical aid with a copayment) and one expense.
- [ ] A doctor books a test procedure, takes a deposit and marks it done; reception records a part payment.
- [ ] Check **Who owes** and the **Day register** totals match what you expect, then check **Reports** for the week.
- [ ] A manager removes the test entries (managers can remove any entry), or leaves them and notes the dates.
- [ ] Sign in as the receptionist and confirm salaries and reports are not visible.

**Back-ups (important now that the site holds patient and money records).** The free Atlas M0 plan does not take automatic back-ups. Either move to a paid Atlas tier with back-ups switched on, or at least once a week export the data (Atlas → your cluster → **…** → **Download** / or `mongodump` with the connection string) and keep the copy somewhere safe.

**Who can see what.** Receptionists record visits, payments, bookings and expenses, and see who owes; they never see salaries or reports. Doctors see the register, surgeries, who owes and reports without money out. Managers see everything. Day boundaries use Harare time (set `CLINIC_TZ` in Render only if that ever needs to change).

Each website request can still be marked New → Contacted → Booked → Closed under **Website requests**.

## 5. Your domain

1. Buy the domain (e.g. a `.co.zw` from a Zimbabwean registrar, or a `.com`).
2. In Render → your service → **Settings → Custom Domains** → add `www.yourdomain` and `yourdomain`.
3. Render shows the DNS records to add. Add them at your registrar. It can take a few hours to work; Render sets up HTTPS automatically.
4. Update `CLIENT_ORIGIN` in Render to the new address.

## 6. Get found on Google

1. Create a **Google Business Profile** at business.google.com for "The ENT Head & Neck Clinic", 31 Lincoln Road, Avondale, Harare.
2. Add the phone numbers, hours, photos and the website address. Google verifies it, usually by phone, email or postcard.
3. Ask happy patients to leave a Google review.

## Making changes later

Edit the code, push to GitHub, and Render redeploys automatically.
Clinic details (address, hours, phone, the "we're moving" banner) live in the database `Settings` record. You can update them with the admin API (see README) or ask your developer.
