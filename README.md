# SMART MANZIL — Parking Management System

Premium black/orange diagonal design (inspired by Kashif's reference image), car photography throughout, built from `SMART_MANZIL_project_SE.docx`.

## Run
Open `index.html` in a browser, or: `npx serve .` / `python3 -m http.server 8000`

## Features (mapped to the document's FRs)
Register/Login with roles + multiple vehicles (FR-1/14) · Live slot status (FR-2) · Search/filter free slots (FR-3) · Reserve slot (FR-4) · Pay cash/card/online (FR-5/13) · Cancel booking, slot auto-frees (FR-6/10) · Notifications (FR-7) · Security entry verification (FR-8) · Exit confirmation (FR-9) · Admin zones/slots/users/reports (FR-11/12) · Complaints with follow-up (FR-15)

## Supabase
1. In Supabase Dashboard, open your project → SQL Editor → run `supabase/schema.sql`
2. Project Settings → API → copy **Project URL** and **anon public key**
3. Paste both into `js/config.js`
4. Reload — badge changes to "Supabase: Connected" and slots/bookings/gate logs/complaints/notifications read & write live tables.
Without keys the app runs in full **Demo Mode** (localStorage) so it can be presented/tested offline.
