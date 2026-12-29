# Security Specification — Stark Prep JEE Study Tracker

## 1. Data Invariants
1. Every document lives under `/users/{userId}` (or a subcollection beneath it) and is accessible strictly by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Zero PII (`email`, `phone`, `address`) is stored in Firestore.
3. Every subcollection document stores an immutable `ownerId` strictly equal to `request.auth.uid` and `userId`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
5. All strings enforce explicit `.size()` bounds; all numbers enforce realistic JEE bounds (scores `-25..100` per subject, totals `-75..300`, PYQ counts `0..2000`, duration `1..600` minutes).
6. All arrays (`yearsDone`) are strictly capped at `<= 8` elements with type verification on element 0.
7. All `createdAt`, `updatedAt`, and `completedAt` timestamps strictly equal `request.time`.
8. Updates enforce explicit `affectedKeys().hasOnly([...])` allowlists and preserve immutable fields (`ownerId`, `createdAt`, `chapterId`, `taskKey`).

## 2. Dirty Dozen Malicious Payloads (All Expected: PERMISSION_DENIED)
1. **Cross-user read**: User B attempts `get /users/userA/todos/t1`.
2. **Cross-user list**: User B attempts `list /users/userA/doubts`.
3. **Owner spoofing create**: User A creates `/users/userA/todos/t1` with `ownerId: "userB"`.
4. **Shadow field injection**: User A creates a todo with extra key `isAdmin: true`.
5. **Unverified email write**: User A with `email_verified: false` creates a doubt.
6. **ID poisoning**: User A writes `/users/userA/todos/${'a'.repeat(140)}`.
7. **Timestamp forgery**: User A creates a mock test with client `createdAt` instead of `request.time`.
8. **Score overflow**: User A creates a mock test with `physics: 500` or `total: 900`.
9. **Immutable owner mutation**: User A updates `/users/userA/doubts/d1` changing `ownerId`.
10. **Unbounded array**: User A writes `pyqChapters/ch1` with `yearsDone` of length 20.
11. **Value poisoning update**: User A updates `todos/t1` setting `title: 'x'.repeat(500)`.
12. **Blanket root access**: Any signed-in user attempts `get /admin/config` or `/test/connection`.

## 3. Red Team Audit Summary
- **Identity Spoofing**: Blocked (`ownerId == request.auth.uid && userId == request.auth.uid`).
- **Email Spoofing**: Blocked (`request.auth.token.email_verified == true` required on writes and reads).
- **Shadow Updates**: Blocked (strict `hasOnly` on create + `affectedKeys().hasOnly` on update).
- **Query Trust**: Blocked (all `allow list` rules enforce `isOwner(userId) && resource.data.ownerId == request.auth.uid`).
- **Resource Poisoning**: Blocked (every string and array bounded; `isValidId` on every single-doc operation).
