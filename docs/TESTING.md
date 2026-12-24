# Verification and known gaps

[Home](../README.md) · [Setup](SETUP.md) · [API examples](API.md)

## Local verification

The setup check used a clean export of the tracked source without existing dependencies or an environment file. Node 24.20.0, JDK 21.0.10 and Maven 3.9.16 ran on Windows. Follow-up checks used the updated sources and an isolated demo database. The browser scenarios used headless Chrome, compiled application services and real local MongoDB replica sets.

| Check | Result | What it exercises |
| --- | --- | --- |
| `npm run setup` | Passed | Three lockfile installs and generation of private environment values |
| `npm --prefix frontend run lint` and `npm --prefix express-backend run lint` | Passed | Client and gateway ESLint rules |
| `npm --prefix frontend run typecheck` | Passed | Client TypeScript compilation without emit |
| `npm run build` | Passed | Web type check and Vite bundle, gateway TypeScript build and Spring JAR |
| [React components](../frontend/src/tests/components.test.tsx) | 5 passed | Search, empty state, pricing preview, quantity, loading, ticket state and balance |
| [Express integration](../express-backend/tests/gateway.test.ts) | 8 passed | Supertest, staff refresh and logout, QR scope, cart races, Socket.IO authentication, calls and retained checkout |
| [Spring ledger](../spring-backend/src/test/java/com/dinesync/LedgerTest.java) | 10 passed | Allocation, tax, discounts, invalid transitions, rejection, replay, payment and revenue |
| [Spring replica integration](../spring-backend/src/test/java/com/dinesync/ReplicaTest.java) | 1 passed | Persisted replay and rollback after an order insert when bill allocation fails |
| [Playwright scenarios](../e2e/restaurant.spec.ts) | 8 passed | Multiple browser sessions against all three services, including recovery after a lost checkout reply |
| [Postman collection](DineSync.postman_collection.json) | 21 requests, 30 assertions passed | Guest join, staff roles, replay, state changes, settlement and cleanup using Newman 6 |

The local test suites ran 24 component, API and Java tests plus 8 browser scenarios. Postman assertions are reported separately. These results describe local verification. No coverage percentage, latency guarantee or hosted CI status is implied.

## Repeat the checks

```sh
npm run setup
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix express-backend run lint
npm test
npm run build
npm run e2e
```

On Windows the Playwright configuration uses an installed Google Chrome. On other platforms run `npx playwright install chromium` first. See [playwright.config.ts](../playwright.config.ts). The default [local stack](../e2e/stack.ts) needs free ports 5188, 5018 and 8098. It starts its own database and services and closes them when the worker finishes. Finish the build before starting Playwright. Rebuilding during a run can replace the web assets or conflict with an open JAR on Windows.

The Node test launcher supplies an ephemeral replica to Maven. Running `mvn -f spring-backend/pom.xml test` directly uses Testcontainers if no test URI was supplied. Without Docker, that standalone run can skip the replica test. The root test command exercised it with zero skips.

For the HTTP walkthrough, start a separate, disposable demo as described in [Setup](SETUP.md). Run the [collection](API.md#run-an-order-in-postman) or use `npx newman@6 run docs/DineSync.postman_collection.json --bail`. Override the collection variable `baseUrl` if the web origin differs.

## What the browser suite proves

| Scenario | Observable behavior |
| --- | --- |
| A | Decode the actual table QR, check four preview images, place and serve an order, handle a call, simulate failure then success, download a PDF, leave feedback and close the visit. Check widths from 320 to 1850 pixels. |
| B | Share one cart, exclude a departed participant, change to equal allocation and handle duplicate, partial and excessive payments. |
| C | Deny cross-table reads and revoke old access after closure and rejoin. |
| D | Submit from two tabs, confirm a single total and prevent an old operation key from clearing a later cart. |
| E | Reject unavailable items and require review of price changes before checkout. |
| F | Reconcile an existing ticket after the browser reconnects. |
| G | Stop the test-owned Spring process, observe a retained cart, restart the service and retry once. |
| H | Drop Spring’s successful order response after commit. Check the saved bill, reject a new key, reload the guest page and recover the same ticket without changing the bill. |

Run `npm run e2e -- --grep "@local"` to isolate G and H. These scenarios need control of the Java process and a test-only HTTP proxy between Express and Spring. For H the proxy reads the successful order response to completion, then closes the connection to Express before forwarding any response. The proxy listens on a dynamically assigned loopback port.

**External mode is destructive.** The [CI workflow](../.github/workflows/ci.yml) runs G and H locally, then sets `DINESYNC_E2E_EXTERNAL=true` for A–F against a disposable Compose instance. The suite resets the demo at `PUBLIC_URL` before running. Never point this mode at a shared restaurant.

## Artifact provenance

The [walkthrough](demo/dinesync.mp4) uses 19 captioned screen captures of a real browser session, edited into 47 seconds. Two participants ordered pizza with basil and coffee. The workflow checked the same ticket through kitchen, waiter and guest views and verified the change from ₹19,571.58 to ₹20,068.23. The figures are seeded demo data. Desktop screenshots are 1440 × 900 and mobile is 390 × 844. The QR is blurred to avoid publishing a usable visit link.

Setting `DINESYNC_SCREENSHOTS=true` for the suite replaces a subset of screenshots and guided-tour previews with scenario A’s single-diner flow. The full two-diner gallery and edited video are separate artifacts.

## Native and container startup

The native demo passed homepage, health and Postman checks with a managed MongoDB replica on port 27017 and Spring on 8097. Separate launcher checks rejected a duplicate port, an invalid port, an occupied MongoDB port and a second running demo. A deliberately missing Java executable caused the launcher to exit with a failure and release all four ports.

Docker Compose passed configuration validation. After an initial registry timeout, all three application images built individually. A fresh replica initializer exited with status 0. MongoDB, Spring, Express and Nginx passed their health checks, and the gateway reported both dependencies ready. All six external scenarios A–F passed through Nginx on loopback port 5194. The two local recovery scenarios also passed in a separate run on a fresh database. These checks repeat the eight workflows above.

## Limits of this run
- No load test, multi-node failover exercise, cross-browser matrix, accessibility audit or real-money transaction was performed.
- The browser suite checks the invoice file signature. It does not validate every rendered line or multilingual font behavior. The current PDF renderer replaces non-ASCII characters.
- Automated checks do not establish the author’s individual understanding or use of a development assistant.
