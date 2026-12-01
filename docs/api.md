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
