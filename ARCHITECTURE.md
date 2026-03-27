# Bedaya — System Architecture

This document describes the **Bedaya** application: a single-page medical operations dashboard with an embedded API and file-backed persistence. The stack is **Vite + React SPA** for the client and **Express** for the server (not Next.js, despite the parent folder name).

---

## 1. Purpose and scope

Bedaya is a **clinic operations dashboard** for:

- **Patients** — adult and pediatric registries (CRUD, search, pagination).
- **Clinics** — visits per clinic type, statistics, date-range queries; access controlled by **clinic roles** per user.
- **Labs** — lab tests (blood, urine, stool, creatinine/urea, etc.), statistics, patient-scoped lists.
- **Pharmacy** — medicine inventory, stock updates, dispensing with stock checks, statistics.
- **Audit logs** — append-only-style activity trail for domain changes (patients, labs, pharmacy, clinics).
- **Users** — admin-only user management (email, roles, bootstrap on first run).

All business data and users live in a **single JSON file** on disk (`data/bedaya-db.json`), suitable for single-node deployments without an external database.

---

## 2. High-level architecture

```mermaid
flowchart TB
  subgraph Browser
    SPA[React SPA - Vite build]
    RQ[TanStack React Query]
    Redux[Redux Toolkit]
    SIO_C[socket.io-client]
  end

  subgraph Server["Node.js HTTP server"]
    EXP[Express]
    V1["/api/v1 REST"]
    STATIC[Static dist - production]
    VITE[Vite middleware - development only]
    SIO_S[Socket.IO server]
  end

  subgraph Persistence
    JSON[(bedaya-db.json)]
  end

  SPA --> RQ
  SPA --> Redux
  RQ -->|apiFetch Bearer + cookies| V1
  SIO_C --> SIO_S
  V1 --> EXP
  EXP -->|loadDb / mutateDb| JSON
  SIO_S -->|broadcast on change| SIO_C
  EXP --> STATIC
  EXP --> VITE
```

- **Development**: one process runs Express with Vite in middleware mode; the SPA and `/api/v1` share origin (e.g. port 3000).
- **Production**: Express serves the built `dist/` assets, API under `/api/v1`, and Socket.IO on the same HTTP server.

---

## 3. Technology stack

| Layer | Technology |
|--------|------------|
| UI | React 18, TypeScript |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`) |
| Components | Radix UI primitives, custom `src/components/ui/*`, Lucide icons |
| Form handling | React Hook Form + Zod (`@hookform/resolvers`) for adult patient form validation |
| Client state | Redux Toolkit (`auth`, domain slices, `ui`, `common`) |
| Server state / caching | TanStack React Query v5 (`src/lib/queries.ts`, invalidation on realtime events) |
| Routing | React Router v7 (`AppGate`, `/login`, authenticated `/*`) |
| HTTP client | `fetch` via `apiFetch` / `apiFetchJson` (`src/lib/api.ts`) |
| UX feedback | Sonner toasts (global `Toaster` top-center) + shared mutation helper (`runWithToast`) |
| Realtime | Socket.IO (server `server/realtime.ts`, client `RealtimeSync.tsx`) |
| Backend | Express 4, `compression`, `cookie-parser`, `cors`, `express-rate-limit`, `pino`, `pino-http` |
| Auth | JWT access tokens (sessionStorage) + httpOnly refresh cookie; bcrypt password hashing |
| Persistence | Embedded JSON DB (`server/embeddedDb.ts` → `data/bedaya-db.json`) |
| Contracts | Shared Zod schemas in `shared/schemas/*` + OpenAPI JSON at `GET /api/v1/openapi.json` |
| Testing | Bun test runner (`bun:test`) and Node/Vitest (`vitest` + `supertest` + `@testing-library/react`) |
| Build | Vite 6 (client), `tsc` for server (`server/tsconfig.json` → `dist-server/`) |
| Runtime (scripts) | Bun or Node (`tsx` / `node` per `package.json` scripts) |

---

## 4. Repository layout

| Path | Role |
|------|------|
| `src/` | React application: `App.tsx`, feature modules, `components/`, `store/`, `lib/`, `hooks/`, `utils/` |
| `server/` | Express app: `dev.ts`, `prod.ts`, `routes/`, `middleware/`, `auth/`, `embeddedDb.ts`, `realtime.ts`, `patientJoin.ts` |
| `data/bedaya-db.json` | Runtime database file (created if missing) |
| `dist/` | Vite production build output |
| `dist-server/` | Compiled server (from `npm run build:server`) |
| `Images/` | Static image assets used by the UI |
| `shared/` | Shared Zod schemas (`schemas/`) and OpenAPI document generator (`openapi.ts`), used by both server and client |
| `tests/` | Automated tests for both runtimes: Bun suite in `tests/server` + `tests/client`, and Node/Vitest suite in `tests/vitest/*` |
| `tools/` | Maintenance scripts (e.g. `fix-imports.js`) |
| `.env.example` | Documented environment variables (`JWT_ACCESS_SECRET`, `CORS_ORIGIN`, `BEDAYA_DATA_DIR`, etc.) |

Package name in `package.json` is `bedaya`.

---

## 5. Client architecture

### 5.1 Entry and shell

- **`main.tsx`** — Wraps the tree with `QueryClientProvider`, Redux `Provider`, global Sonner **`Toaster`** (`top-center`), and **`AppGate`** (not `App` directly).
- **`AppGate.tsx`** — Handles auth lifecycle: `initializeAuth`, loading spinner, routes `/login` vs `/*`, registers `setUnauthorizedHandler` to logout on 401 after refresh failure. Authenticated users get **`RealtimeSync`** + **`App`**.

### 5.2 Main UI (`App.tsx`)

- **Layout**: Full-height flex; **`Sidebar`** drives `activeModule` state (string keys).
- **Modules**: Renders one of `Dashboard`, `AdultsModule`, `PediatricsModule`, `ClinicsModule`, `LabsModule`, `PharmacyModule`, `LogsModule`, `UsersModule` based on `activeModule`.
- **Authorization**: Non-admins need `clinicRoles` entries matching clinic IDs for clinic hubs; admins see everything; **Users** is admin-only.

### 5.3 State management

- **Redux** — Session-oriented and UI/domain state (`authSlice`, `patientsSlice`, `labsSlice`, `pharmacySlice`, `clinicsSlice`, `uiSlice`, `commonSlice`). Used for auth user and slices that mirror server entities where the UI still expects global state.
- **React Query** — Server data fetching, caching, and refetch; keys centralized in `src/lib/queries.ts` (`queryKeys`).

### 5.4 API layer (`src/lib/api.ts`)

- Access token stored in **`sessionStorage`** under `bedaya_access_token`.
- **`apiFetch`** attaches `Authorization: Bearer <token>`, uses **`credentials: 'include'`** for refresh cookie.
- On **401**, attempts **`POST /api/v1/auth/refresh`** once, then retries; if refresh fails, calls **`onUnauthorized`** (logout + redirect to login).

### 5.5 Realtime (`RealtimeSync.tsx`)

- After **`GET /api/health`** succeeds, connects Socket.IO to the same origin (`path: '/socket.io'`).
- Listens for **`dashboard:change`** with a `domain` (`patients` | `labs` | `pharmacy` | `clinics`) and **debounces** invalidation of the matching React Query subtrees and logs.
- Listens for **`audit:log`** to invalidate log queries.
- If health check fails (e.g. Vite-only dev without API), Socket.IO is skipped gracefully.

### 5.6 Supporting utilities

- **`hooks/useDailyTokenRefresh.ts`** — Proactive token refresh cadence for long sessions.
- **`constants/clinics.ts`** — Clinic IDs aligned with server `server/constants/clinics.ts`.
- **`lib/mutationFeedback.ts`** — `runWithToast` helper that standardizes mutation lifecycle UX (`loading → success/error`) and reduces duplicated toast code.
- **`lib/adultPatientFormSchema.ts`** — Zod schema for adult patient form (used by React Hook Form resolver).

---

## 6. Server architecture

### 6.1 Process models

| Script | Behavior |
|--------|----------|
| `dev` / `dev:node` | `server/dev.ts`: Express + **`/api/v1`** + Vite dev middleware + HTML transform for SPA + Socket.IO |
| `dev:client` | Vite only (port 3000 in config); API calls would need proxy or separate server unless aligned |
| `start` / `start:node` | `server/prod.ts`: Express + **`/api/v1`** + static `dist/` + SPA fallback + Socket.IO |

### 6.2 HTTP API surface

- **`GET /api/health`** — Liveness JSON + uptime and process memory snapshot.
- **`/api/v1`** — Mounted **`createV1Router()`** from `server/routes/v1.ts`.
- **`GET /api/v1/openapi.json`** — OpenAPI 3.0.3 JSON generated from shared Zod schemas.

**Auth** (`registerAuthRoutes` on the same router; paths are relative to `/api/v1`):

- Public: `setup-required`, `bootstrap`, `login`, `refresh`, `logout`.
- Other `/api/v1/*` routes use **`skipAuthOrAuthenticate`**: public auth paths skip JWT; everything else requires **`Authorization: Bearer`**.
- After authentication, **`denyGuestWrite`** blocks guest users from write methods (`POST/PUT/PATCH/DELETE`) on protected domain routes; guests remain read-only.

**Users** (`/api/v1/users`, **`requireAdmin`**): list/create/update/delete users; clinic role validation via shared constants.
- User model includes **`isGuest`** role for read-only accounts. Guests cannot be admins.

**Domain routes** (all authenticated except where mounted before auth — here auth wraps the whole v1 router with exceptions for public paths): patients (adults/pediatrics CRUD + list), labs (tests, statistics, patient/recent), pharmacy (medicines, stock, dispensing, statistics), clinics (visits, statistics, filters), logs (audit list with limit).

Adult patient create/update additionally enforce required fields server-side: `patientCode`, `houseNumber`, `patientName`, `sex`, `mobileNumber`.

Responses generally follow `{ success, data, message }` or paginated shapes for lists. Error responses include `{ success: false, message, details? }`; the client parses these in `ApiError`.

### 6.3 Embedded database (`server/embeddedDb.ts`)

- Single file: **`data/bedaya-db.json`** (under project root relative to server bundle location).
- **Schema** (conceptual): `adultPatients`, `pediatricPatients`, `labTests`, `medicines`, `dispensing`, `clinicVisits`, `auditLogs`, `users`, `refreshTokens`.
- **Operations**: `loadDb()` reads/merges with defaults; `mutateDb(fn)` loads, mutates in memory, `saveDb` writes atomically (full file rewrite).
- Concurrency: single Node process assumed; no multi-writer locking.

### 6.4 Realtime (`server/realtime.ts`)

- **`setDashboardIo(io)`** called from `dev.ts` / `prod.ts` after creating the Socket.IO server.
- **`broadcastDashboardChange(domain)`** — emitted on mutating writes that affect dashboards (`io.emit('dashboard:change', { domain })`).
- **`broadcastAuditLog(log)`** — emitted when a new audit entry is appended.

### 6.5 Cross-cutting concerns

- **`server/patientJoin.ts`** — Resolves patient display names when returning lab/dispensing/clinic records that reference `patientId`.
- **`server/middleware/auth.ts`** — JWT verification, `req.authUser`, `requireAdmin`.
- **`server/auth/jwt.ts`** — Sign/verify access tokens; refresh TTL used for cookie lifetime.

### 6.6 Audit trail

- `pushAuditLog` in `v1.ts` writes to `auditLogs` (capped length server-side), then broadcasts dashboard + audit events for live UI updates.

---

## 7. Security model (summary)

- **Passwords**: Stored as bcrypt hashes in `users`.
- **Sessions**: Short-lived **JWT access** in memory/sessionStorage; **refresh** token in **httpOnly** cookie (`bedaya_refresh`), hashed in DB.
- **Authorization**: JWT claims carry `isAdmin`, `isGuest`, and `clinicRoles`; UI enforces clinic visibility; API enforces admin for `/users`, JWT for protected routes, and write denial for guest accounts.
- **Production cookies**: `secure: true` when `NODE_ENV === 'production'`.
- **CORS**: configurable via `CORS_ORIGIN` env variable; defaults to allow-all in dev, same-origin in production.
- **Rate limiting**: `express-rate-limit` on `/auth/login`, `/auth/refresh`, and `/auth/bootstrap` (30 requests per 15-minute window).
- **Structured logging**: `pino` + `pino-http` with JSON output, request IDs (`X-Request-Id`), and response times.
- **HTTPS**: expected to terminate at the reverse proxy (nginx/caddy). In production, `trust proxy` is enabled for correct `X-Forwarded-For` handling.

---

## 8. Build and deployment

1. **Client**: `npm run build` (or `bun run build`) → `dist/`.
2. **Server**: `npm run build:server` → `dist-server/`.
3. **Run**: `npm run start:node` (or `bun ./server/prod.ts` if using Bun) with `PORT` / `HOST` as needed; ensure `data/` is writable and persistent on the host.
4. **Test (Bun)**: `npm test` (alias of `bun test ./tests/server ./tests/client`).
5. **Test (Node/Vitest)**: `npm run test:node` (Node-driven Vitest suite in `tests/vitest`).

Single binary layout: one Node (or Bun) process serves API, static files, and WebSocket.

---

## 9. Data flow examples

### 9.1 Authenticated CRUD

1. User logs in → tokens issued; access token in sessionStorage; refresh cookie set.
2. UI calls `apiFetch('/api/v1/...')` → JWT attached.
3. UI mutation actions are wrapped with `runWithToast`, disabling submit buttons while pending and showing `loading → success/error` toast.
4. Route handler `mutateDb` → JSON file updated → `pushAuditLog` → `broadcastDashboardChange` + `broadcastAuditLog`.
5. All connected clients’ React Query caches invalidate for that domain → UI refetches.

### 9.2 Clinic access

1. User’s `clinicRoles` (from JWT / Redux) must include the clinic id for `ClinicsModule` when `activeModule` is that clinic.
2. Admins bypass clinic checks for navigation; non-admins see “No access” for unauthorized clinics.

### 9.3 Guest read-only flow

1. Guest user authenticates normally and can navigate dashboards/modules.
2. Any protected write request from guest is rejected by `denyGuestWrite` with `403` (`Read-only access`).
3. UI keeps write actions disabled/hidden in clinical modules for guest role and shows read-only context.

---

## 10. Extension points

- **New API routes**: Add handlers in `server/routes/v1.ts` (or split routers) and mirror types/query keys on the client.
- **New domains**: Extend `DashboardDomain` in `realtime.ts` and `RealtimeSync`’s `domainToQueryKey` if you add new invalidate groups.
- **External DB**: Replace `loadDb`/`mutateDb` with a database client; keep route shapes stable to minimize UI churn.

---

## 11. Related files (quick reference)

| Concern | Primary files |
|--------|----------------|
| API router | `server/routes/v1.ts`, `server/routes/authRoutes.ts`, `server/routes/usersRoutes.ts` |
| DB | `server/embeddedDb.ts`, `data/bedaya-db.json` |
| Production server | `server/prod.ts` |
| Dev server | `server/dev.ts` |
| Client bootstrap | `src/main.tsx`, `src/components/AppGate.tsx`, `src/components/ui/sonner.tsx` |
| API client | `src/lib/api.ts` |
| Mutation UX helper | `src/lib/mutationFeedback.ts` |
| Adult form schema | `src/lib/adultPatientFormSchema.ts` |
| Realtime | `server/realtime.ts`, `src/RealtimeSync.tsx` |
| App factory | `server/app.ts` (shared Express setup: CORS, rate limits, logging, routes) |
| Shared schemas | `shared/schemas/adultPatient.ts`, `shared/schemas/auth.ts` |
| OpenAPI | `shared/openapi.ts` (served at `GET /api/v1/openapi.json`) |
| Tests (Bun) | `tests/server/auth.test.ts`, `tests/server/patients.test.ts`, `tests/client/` |
| Tests (Node/Vitest) | `tests/vitest/server/*.vitest.test.ts`, `tests/vitest/client/*.vitest.test.*` |

This architecture prioritizes **simplicity**, **single-process deployment**, and **live multi-tab updates** via Socket.IO without requiring a separate database service for typical demo or small-clinic scenarios.
