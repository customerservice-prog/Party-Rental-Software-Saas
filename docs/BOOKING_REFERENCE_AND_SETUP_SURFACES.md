# Booking references and setup surfaces

The existing owner-managed settings lists `references` and `setup-surfaces` are now connected to staff booking and published customer checkout. They are optional, with no default choices or price changes. Quick Price remains read-only and does not load customer-specific booking details.

Only active records belonging to the current tenant and expected kind may be selected; the server resolves the IDs into historical labels. Client-supplied labels cannot overwrite snapshots. Renaming/deactivating a settings record affects future selections, not existing orders. Order managers can explicitly replace or clear either value; read-only order staff can view the snapshot. Changes are tenant-scoped, origin-checked and audited. Existing orders have null values and are not backfilled with fabricated information.

An additive migration adds two nullable fields to Order. No customer, payment, messaging, or provider configuration is changed. Public checkout returns only the active option IDs and names after its existing storefront publication gate. The selections do not change availability, delivery, tax, pricing, payment or confirmation behavior.

These are recorded booking details, not a complete referral-attribution report or setup-safety rule engine. Reports and downstream operational rules are separate phases. CI uses synthetic tenants and no payment-provider credentials; isolated browser tests cover public/staff flows, foreign/inactive IDs, explicit clearing, snapshot retention, and no price or payment change.
