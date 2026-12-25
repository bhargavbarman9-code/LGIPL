import {
  ApprovalHistoryEntry,
  ApprovalStatus,
  CrmLeadRecord,
  CrmStage,
  ErpUser,
  InvoiceRecord,
  LineItem,
  PayrollEmployeeRow,
  PayrollSheetRecord,
  QuotationRecord,
  ReceiptRecord,
  RoleTierName,
  TaxMode,
  TenderRecord,
  TenderStatus,
  VoucherRecord,
} from '../types/erp';

export const ROLE_TIERS_ORDERED: RoleTierName[] = [
  'Data Entry Staff',
  'Manager',
  'Managing Director (MD)',
  'Board Director',
  'Admin Chairman',
];

export const ROLE_TIER_NUMBER: Record<string, number> = {
  'Data Entry Staff': 1,
  'Manager': 2,
  'Managing Director (MD)': 3,
  'Board Director': 4,
  'Admin Chairman': 5,
};

/**
 * Resolves the effective command hierarchy tier (1-5) for an employee.
 * Prioritizes Admin-assigned `roleTierNumber` (1-5), falling back to legacy role names
 * or role keywords for backwards compatibility.
 */
export function getUserTierNumber(
  userOrRole: Pick<ErpUser, 'roleTier' | 'roleTierNumber'> | RoleTierName | null | undefined,
  explicitTierNumber?: number
): 1 | 2 | 3 | 4 | 5 {
  const clampTier = (n: number): 1 | 2 | 3 | 4 | 5 => {
    const rounded = Math.round(n);
    if (rounded <= 1) return 1;
    if (rounded === 2) return 2;
    if (rounded === 3) return 3;
    if (rounded === 4) return 4;
    return 5;
  };

  if (
    typeof explicitTierNumber === 'number' &&
    Number.isInteger(explicitTierNumber) &&
    explicitTierNumber >= 1 &&
    explicitTierNumber <= 5
  ) {
    return clampTier(explicitTierNumber);
  }

  if (userOrRole && typeof userOrRole === 'object') {
    const num = userOrRole.roleTierNumber;
    if (typeof num === 'number' && Number.isInteger(num) && num >= 1 && num <= 5) {
      return clampTier(num);
    }
    return getUserTierNumber(userOrRole.roleTier);
  }

  const roleStr = typeof userOrRole === 'string' ? userOrRole.trim() : '';
  if (!roleStr) return 1;

  if (ROLE_TIER_NUMBER[roleStr]) {
    return clampTier(ROLE_TIER_NUMBER[roleStr]);
  }

  const lower = roleStr.toLowerCase();
  if (lower.includes('chairman')) return 5;
  if (lower.includes('board')) return 4;
  if (lower.includes('managing director') || /\bmd\b/.test(lower)) return 3;
  if (lower.includes('director')) return 4;
  if (lower.includes('manager')) return 2;
  return 1;
}

export const STATUS_REQUIRED_TIER: Record<ApprovalStatus, number> = {
  'Pending Manager Review': 2,
  'Pending MD Review': 3,
  'Pending Board Review': 4,
  'Pending Chairman Review': 5,
  'FINAL APPROVED & ACTIVE': 5,
  'REJECTED': 5,
};

export interface TierStampDefinition {
  tier: 1 | 2 | 3 | 4 | 5;
  roleTier: RoleTierName;
  shortTitle: string;
  stampLabel: string;
  stampImageSrc: string;
}

export const TIER_STAMP_DEFINITIONS: TierStampDefinition[] = [
  {
    tier: 1,
    roleTier: 'Data Entry Staff',
    shortTitle: 'Data Entry Staff',
    stampLabel: 'AUTHORISED SIGNATORY',
    stampImageSrc: '/assets/aistudio/ChatGPT_Image_Apr_17__2026__07_28_33_PM_a2932b68.png',
  },
  {
    tier: 2,
    roleTier: 'Manager',
    shortTitle: 'Manager',
    stampLabel: 'MANAGER',
    stampImageSrc: '/assets/aistudio/ChatGPT_Image_Apr_17__2026__07_27_53_PM_bc68fe89.png',
  },
  {
    tier: 3,
    roleTier: 'Managing Director (MD)',
    shortTitle: 'Managing Director (MD)',
    stampLabel: 'DIRECTOR',
    stampImageSrc: '/assets/aistudio/ChatGPT_Image_Apr_17__2026__07_27_06_PM_137370b1.png',
  },
  {
    tier: 4,
    roleTier: 'Board Director',
    shortTitle: 'Board Director',
    stampLabel: 'AUTHORISED SIGNATORY',
    stampImageSrc: '/assets/aistudio/ChatGPT_Image_Apr_17__2026__07_28_33_PM_a2932b68.png',
  },
  {
    tier: 5,
    roleTier: 'Admin Chairman',
    shortTitle: 'Admin Chairman',
    stampLabel: 'CHAIRMAN',
    stampImageSrc: '/assets/aistudio/ChatGPT_Image_May_7__2026__08_48_16_PM_bf67e136.png',
  },
];

export interface TierStampState extends TierStampDefinition {
  isApproved: boolean;
  isCurrentPending: boolean;
  isRejectedHere: boolean;
  signatoryName?: string;
  approvedBy?: string;
  approvedAt?: string;
}

/**
 * Determines which official LGIPL stamps are affixed to a document.
 * Strictly marks a tier as approved ONLY if that tier actually approved, forwarded, or overrode the document.
 * Does NOT force all 5 tiers onto normal operation documents.
 */
export function getTierStampStatuses(
  status: ApprovalStatus,
  currentTier: number,
  history: ApprovalHistoryEntry[] = [],
  createdByName?: string
): TierStampState[] {
  const isFinalApproved = status === 'FINAL APPROVED & ACTIVE';
  const isRejected = status === 'REJECTED';

  const approvalActions = new Set([
    'APPROVED',
    'OVERRIDE_APPROVED',
    'FORWARDED_TO_BOARD_CHAIRMAN',
  ]);

  const approvedEntries = history.filter((h) => approvalActions.has(h.action));

  return TIER_STAMP_DEFINITIONS.map((def) => {
    const matchingApprovedEntry = [...approvedEntries]
      .reverse()
      .find((h) => h.tier === def.tier || h.tierLabel === def.roleTier);

    // If final approved but no history entries matched any tier (e.g., direct approval), fallback to currentTier
    const fallbackFinalMatch =
      isFinalApproved &&
      approvedEntries.length === 0 &&
      def.tier === (currentTier >= 1 && currentTier <= 5 ? currentTier : 5);

    const isApproved = Boolean(matchingApprovedEntry) || fallbackFinalMatch;
    const isCurrentPending =
      !isFinalApproved && !isRejected && def.tier === currentTier;
    const isRejectedHere = isRejected && def.tier === currentTier;

    const personName =
      matchingApprovedEntry?.userName ||
      (fallbackFinalMatch ? createdByName || def.roleTier : undefined);

    return {
      ...def,
      isApproved,
      isCurrentPending,
      isRejectedHere,
      signatoryName: personName,
      approvedBy: isApproved ? personName : undefined,
      approvedAt: isApproved ? matchingApprovedEntry?.timestamp : undefined,
    };
  });
}

/**
 * Maps a Tender's progression stage to official stamps.
 */
export function getTenderStampStatuses(
  tenderStatus: TenderStatus,
  createdByName?: string
): TierStampState[] {
  const activeTier =
    tenderStatus === 'Awarded'
      ? 5
      : tenderStatus === 'Under Evaluation'
      ? 4
      : tenderStatus === 'Submitted'
      ? 3
      : tenderStatus === 'EMD Paid'
      ? 2
      : 0;

  return TIER_STAMP_DEFINITIONS.map((def) => {
    const isApproved = tenderStatus !== 'Archived' && def.tier === activeTier && activeTier > 0;
    const personName = createdByName || def.roleTier;
    return {
      ...def,
      isApproved,
      isCurrentPending: false,
      isRejectedHere: false,
      signatoryName: isApproved ? personName : undefined,
      approvedBy: isApproved ? personName : undefined,
    };
  });
}

/**
 * Maps a CRM Lead's pipeline stage to official stamps.
 */
export function getCrmLeadStampStatuses(
  stage: CrmStage,
  createdByName?: string
): TierStampState[] {
  const activeTier =
    stage === 'Won'
      ? 5
      : stage === 'Negotiation'
      ? 4
      : stage === 'Technical Evaluation'
      ? 3
      : stage === 'Proposal Sent'
      ? 2
      : 0;

  return TIER_STAMP_DEFINITIONS.map((def) => {
    const isApproved = stage !== 'Lost' && def.tier === activeTier && activeTier > 0;
    const personName = createdByName || def.roleTier;
    return {
      ...def,
      isApproved,
      isCurrentPending: false,
      isRejectedHere: stage === 'Lost' && def.tier === 2,
      signatoryName: isApproved ? personName : undefined,
      approvedBy: isApproved ? personName : undefined,
    };
  });
}

/**
 * Formats a number in Indian Rupee (INR ₹) currency using the Indian numbering system (Lakhs/Crores).
 */
export function formatInr(amount: number, showDecimals = false): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safeAmount);
}

/**
 * Converts an INR amount into Indian numbering words for official GST Tax Invoices & Money Receipts.
 */
export function amountToIndianWords(amount: number): string {
  const num = Math.round(Math.max(0, amount));
  if (num === 0) return 'Rupees Zero Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety',
  ];

  function twoDigits(n: number): string {
    if (n < 20) return ones[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return `${tens[t]}${o ? ' ' + ones[o] : ''}`;
  }

  function threeDigits(n: number): string {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    const hPart = h > 0 ? `${ones[h]} Hundred` : '';
    const rPart = rem > 0 ? twoDigits(rem) : '';
    return [hPart, rPart].filter(Boolean).join(' ');
  }

  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const remainder = num % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigits(thousand)} Thousand`);
  if (remainder > 0) parts.push(threeDigits(remainder));

  return `Rupees ${parts.join(' ')} Only`;
}

/**
 * Computes line item GST & totals based on quantity, rate, GST %, and tax mode.
 */
export function calculateLineItem(
  item: Pick<LineItem, 'id' | 'description' | 'hsnSacCode' | 'unit' | 'quantity' | 'rate' | 'gstPercent'>,
  taxType: TaxMode
): LineItem {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const rate = Math.max(0, Number(item.rate) || 0);
  const gst = Math.max(0, Number(item.gstPercent) || 0);

  const taxableAmount = Math.round(qty * rate * 100) / 100;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (taxType === 'INTRA_STATE_CGST_SGST') {
    cgstAmount = Math.round(taxableAmount * (gst / 2)) / 100;
    sgstAmount = Math.round(taxableAmount * (gst / 2)) / 100;
  } else {
    igstAmount = Math.round(taxableAmount * gst) / 100;
  }

  const totalAmount = Math.round((taxableAmount + cgstAmount + sgstAmount + igstAmount) * 100) / 100;

  return {
    ...item,
    quantity: qty,
    rate,
    gstPercent: gst,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalAmount,
  };
}

/**
 * Aggregates a list of line items into document-level subtotal, CGST, SGST, IGST, and Grand Total.
 */
export function calculateDocumentTotals(items: LineItem[], taxType: TaxMode) {
  const recalculated = items.map((it) => calculateLineItem(it, taxType));
  const subtotal = Math.round(recalculated.reduce((s, i) => s + i.taxableAmount, 0) * 100) / 100;
  const cgstTotal = Math.round(recalculated.reduce((s, i) => s + i.cgstAmount, 0) * 100) / 100;
  const sgstTotal = Math.round(recalculated.reduce((s, i) => s + i.sgstAmount, 0) * 100) / 100;
  const igstTotal = Math.round(recalculated.reduce((s, i) => s + i.igstAmount, 0) * 100) / 100;
  const grandTotal = Math.round((subtotal + cgstTotal + sgstTotal + igstTotal) * 100) / 100;

  const itemsSummary = recalculated
    .map((i) => `${i.description} (HSN ${i.hsnSacCode}) x${i.quantity} @ ₹${i.rate}`)
    .join('; ')
    .slice(0, 3900);

  return {
    items: recalculated,
    subtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    grandTotal,
    itemsSummary,
  };
}

/**
 * Checks whether a user with a given roleTier can approve a record at its current approval status.
 * - Normal operations (`Pending Manager Review` or `Pending MD Review` without special forwarding):
 *   Manager, Managing Director (MD), Board Director, or Admin Chairman can approve and finalize directly.
 * - Special cases forwarded by MD or Director (`Pending Board Review` or `Pending Chairman Review`):
 *   Require Board Director (for Pending Board Review) or Admin Chairman (for Pending Board/Chairman Review).
 */
export function canUserApproveRecord(
  userRoleTier: RoleTierName,
  status: ApprovalStatus,
  userTierNumber?: number
): boolean {
  if (status === 'FINAL APPROVED & ACTIVE' || status === 'REJECTED') {
    return false;
  }
  const tierNum = getUserTierNumber(userRoleTier, userTierNumber);
  if (userRoleTier === 'Admin Chairman' || tierNum === 5) {
    return true;
  }
  if (status === 'Pending Chairman Review') {
    return false; // Only Tier 5 / Admin Chairman can approve Pending Chairman Review
  }
  if (status === 'Pending Board Review') {
    return tierNum === 4;
  }
  if (status === 'Pending MD Review') {
    return tierNum >= 3;
  }
  // Normal operation ('Pending Manager Review'): Tier 2 (Manager), Tier 3 (MD), or Tier 4 (Director) can approve directly
  return tierNum >= 2;
}

/**
 * Only Tier 3 (Managing Director / MD), Tier 4 (Director / Board Director), or Tier 5 (Admin Chairman)
 * can forward special-case documents (Vouchers, Invoices, Quotations, Receipts, Payroll) to seek Board & Chairman approval.
 */
export function canUserForwardToTopManagement(
  userRoleTier: RoleTierName,
  status: ApprovalStatus,
  isAlreadyForwarded?: boolean,
  userTierNumber?: number
): boolean {
  if (status === 'REJECTED' || status === 'Pending Chairman Review') {
    return false;
  }
  if (isAlreadyForwarded && status === 'FINAL APPROVED & ACTIVE') {
    return false;
  }
  const tierNum = getUserTierNumber(userRoleTier, userTierNumber);
  return tierNum >= 3;
}

/**
 * Computes the next approval state and appends an immutable entry to `approval_history`.
 * - Normal operations: Approving a document (`action: 'APPROVED'`) when NOT forwarded to Board/Chairman
 *   immediately completes & activates it (`FINAL APPROVED & ACTIVE`) without forcing all 5 tiers.
 * - Special Case Forwarding (`action: 'FORWARDED_TO_BOARD_CHAIRMAN'`):
 *   Only MD (Tier 3) or Director (Tier 4) can forward a document to seek Board & Chairman approval (`Pending Board Review` / `Pending Chairman Review`).
 */
export function transitionApprovalState(params: {
  currentStatus: ApprovalStatus;
  currentTier: number;
  existingHistory: ApprovalHistoryEntry[];
  actor: Pick<ErpUser, 'id' | 'fullName' | 'roleTier' | 'roleTierNumber'>;
  action: 'APPROVED' | 'REJECTED' | 'OVERRIDE_APPROVED' | 'FORWARDED_TO_BOARD_CHAIRMAN';
  remarks: string;
  isForwardedToTopManagement?: boolean;
  timestamp?: string;
}): {
  status: ApprovalStatus;
  currentTier: number;
  isForwardedToTopManagement: boolean;
  forwardedByRole?: RoleTierName;
  forwardedByName?: string;
  approval_history: ApprovalHistoryEntry[];
} {
  const { currentStatus, existingHistory, actor, action, remarks } = params;
  const ts = params.timestamp || new Date().toISOString();

  if (
    action !== 'FORWARDED_TO_BOARD_CHAIRMAN' &&
    (currentStatus === 'FINAL APPROVED & ACTIVE' || currentStatus === 'REJECTED')
  ) {
    throw new Error(`Cannot transition record already in terminal state: ${currentStatus}`);
  }

  if (action === 'REJECTED' && !remarks.trim()) {
    throw new Error(
      'Rejection reason is mandatory. You cannot reject a record without providing a reason.'
    );
  }

  const actorTierNum = getUserTierNumber(actor);
  let nextStatus: ApprovalStatus = currentStatus;
  let nextTier = params.currentTier;
  let isForwarded = Boolean(params.isForwardedToTopManagement);
  let forwardedByRole: RoleTierName | undefined = undefined;
  let forwardedByName: string | undefined = undefined;

  if (action === 'FORWARDED_TO_BOARD_CHAIRMAN') {
    if (!canUserForwardToTopManagement(actor.roleTier, currentStatus, isForwarded, actorTierNum)) {
      throw new Error(
        'Only Managing Director (MD) or Director (Tier 3+) is authorized to forward documents to Board & Chairman.'
      );
    }
    isForwarded = true;
    forwardedByRole = actor.roleTier;
    forwardedByName = actor.fullName;

    if (actorTierNum >= 4 || currentStatus === 'Pending Board Review') {
      nextStatus = 'Pending Chairman Review';
      nextTier = 5;
    } else {
      nextStatus = 'Pending Board Review';
      nextTier = 4;
    }
  } else {
    if (!canUserApproveRecord(actor.roleTier, currentStatus, actorTierNum)) {
      throw new Error(
        `Role "${actor.roleTier}" (Tier ${actorTierNum}) is not authorized to act on status "${currentStatus}".`
      );
    }

    if (action === 'REJECTED') {
      nextStatus = 'REJECTED';
      nextTier = actorTierNum;
    } else if (action === 'OVERRIDE_APPROVED') {
      if (actor.roleTier !== 'Admin Chairman' && actorTierNum !== 5) {
        throw new Error('Only Admin Chairman holds master override authority.');
      }
      nextStatus = 'FINAL APPROVED & ACTIVE';
      nextTier = 5;
    } else {
      // action === 'APPROVED'
      const isSpecialForwardedDoc =
        isForwarded ||
        currentStatus === 'Pending Board Review' ||
        currentStatus === 'Pending Chairman Review';

      if (isSpecialForwardedDoc) {
        isForwarded = true;
        if (currentStatus === 'Pending Board Review' && actorTierNum === 4) {
          nextStatus = 'Pending Chairman Review';
          nextTier = 5;
        } else {
          // Admin Chairman approval completes the special case
          nextStatus = 'FINAL APPROVED & ACTIVE';
          nextTier = 5;
        }
      } else {
        // Normal operation: does NOT require forwarding through all 5 tiers!
        // Approving immediately finalizes the document with the approver's stamp.
        nextStatus = 'FINAL APPROVED & ACTIVE';
        nextTier = actorTierNum;
      }
    }
  }

  const defaultRemark =
    action === 'FORWARDED_TO_BOARD_CHAIRMAN'
      ? `Special case forwarded by ${actor.roleTier} (${actor.fullName}) seeking Board & Chairman approval.`
      : 'Verified and approved';

  const newEntry: ApprovalHistoryEntry = {
    tier: actorTierNum,
    tierLabel: actor.roleTier,
    userId: actor.id,
    userName: actor.fullName,
    action,
    timestamp: ts,
    remarks: remarks.trim() || defaultRemark,
  };

  const updatedHistory = [...existingHistory, newEntry].slice(-20);

  return {
    status: nextStatus,
    currentTier: nextTier,
    isForwardedToTopManagement: isForwarded,
    ...(forwardedByRole ? { forwardedByRole } : {}),
    ...(forwardedByName ? { forwardedByName } : {}),
    approval_history: updatedHistory,
  };
}

/**
 * Calculates monthly payroll rows and summary totals for all ACTIVE employees.
 */
export function computeMonthlyPayroll(users: ErpUser[]): {
  entries: PayrollEmployeeRow[];
  employeeCount: number;
  totalGrossEarnings: number;
  totalDeductions: number;
  totalNetPayout: number;
  entriesSummary: string;
} {
  const activeUsers = users.filter((u) => u.status === 'ACTIVE');
  const entries: PayrollEmployeeRow[] = activeUsers.map((u) => {
    const basicSalary = Math.max(0, Number(u.basicSalary) || 0);
    const hra = Math.max(0, Number(u.hra) || 0);
    const allowances = Math.max(0, Number(u.allowances) || 0);
    const pfDeduction = Math.max(0, Number(u.pfDeduction) || 0);
    const professionalTax = Math.max(0, Number(u.professionalTax) || 0);

    const grossEarnings = basicSalary + hra + allowances;
    const totalDeductions = pfDeduction + professionalTax;
    const netPayout = Math.max(0, grossEarnings - totalDeductions);

    return {
      userId: u.id,
      employeeCode: u.employeeCode,
      fullName: u.fullName,
      designation: u.designation,
      basicSalary,
      hra,
      allowances,
      grossEarnings,
      pfDeduction,
      professionalTax,
      totalDeductions,
      netPayout,
      bankAccountNo: u.bankAccountNo || '',
      ifscCode: u.ifscCode || '',
    };
  });

  const totalGrossEarnings = entries.reduce((sum, e) => sum + e.grossEarnings, 0);
  const totalDeductions = entries.reduce((sum, e) => sum + e.totalDeductions, 0);
  const totalNetPayout = entries.reduce((sum, e) => sum + e.netPayout, 0);
  const entriesSummary = entries
    .map((e) => `${e.employeeCode} ${e.fullName}: Net ₹${e.netPayout}`)
    .join('; ')
    .slice(0, 3900);

  return {
    entries,
    employeeCount: entries.length,
    totalGrossEarnings,
    totalDeductions,
    totalNetPayout,
    entriesSummary,
  };
}

/**
 * Generates sequential document codes such as LUIT-INV-001, LUIT-PV-001, LUIT-MR-001, LUIT-EMP-002.
 */
export function generateNextCode(prefix: string, existingCodes: string[]): string {
  let maxNum = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  for (const code of existingCodes) {
    const match = code.trim().match(regex);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed > maxNum) maxNum = parsed;
    }
  }
  const nextNum = maxNum + 1;
  return `${prefix}-${String(nextNum).padStart(3, '0')}`;
}

/**
 * Returns number of days until a YYYY-MM-DD deadline relative to referenceDate.
 */
export function getDaysUntilDeadline(deadlineDateStr: string, referenceDate = new Date()): number {
  const target = new Date(`${deadlineDateStr}T23:59:59`);
  if (Number.isNaN(target.getTime())) return 999;
  const diffMs = target.getTime() - referenceDate.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Calculates the 6 live Executive Dashboard summary metrics from Firestore collections.
 */
export function calculateExecutiveMetrics(params: {
  quotations: QuotationRecord[];
  invoices: InvoiceRecord[];
  vouchers: VoucherRecord[];
  receipts: ReceiptRecord[];
  payroll: PayrollSheetRecord[];
  crmLeads: CrmLeadRecord[];
  tenders: TenderRecord[];
}) {
  const { quotations, invoices, vouchers, receipts, payroll, crmLeads, tenders } = params;

  const approvedInvoicesRevenue = invoices
    .filter((i) => i.status === 'FINAL APPROVED & ACTIVE')
    .reduce((s, i) => s + (Number(i.grandTotal) || 0), 0);
  const allBilledInvoicesTotal = invoices
    .filter((i) => i.status !== 'REJECTED')
    .reduce((s, i) => s + (Number(i.grandTotal) || 0), 0);

  const activeQuotationsValue = quotations
    .filter((q) => q.status !== 'REJECTED')
    .reduce((s, q) => s + (Number(q.grandTotal) || 0), 0);
  const activeCrmValue = crmLeads
    .filter((l) => l.stage !== 'Lost')
    .reduce((s, l) => s + (Number(l.estimatedValue) || 0), 0);
  const activePipelineTotal = activeQuotationsValue + activeCrmValue;

  const isPending = (s: ApprovalStatus) =>
    s !== 'FINAL APPROVED & ACTIVE' && s !== 'REJECTED';
  const pendingCount =
    quotations.filter((q) => isPending(q.status)).length +
    invoices.filter((i) => isPending(i.status)).length +
    vouchers.filter((v) => isPending(v.status)).length +
    receipts.filter((r) => isPending(r.status)).length +
    payroll.filter((p) => isPending(p.status)).length;

  const forwardedSpecialCount =
    quotations.filter((q) => isPending(q.status) && q.isForwardedToTopManagement).length +
    invoices.filter((i) => isPending(i.status) && i.isForwardedToTopManagement).length +
    vouchers.filter((v) => isPending(v.status) && v.isForwardedToTopManagement).length +
    receipts.filter((r) => isPending(r.status) && r.isForwardedToTopManagement).length +
    payroll.filter((p) => isPending(p.status) && p.isForwardedToTopManagement).length;

  const activeTenders = tenders.filter((t) => t.tenderStatus !== 'Archived');
  const activeTendersCount = activeTenders.length;
  const activeTendersValue = activeTenders.reduce(
    (s, t) => s + (Number(t.estimatedTenderValue) || 0),
    0
  );

  const approvedOrPendingPayroll = payroll.filter((p) => p.status !== 'REJECTED');
  const monthlyPayrollOutflow = approvedOrPendingPayroll.reduce(
    (s, p) => s + (Number(p.totalNetPayout) || 0),
    0
  );

  const approvedReceiptsTotal = receipts
    .filter((r) => r.status === 'FINAL APPROVED & ACTIVE')
    .reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const approvedVouchersTotal = vouchers
    .filter((v) => v.status === 'FINAL APPROVED & ACTIVE')
    .reduce((s, v) => s + (Number(v.amount) || 0), 0);
  const cashBankLiquidity = approvedReceiptsTotal + approvedInvoicesRevenue - approvedVouchersTotal;

  return {
    totalRevenueBilled: allBilledInvoicesTotal,
    approvedInvoicesRevenue,
    activePipelineTotal,
    pendingApprovalCount: pendingCount,
    forwardedSpecialCount,
    activeTendersCount,
    activeTendersValue,
    monthlyPayrollOutflow,
    cashBankLiquidity,
    approvedReceiptsTotal,
    approvedVouchersTotal,
  };
}
