# Milestones

Checklist and "explain your design" answers for each milestone. Each milestone is due at the end of its week and submitted as a Git tag (`m0`, `m1`, …).

## Overview

- [x] M0 Proposal (week 3)
- [x] M1 Frontend prototype (week 5)
- [ ] M2 Backend API (week 7)
- [ ] M3 Integrated app (week 9)
- [ ] M4 Feature complete (week 12)
- [ ] M5 Deployed (week 14)
- [ ] Final presentation and defence (week 16, code frozen at tag `final` end of week 15)

TODO

## M0 Proposal (week 3)

- [x] `PROPOSAL.md` follows the template in Appendix A
- [x] Problem stated in two sentences; target users and at least 2 roles named
- [x] 6–10 user stories, with acceptance criteria for the 3 most important
- [x] MVP scope split into must-have and nice-to-have
- [x] Entity list with main attributes and relations; at least 3 entities
- [x] Chosen stretch feature named
- [x] Tagged `m0`

**Which story did you cut from the MVP, and why?**

I cut stock counts that storekeepers submit and the manager approves. They needed another entity (StockCount), two more screens and a second approval flow next to write-offs, which is too much for one person in the time we have. The manager now adjusts stock directly after counting a product, with a note (story 8), so the counts can still be corrected.

TODO

## M1 Frontend prototype (week 5)

- [x] Wireframes (photo or tool) of the 3–5 main screens in `docs/wireframes/`
- [x] Component tree per screen in `docs/components.md` (components, props, events, who owns each piece of state)
- [x] Vue 3 + TypeScript app created with Vite in `web/`; strict mode on; ESLint passes
- [x] Entities in `src/types.ts`
- [x] At least 4 routes, including a detail page with a route parameter, and a 404 page
- [x] Route guard for the manager-only pages
- [x] At least one form with client-side validation and a message under each field
- [x] `db.json` shaped like the real API (one array per entity, linked by ids); `json-server` with an `api` script
- [x] A Pinia store and a service layer (`src/api/http.ts` plus one file per resource) calling the mock API
- [x] Loading, empty, error and success states visible
- [x] README section on how to run it (`npm run api`, `npm run dev`)
- [x] Work on the `frontend-setup` branch, merged by pull request
- [x] Tagged `m1`

**What state lives in the store and what stays inside a component? Why?**

The store keeps what several pages need or what must survive changing pages: the logged-in user and token (top bar, dashboard, route guard), the products (list, product page, dashboard, approvals), categories and suppliers, the movements and the pending write-offs, and the delivery being unpacked (lastDelivery), so the next product's form is filled in. One copy means that after recording a movement, every page shows the new quantity.
A component keeps what only it uses and can throw away: the text typed in a form, the field error messages, the search text and filters, cards or list view, and whether a menu or dialog is open. Keeping these local keeps the store small, and each page starts clean.

TODO

## M2 Backend API (week 7)
- [x] API contract (`docs/api-contract.md`) and ERD in `docs/`
  - [x] Each resource and its fields, with types and rules (lengths, ranges, required or optional)
  - [x] One table row per endpoint: method, path, body, success status, error statuses
  - [x] Which routes need a login and which role (login is added in week 8)
  - [x] `db.json` from M1 has the same shape as the contract
- [x] NestJS API with one module per resource (controller, service, DTOs)
  - [x] NestJS project created (`npx @nestjs/cli new api`)
  - [x] First module built in memory, with DTOs and validation
- [x] Prisma schema, migrations and a seed script; PostgreSQL runs in Docker
  - [x] In-memory services replaced with Prisma, with the same routes and status codes
  - [x] `.env.example` and `prisma/migrations` committed; `.env` never committed
- [x] CRUD endpoints for at least 3 entities, with server-side validation
- [x] A transaction wherever two writes must succeed or fail together
- [x] Correct status codes (200, 201, 204, 400, 404) and consistent error JSON
- [x] README: how to start the database, migrate, seed and run the API
- [x] Tagged `m2`

**Why did you choose this relation (1-N or N-N) between two of your entities?**

I chose N-N between Product and Supplier: one product can be bought from several suppliers and one supplier sells many products, so neither table can hold the other's id. The bridge table ProductSupplier holds one row per pair (the two ids together are the primary key) plus `isPreferred`, which the reorder list uses. I chose 1-N between Product and StockMovement: each movement belongs to exactly one product, so `productId` is in StockMovement. Product and User are also N-N in real life, but every link has its own data (how much, why, stock after, the cost that day), so StockMovement is an entity with its own id rather than a plain bridge: the same user can move the same product many times. WriteOff to StockMovement is 1-1: an approved request creates exactly one movement, and a pending or rejected one creates none, so only real stock changes are in the ledger.

## M3 Integrated app (week 9)

- [ ] `User` model with a role, and the relations that say who owns what
- [ ] Frontend calls the real API; the mock is gone
- [ ] Registration, login, logout; passwords hashed
- [ ] Guards on the API for authentication, roles and ownership
- [ ] API contract updated: which routes need a login, which role, and which return 403
- [ ] Route guards in Vue; the UI hides what a role cannot do
- [ ] Security checklist from week 9 run on the app; findings fixed or listed
- [ ] 3-minute demo in the practice session
- [ ] Tagged `m3`

**Where is the token stored in the browser, and what attack does that choice protect against or expose?**

TODO

## M4 Feature complete (week 12)

- [ ] Every MVP user story works end to end
- [ ] Stretch feature implemented
- [ ] Unit tests for core services; e2e tests for the main endpoints; all green
- [ ] Swagger documentation available
- [ ] Tagged `m4`

**Pick one test. What bug would it catch?**

TODO

## M5 Deployed (week 14)

- [ ] Dockerfiles for frontend and backend; `docker-compose.yml` for the whole stack
- [ ] Running on the school server with HTTPS, or starting locally with one `docker compose up`
- [ ] GitHub Actions workflow runs lint, tests and build on every push
- [ ] README complete (Appendix B); no secrets in the repository
- [ ] Tagged `m5`

**What happens, step by step, between `git push` and your change being live?**

TODO

## Final presentation and defence (week 16)

- [ ] Code frozen and tagged `final` (end of week 15)
- [ ] Demo (5 min): main user stories live, logged in as each role
- [ ] Architecture walkthrough (5 min): system diagram, data model, one decision you would change
- [ ] Code defence (10 min): explain any part, trace one request click → DB → back, make a small live change
