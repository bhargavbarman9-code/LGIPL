# LGIPL Internal Enterprise Portal & ERP System — Security Specification

## 1. Data Invariants
1. **Identity & Authentication Invariant**: All reads and writes require an authenticated user (`request.auth != null`) or verified bootstrap admin (`bhargavbarman9@gmail.com` / `bhargav09@luitglobal.com`).
2. **Document ID Hardening**: Every document ID (`userId`, `quotationId`, `invoiceId`, `voucherId`, `receiptId`, `payrollId`, `leadId`, `tenderId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
3. **Creator Ownership Invariant**: On document creation across all operational collections, `incoming().createdByUid == request.auth.uid`.
4. **Immutability Invariant**: `id`, `createdByUid`, and `createdAt` cannot be mutated during updates.
5. **5-Tier Workflow State Machine Invariant**: Approval-controlled entities (`quotations`, `invoices`, `vouchers`, `receipts`, `payroll`) must start at `Pending Manager Review` (or `FINAL APPROVED & ACTIVE` if created by Admin Chairman) and cannot be mutated once in terminal state (`FINAL APPROVED & ACTIVE` or `REJECTED`) except by the Admin Chairman (`isAdmin()`).
6. **PII Isolation Invariant**: User profiles in `/users/{userId}` containing salary and bank account details can only be read by the document owner (`request.auth.uid == userId`) or an Admin/Executive (`isAdmin()`).
7. **Strict Key & Size Bounds**: Every entity enforces `.keys().hasAll(...)` and `.keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, and `.size() <= MAX` on all strings and lists.

## 2. The "Dirty Dozen" Adversarial Payloads

### Payload 1: Shadow Field Injection on Quotation Create
```json
{
  "id": "quot-001",
  "quotationNo": "LUIT-QTN-001",
  "clientName": "Assam Infra Corp",
  "subject": "Structural Steel Supply",
  "taxType": "INTRA_STATE_CGST_SGST",
  "subtotal": 100000,
  "grandTotal": 118000,
  "status": "Pending Manager Review",
  "currentTier": 2,
  "createdByUid": "uid-staff-1",
  "createdByName": "Staff One",
  "createdAt": "2026-11-11T00:00:00Z",
  "isVerifiedOverride": true
}
```

### Payload 2: Identity Spoofing (`createdByUid` mismatch)
```json
{
  "id": "inv-001",
  "invoiceNo": "LUIT-INV-001",
  "invoiceDate": "2026-11-11",
  "clientName": "Brahmaputra Power Ltd",
  "clientGstin": "18AABCB1234C1Z1",
  "clientAddress": "GS Road, Guwahati",
  "taxType": "INTRA_STATE_CGST_SGST",
  "subtotal": 250000,
  "grandTotal": 295000,
  "status": "Pending Manager Review",
  "currentTier": 2,
  "createdByUid": "spoofed-chairman-uid",
  "createdByName": "Bhargav Barman",
  "createdAt": "2026-11-11T00:00:00Z"
}
```

### Payload 3: Self-Assigned Admin Role on User Profile Creation
```json
{
  "id": "attacker-uid",
  "employeeCode": "LUIT-EMP-999",
  "loginId": "attacker",
  "email": "attacker@luitglobal.com",
  "fullName": "Malicious Actor",
  "designation": "Admin Chairman",
  "roleTier": "Admin Chairman",
  "status": "ACTIVE",
  "basicSalary": 999999,
  "hra": 50000,
  "allowances": 50000,
  "pfDeduction": 1800,
  "professionalTax": 208,
  "createdByUid": "attacker-uid",
  "createdAt": "2026-11-11T00:00:00Z"
}
```

### Payload 4: Unverified Email Spoof of Admin Chairman
```json
{
  "auth": {
    "uid": "spoof-uid",
    "token": {
      "email": "bhargavbarman9@gmail.com",
      "email_verified": false
    }
  }
}
```

### Payload 5: Terminal State Mutation on Final Approved Invoice by Non-Admin
```json
{
  "existingStatus": "FINAL APPROVED & ACTIVE",
  "incomingUpdate": {
    "grandTotal": 1000,
    "status": "Pending Manager Review"
  }
}
```

### Payload 6: Immortal Field Mutation (`createdByUid` changed on Voucher update)
```json
{
  "existingCreatedByUid": "uid-staff-1",
  "incomingCreatedByUid": "uid-attacker-2"
}
```

### Payload 7: Denial-of-Wallet Oversized String in Voucher Narration (> 500 chars)
```json
{
  "id": "pv-001",
  "voucherNo": "LUIT-PV-001",
  "narration": "A_600_CHARACTER_LONG_STRING_EXCEEDING_500_CHAR_LIMIT..."
}
```

### Payload 8: ID Poisoning via Special Characters in Path (`inv/../../admin`)
```json
{
  "path": "/invoices/inv$bad!id@123"
}
```

### Payload 9: Unauthorized PII Read on Another Employee's `/users/{userId}` Document
```json
{
  "authUid": "uid-employee-2",
  "targetPath": "/users/uid-employee-1"
}
```

### Payload 10: Value Poisoning on Update (`grandTotal` set to negative or string)
```json
{
  "id": "inv-001",
  "grandTotal": -50000
}
```

### Payload 11: Invalid Enum State in Payroll Sheet (`status: "AUTO_DISBURSED"`)
```json
{
  "id": "pay-001",
  "status": "AUTO_DISBURSED"
}
```

### Payload 12: Unauthorized Blanket List Query on `/quotations` without Ownership Filter
```json
{
  "operation": "list",
  "path": "/quotations",
  "filter": "none (non-admin attempting to scrape other creators' records)"
}
```
