# Kisii University Campus Hostel Booking System

A full-stack, role-based university accommodation management platform built with TypeScript, React, Express, Drizzle ORM, Cloud SQL (PostgreSQL), and Firebase Authentication.

## Architecture & OOAD Design

- **Domain Layer (`src/domain/models.ts`)**:
  - `UniversityUser` (abstract base class) with polymorphic subclasses `Student`, `Caretaker`, and `AccommodationOfficer`.
  - Retained domain classes: `Hall`, `Room`, `Semester`, `AllocationPolicy`, `Application`, `Allocation`, `WaitingListEntry`, `TransferRequest`, `RoomConditionInspection`, `DamageRecord`.
  - Encapsulated validation rules (`Room.capacityForType`, `AllocationPolicy.validateWeights`, `Semester.isApplicationWindowOpen`, `Allocation.isExpired`) and Haversine straight-line distance calculation to Kisii University Main Campus (`-0.6915, 34.7775`).
- **Services Layer (`src/services/`)**:
  - `authService.ts`: Salted `scrypt` password hashing (`crypto.scryptSync` + `timingSafeEqual`), HMAC-SHA256 stateless Bearer tokens, and Firebase Admin ID token verification.
  - `allocationEngine.ts`: Configurable weighted scoring (`40% Year · 30% Distance · 20% Non-Previous Residence · 10% Clearance`), timestamp + audited random tie-breaking, mutual roommate pairing, gender-policy enforcement, automatic expiry sweeping, and ordered waiting-list cascading.
  - `reportingService.ts`: Real-time KPIs, hall/room occupancy, status/condition distributions, semester trends, and CSV/print reports.
  - `auditService.ts`: Immutable audit logs, user notifications, daily/manual operational backups with restore, and 5-academic-year retention archival.
- **Database Layer (`src/db/`)**:
  - Normalized PostgreSQL schema (`src/db/schema.ts`) with primary keys, foreign keys, unique constraints (`uq_applications_student_semester`, `uq_rooms_hall_number`), and indexes.
  - Idempotent university test data seeder (`src/db/seed.ts`).

## Running Locally

1. Configure runtime environment variables (`SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, and optional `ADMIN_BOOTSTRAP_PASSCODE`).
2. Push database schema: `npx drizzle-kit push --config=src/db/drizzle.config.ts`
3. Start development server on port 3000: `npm run dev`
4. Production build & start: `npm run build && npm start`

## Testing the Three Portals & Key Scenarios

- **First-Run System Admin Access**: Sign in with Google SSO (`felyxhidi@gmail.com`) or claim the System Admin account (`felyxhidi@gmail.com` / Account ID `0705305808`) in the **Officer Setup** tab.
- **Student & Caretaker Access**: Expand the **University Test Directory** on the login screen to pick any seeded student (e.g., `amina.omondi@kisiiuniversity.ac.ke`, `kevin.mwangi@kisiiuniversity.ac.ke`, `samuel.mutua@kisiiuniversity.ac.ke`) or caretaker (`james.moseti@kisiiuniversity.ac.ke`), activate with an 8+ character password, and sign in.
- **Key Scenarios Covered**:
  1. Valid application submission during published window & duplicate-application prevention.
  2. Weighted ranking, mutual roommate matching (`KSU/CIT/0042/2023` & `KSU/EDU/0118/2023`), and hold-based eligibility exclusion (`KSU/HIS/0488/2025`).
  3. Gender policy enforcement across single-gender halls and same-gender rooms in `Lakeview Residence` (Mixed).
  4. Out-of-service exclusion (`ELD-204`) and strict capacity enforcement (`Single=1, Double=2, Shared=4`).
  5. Offer confirmation, decline, expiry sweep, and waiting-list cascade offers.
  6. Transfer approval policy checks, early vacancy verification, caretaker inspection & damage recording, audit logs, and CSV/PDF reporting.
