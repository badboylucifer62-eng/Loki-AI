# LOKI AI Firestore Security Specification

## 1. Data Invariants
1. Every document in `users/{userId}` can only be read or written by the verified authenticated user whose `request.auth.uid == userId`.
2. Every top-level record in `sessions`, `leads`, `followUps`, and `emailDrafts` is strictly owned by `ownerId == request.auth.uid`.
3. Every subcollection message in `sessions/{sessionId}/messages/{messageId}` must satisfy the Master Gate: the parent `sessions/{sessionId}` document exists and its `ownerId == request.auth.uid`.
4. All `createdAt` and `updatedAt` timestamps must equal `request.time`; `createdAt` and `ownerId` are immutable after creation.
5. Every `allow list` query rule evaluates `resource.data.ownerId == request.auth.uid` directly without relying on client-side filtering.
6. All string fields enforce explicit `.size()` bounds matching `firebase-blueprint.json`, and all document IDs enforce `^[a-zA-Z0-9_\-]+$` with max length 128.
7. If a `FollowUp` or `EmailDraft` references a `leadId`, `exists()` and `get()` confirm the referenced lead belongs to `request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Lead Read**: `get /leads/lead_1` with `auth == null`.
2. **Identity Spoofing on Create**: `create /leads/lead_2` with `ownerId: "victim_uid"` while signed in as `"attacker_uid"`.
3. **Shadow Field Injection**: `create /leads/lead_3` with `{ ownerId: "attacker_uid", name: "Acme", company: "Acme", stage: "new", language: "en", createdAt: request.time, updatedAt: request.time, isAdmin: true }`.
4. **Cross-Tenant List Scraping**: `list /leads` without `where('ownerId', '==', uid)`.
5. **Unverified Email Write**: `create /sessions/sess_1` where `request.auth.token.email_verified == false`.
6. **Orphaned Subcollection Message**: `create /sessions/nonexistent_id/messages/msg_1` where parent session does not exist or belongs to another user.
7. **Immutable Timestamp Tampering**: `create /leads/lead_4` with `createdAt` set to a forged past timestamp instead of `request.time`.
8. **Owner Reassignment on Update**: `update /leads/lead_1` changing `ownerId` from `"user_a"` to `"user_b"`.
9. **Value Poisoning (Oversized Payload)**: `create /emailDrafts/draft_1` with `body` exceeding 6000 characters or `id` exceeding 128 chars / invalid characters.
10. **Invalid Enum Injection**: `create /leads/lead_5` with `stage: "hacked_stage"` or `language: "xx"`.
11. **Cross-User Lead Reference in FollowUp**: `create /followUps/fu_1` with `leadId` pointing to a lead owned by another user.
12. **Blanket User Profile Read**: `get /users/victim_uid` while authenticated as `"attacker_uid"`.
