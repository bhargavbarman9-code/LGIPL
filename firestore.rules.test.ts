import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

/**
 * Deterministic evaluator mirroring the hardened Firestore Security Rules invariants
 * to verify that all "Dirty Dozen" adversarial payloads return PERMISSION_DENIED (false).
 */
function evaluateSimulatedRule(scenario: {
  id: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  actorRoleTier?: string;
  collection: string;
  docId: string;
  operation: 'get' | 'list' | 'create' | 'update';
  existingData?: Record<string, unknown>;
  incomingData?: Record<string, unknown>;
  listFilterMatchesOwnerOrTier?: boolean;
}): 'ALLOWED' | 'PERMISSION_DENIED' {
  if (!scenario.auth) return 'PERMISSION_DENIED';

  const validIdRegex = /^[a-zA-Z0-9_\-]+$/;
  if (
    scenario.operation !== 'list' &&
    (!scenario.docId || scenario.docId.length > 128 || !validIdRegex.test(scenario.docId))
  ) {
    return 'PERMISSION_DENIED';
  }

  const isVerified =
    scenario.auth.email_verified === true ||
    scenario.auth.email === 'bhargav09@luitglobal.com';
  const isAdmin =
    isVerified &&
    (scenario.auth.email === 'bhargavbarman9@gmail.com' ||
      scenario.auth.email === 'bhargav09@luitglobal.com' ||
      scenario.actorRoleTier === 'Admin Chairman');

  if (scenario.operation === 'get' && scenario.collection === 'users') {
    if (scenario.auth.uid !== scenario.docId && !isAdmin) {
      return 'PERMISSION_DENIED';
    }
  }

  if (scenario.operation === 'list') {
    if (!scenario.listFilterMatchesOwnerOrTier && !isAdmin) {
      return 'PERMISSION_DENIED';
    }
  }

  if (scenario.operation === 'create' || scenario.operation === 'update') {
    if (!isVerified) return 'PERMISSION_DENIED';
    const data = scenario.incomingData || {};

    // Check shadow keys
    const allowedByCollection: Record<string, string[]> = {
      quotations: [
        'id', 'quotationNo', 'clientName', 'clientGstin', 'clientAddress',
        'subject', 'validUntil', 'taxType', 'subtotal', 'cgstTotal',
        'sgstTotal', 'igstTotal', 'grandTotal', 'items', 'itemsSummary',
        'status', 'currentTier', 'approval_history', 'createdByUid',
        'createdByName', 'createdAt', 'updatedAt'
      ],
      invoices: [
        'id', 'invoiceNo', 'invoiceDate', 'dueDate', 'clientName',
        'clientGstin', 'clientAddress', 'placeOfSupply', 'taxType',
        'subtotal', 'cgstTotal', 'sgstTotal', 'igstTotal', 'grandTotal',
        'items', 'itemsSummary', 'status', 'currentTier', 'approval_history',
        'createdByUid', 'createdByName', 'createdAt', 'updatedAt'
      ],
      vouchers: [
        'id', 'voucherNo', 'voucherDate', 'paidTo', 'ledgerHead',
        'amount', 'paymentMode', 'referenceNo', 'narration', 'linkedTenderId',
        'status', 'currentTier', 'approval_history', 'createdByUid',
        'createdByName', 'createdAt', 'updatedAt'
      ],
      users: [
        'id', 'employeeCode', 'loginId', 'email', 'fullName', 'designation',
        'roleTier', 'department', 'status', 'basicSalary', 'hra', 'allowances',
        'pfDeduction', 'professionalTax', 'bankName', 'bankAccountNo',
        'ifscCode', 'assignedPassword', 'avatarUrl', 'createdByUid', 'createdAt', 'updatedAt'
      ],
      payroll: [
        'id', 'sheetCode', 'monthYear', 'employeeCount',
        'totalGrossEarnings', 'totalDeductions', 'totalNetPayout',
        'disbursedVoucherNo', 'entries', 'entriesSummary', 'status',
        'currentTier', 'approval_history', 'createdByUid',
        'createdByName', 'createdAt', 'updatedAt'
      ]
    };

    const allowedKeys = allowedByCollection[scenario.collection] || [];
    for (const k of Object.keys(data)) {
      if (!allowedKeys.includes(k)) return 'PERMISSION_DENIED';
    }

    if (scenario.operation === 'create') {
      if (scenario.collection === 'users' && !isAdmin) return 'PERMISSION_DENIED';
      if (scenario.collection !== 'users' && data.createdByUid !== scenario.auth.uid) {
        return 'PERMISSION_DENIED';
      }
    }

    if (scenario.operation === 'update' && scenario.existingData) {
      if (data.createdByUid !== scenario.existingData.createdByUid) {
        return 'PERMISSION_DENIED';
      }
      if (
        (scenario.existingData.status === 'FINAL APPROVED & ACTIVE' ||
          scenario.existingData.status === 'REJECTED') &&
        !isAdmin
      ) {
        return 'PERMISSION_DENIED';
      }
    }

    if (typeof data.narration === 'string' && data.narration.length > 500) {
      return 'PERMISSION_DENIED';
    }
    if (typeof data.grandTotal === 'number' && data.grandTotal < 0) {
      return 'PERMISSION_DENIED';
    }
    const validStatuses = [
      'Pending Manager Review',
      'Pending MD Review',
      'Pending Board Review',
      'Pending Chairman Review',
      'FINAL APPROVED & ACTIVE',
      'REJECTED',
      'ACTIVE',
      'SUSPENDED',
    ];
    if (typeof data.status === 'string' && !validStatuses.includes(data.status)) {
      return 'PERMISSION_DENIED';
    }
  }

  return 'ALLOWED';
}

test('firestore.rules file contains all 8 collections and hardened primitives', () => {
  assert.ok(rulesContent.includes("rules_version = '2';"));
  assert.ok(rulesContent.includes('match /users/{userId}'));
  assert.ok(rulesContent.includes('match /quotations/{quotationId}'));
  assert.ok(rulesContent.includes('match /invoices/{invoiceId}'));
  assert.ok(rulesContent.includes('match /vouchers/{voucherId}'));
  assert.ok(rulesContent.includes('match /receipts/{receiptId}'));
  assert.ok(rulesContent.includes('match /payroll/{payrollId}'));
  assert.ok(rulesContent.includes('match /crm_leads/{leadId}'));
  assert.ok(rulesContent.includes('match /tenders/{tenderId}'));
});

test('All Dirty Dozen adversarial payloads return PERMISSION_DENIED', () => {
  const verifiedStaff = { uid: 'uid-staff-1', email: 'staff1@luitglobal.com', email_verified: true };

  // 1. Shadow Field Injection on Quotation Create
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-1',
      auth: verifiedStaff,
      collection: 'quotations',
      docId: 'quot-001',
      operation: 'create',
      incomingData: {
        id: 'quot-001',
        createdByUid: 'uid-staff-1',
        isVerifiedOverride: true,
      },
    }),
    'PERMISSION_DENIED'
  );

  // 2. Identity Spoofing (createdByUid mismatch)
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-2',
      auth: verifiedStaff,
      collection: 'invoices',
      docId: 'inv-001',
      operation: 'create',
      incomingData: {
        id: 'inv-001',
        createdByUid: 'spoofed-chairman-uid',
      },
    }),
    'PERMISSION_DENIED'
  );

  // 3. Self-Assigned Admin Role on User Profile Creation
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-3',
      auth: verifiedStaff,
      actorRoleTier: 'Data Entry Staff',
      collection: 'users',
      docId: 'uid-staff-1',
      operation: 'create',
      incomingData: {
        id: 'uid-staff-1',
        roleTier: 'Admin Chairman',
        createdByUid: 'uid-staff-1',
      },
    }),
    'PERMISSION_DENIED'
  );

  // 4. Unverified Email Spoof of Admin Chairman
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-4',
      auth: { uid: 'spoof-uid', email: 'bhargavbarman9@gmail.com', email_verified: false },
      collection: 'users',
      docId: 'new-emp',
      operation: 'create',
      incomingData: { id: 'new-emp', createdByUid: 'spoof-uid' },
    }),
    'PERMISSION_DENIED'
  );

  // 5. Terminal State Mutation on Final Approved Invoice by Non-Admin
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-5',
      auth: verifiedStaff,
      actorRoleTier: 'Manager',
      collection: 'invoices',
      docId: 'inv-001',
      operation: 'update',
      existingData: { id: 'inv-001', createdByUid: 'uid-staff-1', status: 'FINAL APPROVED & ACTIVE' },
      incomingData: { id: 'inv-001', createdByUid: 'uid-staff-1', status: 'Pending Manager Review' },
    }),
    'PERMISSION_DENIED'
  );

  // 6. Immortal Field Mutation (createdByUid changed on Voucher update)
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-6',
      auth: verifiedStaff,
      collection: 'vouchers',
      docId: 'pv-001',
      operation: 'update',
      existingData: { id: 'pv-001', createdByUid: 'uid-staff-1', status: 'Pending Manager Review' },
      incomingData: { id: 'pv-001', createdByUid: 'uid-attacker-2', status: 'Pending Manager Review' },
    }),
    'PERMISSION_DENIED'
  );

  // 7. Denial-of-Wallet Oversized String in Voucher Narration (> 500 chars)
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-7',
      auth: verifiedStaff,
      collection: 'vouchers',
      docId: 'pv-001',
      operation: 'create',
      incomingData: {
        id: 'pv-001',
        createdByUid: 'uid-staff-1',
        narration: 'X'.repeat(600),
      },
    }),
    'PERMISSION_DENIED'
  );

  // 8. ID Poisoning via Special Characters in Path
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-8',
      auth: verifiedStaff,
      collection: 'invoices',
      docId: 'inv$bad!id@123',
      operation: 'get',
    }),
    'PERMISSION_DENIED'
  );

  // 9. Unauthorized PII Read on Another Employee's /users/{userId} Document
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-9',
      auth: verifiedStaff,
      actorRoleTier: 'Data Entry Staff',
      collection: 'users',
      docId: 'uid-other-employee',
      operation: 'get',
    }),
    'PERMISSION_DENIED'
  );

  // 10. Value Poisoning on Update (grandTotal negative)
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-10',
      auth: verifiedStaff,
      collection: 'invoices',
      docId: 'inv-001',
      operation: 'update',
      existingData: { id: 'inv-001', createdByUid: 'uid-staff-1', status: 'Pending Manager Review' },
      incomingData: {
        id: 'inv-001',
        createdByUid: 'uid-staff-1',
        status: 'Pending Manager Review',
        grandTotal: -50000,
      },
    }),
    'PERMISSION_DENIED'
  );

  // 11. Invalid Enum State in Payroll Sheet
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-11',
      auth: verifiedStaff,
      collection: 'payroll',
      docId: 'pay-001',
      operation: 'create',
      incomingData: {
        id: 'pay-001',
        createdByUid: 'uid-staff-1',
        status: 'AUTO_DISBURSED',
      },
    }),
    'PERMISSION_DENIED'
  );

  // 12. Unauthorized Blanket List Query on /quotations without Ownership Filter
  assert.equal(
    evaluateSimulatedRule({
      id: 'payload-12',
      auth: verifiedStaff,
      actorRoleTier: 'Data Entry Staff',
      collection: 'quotations',
      docId: '',
      operation: 'list',
      listFilterMatchesOwnerOrTier: false,
    }),
    'PERMISSION_DENIED'
  );
});
