# SMART MANZIL — Smart Parking Management System

A complete, working smart parking platform: live slot availability, advance booking with double-booking prevention, QR-based gate verification, payment simulation with receipts, notifications, complaints, and full admin + security dashboards.

**Live site:** https://maher-kashif99.github.io/smart-manzil/
**Design:** Light premium theme — Zenith-inspired: white/light-grey base, bold black headlines, lime-green accent, small dark sections (status colours: green = available, orange = reserved, red = occupied, grey = maintenance).

## Architecture (important)
GitHub Pages hosts static files only, so the **live application runs on Supabase** (Postgres database, Supabase Auth, and Supabase Realtime as the Socket.IO-equivalent for live availability, with a polling fallback). The repository also includes the **`backend/` Node.js + Express + MySQL + Socket.IO** implementation of the same API contract (`docs/API.md`, `backend/database/mysql-schema.sql`) for local/self-hosted academic deployment.

## Roles
- **User** — register/login, vehicles, search & book slots, pay, QR booking details, cancel, notifications, complaints, history.
- **Security** — verify bookings by ID/QR text/plate, record entry (slot → occupied) and exit (slot released), view status/records, report incidents. No access to financial reports or settings.
- **Admin** — analytics charts, users, zones, slots, bookings, vehicles, payments, staff, entry/exit records, CSV reports, complaints, announcements, settings.
- **Super Admin** — admin plus role management for all accounts.

## Project structure
```
*.html (public)       Home, About, How It Works, Locations, Features, Contact, Login, Register, Live Slots
dashboard/book/mybookings/booking-details/vehicles/payments/
notifications/history/complaints/profile/find-parking.html   User dashboard
admin*.html           Admin dashboard (13 pages)
security*.html        Security dashboard (8 pages)
css/styles.css        Zenith-inspired light/lime theme
js/config.js          Supabase URL + anon key (public client key)
js/app.js             Application logic (Supabase-backed, degrades gracefully if a v2 table is missing)
supabase/schema.sql   Original schema (existing live database)
supabase/schema-v2.sql  ADDITIVE v2 schema — run once in Supabase SQL Editor
backend/              Node/Express skeleton + MySQL schema (academic deliverable)
docs/API.md           API documentation
TESTING.md            Test report
```

## Local development
```bash
python3 -m http.server 8000   # open http://localhost:8000
```
The site connects to the live Supabase project automatically via `js/config.js`.

## Database setup
1. Existing project: run `supabase/schema-v2.sql` once in the Supabase SQL Editor (additive only — never drops data; existing 3 zones / 36 slots stay intact).
2. New project: run `supabase/schema.sql`, then `supabase/schema-v2.sql`, and set the project URL + anon key in `js/config.js`.

## Production deployment
- **Frontend:** push to GitHub — GitHub Pages serves the repo at the live URL above.
- **Backups (NFR):** enable Supabase scheduled backups/PITR for 6-hourly backups with configurable retention. Self-hosted MySQL example: `0 */6 * * * mysqldump smart_manzil > backup-$(date +\%F-\%H).sql` with 14-day rotation.
- **Backend (optional):** `cd backend && cp ../.env.example .env && npm install && npm start` (API on :4000).

## Payments note
Payments are a **simulation** (cash / card / online) with transaction IDs and statuses Pending / Paid / Failed / Refunded — no real gateway is charged. The data model is ready for a real gateway integration.
