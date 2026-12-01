# ShopStock API contract

The NestJS API in `api/`. The Vue app in `web/` calls it through `src/api/http.ts`.

## Basics

- Base URL (local): `http://localhost:3000`. The web app reads it from `VITE_API_URL`.
- Requests and responses are JSON (`Content-Type: application/json`).
- Ids are whole numbers given by the server.
- Dates are ISO 8601 strings in UTC, for example `2026-10-01T08:00:00.000Z`.
- Fields not listed for a request body are refused with 400.
- `DELETE` returns 204 with no body.

## Errors

Every error has the same JSON shape:

```json
{
  "statusCode": 400,
  "message": "Name is required",
  "fields": { "name": "Name is required" }
}
```

| Field        | Type                     | When                                                                    |
| ------------ | ------------------------ | ----------------------------------------------------------------------- |
| `statusCode` | number                   | Always; the same as the HTTP status                                     |
| `message`    | string                   | Always; one sentence the app can show as it is                          |
| `fields`     | object (field → message) | Only when one or more fields are wrong; one message per field           |

When a request has several wrong fields, `message` is the first field's message.

| Status | Meaning                                                                  |
| ------ | ------------------------------------------------------------------------ |
| 400    | The body or query is not valid                                           |
| 401    | No token, or the token has expired (login is added in week 8)            |
| 403    | Logged in, but the role is not allowed                                   |
| 404    | No record with this id, or a storekeeper opening another user's movement |
| 409    | Valid, but it clashes with saved data (a name already used, a product with movements) |

## Resources

Text fields are trimmed by the server before they are checked and saved. An optional text field left out or empty is saved as `""`.

### Category

| Field         | Type   | Rules                                                                                             |
| ------------- | ------ | ------------------------------------------------------------------------------------------------- |
| `id`          | number | Set by the server                                                                                 |
| `name`        | string | Required, 1–50 characters, unique ignoring upper and lower case                                   |
| `description` | string | Optional, at most 200 characters                                                                  |

Messages: "Name is required", "Name can have at most 50 characters", "Description can have at most 200 characters", "This name is already used" (409).

### Supplier

| Field     | Type   | Rules                                                                                                 |
| --------- | ------ | ----------------------------------------------------------------------------------------------------- |
| `id`      | number | Set by the server                                                                                     |
| `name`    | string | Required, 1–80 characters, unique ignoring upper and lower case                                       |
| `phone`   | string | Optional; when given, 9 or 10 digits starting with 0 (spaces are removed first)                       |
| `email`   | string | Optional; when given, a valid email address, at most 100 characters                                   |
| `address` | string | Optional, at most 200 characters                                                                      |

Messages: "Name is required", "Name can have at most 80 characters", "Phone must be 9 or 10 digits and start with 0", "Email is not valid", "Email can have at most 100 characters", "Address can have at most 200 characters", "This name is already used" (409).

### Product

| Field          | Type           | Rules                                                                                              |
| -------------- | -------------- | -------------------------------------------------------------------------------------------------- |
| `id`           | number         | Set by the server                                                                                  |
| `sku`          | string         | Required; 3 letters, a dash and 4 digits (`DRK-0001`); changed to upper case first; unique          |
| `name`         | string         | Required, 1–100 characters                                                                         |
| `categoryId`   | number         | Required; an existing category                                                                     |
| `supplierId`   | number or null | Optional (`null` = no supplier); when given, an existing supplier                                  |
| `unit`         | string         | Required; one of `CASE`, `BOX`, `BAG`, `PACK`, `PIECE`                                             |
| `costPrice`    | number         | Required; 0 or more, at most 2 decimal places (US dollars). Not sent to staff                      |
| `quantity`     | number         | Set by the server: 0 for a new product, then changed only by stock movements                       |
| `reorderLevel` | number         | Required; whole number from 0 to 10,000                                                            |
| `targetLevel`  | number         | Required; whole number from 1 to 10,000, higher than `reorderLevel`                                |
| `isActive`     | boolean        | Set by the server: `true` for a new product; `false` when archived (archive and restore endpoints) |
| `imageUrl`     | string or null | Set by the server: `null` (product photos are a nice-to-have)                                      |

A product is **low stock** when it is active and `quantity <= reorderLevel`.

Messages: "SKU must be 3 letters, a dash and 4 digits, like DRK-0001", "Name is required", "Name can have at most 100 characters", "Choose a category", "Choose a supplier", "Choose a storage unit", "Cost price must be 0 or more", "Cost price can have at most 2 decimal places", "Reorder level must be a whole number, 0 or more", "Reorder level can be at most 10,000", "Target level must be a whole number, 1 or more", "Target level can be at most 10,000", "Target level must be higher than the reorder level", "SKU already exists" (409), "Archive it instead" (409, deleting a product with movements).

### User

| Field                | Type    | Rules                                                                                     |
| -------------------- | ------- | ----------------------------------------------------------------------------------------- |
| `id`                 | number  | Set by the server                                                                         |
| `fullName`           | string  | Required, 1–60 characters                                                                 |
| `username`           | string  | Required; 3–20 lowercase letters or numbers; changed to lower case first; unique          |
| `phone`              | string  | Required; 9 or 10 digits starting with 0 (spaces are removed first)                       |
| `role`               | string  | Set by the server: `STAFF` for accounts the manager adds; `MANAGER` only from the seed    |
| `isActive`           | boolean | Set by the server: `true` for a new account; changed by the activate endpoint             |
| `mustChangePassword` | boolean | Set by the server: `true` after create or reset; `false` once the user sets their own     |
| `createdAt`          | string  | Set by the server (date and time)                                                         |

The password is sent only in a request body (`password` on create and reset): 8 or more characters, with a letter and a number. The server saves it as a bcrypt `passwordHash`, which is never sent back.

Messages: "Full name is required", "Full name can have at most 60 characters", "Username must be 3–20 lowercase letters or numbers", "Phone must be 9 or 10 digits and start with 0", "Password must have 8 or more characters, with a letter and a number", "This username is already taken" (409), "You cannot deactivate your own account" (400).

### StockMovement

Movements are never edited or deleted; mistakes are fixed with an adjustment.

| Field           | Type           | Rules                                                                                                   |
| --------------- | -------------- | ------------------------------------------------------------------------------------------------------- |
| `id`            | number         | Set by the server                                                                                       |
| `productId`     | number         | Required; an existing, active product                                                                   |
| `userId`        | number         | Set by the server: the user who recorded it                                                             |
| `type`          | string         | `IN` or `OUT` when recording; `ADJUST` only from the adjust endpoint                                    |
| `reason`        | string or null | `IN`: `PURCHASE` or `RETURN_FROM_SHOP`. `OUT`: `TO_SHOP`, `DAMAGED`, `EXPIRED` or `RETURN_TO_SUPPLIER`. `null` for `ADJUST` |
| `change`        | number         | Set by the server from `quantity` (sent in the body): `+quantity` for `IN`, `-quantity` for `OUT`; counted − current for `ADJUST` |
| `quantityAfter` | number         | Set by the server: the product's quantity after this movement                                           |
| `unitCost`      | number         | Set by the server: the product's `costPrice` at that moment (later price changes do not change it). Not sent to staff |
| `status`        | string         | Set by the server: `APPLIED`, `PENDING` or `REJECTED` (see below)                                       |
| `supplierId`    | number or null | `PURCHASE`: required, an existing supplier. Otherwise `null`                                            |
| `invoiceNo`     | string or null | `PURCHASE`: optional, at most 30 characters. Otherwise `null`                                           |
| `note`          | string or null | At most 200 characters. Required for `DAMAGED`, `EXPIRED`, `RETURN_TO_SUPPLIER` and `ADJUST`            |
| `reviewedById`  | number or null | Set by the server: the manager who approved or rejected it                                              |
| `rejectReason`  | string or null | Required when rejecting, at most 200 characters                                                         |
| `createdAt`     | string         | Set by the server (date and time)                                                                       |

Body when recording: `productId`, `type`, `reason`, `quantity` (whole number 1–10,000), `supplierId`, `invoiceNo`, `note`.
Body when adjusting: `counted` (whole number 0–10,000, different from the current quantity) and `note`.

Status:

- A write-off (`DAMAGED`, `EXPIRED`, `RETURN_TO_SUPPLIER`) recorded by a storekeeper is `PENDING`: the stock does not change yet, and `quantityAfter` is the current quantity.
- Approving sets `APPLIED`, checks the stock again, changes the product's quantity and sets `quantityAfter`. Rejecting sets `REJECTED` with `rejectReason`; the stock does not change.
- Everything else (including a manager's own write-offs) is `APPLIED` at once.
- Only a `PENDING` movement can be approved or rejected.

Messages: "Quantity must be a whole number from 1 to 10,000", "Not enough stock: only N left" (400), "Choose a reason", "A note is required for this reason", "Choose the supplier who delivered", "Invoice number can have at most 30 characters", "Note can have at most 200 characters", "Counted quantity must be a whole number from 0 to 10,000", "No difference to adjust", "A note is required for an adjustment", "Please give a reason for rejecting", "This product is archived. Restore it first" (409), "This movement was already reviewed" (409).
