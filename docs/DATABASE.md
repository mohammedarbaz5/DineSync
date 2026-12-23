# Storage model

Use one MongoDB replica set database per deployment. Express owns restaurants, staff, categories, menuItems, tables, tableSessions, assistanceRequests, feedback and auditLogs. A session embeds participants and its one cart so a single versioned update covers both. One active session per table is guaranteed by a partial unique index. The browser receives participant IDs without secrets. A host action is an explicit group confirmation.

Spring owns orders, bills and payments. Orders embed immutable line snapshots and lifecycle events. Bills store participant allocations and invoice identity. Operation IDs double as durable idempotency records. These records never expire. Amounts are integer INR paise. Tax and service rates are basis points. Each line snapshots its own rates.
