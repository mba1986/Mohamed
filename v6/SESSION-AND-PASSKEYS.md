# V6 authentication convenience — approved scope; beta.2 remember-me draft

Beta.2 includes opt-in browser session persistence and refresh via REST, with Web Locks coordination and seven mocked client tests passing. Actual devices, multi-tab races, refresh-token rotation, CSP/XSS review and live end-to-end authentication remain release gates. Browser storage holds refresh tokens, not passwords. Passkeys and biometric app lock remain unimplemented; no working controls are exposed for either.

## Remember this device (opt-in)
- Default off; only personal/trusted devices. Never store a password.
- The current draft uses REST and Web Locks for refresh-token rotation, coordinated refresh and logout. Review against the supported Supabase Auth SDK before release; migrate to a pinned SDK if required. Prefer secure HttpOnly cookies via a same-origin backend if deployment allows; for a static PWA, explicitly review browser-storage/XSS tradeoffs, CSP, dependency integrity and cross-tab state before permitting persistence.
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
