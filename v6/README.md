# Dafati V6 cloud development (NOT production)
This branch preserves the live V5.3 app unchanged. It contains the SQL migration and cloud adapter, not an integrated release. No personal data or service credentials are stored here.

## Provisioning
1. Create a dedicated Supabase project owned by the app owner; configure email verification, password recovery and allowed redirect URLs. Keep secret/service keys server-side only. Do not expose the dafati_private schema in Data API settings.
2. Review and apply supabase/migrations/202612140001_dafati_v6.sql to the new project. Review existing Storage policies: permissive policies can broaden access, so use a dedicated project.
3. Create and verify the owner's account; set its exact verified auth.users UUID to role='owner' through the trusted SQL editor. No self-promotion, no first-registrant owner rule.
4. Integrate v6/cloud-client.mjs with existing V5 UI and a locally bundled pinned Supabase JS v2 client using only the project URL and publishable key. Implement auth gate, recovery flow, account-bound memory and sign-out clearing; do not silently read legacy localStorage or IndexedDB for a different signed-in user.
5. Explicit migration: export V5 complete backup, retain it on device, sign into correct account, confirm import, validate catalog and attachment bytes, upload private files under account UUID, then commit catalog using expected revision. Verify download and financial totals, never delete local backup until verified. Handle partial uploads and retry safely.
6. Implement serialized writes, dirty state and conflict recovery (do not overwrite newer cloud state), network failure handling and attachment cleanup after catalog commit. No offline edits until per-account encrypted caching and conflict behavior are designed.
7. Integrate owner UI with metadata-only RPCs. Owner can enable/disable normal accounts. Admin panel must not display their financial records. Project owner/infrastructure administrator with database privileges can still access server data: this is not end-to-end encryption.
8. Before publishing, test with two real ordinary users and one owner, including a shared browser and actual iPhone. Only merge after acceptance; preserve original V5 backup and service-worker upgrade path.

## Acceptance gates (not yet executed)
- Anonymous catalog access, file upload/download, owner RPC denied.
- User A cannot read/update/insert as B, download/delete B files, elevate role, or invoke admin RPC.
- User B cannot view A's legacy local data when switching accounts, including after reload, browser back and logout.
- Owner can list account metadata and disable a user, but normal client cannot read that user's catalog or files.
- Disabled account is denied catalog/file access even with existing access token. Re-enable restores access.
- Two simultaneous saves from same revision: exactly one succeeds; the other can export unsaved changes.
- Sign-out mid-import cannot upload previous account's data into new account.
- Import V5 backup incl. attachments; compare counts/totals and verify file bytes, no silent loss.
- Test email confirmation, password reset, storage limits, slow/offline network, large backup, deletion and account switching on iPhone.
- Check GitHub Pages deploy and in-app update only after all gates pass.
