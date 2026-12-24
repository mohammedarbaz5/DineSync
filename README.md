# DineSync

DineSync is a restaurant demo that connects a shared QR menu, kitchen tickets, waiter requests and a sales dashboard. Each guest can edit their own dishes. Any guest can confirm the whole table's cart. Payments and invoices are simulated.

![DineSync landing page](docs/screenshots/landing.png)

## Run locally

Use Node.js 24, JDK 21 and Maven 3.9. Run these commands from the repository root.

```sh
npm run setup
npm run build
npm run dev
```

Setup installs dependencies and generates secrets in `.env` if the file is missing. The development command starts a single-node MongoDB replica set, Spring Boot, Express and Vite. The first run may download MongoDB 7.0.24. The local database persists in `.local/db`.

Wait for `DineSync gateway ready`, then open the exact `PUBLIC_URL` in `.env`. The default is [http://localhost:5173](http://localhost:5173). Use `npm run health` from another terminal to check the gateway, database and ledger. Rebuild and restart after backend changes.

- If you already run MongoDB, set `EXTERNAL_MONGO=true` and point `MONGO_URI` at a dedicated `dinesync_demo` database on a replica set. Transactions require a replica set.
- For a phone on your local network, set `PUBLIC_URL` to the computer's reachable address and web port, then restart. The QR code and allowed browser origin use that address.
- Keep demo data separate. Anyone with demo access can open the admin role. **Reset Demo Data** and `npm run reset` replace the restaurant records and sign out all demo users.

## Follow one order

Open the four **Live demo** cards in separate tabs. The sample restaurant has 12 tables and 30 dishes.

| Role | Action |
| --- | --- |
| [Customer](docs/screenshots/GUEST.png) | Join Table 07. Add a dish and confirm the shared cart. A second [mobile guest](docs/screenshots/mobile.png) can join the same table. |
| [Kitchen](docs/screenshots/KITCHEN.png) | Accept the ticket, start preparation and mark it ready. |
| [Waiter](docs/screenshots/WAITER.png) | Open Table 07, mark the food served and complete any service requests. |
| Customer | Choose a split, simulate payment, download the invoice and leave feedback. |
| Waiter | Close the paid visit and mark the table cleaned for the next group. |
| [Admin](docs/screenshots/ADMIN.png) | Check collected revenue, the order history and feedback. |

## Verify changes

```sh
npm --prefix frontend run lint
npm --prefix express-backend run lint
npm test
npm run build
npm run e2e
```

`npm test` runs component, gateway and ledger tests. It provisions temporary MongoDB replica sets. Running Maven directly uses Testcontainers for the replica test when Docker is available.

The browser suite uses installed Chrome on Windows. On other platforms run `npx playwright install chromium` first. By default, Playwright starts the built app on loopback ports 5188, 5018 and 8098 with a disposable database. It stops and restarts its own Spring process to test checkout recovery, then shuts the stack down. Set `DINESYNC_SCREENSHOTS=true` to refresh the screenshots and guided-tour previews during the run.

## Docker Compose

With Docker Compose and Node installed, generate the environment and start the demo.

```sh
node scripts/env.mjs
docker compose up -d --build --wait
npm run health
```

Compose serves the frontend on port 5173 by default. If you change that port, set `WEB_PORT` and the port in `PUBLIC_URL` together. Run `docker compose down` to stop the services and keep the volumes.

CI uses `DINESYNC_E2E_EXTERNAL=true` for its disposable Compose deployment. **This mode resets the demo at `PUBLIC_URL`** and skips the local Spring restart test.

See [architecture](docs/ARCHITECTURE.md) and [storage model](docs/DATABASE.md) for service boundaries and checkout behavior.

## License

DineSync is distributed under the [MIT License](LICENSE).
