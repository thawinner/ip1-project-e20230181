# ShopStock API

NestJS REST API with Prisma and PostgreSQL. How to start the database, migrate, seed, run the API and the tests
is in the main [README](../README.md); the endpoints are in [docs/api-contract.md](../docs/api-contract.md).

## Folders

- `src/<resource>/` — one module per resource: controller (routes), service (rules and database), `dto/` (body
  and query checks with their messages)
- `src/common/` — the validation pipe, the error filter (`{ statusCode, message, fields? }`), shared decorators
- `src/prisma/` — the database connection
- `src/generated/prisma/` — the Prisma client, made by `npx prisma generate` (not committed)
- `prisma/schema.prisma` — the tables; `prisma/migrations/` — the SQL that creates them; `prisma/seed.ts` — the
  demo data from `web/db.json`
- `test/` — e2e tests, on the `shopstock_test` database

## Scripts

| Command | What |
|---|---|
| `npm run start:dev` | The API on `PORT` (3000), restarts on every save |
| `npm run build` / `npm run start:prod` | Build into `dist/`, then run it |
| `npm test` | Unit tests |
| `npm run test:e2e` | e2e tests over HTTP |
| `npm run lint` / `npm run format` | oxlint / Prettier |
| `npx prisma migrate dev` | Apply the migrations (and create a new one after a schema change) |
| `npx prisma db seed` | Empty the tables and fill them from `web/db.json` |
| `npx prisma generate` | Make the Prisma client again after a schema change |
