<p align="center">
  <img src="docs/assets/banner.svg" width="100%" alt="DineSync — Scan. Order. Enjoy. One table, four roles, one live order.">
</p>

<h1 align="center">DineSync</h1>
<p align="center"><strong>Scan. Order. Enjoy.</strong><br>
Two diners build one cart on different phones. The kitchen gets one ticket, a waiter confirms service, and each diner can settle their share.</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-176477?style=flat-square">
  <img alt="TypeScript 5.9" src="https://img.shields.io/badge/TypeScript-5.9-176477?style=flat-square">
  <img alt="Express 5" src="https://img.shields.io/badge/Express-5-18634D?style=flat-square">
  <img alt="Socket.IO 4" src="https://img.shields.io/badge/Socket.IO-4-18634D?style=flat-square">
  <img alt="Spring Boot 3.5" src="https://img.shields.io/badge/Spring_Boot-3.5-18634D?style=flat-square">
  <img alt="MongoDB 7" src="https://img.shields.io/badge/MongoDB-7-18634D?style=flat-square">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/License-MIT-B74708?style=flat-square"></a>
</p>

<p align="center">
  <a href="docs/demo/dinesync.mp4?raw=1"><strong>Watch 47 seconds</strong></a> &nbsp;·&nbsp;
  <a href="#gallery">Gallery</a> &nbsp;·&nbsp;
  <a href="#technical-highlights">Code tour</a> &nbsp;·&nbsp;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &nbsp;·&nbsp;
  <a href="#quick-installation">Install</a> &nbsp;·&nbsp;
  <a href="docs/API.md">API</a> &nbsp;·&nbsp;
  <a href="docs/TESTING.md">Tests</a>
</p>

[![The Saffron Table menu with dish photos, dietary filters and shared cart navigation](docs/screenshots/GUEST.png)](docs/screenshots/GUEST.png)

## Follow Table 07

<a href="docs/demo/dinesync.mp4?raw=1"><img align="right" width="42%" src="docs/demo/thumbnail.png" alt="Watch the Table 07 walkthrough, 47 seconds"></a>

Mira orders a pizza with extra basil. Dev adds a cold coffee from a second browser. Follow their ticket through the kitchen and watch a simulated **₹496.65** payment reach the revenue dashboard.

[**Play or download the walkthrough**](docs/demo/dinesync.mp4?raw=1) · [View the video file](docs/demo/dinesync.mp4)

The silent video uses captioned screen captures from one local run. The QR image is blurred. All transactions use demo data.

<br clear="right">

## Try it yourself

After [starting the demo](#quick-installation), open **Live demo** and use the four role cards in separate tabs. Demo staff roles open with one click.

1. **Customer** — Join Table 07 with a name. Open a second customer tab to see both diners share a cart.
2. **Kitchen** — After a diner confirms the order, find Table 07. Select **Accept order**, **Start preparation**, then **Mark ready**. Keep the customer’s Orders view open alongside it.
3. **Waiter** — Open Table 07 and select **Mark served**.
4. **Customer → Bill** — Split by item, split equally or cover the whole bill. Simulate a payment and check the **Admin** overview.

## The problem

A group orders in several rounds. One diner changes a topping, someone else shares a dish and the waiter needs to know which ticket is ready. DineSync keeps the table’s choices together, preserves what the kitchen actually received and calculates each share from those saved prices.

## Features by role

| Role | What works today |
| --- | --- |
| Customer | QR entry, ingredient search, dietary filters, customizations, shared cart, status tracking, assistance, bill splitting, PDF invoices and ratings |
| Kitchen | Live ticket board, table and order filters, acceptance or rejection with a reason, preparation and readiness |
| Waiter | Floor plan, service calls, delivery confirmation, simulated cash settlement, visit closure and cleaning |
| Admin | Dishes, categories, availability, staff, tables, QR downloads, settings, feedback, order history and CSV reports |

## Gallery

Select any screen to inspect it at full size. The [customer menu](docs/screenshots/GUEST.png) above is the first of twelve views.

| [![Landing page](docs/screenshots/landing.png)](docs/screenshots/landing.png) | [![Customizing a pizza](docs/screenshots/customize.png)](docs/screenshots/customize.png) |
| :--- | :--- |
| **Table entry** · Explore the menu or open a role. | **Customization** · Choose extras and send a kitchen note. |
| [![Shared cart](docs/screenshots/cart.png)](docs/screenshots/cart.png) | [![Order progress](docs/screenshots/tracking.png)](docs/screenshots/tracking.png) |
| **Shared cart** · Review both diners’ choices. | **Tracking** · Follow the ticket into preparation. |
| [![Kitchen tickets](docs/screenshots/KITCHEN.png)](docs/screenshots/KITCHEN.png) | [![Waiter floor plan](docs/screenshots/WAITER.png)](docs/screenshots/WAITER.png) |
| **Kitchen** · Find the new Table 07 ticket. | **Floor** · Spot ready dishes and open requests. |
| [![Bill allocation](docs/screenshots/split.png)](docs/screenshots/split.png) | [![Admin overview](docs/screenshots/ADMIN.png)](docs/screenshots/ADMIN.png) |
| **Split** · See ₹340.20 and ₹156.45 by item. | **Overview** · Check the collected revenue after payment. |
| [![Revenue charts](docs/screenshots/analytics.png)](docs/screenshots/analytics.png) | [![Table QR exports](docs/screenshots/tables.png)](docs/screenshots/tables.png) |
| **Analytics** · Compare revenue, categories and methods. | **QR management** · Download a table code as PNG, SVG or PDF. |

<details>
<summary>Mobile menu · 390 × 844</summary>

<a href="docs/screenshots/mobile.png"><img width="300" src="docs/screenshots/mobile.png" alt="Mobile customer menu with filters and bottom navigation"></a>

</details>

## Technical highlights

| Problem | Decision and trade-off | Evidence |
| --- | --- | --- |
| Two diners edit at once | [Version the session](express-backend/src/routes/guest.ts) and check line ownership. A stale writer must refresh, even for a different line. | [Concurrent edits](express-backend/tests/gateway.test.ts) |
| Checkout times out after a possible commit | [Freeze the submitted cart](express-backend/src/services/checkout.ts) and [replay the same key and snapshot](spring-backend/src/main/java/com/dinesync/service/Ledger.java). The cart stays locked until the outcome is known. | [Concurrent tabs, service restart and a lost response](e2e/restaurant.spec.ts) |
| A browser misses an update | [Send scoped change events](express-backend/src/sockets/live.ts) and [refetch on connect](frontend/src/components/common/UI.tsx). Extra reads let the database remain authoritative. | [Reconnect scenario](e2e/restaurant.spec.ts) |
| A table code circulates | [Separate table entry from authorization](express-backend/src/middleware/auth.ts). Every request checks current membership or staff state, at the cost of database reads. | [Roles and revocation](express-backend/tests/gateway.test.ts) |
| Equal shares lose a paise | [Use integer amounts](spring-backend/src/main/java/com/dinesync/service/Pricing.java) and give remainders to earlier joiners. ₹100 becomes ₹33.34, ₹33.33 and ₹33.33. | [Allocation and rejection tests](spring-backend/src/test/java/com/dinesync/LedgerTest.java) |

## Architecture

```mermaid
flowchart LR
  UI["React · four roles"] -->|"HTTP + bearer token"| API["Express · auth and carts"]
  UI <-->|"Socket.IO"| Live["Live updates"]
  API --> Live
  API -->|"Private HTTP + service token"| Java["Spring Boot · ledger"]
  API -->|"Sessions and catalog"| DB[("MongoDB replica set")]
  Java -->|"Orders, bills and payments"| DB
```

[Service boundaries, order states and event flow](docs/ARCHITECTURE.md) · [Collections and indexes](docs/DATABASE.md)

## From QR Scan to Kitchen

1. [React](frontend/src/pages/Landing.tsx) opens the table link. [Express](express-backend/src/routes/guest.ts) checks the token, availability and capacity, then creates or joins the active visit.
2. The [cart](frontend/src/components/customer/Cart.tsx) submits a version. The [gateway](express-backend/src/services/checkout.ts) checks prices and options, freezes the group order and calls Spring.
3. The [ledger](spring-backend/src/main/java/com/dinesync/service/Ledger.java) saves the order and recalculates the bill in one transaction. Express clears the matching cart and announces `order:created`.
4. The [kitchen](frontend/src/pages/Kitchen.tsx) refetches tickets. [Role checks](express-backend/src/routes/operations.ts) and the ledger govern each transition. The [customer tracker](frontend/src/components/common/Order.tsx) shows the saved history.

## Technology stack

| Layer | Implementation |
| --- | --- |
| Web | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand, Recharts |
| Gateway | Node.js, Express 5, Socket.IO, Zod, Mongoose, JWT and bcrypt |
| Ledger | Java 21, Spring Boot 3.5, Spring Data MongoDB and PDFBox |
| Verification and packaging | Vitest, Supertest, JUnit, Playwright, GitHub Actions, Docker Compose and Nginx |

## Quick installation

Use **Node.js 24**, **JDK 21** and **Maven 3.9**. The first run needs network access for dependencies and MongoDB 7.0.24.

```sh
git clone https://github.com/mohammedarbaz5/DineSync.git
cd DineSync
npm run setup
npm run build
npm run dev
```

Wait for `DineSync gateway ready`. Open [localhost:5173](http://localhost:5173) or the exact `PUBLIC_URL` in `.env`. Run `npm run health` in another terminal. Setup generates local secrets from [.env.example](.env.example). Startup creates the demo restaurant, 12 tables, 30 dishes and sample visits.

**Use a dedicated demo database.** Anyone with demo access can open the admin role. Resetting the demo replaces records and signs visitors out.

[Port conflicts, MongoDB, phones, Docker Compose and troubleshooting](docs/SETUP.md)

## Project structure

```text
frontend/src/         React pages, shared components, queries and UI tests
express-backend/src/  HTTP routes, authorization, sockets, data models and seed
express-backend/tests/ Gateway integration tests
spring-backend/src/   Java controllers, domain records, ledger and tests
e2e/                  Browser scenarios and disposable service stack
scripts/              Environment, development servers and test database
docs/                 Screens, walkthrough and engineering guides
```

## API overview

The browser uses `/api/v1` on the web origin. The gateway supplies the private service credential.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/sessions/join` | Join by table token |
| GET | `/cart` | Read the shared cart and its version |
| POST | `/cart/submit` | Confirm a version with an idempotency key |
| PATCH | `/orders/:id/status` | Advance or cancel a ticket with role checks |
| POST | `/bills/:session/split` | Allocate the outstanding bill |
| GET | `/admin/analytics` | Report sales over a date range |

[Requests, permissions and errors](docs/API.md) · [Import the Postman collection](docs/DineSync.postman_collection.json)

## Testing

| Local verification | Command | Result |
| --- | --- | --- |
| Components, gateway and ledger | `npm test` | 5 + 8 + 11 passed |
| Browser workflows | `npm run e2e` | 8 passed |
| Docker Compose | [Isolated deployment checks](docs/TESTING.md#native-and-container-startup) | 4 healthy services, 6 browser workflows passed |
| TypeScript, web bundle and Spring JAR | `npm run build` | Passed |

[Reproduce the checks, including lint and database rollback](docs/TESTING.md)

## Engineering decisions

[Why two services?](docs/ENGINEERING-DECISIONS.md) The boundary gives one service ownership of money and order state. It also creates a failure window between committing a bill and clearing a cart.

## AI development experience

OpenAI Codex assisted with the following development and verification tasks. The [Code0 extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) was installed during the submission review. No Code0-assisted changes have been verified.

| Task | AI-assisted work | Verification |
| --- | --- | --- |
| Recover checkout after a lost response | Added a [test proxy](e2e/stack.ts) that drops Spring’s reply after the order and bill are saved. | [Scenario H](e2e/restaurant.spec.ts) reloads the guest page, retries and finds one ticket with the original ₹156.45 bill. |
| Stop incomplete demo launches | Updated the [launcher](scripts/dev.mjs) to check for port conflicts and stop sibling processes if a service exits. | Forced Java startup to fail, verified all four ports were released, then restarted the demo and checked both dependencies. |
| Exercise recovery in CI | Separated the two tests that control Spring from the six workflows that run through [Docker Compose](.github/workflows/ci.yml). | Ran the full eight-scenario suite and reran the two local scenarios independently against a fresh database. |

[Additional checks for cart conflicts, rejected orders and staff logout](docs/CODE0-USAGE.md)

## Known limitations

One restaurant per deployment. Payments, tax and invoices are illustrative. Reconnection restores saved state. Placing an order requires a connection.

## Roadmap

- [ ] Add a payment provider with verified callbacks and reconciliation.
- [ ] Scope records, roles and socket rooms for multiple restaurants.
- [ ] Test multiple gateway instances with a shared Socket.IO adapter.
- [ ] Add menu translations and accessible language selection.

## Author

Developed by [Mohammed Abdul Arbaz](https://github.com/mohammedarbaz5) · [MIT License](LICENSE)
