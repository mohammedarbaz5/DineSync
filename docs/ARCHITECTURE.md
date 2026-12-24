# DineSync architecture

A deployment serves one restaurant. Demo mode requires a separate demo database. A table token admits guests to an open session, never to a staff role. Participants may change only their own lines. Any participant can explicitly confirm an entire cart at the displayed version. Orders enter the kitchen, pass through acceptance and preparation, then a waiter serves them. Only placed orders may be rejected or cancelled. A waiter closes a paid, served table after resolving calls.

React talks to /api/v1 and Socket.IO at the same origin. Express authenticates users, owns the catalogue, tables, participants, carts and calls, and sends validated snapshots to Java over a private authenticated HTTP channel. Spring owns the financial ledger, lifecycle, invoices and reports. Neither service writes the other's collections.

A versioned session document serializes local cart changes and checkout. Express stores the submitted cart version, active diners and priced items before contacting Spring. If the response is lost, Express retries the frozen submission with its original key. Spring matches that key against the original submission, even after the kitchen advances the ticket. Reusing a key for a later cart returns a conflict even when the dishes are identical. Only a matching confirmation clears the cart. A definitive rejection unlocks it for review.

Spring commits each order and the corresponding bill update in one MongoDB transaction. Socket messages invalidate cached data. Clients also refetch on reconnect and periodically reconcile missed updates.
