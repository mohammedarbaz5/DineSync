# Code0 development experience

**Attribution status · unverified**

The available project records do not establish which tasks, if any, involved the Code0 AI extension. The checks below document behavior that can be reproduced independently. No Code0 contribution is claimed.

## Engineering evidence

| Problem | Implementation | How to check the result |
| --- | --- | --- |
| Two people update a shared cart at the same version | [The guest route](../express-backend/src/routes/guest.ts) checks the submitted version and line ownership. Mongoose checks the version again when saving. | [Gateway tests](../express-backend/tests/gateway.test.ts) send simultaneous edits. One succeeds, the other gets HTTP 409, and the saved cart contains one line. |
| A kitchen rejection changes what the table owes | [The ledger](../spring-backend/src/main/java/com/dinesync/service/Ledger.java) preserves the rejected round in history and recalculates the bill from eligible orders. | [LedgerTest](../spring-backend/src/test/java/com/dinesync/LedgerTest.java) checks that the two-round total falls from ₹288.90 to ₹192.60, including ₹9 tax. Three guests each owe ₹64.20. |
| A staff member signs out with an unexpired access token | [Authentication](../express-backend/src/middleware/auth.ts) verifies the active login on each request and removes it at logout. | [Gateway tests](../express-backend/tests/gateway.test.ts) refresh a staff session, sign out, then verify that both the access token and refresh cookie receive HTTP 401. |

Run `npm test` from the repository root. [Testing](TESTING.md) describes the prerequisites, database isolation and observed results.

See [AI development experience](../README.md#ai-development-experience) for the work with confirmed tool attribution.
