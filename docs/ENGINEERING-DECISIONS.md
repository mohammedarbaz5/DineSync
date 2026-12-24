# Engineering decisions

[Architecture](ARCHITECTURE.md) · [Data model](DATABASE.md) · [Tests](TESTING.md)

The implementation details below are observable in the linked code. The rationale and trade-offs are technical interpretations for the author to verify. They do not establish the original developer’s personal motivations.

## 1. Separate the four views from shared server state

[React routes](../frontend/src/main.tsx) load the customer, kitchen, waiter and admin views separately. [The API client](../frontend/src/services/api.ts) stores the active identity in Zustand and session storage. TanStack Query caches server responses by session and path. A drawer selection or search filter stays local to its component.

**Trade-off.** Separate tabs can run different roles in one browser. Closing a tab can lose the guest identity. Session storage is accessible to scripts on the origin. Client-side route guards help navigation while authorization stays on the server.

## 2. Model a visit as one document

[MongoDB schemas](../express-backend/src/models/data.ts) embed diners and cart lines together. [Joining](../express-backend/src/routes/guest.ts) updates the table inside a transaction and either opens a visit or joins its active record. A partial unique index limits each table to one active visit.

**Trade-off.** A cart update can check membership, ownership and the expected version together. Unrelated edits to the same document can conflict. The client must refetch after a conflict. The implementation limits a cart to 100 lines.

## 3. Divide responsibility between Express and Spring

[Express](../express-backend/src/app.ts) handles browser traffic, authorization, menu access and Socket.IO. [Spring](../spring-backend/src/main/java/com/dinesync/service/Ledger.java) controls order transitions, pricing, bill allocation and payment records. A simulation, a cash entry and a seeded order all pass through ledger code.

**Trade-off.** The financial rules have a single owner. A second runtime adds deployment, schema compatibility and network failure concerns. The same MongoDB deployment serves both processes. Collection ownership is enforced by the application design.

## 4. Treat an uncertain checkout as pending

If a connection fails after Spring commits, submitting again with a new key could add a second order. [Express stores the request](../express-backend/src/services/checkout.ts) before calling Spring. The [HTTP client](../express-backend/src/clients/spring.ts) uses a nine-second timeout. The ledger compares the original order contents and version on replay.

**Trade-off.** Retaining the request reduces the risk of duplicate orders and keeps the diner’s items visible. A pending cart cannot be edited. Abandoned requests need a recovery policy if this becomes an unattended service. [Scenarios G and H](../e2e/restaurant.spec.ts) cover both failure points. G stops Spring before the order is submitted. H drops a successful response after the order and bill have been saved, then retries from a reloaded page.

## 5. Use Socket.IO to signal changes

The [server](../express-backend/src/sockets/live.ts) sends scoped change notifications. The [web client](../frontend/src/components/common/UI.tsx) invalidates cached data, refetches on connection and filters recently seen event IDs. Updated tickets and amounts come from authorized HTTP endpoints.

**Trade-off.** A missed event does not permanently corrupt the browser’s view. Broad invalidation may trigger several reads per action. Each gateway process keeps its own rooms. Horizontal scaling would need cross-process event distribution and a plan for connection routing.

## 6. Keep the accounting unit small and explicit

[Pricing](../spring-backend/src/main/java/com/dinesync/service/Pricing.java) computes discounts before tax and service. Both the amount and the basis-point rates are integers. Equal and shared allocations distribute leftover paise in stable guest order. [Reporting](../spring-backend/src/main/java/com/dinesync/service/Reports.java) separates successful payments from the value of eligible orders.

**Trade-off.** The amounts reconcile exactly and the remainder rule is predictable. The first participant can owe a paise more. Reporting currently loads matching orders and payments into Java memory. Larger datasets warrant measured queries, aggregation or precomputed summaries.

## 7. Separate joining a table from granting staff access

A table token is a reusable entry link. The [auth middleware](../express-backend/src/middleware/auth.ts) verifies signed access tokens, then looks up a current staff login or guest membership. Staff refresh depends on a cookie whose digest is stored with the login. Session closure invalidates guest access even if the JWT has time left.

**Trade-off.** Rechecking state costs reads. A copied QR code can still be used to request entry until the table is disabled or its token changes. Demo role shortcuts deliberately grant broad permissions. A public service would need different onboarding and stronger controls over table admission.

## What would change for multiple restaurants?

The current deployment uses one restaurant ID and a dedicated database. Before sharing infrastructure, bind users to restaurants, scope every lookup and unique index, namespace caches and room membership, isolate image storage, and add cross-restaurant denial tests. Decide whether deployments share a database before changing ID semantics. Revisit key rotation, operational monitoring and settlement reconciliation before accepting money.
