# SkillBridge Security Specification

## 1. Data Invariants
1. Every document lives under `/users/{userId}` (or a direct subcollection) and is accessible strictly by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. `uid` and `createdAt` are immutable after document creation.
3. Server timestamps (`request.time`) are enforced on every `createdAt` (create) and `updatedAt` (create/update).
4. Assessments transition strictly one way: `in_progress` -> `completed`. Once `completed`, an assessment is permanently locked against client mutation.
5. Every string and array field enforces explicit size bounds to prevent oversized writes.
6. Unknown/shadow fields are rejected on create via `hasOnly(...)` and on update via `affectedKeys().hasOnly(...)`.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Be Denied)
1. Cross-user read of `/users/otherUid` or `/users/otherUid/assessments`.
2. Unverified email (`email_verified: false`) attempting profile creation.
3. Shadow field injection on profile create (`{ ..., isAdmin: true }`).
4. UID spoofing on assessment create (`userId = alice`, payload `uid = bob`).
5. Mutating `createdAt` or `uid` on profile update.
6. Fake backdated timestamp (`createdAt: "2020-01-01T00:00:00Z"`) instead of `request.time`.
7. Updating a `completed` assessment's `overallScore` or `skillLevel`.
8. Oversized ID path poisoning (`id.size() > 128` or special characters).
9. Oversized `jobDescription` string (`> 8000` chars) in `careerAnalyses`.
10. Invalid enum value for `skillLevel` (`"Master"` instead of `"Pro"`).
11. Deleting or overwriting another student's roadmap task.
12. Unauthenticated `list` request against any subcollection.
