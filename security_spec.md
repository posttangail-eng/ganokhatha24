# গনকথা.কম — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: All unspecified document paths return `PERMISSION_DENIED`.
2. **Public vs. Draft Isolation**: Unauthenticated or non-admin visitors may ONLY `get` or `list` `/articles/{articleId}` documents where `resource.data.status == 'published'`. Drafts (`status == 'draft'`) are readable only by verified admins.
3. **Admin-Only Publishing & Mutation**: Creating, updating, or deleting `/articles/{articleId}` requires `request.auth != null`, `request.auth.token.email_verified == true`, and verified admin identity (`request.auth.token.email == 'posttangail@gmail.com'` or an existing `/admins/$(request.auth.uid)` record).
4. **Identity & Temporal Integrity**:
   - `authorUid` must equal `request.auth.uid` on article creation and remain immutable on update.
   - `createdAt` must equal `request.time` on creation and remain immutable on update.
   - `updatedAt` must equal `request.time` on both creation and update.
5. **Strict Key & Type Guards**:
   - No shadow/ghost fields allowed (`keys().hasAll(...)` + `keys().hasOnly(...)` on create; `affectedKeys().hasOnly(...)` on update).
   - Every string enforces bounded `.size()`, IDs match `^[a-zA-Z0-9_\-]+$`, and `body` array enforces `1 <= size <= 40` with first element type and length checks.
6. **PII Isolation**: `/admins/{adminUid}` contains admin emails and is strictly readable and writable only by verified admins (never publicly readable or self-assignable by regular users).
7. **Media Collection Isolation & Size Bounds**: `/media/{mediaId}` stores compressed uploaded images (`<= 350,000` chars data URI, strict image MIME allowlist), supports exact-ID `get` only (`allow list: if false`), requires verified admin with matching `authorUid == request.auth.uid` and `createdAt == request.time` on create, is immutable on update (`allow update: if false`), and contains zero PII.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Anonymous visitor attempts `create` on `/articles/fake-news`.
2. **Non-Admin Authenticated Create**: Signed-in non-admin user (`other@example.com`) attempts `create` on `/articles/fake-news`.
3. **Unverified Admin Email Spoof**: User with `email == 'posttangail@gmail.com'` and `email_verified == false` attempts `create` on `/articles/spoof`.
4. **Shadow Field Injection**: Admin attempts `create` on `/articles/test-1` with extra ghost field `isVerified: true`.
5. **Author UID Spoofing**: Admin attempts `create` on `/articles/test-2` with `authorUid: "someone-else"`.
6. **Client-Forged Timestamp**: Admin attempts `create` on `/articles/test-3` with backdated `createdAt` (`!= request.time`).
7. **Immutable Field Mutation**: Admin attempts `update` on `/articles/test-1` changing `authorUid` or `createdAt`.
8. **Invalid Document ID Poisoning**: Admin attempts `create` on `/articles/bad$id..with..dots` or >128 chars.
9. **Oversized Headline / String**: Admin attempts `create` with a 50,000-character `headline` or `imageUrl` > 1000 chars (base64 blob).
10. **Empty or Non-String Body Array**: Admin attempts `create` with `body: []` or `body: [123]`.
11. **Draft Scraping by Public**: Unauthenticated visitor attempts `get` on a `status: 'draft'` article or `list` `/articles` without `status == 'published'` filter.
12. **Self-Admin Escalation**: Regular authenticated user attempts `create` on `/admins/{theirUid}` to grant themselves admin role.
13. **Media Collection Listing**: Any visitor or admin attempts `list` on `/media` to enumerate uploaded images.
14. **Non-Admin or Non-Image Media Upload**: Non-admin attempts `create` on `/media/img-1`, or admin uploads `text/html` / SVG / `> 350,000` char payload.
15. **Media Mutation**: Any user attempts `update` on `/media/{mediaId}` to overwrite an existing uploaded image.
