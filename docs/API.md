# SMART MANZIL — API Documentation

## Architecture note
The live site (GitHub Pages) talks directly to **Supabase** (Postgres + Auth + Realtime) using the anon key in `js/config.js`; row access mirrors the REST contract below. The `backend/` folder contains the equivalent **Node.js/Express + MySQL + Socket.IO** implementation of the same contract for local/self-hosted academic deployment. Real-time availability on the live site uses Supabase Realtime on the `slots` table (the Socket.IO equivalent); a 30-second polling fallback is included.

## Auth (Supabase Auth / JWT)
| Endpoint | Method | Description |
|---|---|---|
| `/auth/signup` | POST | Register (name, email, password, optional vehicle) |
| `/auth/login` | POST | Login, returns session/JWT |
| `/auth/logout` | POST | Logout |
| `/auth/user` | GET | Current user + profile role |

Roles: `user`, `security`, `admin`, `super_admin` (stored in `profiles.role`).

## Resources (Supabase REST table / Express route)
| Resource | Operations |
|---|---|
| `zones` / `/api/zones` | GET list; POST/PUT/DELETE (admin only) |
| `slots` / `/api/slots` | GET list with zone join + filters (zone, type, status, search); PUT status (admin); POST/DELETE (admin) |
| `bookings` / `/api/bookings` | POST create — server re-checks slot status and rejects overlapping bookings for the same slot/date; GET own (user) or all (admin/security); PUT cancel (owner/admin, before start time only) |
| `vehicles` / `/api/vehicles` | CRUD for own vehicles; admin GET all |
| `payments` / `/api/payments` | POST on booking (simulation: cash→pending, card/online→paid); GET history; PUT status (admin): pending/paid/failed/refunded. Each record has a unique `transaction_id` and a printable receipt |
| `notifications` / `/api/notifications` | GET own; PUT mark read; admin POST announcement to all users |
| `complaints` / `/api/complaints` | POST submit (title, category, description); GET own with `complaint_responses`; admin PUT reply + status (open/in_progress/resolved/rejected) |
| `entry_exit_records` (+ legacy `gate_logs`) / `/api/gate` | POST entry (booking must be active → slot becomes occupied) and POST exit (booking completed → slot released if no other active booking) — security/admin only |
| `profiles` / `/api/users` | Admin: list, activate/deactivate; super_admin: change roles |
| Reports | Admin dashboard aggregates + CSV export of bookings with date filters |

## Booking rules
1. Slot must exist and not be `occupied`/`maintenance`.
2. No other non-cancelled booking for the same slot and date may overlap `[start, start+hours)`.
3. Fee = zone hourly rate × hours. Booking code format: `SM-000001`.
4. Cancellation before start time frees the slot when no other active booking remains, and a paid payment is marked `refunded`.

## Errors
Standard JSON `{ "error": "message" }` with 400 (validation), 401 (unauthenticated), 403 (role), 404, 409 (double booking).
