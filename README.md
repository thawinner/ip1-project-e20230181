# ShopStock

Storage inventory for small shops: storekeepers record goods coming in and going out to the shop, and the manager approves write-offs, sees what to reorder and reads a monthly report. Live URL: _coming soon_.

## Screenshots

_Coming soon._

## Architecture

```
web (Vue) -> api (NestJS) -> PostgreSQL (Prisma)
```

- `web/` — Vue front end
- `api/` — NestJS REST API with Prisma
- `docker-compose.yml` — PostgreSQL and pgAdmin for development
- `docs/SPEC.md` — user stories, acceptance criteria and guard table
- `docs/api-contract.md` — every endpoint, field, rule and error message
- `docs/erd.md` — the database: ER diagram, relational model, rules

## Run it locally

You need Node.js 22.18 or newer and Docker Desktop.

### 1. Start the database

```bash
docker compose up -d     # PostgreSQL on localhost:5432, pgAdmin on http://localhost:5050
```

`docker compose down` stops both and keeps the data; `docker compose down -v` deletes it.

### 2. Set up and start the API

```bash
cd api
npm install                    # once
cp .env.example .env           # once; the values match docker-compose.yml
npx prisma migrate dev         # creates the tables
npx prisma db seed             # fills them with the demo data from web/db.json
npm run start:dev              # the API on http://localhost:3000, restarts on every save
```

`npx prisma db seed` empties every table first, so it also brings the demo data back after testing by hand.
Try it: `curl http://localhost:3000/products?stock=low`.

### 3. Start the web app

In M2 the web app still uses its mock API (`json-server` over `web/db.json`); it moves to the real API in M3.

```bash
cd web
npm install        # once
npm run api        # terminal 1: mock API on http://localhost:3001
npm run dev        # terminal 2: the app on http://localhost:5173
```

`npm run api` saves every change into `web/db.json`; `git checkout web/db.json` brings the demo data back.
More in `web/README.md` (every screen and its address, the other scripts).

### Look at the database

Open http://localhost:5050 and log in with `admin@example.com` / `shopstock`. Register a server once: host `db`
(not `localhost`), port `5432`, database, username and password all `shopstock`.

## Environment variables

| Variable | Where | Default | What |
|---|---|---|---|
| `DATABASE_URL` | `api/.env` | `postgresql://shopstock:shopstock@localhost:5432/shopstock?schema=public` | The database the API and Prisma use |
| `PORT` | `api/.env` | `3000` | The API port |
| `WEB_ORIGIN` | `api/.env` | `http://localhost:5173` | The web app address allowed to call the API (CORS) |
| `TEST_DATABASE_URL` | shell | the `shopstock_test` database | The database the e2e tests use |
| `VITE_API_URL` | `web` | `http://localhost:3001` | The API address the web app calls |

`api/.env` is never committed; `api/.env.example` shows what to put in it.

## Test accounts

Every account uses the password `shopstock1` (the seed saves it as a bcrypt hash).

| Username | Role | Notes |
|---|---|---|
| `dara` | Manager | Approves write-offs, sees cost prices, reorder list and reports |
| `sokha` | Staff | Records stock in and out |
| `vanna` | Staff | A second storekeeper |
| `rithy` | Staff | Temporary password: must set a new one first |
| `thida` | Staff | Deactivated: cannot log in |

## API documentation

`docs/api-contract.md` lists every endpoint with its body, success status, errors and who may call it. Every error
answers `{ "statusCode", "message", "fields"? }`. Built in M2:

| Resource | Endpoints |
|---|---|
| Categories | `GET /categories`, `GET/PATCH/DELETE /categories/:id`, `POST /categories` |
| Suppliers | `GET /suppliers`, `GET/PATCH/DELETE /suppliers/:id`, `POST /suppliers` |
| Products | `GET /products` (search, filters, sort, pages), `GET /products/options`, `GET/PATCH/DELETE /products/:id`, `POST /products`, `PATCH /products/:id/archive`, `PATCH /products/:id/restore` |
| Deliveries | `GET /deliveries`, `GET /deliveries/:id`, `POST /deliveries`, `POST /deliveries/:id/lines` |

Login, roles, write-offs, stock movements, users and reports come in M3 and M4. Until login exists, a delivery is
recorded as received by the first active manager.

## Tests

The e2e tests run on a separate database, `shopstock_test`, and empty its tables, so they never touch your data.
Create it once (and run the last command again after each new migration):

```bash
docker exec shopstock-db createdb -U shopstock shopstock_test
cd api
DATABASE_URL="postgresql://shopstock:shopstock@localhost:5432/shopstock_test?schema=public" npx prisma migrate deploy
```

Then, in `api/` with the database running:

```bash
npm test             # unit tests: DTO rules
npm run test:e2e     # e2e tests: every route over HTTP, on shopstock_test
npm run lint         # oxlint
npm run build        # TypeScript build into dist/
```
