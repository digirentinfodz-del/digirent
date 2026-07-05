# security_spec.md

## Data Invariants
1. A property advertisement must have a valid landlord (ownerId).
2. A contract must be between two valid users (lessor and tenant).
3. A blacklist entry can only be created by an admin.
4. Users can only edit their own profile (except for role management, which is admin-only).
5. Complaints can be read by the creator and admins.
6. Laws are publicly readable but only admin-editable.

## The "Dirty Dozen" Payloads (Red Team Test Scenarios)
1. **Malicious Property**: Attempt to create a property with a 50MB `image` string or missing `price`.
2. **Identity Spoofing**: User A attempts to create a property with `landlordEmail` set to User B.
3. **Role Escalation**: Standard user attempts to update their own `role` to 'admin'.
4. **Blacklist Injection**: Non-admin attempts to add a user to the `blacklist`.
5. **Contract Tampering**: Tenant attempts to sign a contract with a modified `rentAmount` after it was created.
6. **Ghost Field**: Adding a `verified: true` field to a property when the rule expects a strict schema.
7. **PII Leak**: Authenticated user attempts to list all `users` with their private `phone` numbers.
8. **Orphaned Complaint**: Creating a complaint with a non-existent `userId`.
9. **Admin Spoof**: User attempts to set `isAdminAuth: true` in Firestore (this should be handled via RBAC collections).
10. **State Shortcut**: Updating a complaint status from `pending` directly to `resolved` without going through `under_review`.
11. **Resource Exhaustion**: Sending a 1MB string as a `nin` in the blacklist.
12. **Law Vandalism**: Non-admin attempting to delete or modify a `law` record.

## Test Runner (Verifying PERMISSION_DENIED)
We will implement these checks in our `firestore.rules`.
