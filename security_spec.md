# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: All unspecified Firestore paths must reject reads and writes (`allow read, write: if false;`).
2. **Strict PII Isolation (`users/{userId}`)**: A user profile document can only be read, created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true` (for writes). No `list` access is allowed on `users`.
3. **Owner-Scoped Media Assets (`mediaAssets/{assetId}`)**: Every `MediaAsset` requires `ownerId == request.auth.uid`, valid enum values (`kind` in `['image', 'audio']`, `category` in `['story', 'animal', 'other']`), bounded string lengths, safe URL prefix (`https://` or `./`), bounded `sizeBytes`, and server timestamps (`request.time`). `list` queries are strictly constrained to `resource.data.ownerId == request.auth.uid`.
4. **Master Gate Relational Integrity (`stories/{storyId}/pages/{pageId}`)**: A story page cannot be created, read, updated, or deleted unless its parent `/stories/$(storyId)` document exists and belongs to `request.auth.uid`. `storyId` and `ownerId` are immutable after creation.
5. **Immutable Audit Fields & Anti-Update-Gap**: `ownerId`, `uid`, `storyId`, and `createdAt` can never be mutated on update. Every update validates the full incoming document via `isValid[Entity](incoming())` AND restricts mutated fields via `incoming().diff(existing()).affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `get /mediaAssets/asset_1` with `auth == null`.
2. **Unverified Email Write**: `create /mediaAssets/asset_1` with `auth.token.email_verified == false`.
3. **Identity Spoofing on Create**: `create /mediaAssets/asset_2` setting `ownerId: "victim_uid"` while signed in as `"attacker_uid"`.
4. **Cross-User PII Read**: `get /users/victim_uid` while signed in as `"attacker_uid"`.
5. **Users Collection Scraping**: `list /users` while signed in.
6. **Shadow Field Injection**: `create /mediaAssets/asset_3` including unexpected ghost key `isAdmin: true` or `role: "admin"`.
7. **ID Poisoning**: `create /mediaAssets/bad!id..with/junk` or 200-char document ID failing `isValidId()`.
8. **Client-Forged Timestamp**: `create /mediaAssets/asset_4` with `createdAt` not equal to `request.time`.
9. **Immutable Field Mutation**: `update /mediaAssets/asset_1` attempting to change `ownerId` or `createdAt`.
10. **URL Scheme Injection**: `create /mediaAssets/asset_5` with `url: "javascript:alert(1)"` or `data:image/png;base64,...` (blocks XSS and Firestore base64 blob abuse).
11. **Value Poisoning on Update**: `update /mediaAssets/asset_1` changing `title` to a 500-character string or `sizeBytes` to `-10`.
12. **Orphaned / Unauthorized Subcollection Write**: `create /stories/other_user_story/pages/page_1` where parent `/stories/other_user_story` either does not exist or belongs to another user.
