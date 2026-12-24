# Storage model

[Architecture](ARCHITECTURE.md) · [Express schemas](../express-backend/src/models/data.ts) · [Spring records](../spring-backend/src/main/java/com/dinesync/model/Domain.java)

Use a MongoDB replica set. Each deployment has one restaurant, its own database and two services with distinct write responsibilities. The diagram shows logical associations. MongoDB does not enforce these as foreign keys.

```mermaid
erDiagram
    RESTAURANT ||--o{ TABLE : configures
    RESTAURANT ||--o{ STAFF : employs
    STAFF ||--o{ LOGIN : opens
    RESTAURANT ||--o{ CATEGORY : offers
    CATEGORY ||--o{ MENU_ITEM : groups
    TABLE ||--o{ SESSION : hosts
    SESSION ||--|{ PARTICIPANT : embeds
    SESSION ||--o{ CART_LINE : embeds
    MENU_ITEM ||--o{ CART_LINE : selected
    PARTICIPANT ||--o{ CART_LINE : owns
    SESSION ||--o{ CALL : receives
    SESSION ||--o{ REVIEW : collects
    SESSION ||--o{ ORDER : places
    ORDER ||--|{ ORDER_LINE : snapshots
    SESSION ||--o| BILL : accrues
    BILL ||--o{ PAYMENT : records
```

## Express writes

| Collections | Stored state and constraints |
| --- | --- |
| `restaurants`, `categories`, `menuItems` | Service settings, basis-point rates, menu options and availability. Names are unique within a restaurant for each collection. |
| `staff`, `logins`, `auditLogs` | Staff password hashes, role, enabled flag, refresh-token digest and activity. Login expiry is checked when authenticating and indexed for TTL removal. |
| `tables` | Number unique within a restaurant, capacity, active and cleaning flags, unique QR token. |
| `tableSessions` | Participants, cart lines, optional frozen checkout, last result and closure time. A partial unique index on `table` where `active: true` allows historical visits. Mongoose optimistic concurrency checks `__v`. |
| `assistanceRequests` | One open request per session and kind, enforced by a partial unique index. |
| `feedback` | A compound unique index permits one review per session and participant. Dish ratings reference served items. |

A participant is embedded in the visit. A cart line carries the owner ID, dish, quantity, options and a pricing fingerprint. The server sets ownership. Closing a visit and marking its table dirty happen inside one gateway transaction.

## Spring writes

| Collection | Identity | Purpose |
| --- | --- | --- |
| `orders` | Submission key as `_id`, unique display number | Original cart version, venue, participant and priced item snapshots, status and dated events |
| `bills` | Session ID as `_id`, unique invoice number | Current order and payment snapshots, totals, split mode, shares and optimistic version |
| `payments` | Charge key as `_id` | Owner, method, outcome, amount and timestamp, including unsuccessful simulations |

Spring saves the bill in the same transaction as its associated order, transition or payment. Keeping embedded order and payment snapshots in the bill simplifies reads and increases write size. The ledger caps a visit at 50 orders. [ReplicaTest](../spring-backend/src/test/java/com/dinesync/ReplicaTest.java) exercises a rollback after the order insert.

## Check the numbers

[Pricing](../spring-backend/src/main/java/com/dinesync/service/Pricing.java) uses integer paise. Rates use basis points, so 500 means 5%. Each order stores its venue rates. Each line stores actual discount, tax and service amounts. Tax and service are calculated separately on the discounted line amount, with half-up rounding.

| Table 07 item | Gross | Tax | By-item share |
| --- | ---: | ---: | ---: |
| Mira’s pizza and basil | ₹324.00 | ₹16.20 | ₹340.20 |
| Dev’s coffee | ₹149.00 | ₹7.45 | ₹156.45 |
| **Total** | **₹473.00** | **₹23.65** | **₹496.65** |

An equal split gives ₹248.33 and ₹248.32 in join order. By-item mode divides the pooled shared lines in the same way. In the [walkthrough](demo/dinesync.mp4), Mira instead covers the full amount. Only successful payments count toward collected revenue.

For a read-only check in a local demo, compare the returned order ID with `orders._id`, its session with `bills._id`, and the charge ID with `payments._id`. Use the configured database, avoid exporting staff and login documents, and keep the terminal session private.
