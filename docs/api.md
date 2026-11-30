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
