# Security Specification — LifeFlow AI

## 1. Data Invariants
1. Every document lives inside `/users/{userId}/...` where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. Every document stores an immutable `ownerId` equal to `request.auth.uid`.
3. `createdAt` is set to `request.time` on creation and cannot be altered on update.
4. `updatedAt` is set to `request.time` on creation and every update.
5. No email addresses, phone numbers, or other PII are exposed in shared or public collections.
6. All string lengths, numeric ranges, enum values, regex patterns, and list sizes (<= 30 schedule blocks) match `firebase-blueprint.json`.
7. Update operations use explicit action branches with `affectedKeys().hasOnly(...)` so shadow/ghost fields are rejected.
8. Every single-document operation (`get`, `create`, `update`, `delete`) validates path IDs via `isValidId()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-user Task Read**: User B attempts `get /users/userA/tasks/task1`. Expected: `PERMISSION_DENIED`.
2. **Owner Spoofing on Create**: User A creates `/users/userA/tasks/t1` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: User A with `email_verified: false` creates a task. Expected: `PERMISSION_DENIED`.
4. **Shadow/Ghost Field Injection**: User A updates task with extra field `{ isAdmin: true }`. Expected: `PERMISSION_DENIED`.
5. **Immutable Field Mutation**: User A updates task changing `ownerId` or `createdAt`. Expected: `PERMISSION_DENIED`.
6. **Fake Client Timestamp**: User A creates a task with `createdAt` set to a past client date instead of `request.time`. Expected: `PERMISSION_DENIED`.
7. **Invalid Priority Enum**: User A writes `priority: "super-critical"`. Expected: `PERMISSION_DENIED`.
8. **Oversized Title Poisoning**: User A writes a 500-character task `title` (max 120). Expected: `PERMISSION_DENIED`.
9. **Path ID Poisoning**: User A writes to `/users/userA/tasks/bad$id!space`. Expected: `PERMISSION_DENIED`.
10. **Invalid Deadline Format**: User A writes `deadline: "tomorrow"` instead of `YYYY-MM-DDTHH:mm`. Expected: `PERMISSION_DENIED`.
11. **Unbounded Schedule Blocks Array**: User A writes 35 blocks into `DailySchedule.blocks` (max 30). Expected: `PERMISSION_DENIED`.
12. **Cross-user List Query**: User B executes `list /users/userA/tasks`. Expected: `PERMISSION_DENIED`.
