# How This Project Is Built — Step by Step

This file explains, in order, how the JashTech Dashboard is built, what each part does, and **why** each decision was made. Read it top to bottom to rebuild the project or to prepare to explain it in an interview.

---

## 1. What we are building

An online store for a small tech shop, in two parts that share one API and one database:
- a **customer storefront** (`/`): browse, cart, checkout with a demo payment, track orders
- a **staff dashboard** (`/admin`): manage products, stock, services, orders and staff accounts

| Layer | Technology | Purpose |
| --- | --- | --- |
| Database | MongoDB + Mongoose | Stores users, refresh tokens, products, services |
| Backend | Node.js 22 + Express 5 | JSON REST API; also serves the React app |
| Validation | Zod | Checks every request body and query string |
| Auth | bcryptjs, jsonwebtoken, cookie-parser | Password hashing, access + refresh tokens in httpOnly cookies |
| Security | helmet, express-rate-limit | Security headers, brute-force protection |
| Frontend | React 19 + React Router 7 + Vite | The dashboard UI |
| Testing | Jest + Supertest + mongodb-memory-server | Integration tests on a throwaway database |
| Ops | pino, Docker, GitHub Actions | Logging, containers, CI |

### How a request flows

```
Browser (React)  ── fetch('/api/products?page=2', cookies) ──►
  Express app (src/app.js)
    helmet → pino-http logger → express.json (10kb) → cookieParser
    /api router (src/routes/index.js)
      requireAuth        verify the access_token cookie   → 401 if missing/expired
      validate(...)      Zod checks query/body/params     → 400 with field errors
      controller         reads req.valid, calls service, sends JSON
      service            business rules + Mongoose queries → AppError(404/403…)
    errorHandler         turns any thrown error into { error: { message, code } }
  ◄── JSON response
```

The key idea is **layers**: each layer has one job, so each can be changed or tested on its own.

---

## 2. Folder structure

```
server.js                    # entry point: env, DB connection, listen, graceful shutdown
src/
  app.js                     # createApp(): middleware + routes (no listen → testable)
  config/env.js              # validate environment variables once, fail fast
  routes/
    index.js                 # mounts everything under /api
    auth.routes.js           # /api/auth/*
    crud.routes.js           # factory: 5 REST routes for any resource
  controllers/
    auth.controller.js       # sets/clears cookies
    crud.controller.js       # factory: list/get/create/update/remove
    misc.controller.js       # health, stats, users
  services/
    auth.service.js          # signup, signin, tokens, rotation
    crud.service.js          # factory: pagination, search, ownership checks
    catalog.service.js       # products + services instances, stats aggregation
    user.service.js          # list users, change roles
  models/                    # user, product, service, refreshToken
  middleware/                # auth, validate, rateLimit, error
  validators/                # Zod schemas
  docs/openapi.js            # Swagger spec
  utils/                     # AppError, logger
scripts/make-admin.js
tests/                       # *.test.js + helpers/
client/src/
  main.jsx, App.jsx          # bootstrapping, auth state, top-level routes
  api.js                     # fetch wrapper with automatic token refresh
  catalog.jsx                # per-type config (fields, columns, filters, sorts)
  components/                # Layout, Toast, Pagination
  pages/                     # AuthPage, Overview, Manager, Users
```

---

## 3. Step 1 — Project setup

1. `npm init -y`, then install the dependencies listed in `package.json`.
2. Create `.gitignore` **before the first commit**:
   ```
   node_modules/
   client/node_modules/
   client/dist/
   coverage/
   .env
   ```
   > **Lesson learned:** the first commit of this project included `.env`, which published the database password on GitHub. The fix: change the password, `git rm --cached .env`, ignore it. Set up `.gitignore` first.
3. Create a MongoDB Atlas cluster and copy the connection string.
4. Copy `.env.example` to `.env` and fill in `MONGO_URI` and `JWT_SECRET`.

## 4. Step 2 — Configuration that fails fast (`src/config/env.js`)

All environment variables are validated with Zod **once at startup**. A missing `MONGO_URI` or a short `JWT_SECRET` stops the server with a clear message, instead of crashing later on the first sign in. In production the placeholder secret is refused.

*Why:* errors you find at startup are cheap; errors in production at 2 am are not.

## 5. Step 3 — Models (`src/models/`)

- **User:** `name`, `email` (unique, lowercased), `password` (`select: false`, so it is never returned by accident), `role` (`user` | `admin`).
- **Product:** `name`, `description`, `price` (`min: 0`), `category`, `inStock`, `createdBy` (ref User).
- **Service:** `title`, `details`, `duration` (`min: 0`), `price`, `active`, `createdBy`.
- **RefreshToken:** `user`, `tokenHash`, `expiresAt`, `revokedAt`, with a **TTL index**, so MongoDB deletes expired tokens by itself.

All use `{ timestamps: true }` (adds `createdAt`/`updatedAt`). Indexes on `createdAt` and `category` support the default sort and the filter.

## 6. Step 4 — The Express app (`src/app.js`, `server.js`)

`createApp()` builds the app **without** calling `listen()`. That's what lets tests import the app and send requests to it with Supertest.

Middleware order matters:
1. `trust proxy` — Render sits behind a proxy; needed for real client IPs in rate limiting.
2. `helmet()` — security headers including a Content Security Policy.
3. `pino-http` — one structured log line per request.
4. `express.json({ limit: '10kb' })` — parse JSON, reject huge bodies (413).
5. `cookieParser()`.
6. `/api` router.
7. Static React files, then `index.html` for any other path (client-side routing).
8. `errorHandler` — **last**, so it catches errors from everything above.

`server.js` connects to MongoDB, then listens. On `SIGTERM`/`SIGINT` (sent by Docker and Render when stopping), it stops accepting connections, lets in-flight requests finish, closes the DB connection, then exits. This is called **graceful shutdown**.

## 7. Step 5 — Validation and errors

- **`validate({ body, query, params })` middleware** runs Zod schemas and puts the cleaned values on `req.valid`. Unknown fields are **stripped**, so a client can't set `createdBy` or `role` (this is called *mass assignment protection*). Strings are trimmed, query strings are converted to numbers and booleans.
- **`AppError(status, message, code, details)`** is thrown by services for expected problems (404, 403, 409…).
- **`errorHandler`** turns AppErrors, Mongoose validation/cast errors, duplicate keys (11000), bad JSON and oversized bodies into one consistent shape:
  ```json
  { "error": { "message": "Validation failed", "code": "VALIDATION_ERROR",
               "details": [{ "field": "price", "message": "Price cannot be negative" }] } }
  ```
  Unexpected errors are logged and return a generic 500, so internals never leak to the client.
- **Express 5** passes rejected promises from async handlers to the error handler automatically, so controllers have no `try/catch`.

## 8. Step 6 — Authentication (`auth.service.js`, `auth.controller.js`, `middleware/auth.js`)

1. **Sign up:** Zod validates → check that the email is free (409) → `bcrypt.hash(password, 12)` → create the user. **The first account ever becomes `admin`.**
2. **Sign in:** compare with `bcrypt.compare`. The error is identical for an unknown email and a wrong password, so attackers can't discover which emails exist.
3. **Two tokens:**
   - **Access token:** a JWT (`{ sub, role }`) that lives **15 minutes**, in the `access_token` cookie. It's checked on every request without a database lookup (stateless).
   - **Refresh token:** a random 96-character string that lives **7 days**, in the `refresh_token` cookie. That cookie is only sent to `/api/auth`. Only its **SHA-256 hash** is stored in the database.
4. **Cookies** are `httpOnly` (JavaScript can't read them, which protects against XSS), `sameSite: 'lax'` (basic CSRF protection), and `secure` in production (HTTPS only).
5. **Refresh with rotation:** `POST /api/auth/refresh` marks the old refresh token as used and issues a new pair. If an **already-used** token appears again (after a 10-second grace period for two-tab races), it was probably stolen, so **every session for that user is revoked**.
6. **Sign out** revokes the refresh token in the database, so a copied cookie stops working.
7. **Rate limiting:** sign in and sign up allow 20 attempts per IP per 15 minutes (`429` after that).

*Why both tokens?* A short access token limits the damage if one leaks. The refresh token lets users stay signed in for a week and can be revoked, which a plain JWT can't be.

## 9. Step 7 — Authorization (roles and ownership)

- `requireAuth` answers *"who are you?"* (authentication).
- `requireRole('admin')` and the service's `assertCanModify` answer *"what may you do?"* (authorization).
- Rules:
  - Any signed-in user can view the catalog and create items.
  - Users can edit and delete **only the items they created** (403 otherwise).
  - Admins can edit and delete anything, and can promote or demote other users (not themselves, so they can't lock themselves out).
- `npm run make-admin -- email` promotes an existing account (useful for databases that already had users).

## 10. Step 8 — The catalog API (generic CRUD)

Products and services behave the same way, so instead of copy-pasting, three **factories** build them:

- `createCrudService(Model, { label, searchFields, filterFields })` handles list, get, create, update and remove, plus ownership checks.
- `createCrudController(service)` maps HTTP to service calls.
- `createCrudRouter(service, schemas)` builds the 5 REST routes with validation.

**Listing** supports `?page&limit&q&sort` plus filters (`category`, `inStock`, `active`) and returns:
```json
{ "data": [...], "page": 2, "limit": 10, "total": 37, "totalPages": 4 }
```
- `q` is regex-escaped before searching, so `.*` is searched literally (no regex injection).
- `sort` only accepts listed fields; `_id` is added as a tiebreaker so pages never overlap.
- `find` and `countDocuments` run in parallel with `Promise.all`.

**Stats** (`/api/stats`) uses MongoDB **aggregation pipelines** (`$group`, `$cond`, `$avg`, `$sort`, `$limit`) to compute the Overview numbers in the database, not in JavaScript.

## 11. Step 9 — Docs, health and logging

- **Swagger UI** at `/api/docs`, generated from `src/docs/openapi.js`.
- **`GET /api/health`** returns `200 { status: 'ok', database: 'up' }`, or `503` if MongoDB is down. Docker and Render use it to restart unhealthy instances.
- **pino** writes JSON logs in production (easy for log tools to search) and pretty logs in development. Tests are silent.

## 12. Step 10 — Tests (`tests/`)

- **Jest + Supertest** send real HTTP requests to `createApp()`.
- **mongodb-memory-server** starts a throwaway MongoDB per test file, and collections are wiped after each test. No real data is touched, and no setup is needed in CI.
- `signedInAgent()` creates a user and returns a Supertest **agent** that keeps cookies like a browser.
- 49 tests cover:
  - sign up and sign in
  - validation errors
  - token rotation and theft detection
  - sign out
  - pagination, search, filters and sort
  - regex-injection safety
  - 400/404 for bad ids
  - ownership (403) and admin overrides
  - stats
  - security headers
  - body size limit
  - JSON 404s
  - checkout, payments, stock and orders (see Step 15)

Run them with `npm test`.

## 13. Step 11 — The React client (`client/src/`)

1. **`api.js`** wraps `fetch`:
   - always sends cookies
   - throws errors that carry the server's message and field `details`
   - on a `401`, calls `/auth/refresh` **once** and retries the request; several failing requests share the same refresh call
   - if the refresh fails, the user is sent to sign in
2. **`App.jsx`** checks `/auth/me` on load and shows the sign-in pages or the dashboard.
3. **`Layout.jsx`**: sidebar (the **Users** link appears for admins only) and nested routes. Each `Manager` route has its own `key`, so switching between Products and Services resets the page state.
4. **`Manager.jsx`** is one page used for both products and services, driven by `catalog.jsx` config:
   - search box (debounced 300 ms), filter and sort dropdowns, pagination
   - Edit/Delete shown only for items you may change ("View only" otherwise)
   - inline field errors from the server, toast messages after save and delete, loading and error states with Retry
5. **`Overview.jsx`**: stats cards, a top-categories bar chart and recently added products, all from `/api/stats`. Errors are shown instead of a misleading 0.
6. **`Users.jsx`**: admin-only role management.
7. **`vite.config.js`** proxies `/api` to port 3000 during development.

## 14. Step 12 — Docker

- **`Dockerfile`** (multi-stage):
  1. **Stage 1** installs client dependencies and builds React.
  2. **Stage 2** starts from a clean `node:22-alpine` image, installs only production dependencies (`npm ci --omit=dev`), and copies the server code plus the built `client/dist`.

  It runs as the non-root `node` user and has a `HEALTHCHECK` on `/api/health`. The final image contains no dev tools, tests or React source.
- **`.dockerignore`** keeps `node_modules`, `.env`, `.git` and tests out of the build.
- **`docker-compose.yml`** runs `app` + `mongo:7` (with a named volume, so data survives restarts). The app waits until MongoDB's healthcheck passes, and reaches it at `mongodb://mongo:27017` (Compose gives each service a hostname).
  ```bash
  docker compose up --build     # http://localhost:8080
  docker compose down           # stop (add -v to delete the data)
  ```

## 15. Step 13 — Continuous integration (`.github/workflows/ci.yml`)

On every push to `main`/`dev` and on pull requests, GitHub Actions:
1. installs dependencies with `npm ci`
2. runs `npm run lint`
3. runs `npm test`
4. builds the React client
5. builds the Docker image

A red ❌ on GitHub means something broke before it reached production.

## 16. Step 14 — Deploy

**Render (Node):**
- build command `npm install && npm run build`
- start command `npm start`
- health check path `/api/health`
- environment variables `MONGO_URI`, `JWT_SECRET`, `NODE_ENV=production`
- in MongoDB Atlas Network Access, allow Render to connect

**Or** deploy the Docker image to any container platform.

---

## 17. Step 15 — The storefront and demo checkout

**Why:** a dashboard only manages data. A store makes the app useful: customers buy, and staff fulfil orders.

1. **Stock quantities.** `inStock: true/false` became `stock: 12` plus `lowStockThreshold`. "Low stock" compares two fields of the same document, so the filter uses `$expr`. `npm run migrate` upgrades old data.
2. **Public store API** (`/api/store/*`) returns only public fields and needs no sign-in. Order placement and lookup are rate-limited.
3. **Quote first.** The cart only sends `{ productId, quantity }`. `POST /api/store/quote` prices it from the database in **integer cents** (`8999`, not `89.99`, to avoid floating-point errors), adds delivery ($9.99 or free pickup) and 13% HST, and reports stock problems. The cart and checkout pages show the server's numbers.
4. **Checkout in a transaction** (`store.service.js`):
   1. re-price the cart
   2. start a MongoDB transaction
   3. for each item, `updateOne({ _id, stock: { $gte: qty } }, { $inc: { stock: -qty } })`; if no document matched, it just sold out, so abort
   4. charge the payment provider; a decline throws a 402 and aborts
   5. save the order

   Either everything happens or nothing does. Transactions need a **replica set**: Atlas is one, the tests use `MongoMemoryReplSet`, and Docker starts Mongo with `--replSet`.

   **On a plain local MongoDB (standalone)** transactions aren't available, so `src/utils/atomic.js` checks once and switches to **compensation**: each step registers an "undo" (put the stock back, refund the charge, free the time slot), and if a later step fails the undo steps run in reverse. The conditional updates (`stock >= qty`, `count < capacity`, `status still unchanged`) work on any MongoDB, so overselling, overbooking and double-cancelling are still impossible. `tests/standalone.test.js` runs the key flows on a standalone database to prove it.
5. **Idempotency.** The checkout page makes one random key per attempt. If the same key arrives twice (a double-click, a retry), the server returns the existing order instead of charging again.
6. **Demo payment, built like the real thing.**
   - The card form checks the Luhn checksum, expiry and CVC in the browser, then "tokenizes" (only the test cards are accepted).
   - Only `{ token, brand, last4 }` reaches the server, the same rule Stripe.js follows: card numbers never touch your server.
   - The server talks to a **payment provider interface** (`services/payments`). Swapping the mock for Stripe means writing one file with the same `charge`/`refund` methods.
7. **Orders are snapshots.** Each order copies the item names and prices at purchase time, so later product edits never rewrite history. Status flow: `paid → ready → completed`, or `cancelled` (admin only), which restocks the items and refunds, again in a transaction. Every change is recorded in `statusHistory`.
8. **Guest tracking.** Customers look up an order with its number + email. A wrong email gives the same 404 as a missing order, so order numbers can't be used to see other people's orders.
9. **Staff accounts.** With a public shop, open sign-up would let any shopper into the dashboard. Now only the first account can sign up (it becomes admin), and admins create staff accounts on the Users page.
10. **React structure.** `main.jsx` routes `/admin/*` to `AdminApp` and everything else to `StoreApp`. The cart is a React context saved to localStorage. Shop filters are stored in the URL query string. Admin CSS is scoped under `.app-shell` and store CSS under `.store`, so they can't clash.
11. **Tests.** `tests/store.test.js` covers server-side pricing, ignored browser prices, decline rollback, overselling, two buyers racing for the last unit, idempotency, address validation, guest lookup, status changes, and cancel/restock.

### Repair bookings

1. **Calendar.** `GET /api/store/repairs/slots` builds the next 14 days from the store hours in `src/config/store.js`. A repair can start every 30 minutes, as long as it finishes before closing (a 60-minute repair on a 10am–8pm day starts between 10:00 and 19:00). Times less than an hour away aren't offered.
2. **Shop-local time.** Dates are stored as `'2026-10-31'` and times as `'14:30'` in the shop's time zone (`America/Toronto`, see `src/utils/storeTime.js`), so a server running in UTC can't move a booking to the wrong day.
3. **Capacity without overbooking.** Each time slot has a counter (`SlotCounter`). Booking runs `findOneAndUpdate({ key, count: { $lt: 2 } }, { $inc: { count: 1 } }, { upsert: true })` inside a transaction with the booking insert. When the slot is full, the filter doesn't match, the upsert tries to insert a duplicate key, the unique index rejects it, and the API answers `409 SLOT_FULL`. A test sends four bookings for the same time at once; exactly two succeed.
4. **Cancelling** decreases the counter, so the time becomes available again.
5. **Statuses:** `booked → checked_in → in_repair → ready → collected`, or `cancelled` from the first two. Each change is recorded in `statusHistory`, which drives the progress steps on the Track page.
6. **One Track page for everything.** Order numbers start with `JT-` and booking numbers with `RB-`, so the page knows which API to ask. Orders and bookings made in the browser are saved in localStorage and listed under "On this device".
7. **Tests:** `tests/repairs.test.js` (calendar, capacity, concurrency, invalid times, validation, idempotency, lookup, status flow, cancel frees the slot).

## 18. How the project evolved

1. **v1:** Express + Pug server-rendered admin pages, no login.
2. **v1.5:** React (Vite) SPA, JSON API, sign up / sign in with a single 7-day JWT.
3. **Fixes:**
   - removed `.env` from git
   - timestamps so sorting works
   - no negative prices
   - fixed table misalignment
   - fixed state leaking between pages
   - redirect on expired session
4. **v2:**
   - layered architecture, Zod validation, central error handling
   - access + refresh tokens with rotation, roles and ownership, rate limiting, helmet
   - pagination, search, filters, aggregation stats
   - Swagger docs, health check, logging, graceful shutdown
   - 33 tests, Docker, CI
   - React split into components with toasts, loading and error states
5. **v3 (current):**
   - customer storefront (shop, cart, checkout, tracking)
   - demo payments behind a provider interface
   - stock quantities and transactional checkout
   - Orders management, revenue on the Overview
   - staff accounts created by admins
   - repair bookings with a time-slot calendar, one Track page for orders and repairs
   - 61 tests

## 19. Possible next steps

- TypeScript on the backend
- React Query (TanStack Query) for client-side caching
- Password reset and email verification
- Image uploads (multer + Cloudinary)
- Real Stripe Checkout + webhooks (swap the mock provider)
- Repair bookings with a deposit
- Order confirmation emails
- Frontend tests (Vitest + React Testing Library) and end-to-end tests (Playwright)

## 20. Interview talking points

- **Why layers?** Business logic in services can be tested and reused without HTTP; controllers stay thin.
- **Authentication vs. authorization:** `requireAuth` vs. `requireRole` / `assertCanModify`.
- **Why httpOnly cookies, not localStorage?** JavaScript (and therefore XSS) can't read them. `sameSite` plus a JSON-only API limit CSRF.
- **Why short access tokens + refresh tokens?** Less damage from a leaked token, and sessions can be revoked.
- **What is refresh token rotation?** Each refresh token works once. Reuse means theft, so revoke everything.
- **Why bcrypt and not SHA-256 for passwords?** bcrypt is deliberately slow and salted; SHA-256 is fast, which makes brute-forcing easy. (Refresh tokens are long random strings, so a fast SHA-256 hash is fine for them.)
- **How does Express 5 handle async errors?** Rejected promises go to the error middleware automatically.
- **Why `Promise.all` in list?** The page query and the count run in parallel instead of one after the other.
- **Scaling:** the API is stateless (JWT), so you can run more instances behind a load balancer; add indexes for new queries; cache stats in Redis.
- **How does checkout avoid overselling?** A conditional `$inc` (`stock >= qty`) inside a transaction; a test races two buyers for the last unit.
- **Why cents?** `0.1 + 0.2 !== 0.3` in JavaScript; integers don't have that problem.
- **Why idempotency keys?** Networks retry and people double-click; payments must not happen twice.
- **What went wrong?** The `.env` leak: how it was detected, fixed, and prevented.
