# DineSync API

[Home](../README.md) · [Architecture](ARCHITECTURE.md) · [Postman collection](DineSync.postman_collection.json)

The default public base is `http://localhost:5173/api/v1` through Vite or Nginx. Native Express also listens on port 5000 by default. Use the configured web origin in a browser. All paths below are relative to `/api/v1`.

## Run an order in Postman

Import [DineSync.postman_collection.json](DineSync.postman_collection.json) and run the whole collection with **Collection Runner**. Set `baseUrl` to the web origin plus `/api/v1`, without a trailing slash. Use a fresh, isolated demo with the seeded menu and a clean, empty Table 03.

The run obtains demo staff sessions and a guest session, places and replays a pizza order, moves it through service, pays by simulated UPI, verifies the bill, closes the visit and marks the table clean. It writes demo records. There is no reset request. IDs and tokens are run-local variables. Requests sent individually need their prerequisite variables. Keep response history private.

## Protocol and access

Send JSON with `Content-Type: application/json` except for image uploads. Authenticated requests use `Authorization: Bearer <access>`. Browser writes with an Origin header must match `PUBLIC_URL`. Successful JSON responses wrap the result in `{ "success": true, "data": ... }`. Binary files and CSV use the response body directly. The gateway sends `X-Request-Id`.

```sh
curl http://localhost:5173/api/v1/health
```

```json
{"success":true,"data":{"mongo":true,"spring":true}}
```

Health uses HTTP 503 when either dependency is unavailable. The health response still uses the data envelope. Other failures normally use an error envelope.

| Method and route | Access | Input and result |
| --- | --- | --- |
| GET `/health` | Public | Gateway MongoDB connection and Spring health |
| GET `/demo` | Public | Demo flag, Table 07 link, token and QR image when available |
| GET `/tables/public/:token` | Public | Checks the table and venue, returns number and settings |
| POST `/sessions/join` | Public | `{"token":"<table UUID>","name":"Mira"}` → 201 with actor and guest access |
| POST `/auth/login` | Public | `{"demo":"KITCHEN"}` in demo mode, or staff `email` and `password`. Returns actor and access, sets an HTTP-only refresh cookie. |
| GET `/auth/me` | Signed in | Current actor |
| POST `/auth/refresh` | Staff refresh cookie | `{"session":"<login UUID>"}` plus `X-DineSync: 1`. Returns a new access token. |
| POST `/auth/logout` | Staff | Revokes the login and clears its cookie |
| POST `/demo/seed` or `/demo/reset` | Demo admin | Seed may repopulate incomplete data. Reset replaces demo records and invalidates logins. |

Staff roles are `ADMIN`, `WAITER` and `KITCHEN`. A guest token is scoped to a participant and active visit. A table token only permits the join flow. Staff access lasts 15 minutes. Guest tokens and staff refresh sessions last up to eight hours. See [auth](../express-backend/src/middleware/auth.ts) and [request handling](../express-backend/src/app.ts).

## Menu, visit and shared cart

| Method and route | Access | Purpose |
| --- | --- | --- |
| GET `/menu` | Signed in | Categories, items and settings. Admin sees archived records too. |
| GET `/categories` or `/menu/:id` | Signed in | Active categories or one dish by UUID |
| GET `/sessions/current`, `/cart` or `/sessions/:id/participants` | Guest | Active visit, participants, cart, version, review flag and pending key if present |
| POST `/sessions/:id/leave` | Guest | Requires own items cleared, no pending submission and any bill settled |
| POST `/cart/items` | Guest | Add one selection at an expected version |
| PATCH or DELETE `/cart/items/:item` | Owning guest | Replace the line selection, or delete using just `version`. Use the cart line ID. |
| POST `/cart/submit` or `/orders` | Guest | Confirm the whole table’s cart. Requires `Idempotency-Key` and `version`. Returns 201. |

**Example** — Read the visit version and the dish’s `_id` from the menu. Substitute actual IDs and versions in these illustrative bodies. The server looks up prices, rejects unknown selection fields and assigns the owner.

```json
{
  "version": 1,
  "line": {
    "itemId": "<menu item UUID>",
    "qty": 1,
    "size": "Regular",
    "spice": "Medium",
    "extras": ["Extra basil"],
    "note": "Please slice into six pieces",
    "shared": false
  }
}
```

Adding a line returns the line array. Read `GET /cart` again for the updated version. Send `POST /cart/submit` with a fresh UUID in the `Idempotency-Key` header and a JSON body such as `{"version":2}`. A successful response includes these fields, abridged here for a pizza with basil only.

```json
{
  "success": true,
  "data": {
    "id": "<order UUID>",
    "number": "<ticket number>",
    "session": "<visit UUID>",
    "status": "PLACED",
    "total": 34020
  }
}
```

If the response is lost or returns 503, call `GET /cart` before submitting again.

- When `pending` contains a UUID, send that UUID as `Idempotency-Key` and the returned `version` in the request body. The gateway replays the original saved submission. A new key receives 409 while the cart is pending.
- If the cart is clear, check `GET /orders` for the original order ID before creating another order. A confirmed order uses its submission key as its ID.

See [checkout](../express-backend/src/services/checkout.ts) and [validation](../express-backend/src/validators/input.ts).

## Tickets, calls and table operations

| Method and route | Access | Input and constraints |
| --- | --- | --- |
| GET `/orders` | Signed in | Optional `session`, `table`, `search`, `status`, `page`, `size`, `from` and `until`. Guest session is enforced. Zero-based page, default size 50, maximum 500. |
| PATCH `/orders/:id/status` | See below | `{"status":"ACCEPTED"}`. Rejection and cancellation also require `reason`. |
| GET `/floor` | Waiter or admin | Table state, current visit, open calls and bill |
| POST `/assistance` | Guest | `{"kind":"Drinking water","message":"Two glasses"}`. Returns 201. One open call per kind per visit. |
| GET `/assistance` | Guest, waiter or admin | Visit calls for guests and open calls for staff |
| PATCH `/assistance/:id/status` | Owner or floor staff | Owners may cancel pending calls. Floor staff send `ACKNOWLEDGED`, then `COMPLETED` in a `status` field. |
| POST `/sessions/:id/close` | Waiter or admin | Requires empty cart, no pending order, resolved calls, final ticket states and no unpaid balance |
| POST `/tables/:id/clean` | Waiter or admin | Makes a dirty table available |

Kitchen moves `PLACED → ACCEPTED → PREPARING → READY`. A waiter sets `SERVED`. Kitchen can reject and a guest at the table can cancel a placed order. An admin can perform valid transitions. For example, `{"status":"REJECTED","reason":"Sold out"}`. See [operations](../express-backend/src/routes/operations.ts) and [guest routes](../express-backend/src/routes/guest.ts).

## Billing and feedback

Money is integer INR paise. `31395` represents ₹313.95. Use a fresh UUID in `Idempotency-Key` for each new payment, keeping the same key and body on a retry.

| Method and route | Access | Input or result |
| --- | --- | --- |
| GET `/bills/:session` or `/invoices/:session` | Own visit, waiter or admin | Bill JSON or null before ordering |
| GET `/invoices/:session/download` | Same | PDF demo invoice |
| POST `/bills/:session/split` | Same | `{"mode":"ITEMS"}`, `EQUAL` or `FULL`. Staff also supply a participant `owner` UUID. A successful payment locks the allocation. |
| POST `/payments/simulate` | Guest | `{"amount":31395,"method":"UPI","result":"SUCCESS"}`. Supports `CARD`, and outcomes `FAILED` and `CANCELLED` too. |
| POST `/payments/cash` | Waiter or admin | `{"session":"<visit UUID>","owner":"<participant UUID>","amount":31395}` |
| POST `/feedback` | Guest | `{"overall":5,"food":5,"service":4,"comment":"Great pizza","dishes":[]}`. Returns 201 after full settlement. |

All eligible orders must be served and the cart clear before payment. Partial charges cannot exceed the owner’s unpaid share. Feedback accepts integer scores from 1 through 5 and optional entries like `{"itemId":"<served item UUID>","rating":5}` in the dishes array.

## Administration

All routes below require `ADMIN`. See [catalog](../express-backend/src/routes/catalog.ts), [reports](../express-backend/src/routes/reports.ts) and the [exact body schemas](../express-backend/src/validators/input.ts).

| Method and route | Function |
| --- | --- |
| GET `/admin/tables`, `/admin/staff`, `/admin/settings` | Tables and active visits, staff with audit history, or venue settings |
| POST `/menu`, `/categories`, `/admin/tables`, `/admin/staff` | Create a record. For example, `{"number":"13","capacity":4,"active":true}` creates a table. |
| PATCH the corresponding path plus `/:id` | Send the full editable record. For table token rotation add `"regenerate":true` after closing any visit. |
| PATCH `/admin/settings` | Update venue settings. Rates use basis points. |
| PATCH `/menu/:id/availability` or DELETE `/menu/:id` | Send `{"available":false}` or archive a dish |
| POST `/admin/images` | Raw JPEG, PNG or WebP up to 4 MB. Returns an image path served under `/images/`. |
| GET `/admin/tables/:id/qr?type=pdf` | Table code as `png`, `svg` or `pdf` |
| GET `/admin/analytics`, `/admin/dashboard` or `/admin/reports` | Sales, preparation, chart data and current operational counts |
| GET `/admin/reports/export` or `/admin/feedback` | CSV of chart data, or feedback with optional `rating` |

Report and feedback reads require UTC ISO timestamps, for example `?from=2026-01-01T00:00:00Z&until=2026-02-01T00:00:00Z`. The start is inclusive and end exclusive. Choose a range that includes your demo data. Sales totals count successful payments by payment time. Active tables and open calls are current counts.

## Errors and service contract

```json
{
  "success": false,
  "error": {
    "code": "PRICE_CHANGED",
    "message": "Prices or options changed. Check the updated total and confirm again.",
    "requestId": "<request UUID>"
  }
}
```

| HTTP | Client action |
| --- | --- |
| 400 / 413 / 422 | Correct malformed, oversized or invalid input |
| 401 / 403 | Refresh staff access, rejoin a valid visit or check role and origin |
| 404 | Confirm the resource or table code |
| 409 | Refetch the cart, ticket or bill. Check availability, pending work and version. |
| 429 | Wait before retrying |
| 503 | Check service health. Preserve the operation key on an ambiguous write. |

The [Spring OpenAPI document](http://127.0.0.1:8080/v3/api-docs) describes **internal routes only** at the default native Spring port. It requires the service bearer credential, so an unauthenticated browser receives 401. Compose keeps it private. The gateway does not publish Swagger UI. See [Orders.java](../spring-backend/src/main/java/com/dinesync/controller/Orders.java) for the contract. Keep service credentials out of the browser and Postman collection.
