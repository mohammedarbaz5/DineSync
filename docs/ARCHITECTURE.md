# DineSync architecture

[Overview](../README.md) · [Data model](DATABASE.md) · [HTTP reference](API.md) · [Design trade-offs](ENGINEERING-DECISIONS.md)

One deployment serves one restaurant. The web app has separate routes for guests, kitchen, waiters and administrators. The browser talks to the same origin for both HTTP and Socket.IO. Express is the public application boundary. Spring owns the order lifecycle and financial records.

## Service boundaries

```mermaid
flowchart LR
  Browser["React views"] -->|"HTTP /api/v1"| Proxy["Vite or Nginx"]
  Browser <-->|"Socket.IO"| Proxy
  subgraph Node["Express process"]
    Gateway["Routes + Zod"]
    Auth["JWT and current session checks"]
    Rooms["Role and visit rooms"]
    Gateway --> Auth
    Rooms --> Auth
    Gateway -->|"notify"| Rooms
  end
  Proxy --> Gateway
  Proxy <--> Rooms
  Gateway -->|"HTTP /internal + service credential"| Spring["Spring Boot"]
  subgraph Mongo["One MongoDB replica set"]
    Visits[("Catalog, staff, visits, calls")]
    Money[("Orders, bills, payments")]
  end
  Auth --> Visits
  Gateway --> Visits
  Spring --> Money
```

- [Vite](../frontend/vite.config.ts) proxies development traffic. [Nginx](../frontend/nginx.conf) serves the built client, falls back to `index.html` for browser routes and proxies WebSocket upgrades in Compose.
- [Express](../express-backend/src/app.ts) applies the origin guard, request IDs, validation, rate limits and error envelopes. [Authentication](../express-backend/src/middleware/auth.ts) checks each guest’s active visit and participant entry or the staff login, account and role. Guest access lasts up to eight hours. Staff access lasts 15 minutes with an eight-hour refresh cookie.
- The [Spring client](../express-backend/src/clients/spring.ts) sends a server-only bearer credential. [Spring security](../spring-backend/src/main/java/com/dinesync/security/InternalSecurity.java) checks it for all paths except `/actuator/health`. Compose publishes only the web port. Local development also starts separate backend listeners.
- The two services use distinct collections in one database. There is no distributed transaction, external payment processor or durable message broker.

## From QR to an accepted ticket

```mermaid
sequenceDiagram
  participant G as Guest
  participant E as Express
  participant M as MongoDB
  participant J as Spring
  participant K as Kitchen
  G->>E: Resolve table token and join with name
  E->>M: Validate table and join active visit in transaction
  E-->>G: Guest actor and signed access token
  G->>E: Add menu selection at cart version V
  E->>M: Validate owner and save priced selection
  E-->>G: Cart changed, refetch current version
  G->>E: Confirm group cart with version and operation key
  E->>M: Reprice and save frozen pending request
  E->>J: Submit snapshot with the same key
  J->>M: Commit order and updated bill together
  J-->>E: Created order or matching previous order
  E->>M: Clear matching pending cart and store last result
  E-->>G: HTTP 201 with order
  E-->>K: change event for order creation
  K->>E: Fetch active tickets
  K->>E: Accept ticket
  E->>J: Validate and advance order
  J->>M: Save event and refreshed bill atomically
  J-->>E: Updated order
  E-->>G: change event for acceptance
  G->>E: Refetch bill with order history
```

This diagram shows the successful path. HTTP responses and socket notifications can arrive in either order. The [guest routes](../express-backend/src/routes/guest.ts) enforce line ownership. Any active participant can confirm the entire cart. The [checkout service](../express-backend/src/services/checkout.ts) reads current menu prices and active guests, checks the submitted version and stores a snapshot before calling Java.

## Checkout failure cases

| Condition | What happens | Recovery |
| --- | --- | --- |
| Another diner edits first | A stale version or optimistic write conflict returns 409. | Read the current cart and review it again. |
| A price or option changed | A changed pricing fingerprint updates the stored stamps and returns `PRICE_CHANGED`. Invalid choices can also fail validation. | Review updated amounts or edit the selection. |
| A dish becomes unavailable | Checkout rejects the item and leaves the cart intact. | Its owner removes it or waits for availability. |
| Spring times out or returns an ambiguous error | Express keeps the pending key and snapshot. Incoming edits are blocked. | Use **Retry order**. The stored request is sent again, including the original cart version. |
| Spring returns 409 or 422 | Express removes the matching pending lock but retains the lines. | Correct the issue and confirm again. |
| The same order arrives twice | [Ledger.place](../spring-backend/src/main/java/com/dinesync/service/Ledger.java) compares the key’s stored submission, including items and cart version. A matching request returns the order. Different content conflicts. | A repeat of the last confirmed request can also be answered by Express. |

A retry requires a caller. There is no background worker to resolve an abandoned pending checkout. [Browser scenarios D, E and G](../e2e/restaurant.spec.ts) cover concurrent submission, menu changes and a Spring outage. Scenario H exercises the gap between the two database writes. A [test proxy](../e2e/stack.ts) drops the successful Spring reply. At that point the order and bill exist, while Express still holds a pending cart. Reloading the page and choosing **Retry order** must recover the same ticket and clear the cart without changing the bill.

## Lifecycle and authority

```mermaid
stateDiagram-v2
  [*] --> PLACED
  PLACED --> ACCEPTED: Kitchen
  PLACED --> REJECTED: Kitchen with reason
  PLACED --> CANCELLED: Guest at table with reason
  ACCEPTED --> PREPARING: Kitchen
  PREPARING --> READY: Kitchen
  READY --> SERVED: Waiter
  REJECTED --> [*]
  CANCELLED --> [*]
  SERVED --> [*]
```

The [operations router](../express-backend/src/routes/operations.ts) also allows an admin to perform valid transitions. The [ledger](../spring-backend/src/main/java/com/dinesync/service/Ledger.java) checks the current state, appends an event and recalculates the bill. Cancelled and rejected orders remain in history and contribute nothing to the amount due.

The cart must be clear before payment. Every eligible ticket must be served. Only successful charges reduce an outstanding share. A positive paid balance locks the split and blocks further orders. To close a visit, staff must resolve open calls, clear pending work and settle the bill. Closure revokes guest access and marks the table dirty. Cleaning makes it available again.

## How the screens stay synchronized

```mermaid
flowchart TD
  Write["Successful gateway operation"] --> Notify["notify with event ID"]
  Notify --> Visit["Visit room and staff rooms"]
  Notify --> All["All clients for menu changes or reset"]
  Visit --> UI["Live component"]
  All --> UI
  UI --> Dedup["Ignore recently seen event IDs"]
  Dedup --> Invalidate["Invalidate active queries"]
  Reconnect["Socket reconnect"] --> Invalidate
  Invalidate --> Read["Refetch authorized HTTP data"]
  Poll["20 second query refresh"] --> Read
  Read --> Render["Render saved state"]
```

[Socket.IO](../express-backend/src/sockets/live.ts) authenticates at connection time, joins rooms chosen by the server and rechecks access every 30 seconds. Session events target all staff roles plus the relevant visit. Other staff-only events stay in staff rooms. A closed session also disconnects its guest sockets.

The [Live component](../frontend/src/components/common/UI.tsx) handles `change` packets containing an event name, ID, version and optional session. A version can be a timestamp or a session revision. The client uses the ID for duplicate suppression. [TanStack Query](../frontend/src/services/api.ts) handles invalidation, focus refresh and periodic reads. A reconnect recovers persisted changes, without a queue of offline submissions.
