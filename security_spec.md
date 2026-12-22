# Security Specification — 옛말 사전 (Middle Korean Lexicon)

## 1. Data Invariants

1. **Strict Ownership**: Every `/users/{userId}` document and every `/users/{userId}/searchHistory/{historyId}` document belongs exclusively to `request.auth.uid == userId` and stores `ownerId == request.auth.uid`.
2. **Parent Existence (Master Gate)**: A `searchHistory` document cannot be read, created, updated, or deleted unless the parent `/users/{userId}` document exists and its `ownerId` matches `request.auth.uid`.
3. **Zero PII Storage**: Neither `/users/{userId}` nor `searchHistory` stores `email`, `phone`, or `address`.
4. **Verified Identity on Writes**: All `create`, `update`, and `delete` operations require `request.auth.token.email_verified == true`.
5. **Immutable Fields**: `ownerId` and `createdAt` can never be changed after creation.
6. **Strict Server Timestamps**: `createdAt` must equal `request.time` on `create`, and `updatedAt` must equal `request.time` on both `create` and `update`.
7. **Strict Schema & Bounds**: Unknown/shadow keys are rejected (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update). Every string, array, and nested map field is type- and size-bounded.
8. **ID Hardening**: Document IDs (`userId`, `historyId`) must match `^[a-zA-Z0-9_\-]+$` and be 1..128 characters.

## 2. "Dirty Dozen" Malicious Payloads (Must All Return `PERMISSION_DENIED`)

1. **Unauthenticated read/list** on `/users/u1/searchHistory`.
2. **Cross-user get** by `u2` reading `/users/u1/searchHistory/w_abc123`.
3. **Cross-user list without owner filter** by `u2` listing `/users/u1/searchHistory`.
4. **Identity spoofing on create**: `u1` creating `/users/u1/searchHistory/w_abc123` with `ownerId: "u2"`.
5. **Unverified email write**: `u1` with `email_verified: false` creating a `users/u1` or `searchHistory` doc.
6. **Shadow/ghost field on create**: `u1` adding `isAdmin: true` to `/users/u1/searchHistory/w_abc123`.
7. **Shadow/ghost field on update**: `u1` updating `headword` alongside `extraField: "x"`.
8. **Immutable field tampering on update**: `u1` modifying `ownerId` or `createdAt` during update.
9. **Client-forged timestamp**: `u1` passing a custom client date instead of `request.time` for `createdAt` or `updatedAt`.
10. **Orphaned subcollection write**: `u1` creating `/users/u1/searchHistory/w_abc123` when `/users/u1` does not exist.
11. **Value poisoning / oversized string**: `u1` writing a 500-char `query` (exceeds 60) or 10-element `meanings` array (exceeds 5) or invalid `example` type (`example: "string"`).
12. **ID poisoning**: `u1` creating `/users/u1/searchHistory/invalid$id` or a 200-char document ID.
