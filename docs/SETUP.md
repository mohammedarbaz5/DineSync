# Run DineSync locally

[Home](../README.md) · [Tests](TESTING.md) · [HTTP API](API.md)

Use one startup method at a time. This project is a demo. Use a private development machine or trusted network, a dedicated database and fictional data. Anyone with demo access can use the admin role.

## Native setup

Use Node.js 24 with npm, JDK 21 and Maven 3.9 on `PATH`. Set `JAVA_HOME` to the JDK if several Java versions are installed. Root commands invoke `mvn` directly. MongoDB runs as a single-node replica set. The first launch can download a platform-specific MongoDB 7.0.24 binary.

```sh
git clone https://github.com/mohammedarbaz5/DineSync.git
cd DineSync
npm run setup
npm run build
npm run dev
```

1. `setup` runs `npm ci` at the root, in `frontend` and in `express-backend`. [The environment generator](../scripts/env.mjs) creates `.env` only when absent and replaces each `generate` value with an independent random string. Do not simply copy the placeholder file.
2. `build` type-checks and builds the web app, compiles the gateway and packages the Spring JAR. The build skips test execution. Run `npm test` separately.
3. [The development launcher](../scripts/dev.mjs) checks ports before opening the managed database, then starts MongoDB, Java, the compiled gateway and the Vite web server. If Java, the gateway or Vite exits unexpectedly, the launcher stops its other processes and exits with a failure. An external MongoDB stays running. The frontend supports live edits. Rebuild and restart for backend changes.
4. Wait for `DineSync gateway ready`. The [seed routine](../express-backend/src/scripts/seed.ts) creates the sample restaurant, six staff, twelve tables, ten categories, thirty dishes and eighty visits, including four active ones.

In a second terminal at the repository root, run `npm run health`. Expect both `mongo` and `spring` to be true. Open the exact `PUBLIC_URL` from your environment. Stop the native launcher with Ctrl+C. Managed database files persist in `.local/db`.

### Local addresses and configuration

[.env.example](../.env.example) is the configuration reference. Generated credentials belong only in your private `.env` file.

| Setting | Purpose |
| --- | --- |
| `PUBLIC_URL` | Default `http://localhost:5173`. Used for the web port, allowed browser origin and QR links. Avoid a trailing slash. |
| `PORT` | Express port, default 5000. Vite forwards `/api` and `/socket.io` here during native startup. |
| `SPRING_PORT` and `SERVICE_URL` | Set both together. Defaults are 8080 and `http://127.0.0.1:8080`. The Spring health endpoint is `/actuator/health`. |
| `MONGO_URI` | Default local replica on port 27017, database `dinesync_demo`, set name `rs0`. Use a dedicated database for each demo. |
| `EXTERNAL_MONGO` | Set to `true` to manage MongoDB yourself. Leave **unset** for managed startup. Even the text `false` counts as a nonempty override. |
| `DEMO_MODE` and `RESTAURANT_ID` | The seeded configuration uses `true` and `demo`. Startup guards restrict demo databases to `dinesync_demo` and `dinesync_test`. |
| `JWT_SECRET` and `SERVICE_SECRET` | Access signing and private service authentication. Each must contain at least 32 characters. |
| `DEMO_PASSWORD` | Generated password for sample staff, at least 12 characters. The demo role cards do not require it. |
| `WEB_PORT` | Optional Compose host port, default 5173. Match it to the port in `PUBLIC_URL`. |

Use [the web homepage](http://localhost:5173), [gateway health](http://localhost:5173/api/v1/health) and [native Spring health](http://127.0.0.1:8080/actuator/health) with default ports. Staff routes use `/login?demo=KITCHEN`, `/login?demo=WAITER` or `/login?demo=ADMIN`. Guests open the current QR link or **Explore Menu**. A bookmarked guest URL can expire after token regeneration or reset.

### Existing MongoDB or occupied ports

A standalone MongoDB server cannot support these transactions. To bring your own replica set, configure `MONGO_URI` with its actual hosts, replica name and a dedicated demo database. Set `EXTERNAL_MONGO=true`. Keep any connection credentials private. The underlying MongoDB driver must reach the addresses advertised by the replica members.

Each service needs a distinct port. If the gateway port is occupied, change `PORT`. To use another web port, change `PUBLIC_URL`. If port 8080 is occupied, change **both** Spring settings in `.env`, for example

```dotenv
SPRING_PORT=8097
SERVICE_URL=http://127.0.0.1:8097
```

If 27017 is busy, check whether an earlier demo is still running. Stop that demo from its terminal or configure a separate external replica set. Do not start two processes against the same managed database directory.

For a phone, use a reachable LAN origin in `PUBLIC_URL`, restart the gateway and web server, and scan the regenerated link from the same trusted network. A localhost QR points to the device scanning it.

## Docker Compose

Use Node.js for the environment helper and Docker Compose v2 or later with a running Linux container engine. Run from the project root.

```sh
node scripts/env.mjs
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 360
npm run health
docker compose ps
```

[Compose](../docker-compose.yml) creates MongoDB, a one-shot replica initializer, Spring, Express and Nginx. A successful initializer exits with status 0. The web server publishes the host port. MongoDB and Spring use the Compose network. The supplied configuration sets demo mode internally.

Use `docker compose logs --tail=80` for diagnostics and `docker compose down` to stop the stack while retaining volumes. Image and dependency downloads can take longer than the health checks. See [verification status](TESTING.md) for the environment actually tested.

If the registry times out while downloading several images, retry one service at a time. Run each command after the previous one succeeds. These commands use the same Compose project and reuse completed layers.

```sh
docker compose pull mongodb
docker compose build frontend
docker compose build express-backend
docker compose build spring-backend
docker compose up -d --no-build --wait --wait-timeout 360
npm run health
```

## Common problems

| Symptom | Check |
| --- | --- |
| PowerShell blocks an npm script | Use `npm.cmd` in place of `npm`. |
| Login or a write fails with 403 | Compare the address bar with `PUBLIC_URL`, including scheme, host and port. |
| A service cannot start | Check listeners first. Verify `java -version` and `mvn -version` both use JDK 21. Rebuild after backend changes. |
| Maven cannot rename the JAR on Windows | Stop the running demo or finish the local Playwright run, then repeat `npm run build`. |
| MongoDB download fails | Check network access. To reuse a local binary, set `MONGOMS_SYSTEM_BINARY` to its absolute path. Windows can also use `.local/mongod.exe`. |
| Table 07 is unavailable | Finish the visit, resolve calls and mark the table cleaned. A disabled or full table rejects joins. |
| Gateway reports 503 | Check Spring health and replica connectivity. Keep the pending key if checkout was interrupted. |
| Demo data needs replacing | `npm run seed` skips a populated demo but can replace incomplete fixtures. **`npm run reset` replaces all demo records and signs everyone out.** Only use it on a disposable database. |
