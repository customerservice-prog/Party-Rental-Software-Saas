# RentSketch marketplace: locked setup phase

**Owner release hold (December 5, 2026):** RentSketch is completely hidden from tenants until a separately approved paid-upgrade release. `lib/rentsketchRelease.ts` locks the dashboard entry and both API methods before any tenant or provider lookup, even when the legacy setup flag is globally enabled. The provisioning implementation remains dormant for future work. Do not activate it, attach billing, or publish an embed during unrelated admin parity, hosting or security releases. The current CI browser test verifies the hold even with the legacy flag enabled; the protocol unit tests still validate the preserved integration code.

The following describes the preserved setup implementation, not currently available tenant features.

This phase exposes an owner-only Apps & Add-ons page, a public demo link, and an authenticated service-to-service status/provisioning flow. The RentSketch service is authoritative for the workspace. No local payment or subscription record is created, no paid activation is offered, and no embed key is exposed to the browser.

- Disabled by default using the existing platform feature flag `rentsketch_locked_setup`. Missing flag or flag lookup failure denies setup.
- The service requires `RENTSKETCH_API_URL` set to the official HTTPS RentSketch origin and a matching server-only `RENTSKETCH_PROVISION_KEY`. The provider's corresponding configuration is `PARTY_RENTAL_CRM_PROVISION_KEY`. Do not disclose keys or place them in client configuration.
- The first phase accepts only platform-issued tenant subdomain origins under `partyrentalcrm.com`; custom domains are deliberately excluded until verified.
- An owner must explicitly confirm sharing their own business name, contact email and issued website address. Platform support views cannot submit this action. The provider is called only after authorization, origin verification, feature permission and an audit record.
- Existing active, provisioned or canceled workspaces are not re-provisioned. Status and provisioning responses are accepted only for the exact authenticated CRM organization, the expected billing source and plan. Redirects are forbidden. Provider credentials, embed keys, IDs and raw errors are never returned.
- The original draft PR #22 included paid activation and storefront integration that are not ready for production. Do not merge that stale draft as-is. Separate future work must establish actual entitlement/billing reconciliation, owner authorization, safe website publishing, verified embed origins, deactivation/recovery and cross-tenant acceptance before advertising a paid installation.
- The CI browser suite uses a disposable database and no RentSketch credentials. Provider protocol checks use injected responses. Production service connectivity and a real remote workspace creation are not claimed by these tests.
