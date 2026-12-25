import test from 'node:test';
import assert from 'node:assert/strict';
import {
  amountToIndianWords,
  calculateDocumentTotals,
  calculateExecutiveMetrics,
  calculateLineItem,
  canUserApproveRecord,
  canUserForwardToTopManagement,
  computeMonthlyPayroll,
  generateNextCode,
  getTierStampStatuses,
  transitionApprovalState,
} from './erpEngine';
import { ErpUser } from '../types/erp';

test('calculateLineItem and calculateDocumentTotals compute Intra-State CGST+SGST and Inter-State IGST accurately', () => {
  const item1 = calculateLineItem(
    {
      id: 'item-1',
      description: 'Structural Steel Girder Fabrication',
      hsnSacCode: '7308',
      unit: 'MT',
      quantity: 10,
      rate: 50000,
      gstPercent: 18,
    },
    'INTRA_STATE_CGST_SGST'
  );

  assert.equal(item1.taxableAmount, 500000);
  assert.equal(item1.cgstAmount, 45000);
  assert.equal(item1.sgstAmount, 45000);
  assert.equal(item1.igstAmount, 0);
  assert.equal(item1.totalAmount, 590000);

  const interTotals = calculateDocumentTotals([item1], 'INTER_STATE_IGST');
  assert.equal(interTotals.subtotal, 500000);
  assert.equal(interTotals.cgstTotal, 0);
  assert.equal(interTotals.sgstTotal, 0);
  assert.equal(interTotals.igstTotal, 90000);
  assert.equal(interTotals.grandTotal, 590000);
});

test('Normal operations do NOT require all 5 tiers: Manager or MD approval immediately finalizes document and shows only their stamp', () => {
  const manager = { id: 'u2', fullName: 'R. Kalita', roleTier: 'Manager' as const };

  const initialStamps = getTierStampStatuses('Pending Manager Review', 2, [], 'Bhargav Barman');
  assert.deepEqual(
    initialStamps.map((s) => s.isApproved),
    [false, false, false, false, false]
  );

  // Normal operation approval by Manager -> immediately FINAL APPROVED & ACTIVE
  const normalApproved = transitionApprovalState({
    currentStatus: 'Pending Manager Review',
    currentTier: 2,
    existingHistory: [],
    actor: manager,
    action: 'APPROVED',
    remarks: 'Normal voucher verified and approved',
    timestamp: '2026-11-11T10:00:00Z',
  });

  assert.equal(normalApproved.status, 'FINAL APPROVED & ACTIVE');
  assert.equal(normalApproved.isForwardedToTopManagement, false);

  const stampsAfterNormalApprove = getTierStampStatuses(
    normalApproved.status,
    normalApproved.currentTier,
    normalApproved.approval_history
  );
  // Only Tier 2 (Manager) stamp is affixed!
  assert.deepEqual(
    stampsAfterNormalApprove.filter((s) => s.isApproved).map((s) => ({
      tier: s.tier,
      roleTier: s.roleTier,
      approvedBy: s.approvedBy,
    })),
    [{ tier: 2, roleTier: 'Manager', approvedBy: 'R. Kalita' }]
  );
});

test('Only MD or Director can forward special-case documents to Board & Chairman for Board and Chairman approval', () => {
  const md = { id: 'u3', fullName: 'A. Hazarika', roleTier: 'Managing Director (MD)' as const };
  const board = { id: 'u4', fullName: 'S. Bora', roleTier: 'Board Director' as const };
  const chairman = { id: 'u5', fullName: 'Bhargav Barman', roleTier: 'Admin Chairman' as const };

  assert.equal(canUserForwardToTopManagement('Data Entry Staff', 'Pending Manager Review'), false);
  assert.equal(canUserForwardToTopManagement('Manager', 'Pending Manager Review'), false);
  assert.equal(canUserForwardToTopManagement('Managing Director (MD)', 'Pending Manager Review'), true);
  assert.equal(canUserForwardToTopManagement('Board Director', 'Pending Manager Review'), true);

  // MD forwards special-case voucher to Board & Chairman
  const forwardedByMd = transitionApprovalState({
    currentStatus: 'Pending Manager Review',
    currentTier: 2,
    existingHistory: [],
    actor: md,
    action: 'FORWARDED_TO_BOARD_CHAIRMAN',
    remarks: 'High-value capital expenditure forwarded for Board & Chairman approval',
    timestamp: '2026-11-11T11:00:00Z',
  });

  assert.equal(forwardedByMd.status, 'Pending Board Review');
  assert.equal(forwardedByMd.currentTier, 4);
  assert.equal(forwardedByMd.isForwardedToTopManagement, true);
  assert.equal(forwardedByMd.forwardedByRole, 'Managing Director (MD)');

  // Manager cannot approve a special case forwarded to Board
  assert.equal(canUserApproveRecord('Manager', forwardedByMd.status), false);
  assert.equal(canUserApproveRecord('Board Director', forwardedByMd.status), true);

  // Board Director approves -> moves to Pending Chairman Review
  const boardApproved = transitionApprovalState({
    currentStatus: forwardedByMd.status,
    currentTier: forwardedByMd.currentTier,
    existingHistory: forwardedByMd.approval_history,
    actor: board,
    action: 'APPROVED',
    remarks: 'Board cleared; routed to Chairman',
    isForwardedToTopManagement: true,
    timestamp: '2026-11-11T12:00:00Z',
  });

  assert.equal(boardApproved.status, 'Pending Chairman Review');
  assert.equal(boardApproved.currentTier, 5);

  // Admin Chairman grants final approval
  const chairmanApproved = transitionApprovalState({
    currentStatus: boardApproved.status,
    currentTier: boardApproved.currentTier,
    existingHistory: boardApproved.approval_history,
    actor: chairman,
    action: 'APPROVED',
    remarks: 'Final Chairman approval granted',
    isForwardedToTopManagement: true,
    timestamp: '2026-11-11T13:00:00Z',
  });

  assert.equal(chairmanApproved.status, 'FINAL APPROVED & ACTIVE');
  const finalStamps = getTierStampStatuses(
    chairmanApproved.status,
    chairmanApproved.currentTier,
    chairmanApproved.approval_history
  );
  // Only Tiers 3 (MD), 4 (Board Director), and 5 (Admin Chairman) who signed are stamped
  assert.deepEqual(
    finalStamps.filter((s) => s.isApproved).map((s) => s.tier),
    [3, 4, 5]
  );
});

test('Rejecting a record requires a non-empty reason', () => {
  const manager = { id: 'u2', fullName: 'R. Kalita', roleTier: 'Manager' as const };
  assert.throws(
    () =>
      transitionApprovalState({
        currentStatus: 'Pending Manager Review',
        currentTier: 2,
        existingHistory: [],
        actor: manager,
        action: 'REJECTED',
        remarks: '   ',
      }),
    /Rejection reason is mandatory/
  );

  const rejected = transitionApprovalState({
    currentStatus: 'Pending Manager Review',
    currentTier: 2,
    existingHistory: [],
    actor: manager,
    action: 'REJECTED',
    remarks: 'HSN code mismatch on item 1',
  });
  assert.equal(rejected.status, 'REJECTED');
  assert.equal(rejected.approval_history[0].remarks, 'HSN code mismatch on item 1');
});

test('Admin Chairman holds master override authority at any stage', () => {
  const chairman = { id: 'u5', fullName: 'Bhargav Barman', roleTier: 'Admin Chairman' as const };
  const overridden = transitionApprovalState({
    currentStatus: 'Pending Manager Review',
    currentTier: 2,
    existingHistory: [],
    actor: chairman,
    action: 'OVERRIDE_APPROVED',
    remarks: 'Executive Chairman direct approval',
  });
  assert.equal(overridden.status, 'FINAL APPROVED & ACTIVE');
  assert.equal(overridden.currentTier, 5);
});

test('computeMonthlyPayroll calculates Gross Earnings, Deductions, and Net Payout accurately', () => {
  const mockUsers: ErpUser[] = [
    {
      id: 'chairman-01',
      employeeCode: 'LUIT-EMP-001',
      loginId: 'Bhargav09',
      email: 'bhargav09@luitglobal.com',
      fullName: 'Bhargav Barman',
      designation: 'Admin Chairman',
      roleTier: 'Admin Chairman',
      status: 'ACTIVE',
      basicSalary: 150000,
      hra: 60000,
      allowances: 40000,
      pfDeduction: 1800,
      professionalTax: 208,
      createdByUid: 'chairman-01',
      createdAt: '2026-11-11T00:00:00Z',
    },
  ];

  const sheet = computeMonthlyPayroll(mockUsers);
  assert.equal(sheet.employeeCount, 1);
  assert.equal(sheet.totalGrossEarnings, 250000);
  assert.equal(sheet.totalDeductions, 2008);
  assert.equal(sheet.totalNetPayout, 247992);
});

test('generateNextCode increments LUIT prefixes sequentially and amountToIndianWords formats Indian numbering', () => {
  assert.equal(generateNextCode('LUIT-INV', []), 'LUIT-INV-001');
  assert.equal(generateNextCode('LUIT-INV', ['LUIT-INV-001', 'LUIT-INV-004']), 'LUIT-INV-005');
  assert.equal(amountToIndianWords(295000), 'Rupees Two Lakh Ninety Five Thousand Only');
});

test('calculateExecutiveMetrics initializes at zero when operational collections are empty', () => {
  const metrics = calculateExecutiveMetrics({
    quotations: [],
    invoices: [],
    vouchers: [],
    receipts: [],
    payroll: [],
    crmLeads: [],
    tenders: [],
  });
  assert.equal(metrics.totalRevenueBilled, 0);
  assert.equal(metrics.activePipelineTotal, 0);
  assert.equal(metrics.pendingApprovalCount, 0);
  assert.equal(metrics.activeTendersCount, 0);
  assert.equal(metrics.monthlyPayrollOutflow, 0);
  assert.equal(metrics.cashBankLiquidity, 0);
});

test('Custom Admin-assigned portal role and manual tier level (1-5) govern approval and forwarding authority', () => {
  const customCtoTier4 = {
    id: 'u-cto',
    fullName: 'Dhurbajyoti Khaklary',
    roleTier: 'CTO & Co-Founder',
    roleTierNumber: 4,
  };
  const customJuniorTier1 = {
    id: 'u-jr',
    fullName: 'Ananya Das',
    roleTier: 'Accounts Intern',
    roleTierNumber: 1,
  };

  assert.equal(canUserApproveRecord(customJuniorTier1.roleTier, 'Pending Manager Review', 1), false);
  assert.equal(canUserForwardToTopManagement(customJuniorTier1.roleTier, 'Pending Manager Review', false, 1), false);

  assert.equal(canUserApproveRecord(customCtoTier4.roleTier, 'Pending Board Review', 4), true);
  assert.equal(canUserForwardToTopManagement(customCtoTier4.roleTier, 'Pending Manager Review', false, 4), true);

  const forwarded = transitionApprovalState({
    currentStatus: 'Pending Manager Review',
    currentTier: 2,
    existingHistory: [],
    actor: customCtoTier4,
    action: 'FORWARDED_TO_BOARD_CHAIRMAN',
    remarks: 'Escalated by CTO to Chairman',
    timestamp: '2026-11-15T10:00:00Z',
  });
  assert.equal(forwarded.status, 'Pending Chairman Review');
  assert.equal(forwarded.currentTier, 5);
  assert.equal(forwarded.forwardedByRole, 'CTO & Co-Founder');
});

