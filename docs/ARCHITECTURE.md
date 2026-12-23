# DineSync architecture

A deployment serves one restaurant. Demo mode requires a separate demo database. A table token admits guests to an open session, never to a staff role. Participants may change only their own lines. Any participant can explicitly confirm an entire cart at the displayed version. Orders enter the kitchen, pass through acceptance and preparation, then a waiter serves them. Only placed orders may be rejected or cancelled. A waiter closes a paid, served table after resolving calls.

React talks to /api/v1 and Socket.IO at the same origin. Express authenticates users, owns the catalogue, tables, participants, carts and calls, and sends validated snapshots to Java over a private authenticated HTTP channel. Spring owns the financial ledger, lifecycle, invoices and reports. Neither service writes the other's collections.

A versioned session document serializes local cart changes and checkout. Persist a frozen submission before crossing the network. An ambiguous response leaves the same request available to retry. Java enforces a unique operation key and stores the result transactionally. Matching confirmation removes the submitted lines. A definitive validation error releases the lock. Socket messages invalidate cached data. Refetch on reconnect and periodic reconciliation recover missed updates.
