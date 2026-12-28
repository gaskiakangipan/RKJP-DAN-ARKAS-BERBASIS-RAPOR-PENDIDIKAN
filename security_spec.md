# Security Specification — ASKIA Firestore Rules

## 1. Data Invariants

1. **Multi-School Tenant Isolation**: Every school document and subcollection under `/schools/{schoolId}/**` belongs exclusively to that `schoolId`. Only the school's `ownerId`, registered members in `/schools/{schoolId}/members/{uid}`, or a verified Super Admin may read or write data inside that school.
2. **Identity & Privilege Integrity**: Users cannot self-assign `super_admin`. A user profile at `/users/{userId}` can only be read by its owner or a verified Super Admin, isolating PII (`email`).
3. **Referential Integrity**: Every child document (`raporUploads`, `indicators`, `analyses`, `rkjp`, `arkas`, `items`, `rekeningRefs`, `activityLogs`) must store a `schoolId` matching the parent path wildcard `{schoolId}`, and `createdBy` / `actorUid` matching `request.auth.uid` on creation.
4. **Immutable Ownership & Timestamps**: `ownerId`, `createdBy`, `schoolId`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` fields must equal server `request.time`.
5. **Financial Calculation Integrity**: Every `arkas/items` document enforces `volume >= 0`, `hargaSatuan >= 0`, `jumlahAnggaran >= 0`, and `jumlahAnggaran == volume * hargaSatuan` (or safe numeric boundary).
6. **Strict Schema & Size Limits**: Every string field has an explicit `.size()` bound, every ID matches `^[a-zA-Z0-9_-]+$` (`<= 128` chars), and every write uses strict `hasAll` + `hasOnly` (on create) and `affectedKeys().hasOnly(...)` (on update).
7. **Verified Email Mandate**: Standard write operations and Super Admin checks require `request.auth.token.email_verified == true`.
8. **Secure List Queries**: No blanket `allow list: if isSignedIn()`. Every `list` rule evaluates parent membership/ownership or `resource.data`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Privilege Escalation on Signup**: `POST /users/{uid}` with `role: "super_admin"`.
2. **Role Self-Promotion on Update**: `PATCH /users/{uid}` changing `role` from `"operator_sekolah"` to `"super_admin"`.
3. **Cross-Tenant School Read**: User A reads `/schools/{schoolB}/indicators/{indId}`.
4. **Cross-Tenant Subcollection Injection**: User A creates `/schools/{schoolB}/rkjp/{docId}` with `schoolId: schoolB`.
5. **Spoofed Authorship**: User A creates `/schools/{schoolA}/activityLogs/{logId}` with `actorUid: userB`.
6. **Unverified Admin Email Spoof**: User with `email: "gaskiakangipan@gmail.com"` and `email_verified: false` tries to read `/users/{otherUid}`.
7. **Shadow Field Injection**: Creating `/schools/{schoolId}` with extra ghost field `isVerified: true`.
8. **ID Poisoning**: Creating `/schools/{1500_char_id}` or ID containing spaces/symbols.
9. **Client Timestamp Forgery**: Creating `/schools/{schoolId}` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
10. **Immutable Owner Swap**: Updating `/schools/{schoolId}` to change `ownerId` to another user.
11. **Malformed NPSN / Type Poisoning**: Updating `/schools/{schoolId}` with `npsn: "ABC"` or `namaSekolah: 12345`.
12. **Blanket User List Scraping**: Non-admin user calls `list` on `/users`.
