# ZetStore

ZetStore is a full-stack storefront for workshop tools, electronics, and supplies. Customers can browse products, manage a cart, create an account, save delivery details, and review orders.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Requirements](#requirements)
- [Run locally](#run-locally)
- [Configuration](#configuration)
- [API overview](#api-overview)
- [Data model and checkout](#data-model-and-checkout)
- [Deployment](#deployment)
- [Security and production notes](#security-and-production-notes)
- [Useful commands](#useful-commands)

## Features

- Searchable, filterable catalog with product descriptions, specifications, inventory, and image fallbacks.
- Customer registration and sign-in, profile editing, account order history, and persisted carts.
- Guest carts that merge into the customer cart on sign-in.
- Checkout with server-calculated INR totals: 18% GST and ₹99 shipping below ₹2,500 (free shipping at or above ₹2,500).
- Order receipts with saved item names and prices.

## Architecture

```mermaid
flowchart LR
  subgraph Client["Customer browser"]
    UI["React 18 SPA<br/>React Router"]
    APIClient["Frontend API client"]
    UI --> APIClient
  end

  subgraph Delivery["Frontend delivery"]
    Vite["Vite dev server<br/>127.0.0.1:3000"]
    Proxy["Vite /api proxy<br/>(development)"]
    Static["Production static build<br/>frontend/dist"]
  end

  subgraph Server["Backend service"]
    Middleware["Express middleware<br/>Security headers · CORS · rate limits"]
    Routes["REST API routes<br/>Auth · catalog · cart · orders"]
    SQLite["better-sqlite3"]
    DB[("SQLite database<br/>persistent storage")]
    Middleware --> Routes --> SQLite --> DB
  end

  Vite -. serves app .-> UI
  Static -. serves app .-> UI
  APIClient -- "/api/* in development" --> Proxy --> Middleware
  APIClient -- "VITE_API_URL in production" --> Middleware
```

The frontend is a single-page application. Vite serves it during development; the production build is a static `frontend/dist` directory. The Express API owns authentication, validation, inventory checks, pricing calculations, and persistence. SQLite is initialized and migrated when the backend starts.

## Project structure

```text
zetwerk-ecommerce/
├── backend/
│   ├── db/              # SQLite connection, schema, migrations, seed catalog
│   ├── middleware/      # Authentication and error handling
│   ├── routes/          # Auth, account, products, cart, and orders endpoints
│   ├── utils/           # Session handling and request validation
│   ├── data/            # Local SQLite database (generated; do not commit)
│   ├── .env.example     # Backend configuration example
│   └── server.js        # Express app and HTTP server
├── frontend/
│   ├── public/          # Static assets, including favicon and image fallback
│   ├── src/
│   │   ├── api/         # API client
│   │   ├── components/  # Shared UI
│   │   ├── context/     # Auth and cart state
│   │   ├── pages/       # Catalog, product, account, cart, and checkout screens
│   │   └── utils/       # Formatting and frontend helpers
│   ├── vercel.json      # SPA route rewrite for Vercel
│   └── vite.config.js   # Dev server and API proxy
└── README.md
```

## Requirements

- Node.js 20 or newer
- npm

## Run locally

Run each service in its own terminal from the project root.

Install dependencies and start the backend:

```bash
cd backend
npm ci
npm run dev
```

The API listens on `http://localhost:5000`. On first start, it creates `backend/data/zetstore.db`, initializes the schema, applies migrations, and seeds missing catalog products. The default development CORS origins are `http://localhost:3000` and `http://127.0.0.1:3000`.

In a second terminal, start the frontend:

```bash
cd frontend
npm ci
npm run dev
```

Open `http://127.0.0.1:3000`. Vite proxies `/api` requests to the local backend.

The API health endpoint is `http://localhost:5000/api/health`.

## Configuration

Backend environment variables (see [`backend/.env.example`](backend/.env.example)):

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | API listening port | `5000` |
| `DB_PATH` | SQLite database file path | `backend/data/zetstore.db` (relative to the backend working directory) |
| `CORS_ORIGINS` | Comma-separated allowed browser origins | Local development origins in development; none in production |
| `TRUST_PROXY` | Trust one reverse proxy for client IP detection and rate limiting | `false` |

In production, explicitly set `CORS_ORIGINS` to the exact frontend origin(s), without trailing slashes.

The frontend accepts `VITE_API_URL`, the base URL of the deployed backend API, with no trailing slash. When omitted, API requests use the same origin; locally, Vite proxies those requests to port `5000`.

## API overview

All endpoints are prefixed with `/api`. JSON request bodies are used where applicable.

| Area | Routes | Access |
| --- | --- | --- |
| Health | `GET /health` | Public |
| Products | `GET /products`, `GET /products/:id` | Public |
| Authentication | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` | Register/login are public; remaining routes require sign-in |
| Customer account | `GET /account/profile`, `PATCH /account/profile`, `GET /account/orders?offset=0`, `POST /account/orders/:orderId/cancel`, `DELETE /account/orders/:orderId` | Sign-in required |
| Cart | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:productId`, `DELETE /cart/items/:productId` | Guest or signed-in |
| Orders | `POST /orders`, `GET /orders/:orderId` | Checkout requires sign-in; receipt lookup is scoped to the current session |

Signed-in requests send `Authorization: Bearer <token>`. Cart/order requests also use the `x-session-id` header to identify the browser session. The frontend API client creates and persists this ID in local storage.

## Data model and checkout

SQLite stores:

- **Products**: catalog details, specifications, and stock.
- **Users and auth sessions**: customer credentials/profile and hashed, expiring session tokens.
- **Cart items**: quantities associated with a guest session or customer account.
- **Orders and order items**: customer/order totals and a snapshot of purchased product names, unit prices, and quantities.

Order placement runs in a database transaction: the API validates the checkout payload and available inventory, computes totals from the server-side cart, inserts the order and line items, decrements stock, and clears the cart. Any failure rolls the transaction back. Profile order history is paginated in batches of 20.

Customers can cancel a confirmed order within one hour of placement. The API checks the order owner and cancellation deadline, marks the order cancelled, and restores its stock in one transaction. Cancelled orders stay in purchase history and cannot be cancelled again.

The database uses SQLite WAL mode and foreign-key enforcement. Back up the database file and its storage as a unit using a SQLite-aware backup method; do not copy a live database file without accounting for its WAL files.

## Deployment

### Backend API

Deploy `backend/` as a Node.js web service (for example, on Render):

- Build command: `npm ci`
- Start command: `npm start`
- Use Node.js 20 or newer.
- Configure `CORS_ORIGINS` with the deployed frontend origin.
- Set `TRUST_PROXY=true` when the service is behind one trusted reverse proxy.
- Attach persistent storage and set `DB_PATH` to a database file on that storage, for example `/var/data/zetstore.db`.
- Keep a single API instance when using SQLite. Use a shared database such as PostgreSQL if the service needs multiple instances.

Check `https://<api-host>/api/health` after deployment.

### Frontend

Deploy `frontend/` as a static Vite application (for example, on Vercel):

- Set the project root directory to `frontend/`.
- Set `VITE_API_URL` to the deployed backend URL.
- Build command: `npm run build`
- Output directory: `dist`

[`frontend/vercel.json`](frontend/vercel.json) provides the SPA rewrite needed for direct navigation to client-side routes. Configure the backend's `CORS_ORIGINS` with the deployed frontend origin, then redeploy the frontend if its environment variables change.

## Security and production notes

- The API enables Helmet security headers, origin-based CORS, a 100 KB JSON body limit, and a rate limit on login/registration.
- Passwords are hashed with Node.js `scrypt`; session tokens are stored hashed and expire after 30 days.
- Keep secrets and `.env` files out of source control. Use HTTPS in production and restrict database/storage access.
- Checkout records confirmed orders and receipts, but **payment processing is not integrated**. An order is not evidence of payment.
- Seed catalog data is for demonstration. Review products, pricing, tax, shipping, privacy, and legal requirements before a public launch.
- SQLite is suitable for a single API instance with persistent disk storage; it is not a shared database for horizontally scaled instances.

## Useful commands

```bash
# Build the frontend for production
cd frontend
npm run build

# Preview the production build locally
npm run preview

# Check dependency advisories (run in backend/ and frontend/)
npm audit
```
