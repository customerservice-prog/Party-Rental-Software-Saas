# Platform control center redesign

Separate from the tenant Friendly parity release. The platform console is navy/blue, with an account snapshot, real 7-day signup chart, quick-access tools and improved responsive navigation. Account, support, billing, tenant feature assignments, scoped exports and audit history are linked from the same tenant record. Support has a clear audited tenant-entry action, searchable staff, setup progress, notes and a masked confirmed temporary-password form. Existing support-session expiry, authorization and credential handling are unchanged.

Direct feature assignments are serialized under a row lock, preserve unrelated tenant IDs and plan/global access, and write an audit entry in the same transaction. Removing a direct grant does not disable a feature inherited globally or from the plan. Only existing flag-backed features are controlled here.

Billing remains deliberately separate: account/trial/subscription status can be reviewed and changed using the existing authorized manual workflow; live Stripe subscription/invoice inspection is read-only. This change does not collect payments, create charges or activate live billing. No tenant data was copied.

Release gate: full CI and actual desktop/tablet/mobile captures, including account navigation, billing access, features and password review cancellation. Do not merge until current head passes and the existing Railway deployment is verified. Coordinate with PR #46; do not overwrite concurrent tenant-admin changes.
