# Customer migration

Customers → Import Customers. Export your own customer directory to CSV, match the template headers, preview, and explicitly approve valid new rows. Existing emails are skipped for manual review, not merged. The server recalculates the tenant-scoped preview inside a serializable transaction. The import never creates historical bookings, payment records or marketing consent. Inventory uses the existing equipment CSV tool. Historical order imports and direct ERS integration remain separate release gates.
