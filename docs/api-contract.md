# ShopStock API contract

Base URL: `http://localhost:3000` (the web app reads it from `VITE_API_URL`). All bodies are JSON. Dates are
ISO 8601 in UTC (`2026-10-01T08:00:00.000Z`); a day or month in a query (`since=2026-11-24`, `month=2026-11`)
means that day or month in Phnom Penh time (UTC+7). Text is trimmed by the server before it is checked. Optional
text left out is saved as `""` on a category, supplier or user, and as `null` for `invoiceNo`, `note`,
`rejectReason` and `imageUrl`. Fields not listed for a body are refused with 400. Fields "set by the server" are
never accepted in a body.

Errors use one shape everywhere:
`{ "statusCode": 400, "message": "Name is required", "fields": { "name": "Name is required" } }`.
`message` is one sentence the app shows as it is; `fields` (field → message) is there only when fields are
wrong, so the form can show each message under its field. This differs from Nest's default (`message` as an
array) because the web app already reads this shape.
Status codes: 400 invalid body or query, 401 no or expired token, 403 role not allowed, 404 not found
(message "Not found"; also another storekeeper's movement, delivery or write-off), 409 clashes with saved data.

## Resources

**Category**: `id` (int), `name` (1–50 chars, unique ignoring case), `description` (≤ 200 chars, optional),
`createdAt`, `updatedAt` (ISO 8601, set by the server).
Messages: "Name is required", "Name can have at most 50 characters", "Description can have at most 200
characters", "This name is already used" (409), "Move or delete its products first" (409, deleting while
products use it).

**Supplier**: `id` (int), `name` (1–80 chars, unique ignoring case), `phone` (optional; 9 or 10 digits starting
with 0, spaces removed), `email` (optional; valid email, ≤ 100 chars), `address` (≤ 200 chars, optional),
`createdAt`, `updatedAt` (ISO 8601, set by the server).
Messages: "Name is required", "Name can have at most 80 characters", "Phone must be 9 or 10 digits and start
with 0", "Email is not valid", "Email can have at most 100 characters", "Address can have at most 200
characters", "This name is already used" (409), "Move or delete its products first" (409, deleting while
products, deliveries or write-offs use it).

**Product**: `id` (int), `sku` (`DRK-0001`: 3 letters, a dash, 4 digits; upper-cased first; unique), `name`
(1–100 chars), `categoryId` (int, existing category), `supplierIds` (int[], existing suppliers, each once; empty =
no supplier yet), `preferredSupplierId` (int or null: one of `supplierIds`; null only when the list is empty),
`unit` (`CASE` | `BOX` | `BAG` | `PACK` | `PIECE`), `costPrice` (≥ 0, ≤ 2 decimals; not sent to staff),
`quantity` (int, set by the server: 0 at first, then changed only by movements), `reorderLevel` (int 0–10,000),
`targetLevel` (int 1–10,000, higher than `reorderLevel`), `isActive` (boolean, set by the server; false =
archived), `imageUrl` (string or null, set by the server: null), `createdAt`, `updatedAt` (ISO 8601, set by the
server). Low stock = active and `quantity <= reorderLevel`. The supplier list is stored in the bridge table
ProductSupplier; the preferred supplier is used by the reorder list and to preset deliveries.
Messages: "SKU must be 3 letters, a dash and 4 digits, like DRK-0001", "Name is required", "Name can have at
most 100 characters", "Choose a category", "Choose a supplier", "Choose a preferred supplier", "Choose a storage
unit", "Cost price must be 0 or more", "Cost price can have at most 2 decimal places", "Cost price is too high"
(above 99,999,999.99, the most the database column holds), "Reorder level must be a
whole number, 0 or more", "Reorder level can be at most 10,000", "Target level must be a whole number, 1 or
more", "Target level can be at most 10,000", "Target level must be higher than the reorder level", "SKU already
exists" (409), "Archive it instead" (409).

**User**: `id` (int), `fullName` (1–60 chars), `username` (3–20 lowercase letters or numbers; lower-cased first;
unique), `phone` (9 or 10 digits starting with 0, spaces removed; unique), `role` (`STAFF` | `MANAGER`, set by the
server: new accounts are `STAFF`), `isActive` (boolean, set by the server), `mustChangePassword` (boolean, set
by the server: true after create or reset), `createdAt`, `updatedAt` (ISO 8601, set by the server). `password`
is accepted only in a body (8+ chars with a letter and a number) and saved as a bcrypt `passwordHash`, which is
never sent back.
Messages: "Full name is required", "Full name can have at most 60 characters", "Username must be 3–20 lowercase
letters or numbers", "Phone must be 9 or 10 digits and start with 0", "Password must have 8 or more characters,
with a letter and a number", "This username is already taken" (409), "This phone number is already used" (409),
"You cannot deactivate your own account".

**Delivery**: `id` (int), `supplierId` (int, existing supplier), `invoiceNo` (≤ 30 chars, optional),
`receivedById` (int, set by the server: who received it), `receivedAt` (ISO 8601, set by the server), `lines`
(StockMovement[], in answers only: one `PURCHASE` movement per product). The body to create one sends
`supplierId`, `invoiceNo` and `lines`: 1–50 of `{ productId, quantity }`, each product once, active, quantity
1–10,000. A product delivered by a supplier that is not yet on its supplier list gets that supplier added; it
becomes the preferred one only if the product had no supplier yet. The user who received a delivery can add lines
to it on the same day (in Phnom Penh time); after that it is closed. The delivery, its movements and the new
quantities are saved in one transaction: if one line is refused, nothing is saved.
Messages: "Choose the supplier who delivered", "Invoice number can have at most 30 characters", "Add at least one
product", "A delivery can have at most 50 products", "Choose a product" (a `productId` that does not exist), "A
product can be on a delivery only once", "Quantity must be a whole number from 1 to 10,000", "This
product is archived. Restore it first" (409), "This delivery can no longer be changed" (409).

**WriteOff**: `id` (int), `productId` (int, existing active product), `reason` (`DAMAGED` | `EXPIRED` |
`RETURN_TO_SUPPLIER`), `quantity` (int 1–10,000, not more than in stock), `note` (1–200 chars), `supplierId` (int:
required for `RETURN_TO_SUPPLIER`, an existing supplier; otherwise null), `status` (`PENDING` | `APPROVED` |
`REJECTED`, set by the server), `requestedById` (int, set by the server), `createdAt` (ISO 8601, set by the
server), `reviewedById` (int or null, set by the server), `reviewedAt` (ISO 8601 or null, set by the server),
`rejectReason` (≤ 200 chars, required when rejecting; otherwise null).
A storekeeper's request is `PENDING` and does not change the stock. Approving it checks the stock again and
creates one stock movement (`OUT`, same reason, −quantity, `writeOffId` set); rejecting it needs a reason and
changes nothing in stock. Only a `PENDING` request can be approved or rejected. A manager's own write-off is
`APPROVED` at once, by themselves.
Messages: "Choose a reason", "Quantity must be a whole number from 1 to 10,000", "Not enough stock: only N left",
"A note is required for this reason", "Note can have at most 200 characters", "Choose the supplier you return it
to", "Please give a reason for rejecting", "This product is archived. Restore it first" (409), "This write-off was
already reviewed" (409).

**StockMovement**: the stock ledger. Every row is a real change of a product's quantity; rows are never edited or
deleted, and mistakes are fixed with an adjustment. `id` (int), `productId` (int, existing active product),
`userId` (int, set by the server: who changed the stock; for a write-off, the manager who approved it), `type`
(`IN` | `OUT` | `ADJUST`), `reason` (`IN`: `PURCHASE` | `RETURN_FROM_SHOP`; `OUT`: `TO_SHOP` | `DAMAGED` |
`EXPIRED` | `RETURN_TO_SUPPLIER`; null for `ADJUST`), `change` (int, never 0, set by the server: +quantity,
−quantity, or counted − current), `quantityAfter` (int ≥ 0, set by the server), `unitCost` (set by the server:
the product's `costPrice` at that moment; not sent to staff), `deliveryId` (int or null, set by the server: the
delivery of a `PURCHASE` line), `writeOffId` (int or null, set by the server: the approved write-off), `note`
(≤ 200 chars; required for `ADJUST`, optional for `RETURN_FROM_SHOP` and `TO_SHOP`, null otherwise: a write-off's
note stays on the write-off), `createdAt` (ISO 8601, when the stock changed).
A `PURCHASE` is recorded through a delivery and `DAMAGED`, `EXPIRED`, `RETURN_TO_SUPPLIER` through a write-off;
`POST /movements` takes `RETURN_FROM_SHOP` (`IN`) and `TO_SHOP` (`OUT`). The body sends `quantity` (int
1–10,000) when recording, or `counted` (int 0–10,000) when adjusting.
Messages: "Quantity must be a whole number from 1 to 10,000", "Not enough stock: only N left", "Choose a
reason", "Note can have at most 200 characters", "Counted quantity must be a whole number from 0 to 10,000", "No
difference to adjust", "A note is required for an adjustment", "This product is archived. Restore it first" (409).

## Endpoints

Auth: **Public** = no token needed; **Logged in** = any role; **Manager** = manager only. Every route that is not
public answers 401 without a valid token, and a Manager route answers 403 to staff. These two are not repeated
in the tables. An `:id` that is not a whole number answers 400.

Built in M2: categories, suppliers, products and deliveries, without login (the Auth column is enforced from M3;
until then a delivery is recorded as received by the first active manager). Write-offs, stock movements, users and
auth come in M3, and reports in M4.

### Categories and suppliers

| Method | Path | Body | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| GET | `/categories` | | 200 Category[] sorted by `name` | | Logged in |
| GET | `/categories/:id` | | 200 Category | 400, 404 | Logged in |
| POST | `/categories` | name, description? | 201 Category | 400 invalid or unknown field, 409 name already used | Manager |
| PATCH | `/categories/:id` | name?, description? | 200 Category | 400, 404, 409 name already used | Manager |
| DELETE | `/categories/:id` | | 204 | 404, 409 products use it | Manager |
| GET | `/suppliers` | | 200 Supplier[] sorted by `name` | | Logged in |
| GET | `/suppliers/:id` | | 200 Supplier | 400, 404 | Logged in |
| POST | `/suppliers` | name, phone?, email?, address? | 201 Supplier | 400 invalid or unknown field, 409 name already used | Manager |
| PATCH | `/suppliers/:id` | name?, phone?, email?, address? | 200 Supplier | 400, 404, 409 name already used | Manager |
| DELETE | `/suppliers/:id` | | 204 | 404, 409 products, deliveries or write-offs use it | Manager |

### Products

`GET /products` query (all optional): `search` (part of the name or SKU, ignoring case), `categoryId`,
`supplierId` (products that have this supplier on their list), `stock` (`low`, `out` or `low,out`: low stock or
out of stock), `status` (`active` | `archived` | `all`, default `active`), `sort` (`name` | `quantity` | `reorder`
| `cost` | `value`, default `name`; `value` = `quantity × costPrice`), `dir` (`asc` | `desc`, default `asc`),
`page` (int ≥ 1, default 1), `perPage` (int ≥ 1, default 10; above 50 is cut to 50). Filters combine. It answers
a page: `{ items, total, page, perPage }`, where `total` counts all matching products. For staff, `status` is
always `active`, `costPrice` is left out, and `sort=cost` or `sort=value` answers 400.
`GET /products/options` answers every product at once (no pages) with only the fields that pickers, search and
low-stock counts need, and no money, so it is the same for staff and managers.

| Method | Path | Body | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| GET | `/products?search=&categoryId=&supplierId=&stock=&status=&sort=&dir=&page=&perPage=` | | 200 Page of Product | 400 bad query value (page below 1, unknown sort) | Logged in |
| GET | `/products/options` | | 200 `{ id, sku, name, unit, categoryId, supplierIds, preferredSupplierId, quantity, reorderLevel, isActive }[]` sorted by `name` (staff: active only) | | Logged in |
| GET | `/products/:id` | | 200 Product (staff: no `costPrice`) | 400, 404 (staff: also archived) | Logged in |
| POST | `/products` | sku, name, categoryId, supplierIds?, preferredSupplierId?, unit, costPrice, reorderLevel, targetLevel | 201 Product with `quantity` 0, `isActive` true | 400 invalid or unknown field, 409 SKU already exists | Manager |
| PATCH | `/products/:id` | any of the POST fields | 200 Product | 400, 404, 409 SKU already exists | Manager |
| PATCH | `/products/:id/archive` | | 200 Product with `isActive` false | 404 | Manager |
| PATCH | `/products/:id/restore` | | 200 Product with `isActive` true | 404 | Manager |
| DELETE | `/products/:id` | | 204 | 404, 409 has movements or write-offs ("Archive it instead") | Manager |

### Deliveries

`GET /deliveries` query (all optional): `supplierId`, `since`, `page`, `perPage` (as for products). It answers a
page of deliveries, newest first, each with its lines. Staff see only the deliveries they received.

| Method | Path | Body | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| GET | `/deliveries?supplierId=&since=&page=&perPage=` | | 200 Page of Delivery | 400 bad query value | Logged in |
| GET | `/deliveries/:id` | | 200 Delivery with its lines | 400, 404 (staff: also another user's delivery) | Logged in |
| POST | `/deliveries` | supplierId, invoiceNo?, lines | 201 Delivery with its lines; each product's quantity goes up | 400 invalid field or unknown product, 409 product archived | Logged in |
| POST | `/deliveries/:id/lines` | productId, quantity | 201 StockMovement (the new line); the quantity goes up | 400 invalid field, 404, 409 product archived or delivery closed | Logged in |

There is no PATCH or DELETE on a delivery: it is a record of what arrived; a mistake is fixed with an adjustment.

### Write-offs

`GET /write-offs` query (all optional): `status` (several with commas, for example `status=PENDING,REJECTED`),
`productId`, `requestedById`, `since`, `page`, `perPage` (as for products). It answers a page, newest first;
`status=PENDING` alone answers oldest first, for the Approvals page. Staff see only their own requests.

| Method | Path | Body | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| GET | `/write-offs?status=&productId=&requestedById=&since=&page=&perPage=` | | 200 Page of WriteOff | 400 bad query value | Logged in |
| GET | `/write-offs/:id` | | 200 WriteOff | 400, 404 (staff: also another user's request) | Logged in |
| POST | `/write-offs` | productId, reason, quantity, note, supplierId? | 201 WriteOff: `PENDING`, or a manager's own `APPROVED` with the stock going down | 400 invalid field, unknown product or not enough stock, 409 product archived | Logged in |
| PATCH | `/write-offs/:id/approve` | | 200 WriteOff `APPROVED`; one stock movement created | 400 not enough stock, 404, 409 already reviewed | Manager |
| PATCH | `/write-offs/:id/reject` | rejectReason | 200 WriteOff `REJECTED`; stock unchanged | 400 no reason, 404, 409 already reviewed | Manager |

### Stock movements

`GET /movements` query (all optional): `productId`, `userId`, `type`, `reason` (each can list several values
with commas, for example `type=IN,OUT`), `deliveryId`, `since` (a day, `2026-10-12`: on or after it), `search`
(product name or SKU, note, user's name, the delivery's supplier or invoice number, ignoring case), `sort`
(`date` | `product` | `type` | `reason` | `quantity` | `user` | `value`, default `date`; `date` = `createdAt`),
`dir` (default `desc`), `page`, `perPage` (as for products). It answers `{ items, total, page, perPage,
totalValue }`, where `totalValue` is the value (`change × unitCost`) of the whole result. For staff: without
`productId` only their own movements; with `productId` all movements of that product but without `userId`;
never `unitCost` or `totalValue`; `sort=user` or `sort=value` answers 400.

| Method | Path | Body | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| GET | `/movements?productId=&userId=&type=&reason=&deliveryId=&since=&search=&sort=&dir=&page=&perPage=` | | 200 Page of StockMovement | 400 bad query value | Logged in |
| GET | `/movements/export?` (same query as `/movements`, without `page` and `perPage`) | | 200 CSV file `shopstock-moves.csv` with every matching movement: Date (Phnom Penh time), Product, SKU, Type, Reason, Quantity, Stock after, Supplier, Invoice no., Recorded by, Value | 400 bad query value | Manager |
| GET | `/movements/:id` | | 200 StockMovement | 400, 404 (staff: also another user's movement) | Logged in |
| POST | `/movements` | productId, type, reason, quantity, note? | 201 StockMovement (`RETURN_FROM_SHOP` or `TO_SHOP`); the quantity changes | 400 invalid field, unknown product or not enough stock, 409 product archived | Logged in |
| POST | `/products/:id/adjust` | counted, note | 201 StockMovement (`ADJUST`) | 400 invalid field or no difference, 404, 409 product archived | Manager |

There is no PUT, PATCH or DELETE on `/movements/:id`: a movement is never edited or deleted.

### Users

| Method | Path | Body | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| GET | `/users` | | 200 User[] sorted by `fullName` | | Manager |
| GET | `/users/:id` | | 200 User | 400, 404 | Manager |
| POST | `/users` | fullName, username, phone, password | 201 User (`STAFF`, active, `mustChangePassword` true) | 400 invalid or unknown field, 409 username already taken or phone already used | Manager |
| PATCH | `/users/:id` | fullName?, username?, phone? | 200 User | 400, 404, 409 username already taken or phone already used | Manager |
| PATCH | `/users/:id/deactivate` | | 200 User with `isActive` false | 400 own account, 404 | Manager |
| PATCH | `/users/:id/activate` | | 200 User with `isActive` true | 404 | Manager |
| PATCH | `/users/:id/password` | password | 200 User with `mustChangePassword` true | 400 weak password, 404 | Manager |

There is no public sign-up and no DELETE: a storekeeper who leaves is deactivated, so their movements keep their name.

### Auth

| Method | Path | Body | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/login` | username, password | 200 `{ token, user }` (token valid 1 hour) | 400 missing field, 401 wrong username or password, 403 account deactivated | Public |
| GET | `/auth/me` | | 200 User (the logged-in user) | | Logged in |
| PATCH | `/auth/password` | current, next, confirm | 200 User with `mustChangePassword` false | 400 invalid field or current password wrong | Logged in |

The token is sent as `Authorization: Bearer <token>`.
Messages: "Invalid username or password" (401, the same for a wrong username or a wrong password), "This
account is deactivated" (403), "Enter your current password", "Password must have 8 or more characters, with a
letter and a number", "Choose a password different from the current one", "The two passwords are not the
same", "Current password is wrong".

### Reports

| Method | Path | Body | Success | Errors | Auth |
| --- | --- | --- | --- | --- | --- |
| GET | `/reports/reorder` | | 200 groups by preferred supplier: `{ supplier, lines: { product, suggested, cost }[], cost }[]` | | Manager |
| GET | `/reports/monthly?month=2026-11` | | 200 `{ month, stockValue, stockIn, stockOut, losses, categories, topToShop, lossMoves }` | 400 month not `YYYY-MM` | Manager |

Reorder: active products with `quantity <= reorderLevel`, `suggested = targetLevel − quantity`, `cost =
suggested × costPrice`, grouped by their preferred supplier; products without a supplier are in a group with
`supplier: null`.
Monthly: the movements of that month; values use each movement's `unitCost`; losses are the write-off movements
(`DAMAGED`, `EXPIRED`, `RETURN_TO_SUPPLIER`) and negative adjustments; `categories` holds the in, out and losses per
category (and per product inside it); `topToShop` is the 5 products sent to the shop most; a month with no
movements answers zeros and empty lists.

## Seed data

`npx prisma db seed` fills the database from `web/db.json`, which it only reads. `db.json` has the same lists and
fields as this contract (`users`, `categories`, `suppliers`, `products`, `deliveries`, `write-offs`, `movements`),
with two differences that only the mock needs; the seed converts them:

- Passwords are in a separate `passwords` list in plain text, because the web app checks them itself until login
  is built. The seed saves each one as the user's bcrypt `passwordHash` (the demo password is `shopstock1`).
- Dates have no time zone (`2026-09-01T08:00:00`). They are Phnom Penh time; the seed saves them in UTC
  (`2026-09-01T01:00:00.000Z`).

Ids stay the same, and new rows continue after the highest id. A product's `supplierIds` and
`preferredSupplierId` become its rows in ProductSupplier.
