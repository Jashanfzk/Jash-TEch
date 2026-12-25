# JashTech Dashboard

![CI](https://github.com/Jashanfzk/Assignment1-Fullstack/actions/workflows/ci.yml/badge.svg)

A full-stack store for a small tech shop: a **customer storefront** with cart and checkout, plus an **admin-only dashboard** for inventory and orders.
**Express 5 + MongoDB** REST API with JWT cookie authentication, role-based access, and A **React 19 (Vite)** client written in TypeScript.

| | URL |
| --- | --- |
| Customer shop | `/` (shop, product pages, cart, checkout, order tracking) |
| Admin dashboard (admins only) | `/admin` |
| API docs | `/api/docs` |

**Live demo:** https://jash-tech.onrender.com

## Features

### Customer storefront
- Home page, shop with category filter, search, sorting and pagination (filters live in the URL, so results can be shared)
- Product pages with stock badges ("Only 3 left", "Sold out") and a quantity picker
- Cart saved in the browser (localStorage); prices and stock are always re-checked by the server
- Checkout: contact details, **free store pickup or $9.99 local delivery**, **13% HST**
- **Demo payment**: a realistic card form (Luhn check, expiry, CVC) that works like Stripe. The card number never leaves the browser; only a token is sent. Test cards: `4242 4242 4242 4242` succeeds, `4000 0000 0000 0002` is declined.
- Order confirmation page and guest order tracking (order number + email)

### Repair bookings
- Repairs page with how-it-works steps, prices and a **Book this repair** button on each service
- Booking form: choose a repair, then a **day and time** from a 14-day calendar (built from store hours and the repair's length; 2 technicians per time slot), device, problem and contact details
- No payment online: customers pay in store. Each booking gets a number like `RB-20261031-123456`.
- **Track** page accepts order numbers (`JT-…`) and booking numbers (`RB-…`), and lists the orders and bookings made on this device so they open in one click
- Staff **Repairs** page: upcoming/today/all, *Check in → Start repair → Mark ready → Mark collected*; cancelling frees the time slot

### Checkout engine
- Server-side pricing in **integer cents**; the browser's prices are ignored
- **MongoDB transaction**: reserve stock, charge, save the order. A decline or sell-out rolls everything back.
- **No overselling**: stock decreases only if enough is left
- **Idempotency key**: double-clicking "Pay" can't create two orders
- Payment provider behind an interface (`src/services/payments/`), so Stripe can replace the mock without touching checkout

### Admin dashboard
- **Orders**: search, filter by status, expand for details, mark *ready*, then *completed*; admins can cancel (restocks items and refunds)
- **Overview**: revenue today and all time, open orders, inventory value, low-stock alerts, recent orders, top categories
- **Products** with stock quantities, low-stock thresholds and image URLs; **Services** shown in the store when active
- **Admin-only access**: there is no sign-up page. The first admin is created on the server with `npm run create-admin`; after that, admins add other admins on the Admins page

### Platform
- **Products & services CRUD** with server-side pagination, search, filters and sorting
- **Authentication:** bcrypt password hashing, 15-minute access token + 7-day refresh token in httpOnly cookies, refresh token rotation with reuse detection, server-side sign out
- **Authorization:** only `admin` accounts can sign in or call any dashboard API. The role is re-checked in the database on every request, so setting an account to *No access* (`user`) locks it out immediately and revokes its sessions.
- **Validation** with Zod, returning field-level errors (`{ error: { message, code, details } }`)
- **Security:** helmet headers (CSP), rate-limited sign in, 10 kb body limit, no mass assignment, regex-safe search
- **Overview dashboard** powered by MongoDB aggregation (stock counts, average prices, top categories, recent items)
- **Ops:** structured logging (pino), `/api/health`, graceful shutdown, Docker + Docker Compose, GitHub Actions CI
- **Docs:** interactive OpenAPI/Swagger UI at `/api/docs`
- **Testing:** Selenium browser checks with CSV inputs, product extraction, failure screenshots, and execution logs

## Testing

See [tests/selenium/README.md](tests/selenium/README.md) for setup, coverage, and reports. Selenium checks browser behavior; it does not replace direct API or concurrency testing.

## Resume summary

- Built an online store with repair booking, guest order tracking, and simulated checkout.
- Secured admin features using JWT access and refresh tokens and role-based permissions.
- Added stock checks and booking limits to prevent overselling and overbooking.
- Added Selenium browser tests with CSV inputs, product extraction, screenshots, and logs.

## Tech stack

| Layer | Tools |
| --- | --- |
| API | Node.js 22, TypeScript, Express 5, Mongoose 8, Zod |
| Auth | jsonwebtoken, bcryptjs, cookie-parser, express-rate-limit |
| Client | React 19, React Router 7, Vite 7, TypeScript |
| Quality | Selenium WebDriver, ESLint |
| Ops | Docker, Docker Compose, GitHub Actions, pino, helmet |

## Project structure

```
server.js                 # entry: connect DB, start server, graceful shutdown
src/
  app.js                  # builds the Express app
  config/env.js           # validates environment variables at startup
  routes/                 # URL -> middleware -> controller
  controllers/            # HTTP in/out only
  services/               # business logic and database access
  models/                 # Mongoose schemas
  middleware/             # auth, validation, rate limit, error handling
  validators/             # Zod request schemas
    payments/             # payment provider interface (mock now, Stripe later)
  docs/openapi.js         # OpenAPI spec for /api/docs
  config/store.js         # tax rate, delivery fee, max quantity
scripts/
  seed.js                 # demo products + services for an empty database
  migrate-stock.js        # one-time upgrade: inStock yes/no -> stock quantities
  create-admin.js         # create an admin (or give an existing account admin access)
tests/selenium/           # browser tests and CSV inputs
client/src/
  store/                  # customer storefront (pages, cart, demo payment)
  admin/                  # admin dashboard (pages, catalog config)
  components/             # shared Toast and Pagination
```

## Getting started

### Option A: Docker (no MongoDB setup needed)

```bash
docker compose up --build
docker compose exec app npm run create-admin -- you@example.com "Your Name"   # first admin
```
Open http://localhost:8080 for the shop and http://localhost:8080/admin for the dashboard. This starts the app and a local MongoDB (as a single-node replica set, which transactions need) and adds demo products.

### Option B: Node.js

Requires Node 20.19+ and a MongoDB **replica set** connection string. MongoDB Atlas clusters are replica sets, including the free tier.

```bash
npm install
cp .env.example .env      # then set MONGO_URI and JWT_SECRET
npm run seed              # optional: demo products for an empty database
npm run create-admin -- you@example.com "Your Name"   # asks for a password
npm run build             # builds the React client
npm start                 # http://localhost:3000 (shop) and /admin (dashboard)
```

### Development

```bash
npm run dev               # API with auto-restart (port 3000)
cd client && npm run dev  # React dev server with hot reload (proxies /api to port 3000)
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the server |
| `npm run dev` | Start with auto-restart on file changes |
| `npm run build` | Install client dependencies and build the React app |
| `npm test` | Run Selenium against a running, seeded app |
| `npm run test:selenium` | Run Selenium browser checks |
| `npm run lint` | ESLint |
| `npm run create-admin -- you@example.com "Your Name"` | Create an admin account (prompts for the password, or reads `ADMIN_PASSWORD`). If the email already exists, gives it admin access |
| `npm run seed` | Add demo products and services (only if none exist) |
| `npm run migrate` | Upgrade old products from in-stock yes/no to stock quantities |

### Environment variables

| Name | Required | Default | Notes |
| --- | --- | --- | --- |
| `MONGO_URI` | yes | — | MongoDB connection string |
| `JWT_SECRET` | yes | — | 16+ characters; the server refuses the placeholder in production |
| `PORT` | no | `3000` | |
| `NODE_ENV` | no | `development` | `production` turns on secure cookies and JSON logs |
| `LOG_LEVEL` | no | `info` | |
| `AUTH_RATE_LIMIT` | no | `20` | Sign-in attempts per IP per 15 minutes |
| `COOKIE_SECURE` | no | `true` in production | Set `false` only for plain-http setups like local Docker |

## API

Full interactive docs: **`/api/docs`**. All errors use the shape `{ "error": { "message", "code", "details?" } }`.

### Auth

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/api/auth/signin` | Sign in (`email`, `password`). Admin accounts only; others get `403 NOT_ADMIN` |
| POST | `/api/auth/refresh` | Swap the refresh cookie for a new session (rotation) |
| POST | `/api/auth/signout` | Revoke the refresh token and clear cookies |
| GET | `/api/auth/me` | Current user |

### Storefront (public, no sign-in)

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/store/products` | Browse: `?page&limit&q&sort&category&stock=in` |
| GET | `/api/store/products/:id` | One product |
| GET | `/api/store/categories` | Categories with counts |
| GET | `/api/store/services` | Active services |
| POST | `/api/store/quote` | Price a cart: `{ items: [{ productId, quantity }], fulfillmentMethod }` → cents with tax and delivery, plus stock problems |
| POST | `/api/store/checkout` | Place an order: items, customer, fulfillment, payment token, idempotency key (`201`, or `402` declined / `409` sold out) |
| GET | `/api/store/orders/:orderNumber?email=` | Guest order lookup |
| GET | `/api/store/repairs/slots?serviceId=` | Next 14 days of repair start times, each marked available or not |
| POST | `/api/store/repairs` | Book: `serviceId`, `date`, `time`, `device`, `issue`, `customer`, idempotency key (`201`, or `409` if the time just filled up) |
| GET | `/api/store/repairs/:bookingNumber?email=` | Guest booking lookup |

### Repairs (staff)

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/repairs` | List: `?when=upcoming\|today\|all&status&q&page` |
| PATCH | `/api/repairs/:id/status` | `checked_in` → `in_repair` → `ready` → `collected`, or `cancelled` (frees the slot) |

### Orders (staff)

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/orders` | List: `?page&limit&q&status&sort` |
| GET | `/api/orders/:id` | One order |
| PATCH | `/api/orders/:id/status` | `ready` → `completed`; `cancelled` (admin only) restocks and refunds |

### Catalog (staff)

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/products` | List: `?page=1&limit=10&q=text&sort=-price&category=Audio&stock=low` |
| POST | `/api/products` | Create (`name`, `price` required; `stock`, `lowStockThreshold`, `category`, `imageUrl`, `description`) |
| GET | `/api/products/:id` | Get one |
| PUT | `/api/products/:id` | Update (owner or admin) |
| DELETE | `/api/products/:id` | Delete (owner or admin) |
| GET/POST/PUT/DELETE | `/api/services[/:id]` | Same for services (`title`, `price`, `details`, `duration`, `active`; filter `?active=true`) |
| GET | `/api/stats` | Overview numbers |

### Admin

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/users` | List users |
| POST | `/api/users` | Create an account (`name`, `email`, `password`; `role` defaults to `admin`) |
| PATCH | `/api/users/:id/role` | `admin` grants access, `user` removes it and signs them out (not your own) |

### System

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | `200` when the database is up, `503` otherwise |

## Deployment (Render)

- **Build command:** `npm install && npm run build`
- **Start command:** `npm start`
- **Environment:** `MONGO_URI`, `JWT_SECRET` (long and random), `NODE_ENV=production`
- **Health check path:** `/api/health`

Or deploy the Docker image to any container host.

## Upgrading an existing database

```bash
npm run migrate                           # in-stock yes/no -> stock quantities (10 or 0)
npm run create-admin -- you@example.com   # give your existing account admin access
```

There is no public sign-up, so use `create-admin` for the first admin. Accounts that were staff (`user`) before this change can no longer sign in until an admin gives them admin access.

---

Student project for HTTP5222 Assignment 1. See [PROJECT_STEPS.md](PROJECT_STEPS.md) for how it was built, step by step.
