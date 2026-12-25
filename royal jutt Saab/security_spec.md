# Royal Jutt Firestore Security Specification

## 1. Data Invariants
1. Only the verified Owner (`saabj7791@gmail.com` with `email_verified == true`) can create, update, or delete records in `/giftAdmins/{userId}`.
2. Only the verified Owner or a user listed in `/giftAdmins/{uid}` with `canManageGifts == true` can create, update, or delete records in `/gifts/{giftId}`.
3. Normal users can only read gifts where `enabled == true`, and can never write gifts or modify gift prices, media URLs, or categories.
4. Gift recovery snapshots in `/giftBackups/{backupId}` are immutable: Owner can create and read snapshots, nobody can overwrite or delete them.
5. Public user documents in `/users/{userId}` contain zero PII (no `email`, no `role`, no `coins`, no `isAdmin`).
6. Private user documents in `/users/{userId}/private/{docId}` are readable and writable strictly by that verified user or the verified Owner.
7. Every document ID matches `^[a-zA-Z0-9_\-]+$` (max 128 chars) and all timestamps match `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. Normal user attempts `create` on `/gifts/fake_gift` with `{ name: "Free Crown", cost: 1, ... }`.
2. Normal user attempts `update` on `/gifts/rose` to change `cost: 1`.
3. Normal user attempts `delete` on `/gifts/rose`.
4. Unauthorized admin (not in `/giftAdmins`) attempts `create` on `/gifts/admin_gift`.
5. Spoofed email user (`email: "saabj7791@gmail.com"`, `email_verified: false`) attempts `create` on `/giftAdmins/attacker`.
6. Authorized gift admin attempts `create` on `/giftAdmins/friend` to delegate permissions.
7. Normal user attempts `list` on `/gifts` without filtering `enabled == true`.
8. Owner attempts `create` on `/gifts/shadow` with extra ghost field `isFreeOverride: true`.
9. Authorized gift admin attempts `create` on `/gifts/bad_url` with `videoUrl: "javascript:alert(1)"`.
10. Normal user attempts `update` on `/users/{ownUid}` with `{ role: "super_admin", coins: 99999999 }`.
11. Normal user attempts `get` on `/users/{otherUid}/private/account` (cross-user PII read).
12. Anyone attempts `update` or `delete` on `/giftBackups/{backupId}` to erase recovery backups.
