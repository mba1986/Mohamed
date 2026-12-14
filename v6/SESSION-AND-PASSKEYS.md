# V6 authentication convenience — approved design / NOT implemented

The beta.1 cloud UI currently holds sessions in memory only. This is intentional until a reviewed session lifecycle is integrated. Do not expose UI toggles that imply biometrics or persistent login work before implementation.

## Remember this device (opt-in)
- Default off; only personal/trusted devices. Never store a password.
- Use the supported, pinned Supabase Auth SDK session lifecycle with access/rotating refresh tokens, coordinated refresh, revocation and logout. Prefer secure HttpOnly cookies via a same-origin backend if deployment allows; for a static PWA, explicitly review browser-storage/XSS tradeoffs, CSP, dependency integrity and cross-tab state before permitting persistence.
- Restore and validate session and active/approved profile before showing any financial record. Never silently import V5 local data or switch user identity.
- Turning off persistence clears the remembered session; next launch requires sign-in. Explicit signout clears UI, tokens, previews and account-specific state. Revocation, account disabling, expired sessions and cleared browser data can require reauthentication even with remember enabled.
- Handle token expiry while unsaved changes exist: preserve explicit backup/export, never falsely report cloud success or overwrite another user's records.

## Passkeys (WebAuthn)
- Register only from a verified, enabled signed-in account. Use Supabase-supported passkey registration/authentication (currently a feature requiring project configuration); verify SDK version, project availability, exact production relying-party domain and allowed origins before enabling.
- Use device platform authenticator; device may choose Face ID, Touch ID, Android biometrics, PIN or passcode. Never collect/store biometric templates. Keep email/password recovery and credential revocation.
- Optional app lock is separate from remember-me and passkey sign-in. Do not label a UI overlay as cryptographic protection. For strong lock, clear active session/data from memory and require server-verified passkey authentication before reloading. Avoid claiming an automatic biometric prompt on PWA launch; browser may require explicit user gesture.
- Test real Safari/iOS standalone PWA, iPadOS portrait/landscape and Android Chrome installed PWA, support detection, fallback, recovery, cancellation, logout, cross-tab signout, account switching and disabled accounts.

## Release gates
No merge/publish until real end-to-end authentication, email settings, owner bootstrap, two-user isolation, attachment upload/download, upgrade from V5 with explicit backup restore and cross-device testing pass. Mock client tests and transactional database role simulation are not device tests.
