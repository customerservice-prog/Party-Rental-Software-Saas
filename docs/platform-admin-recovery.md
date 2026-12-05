# Platform administrator password recovery

Use this only when the platform administrator password is lost. Normal deploys
never change administrator credentials.

1. In Railway → Party Rental CRM → web service → **Variables**, add
   `PLATFORM_ADMIN_RECOVERY_PASSWORD` with a new password of at least 12
   characters (generate it in a password manager).
   - Lost the authenticator app too? Also add `PLATFORM_ADMIN_RECOVERY_RESET_MFA=true`.
2. Let Railway redeploy. The predeploy log prints the administrator **username**
   and confirms the password was replaced and old sessions were revoked.
3. Sign in at `/platform-login` with that username and the new password.
4. **Delete** `PLATFORM_ADMIN_RECOVERY_PASSWORD` (and `..._RESET_MFA`) from
   Railway Variables. Re-enable the authenticator if you cleared it.

Safeguards: applies once per value (a keyed fingerprint is stored, never the
password), revokes all existing sessions for the account, writes an
`platform_admin_password_recovery` audit entry, and refuses to run with a short
password or without `NEXTAUTH_SECRET`.
