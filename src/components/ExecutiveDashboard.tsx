import React, { useMemo, useState } from 'react';
import {
  Plus,
  FileText,
  Receipt,
  CreditCard,
  Wallet,
  Briefcase,
  Target,
  Users,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ShieldAlert,
  XCircle,
  Trash2,
  Send,
} from 'lucide-react';
import { ApprovalCollectionKey, useErp } from '../context/ErpContext';
import {
  calculateExecutiveMetrics,
  canUserApproveRecord,
  canUserForwardToTopManagement,
  formatInr,
  getDaysUntilDeadline,
} from '../utils/erpEngine';
import { ApprovalHistoryEntry, ApprovalStatus, ErpModuleTab, RoleTierName } from '../types/erp';
import { ApprovalWorkflowModal } from './ApprovalWorkflowDrawer';
import { TierStampBadgeStrip } from './TierStampVisuals';
import { ActionReasonModal } from './ActionReasonModal';

interface PendingQueueItem {
  collectionKey: ApprovalCollectionKey;
  moduleLabel: string;
  id: string;
  code: string;
  title: string;
  amount: number;
  status: ApprovalStatus;
  currentTier: number;
  createdByName: string;
  createdAt: string;
  history: ApprovalHistoryEntry[];
  isForwardedToTopManagement?: boolean;
  forwardedByRole?: RoleTierName;
  forwardedByName?: string;
}

export const ExecutiveDashboard: React.FC = () => {
  const {
    currentUser,
    quotations,
    invoices,
    vouchers,
    receipts,
    payroll,
    crmLeads,
    tenders,
    deletionHistory,
    setActiveTab,
    setQuickCreateIntent,
    processApprovalAction,
    deleteRecord,
  } = useErp();

  const [selectedModalItem, setSelectedModalItem] = useState<PendingQueueItem | null>(null);
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'FORWARDED_ONLY'>('ALL');
  const [reasonModalTarget, setReasonModalTarget] = useState<{
    mode: 'DELETE' | 'REJECT';
    item: PendingQueueItem;
  } | null>(null);

  const metrics = useMemo(
    () =>
      calculateExecutiveMetrics({
        quotations,
        invoices,
        vouchers,
        receipts,
        payroll,
        crmLeads,
        tenders,
      }),
    [quotations, invoices, vouchers, receipts, payroll, crmLeads, tenders]
  );

  // Build unified pending approval queue across all 5 approval-enforced collections
  const pendingApprovalQueue = useMemo<PendingQueueItem[]>(() => {
    const items: PendingQueueItem[] = [];
    const isPending = (s: ApprovalStatus) =>
      s !== 'FINAL APPROVED & ACTIVE' && s !== 'REJECTED';

    quotations.filter((q) => isPending(q.status)).forEach((q) => {
      items.push({
        collectionKey: 'quotations',
        moduleLabel: 'Quotation',
        id: q.id,
        code: q.quotationNo,
        title: `${q.clientName} — ${q.subject}`,
        amount: q.grandTotal,
        status: q.status,
        currentTier: q.currentTier,
        createdByName: q.createdByName,
        createdAt: q.createdAt,
        history: q.approval_history,
        isForwardedToTopManagement: q.isForwardedToTopManagement,
        forwardedByRole: q.forwardedByRole,
        forwardedByName: q.forwardedByName,
      });
    });

    invoices.filter((i) => isPending(i.status)).forEach((i) => {
      items.push({
        collectionKey: 'invoices',
        moduleLabel: 'GST Invoice',
        id: i.id,
        code: i.invoiceNo,
        title: `${i.clientName} (GSTIN: ${i.clientGstin})`,
        amount: i.grandTotal,
        status: i.status,
        currentTier: i.currentTier,
        createdByName: i.createdByName,
        createdAt: i.createdAt,
        history: i.approval_history,
        isForwardedToTopManagement: i.isForwardedToTopManagement,
        forwardedByRole: i.forwardedByRole,
        forwardedByName: i.forwardedByName,
      });
    });

    vouchers.filter((v) => isPending(v.status)).forEach((v) => {
      items.push({
        collectionKey: 'vouchers',
        moduleLabel: 'Payment Voucher',
        id: v.id,
        code: v.voucherNo,
        title: `${v.paidTo} · ${v.ledgerHead}`,
        amount: v.amount,
        status: v.status,
        currentTier: v.currentTier,
        createdByName: v.createdByName,
        createdAt: v.createdAt,
        history: v.approval_history,
        isForwardedToTopManagement: v.isForwardedToTopManagement,
        forwardedByRole: v.forwardedByRole,
        forwardedByName: v.forwardedByName,
      });
    });

    receipts.filter((r) => isPending(r.status)).forEach((r) => {
      items.push({
        collectionKey: 'receipts',
        moduleLabel: 'Money Receipt',
        id: r.id,
        code: r.receiptNo,
        title: `${r.receivedFrom} · ${r.creditLedger}`,
        amount: r.amount,
        status: r.status,
        currentTier: r.currentTier,
        createdByName: r.createdByName,
        createdAt: r.createdAt,
        history: r.approval_history,
        isForwardedToTopManagement: r.isForwardedToTopManagement,
        forwardedByRole: r.forwardedByRole,
        forwardedByName: r.forwardedByName,
      });
    });

    payroll.filter((p) => isPending(p.status)).forEach((p) => {
      items.push({
        collectionKey: 'payroll',
        moduleLabel: 'Salary Sheet',
        id: p.id,
        code: p.sheetCode,
        title: `${p.monthYear} Payroll (${p.employeeCount} Employees)`,
        amount: p.totalNetPayout,
        status: p.status,
        currentTier: p.currentTier,
        createdByName: p.createdByName,
        createdAt: p.createdAt,
        history: p.approval_history,
        isForwardedToTopManagement: p.isForwardedToTopManagement,
        forwardedByRole: p.forwardedByRole,
        forwardedByName: p.forwardedByName,
      });
    });

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [quotations, invoices, vouchers, receipts, payroll]);

  const visibleApprovalQueue = useMemo(() => {
    if (queueFilter === 'FORWARDED_ONLY') {
      return pendingApprovalQueue.filter(
        (item) =>
          item.isForwardedToTopManagement ||
          item.status === 'Pending Board Review' ||
          item.status === 'Pending Chairman Review'
      );
    }
    return pendingApprovalQueue;
  }, [pendingApprovalQueue, queueFilter]);

  // Tenders with deadline <= 7 days
  const urgentTenders = useMemo(() => {
    return tenders
      .filter((t) => t.tenderStatus !== 'Archived' && t.tenderStatus !== 'Awarded')
      .map((t) => ({
        ...t,
        daysLeft: getDaysUntilDeadline(t.submissionDeadline),
      }))
      .filter((t) => t.daysLeft <= 7)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [tenders]);

  // Chronological Recent Activity Feed across all operational records & audit histories
  const recentActivityFeed = useMemo(() => {
    const events: {
      id: string;
      timestamp: string;
      category: string;
      code: string;
      summary: string;
      actor: string;
    }[] = [];

    const collectAuditEvents = (
      category: string,
      code: string,
      title: string,
      history: ApprovalHistoryEntry[]
    ) => {
      history.forEach((h, idx) => {
        events.push({
          id: `${code}-${idx}-${h.timestamp}`,
          timestamp: h.timestamp,
          category,
          code,
          summary: `${h.action} (${title}) — ${h.remarks}`,
          actor: `${h.userName} · ${h.tierLabel}`,
        });
      });
    };

    quotations.forEach((q) =>
      collectAuditEvents('Quotation', q.quotationNo, q.clientName, q.approval_history)
    );
    invoices.forEach((i) =>
      collectAuditEvents('GST Invoice', i.invoiceNo, i.clientName, i.approval_history)
    );
    vouchers.forEach((v) =>
      collectAuditEvents('Payment Voucher', v.voucherNo, v.paidTo, v.approval_history)
    );
    receipts.forEach((r) =>
      collectAuditEvents('Money Receipt', r.receiptNo, r.receivedFrom, r.approval_history)
    );
    payroll.forEach((p) =>
      collectAuditEvents('Payroll Sheet', p.sheetCode, p.monthYear, p.approval_history)
    );
    crmLeads.forEach((l) => {
      events.push({
        id: `crm-${l.id}`,
        timestamp: l.createdAt,
        category: 'CRM Lead',
        code: l.stage,
        summary: `Lead logged for ${l.companyName} (${formatInr(l.estimatedValue)})`,
        actor: l.createdByName,
      });
    });
    tenders.forEach((t) => {
      events.push({
        id: `tnd-${t.id}`,
        timestamp: t.createdAt,
        category: 'Tender RFP',
        code: t.tenderReferenceNo,
        summary: `${t.projectTitle} (${t.issuingAuthority})`,
        actor: t.createdByName,
      });
    });
    deletionHistory.forEach((d) => {
      events.push({
        id: d.id,
        timestamp: d.deletedAt,
        category: 'DELETED RECORD',
        code: d.recordCode,
        summary: `Deleted (${d.recordTitle}) — Reason: ${d.reason}`,
        actor: d.deletedBy,
      });
    });

    return events.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 12);
  }, [quotations, invoices, vouchers, receipts, payroll, crmLeads, tenders, deletionHistory]);

  const handleLaunchpadAction = (tab: ErpModuleTab, intent: string) => {
    setQuickCreateIntent(intent);
    setActiveTab(tab);
  };

  const handleQuickApprove = async (
    item: PendingQueueItem,
    action: 'APPROVED' | 'OVERRIDE_APPROVED' | 'FORWARDED_TO_BOARD_CHAIRMAN'
  ) => {
    await processApprovalAction(
      item.collectionKey,
      item.id,
      action,
      action === 'FORWARDED_TO_BOARD_CHAIRMAN'
        ? `Special case forwarded by ${currentUser?.roleTier} (${currentUser?.fullName}) seeking Board & Chairman approval`
        : action === 'OVERRIDE_APPROVED'
        ? 'Direct Chairman Final Override from Executive Dashboard'
        : `Approved by ${currentUser?.fullName} (${currentUser?.roleTier}) from Executive Dashboard`
    );
  };

  return (
    <div className="space-y-6">
      {/* TENDER ALERT BANNER (Deadlines within 7 days) */}
      {urgentTenders.length > 0 && (
        <div
          role="region"
          aria-label="Urgent Tender Deadlines Banner"
          className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-mono text-amber-800 dark:text-amber-300 font-semibold">
                TENDER SUBMISSION DEADLINE ALERT (WITHIN 7 DAYS)
              </div>
              <div className="text-sm text-slate-800 dark:text-slate-100 mt-0.5">
                {urgentTenders.map((t, i) => (
                  <span key={t.id}>
                    {i > 0 && ' · '}
                    <strong className="font-mono">{t.tenderReferenceNo}</strong> ({t.projectTitle}) —
                    Due <span className="font-mono text-amber-700 dark:text-amber-300">{t.submissionDeadline}</span> (
                    {t.daysLeft <= 0 ? 'Due Today/Overdue' : `${t.daysLeft}d remaining`})
                  </span>
                ))}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('crm_tenders')}
            className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect Tender Registry
          </button>
        </div>
      )}

      {/* PART 3: TOP SUMMARY METRIC CARDS (ALL IN INR ₹ - Calculated live from Firestore) */}
      <section aria-label="Executive Summary Metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* 1. Total Revenue / Billed Invoices (₹) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>1. Total Revenue / Billed Invoices</span>
              <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-3 text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatInr(metrics.totalRevenueBilled)}
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 font-mono flex items-center justify-between">
              <span>Final Approved: {formatInr(metrics.approvedInvoicesRevenue)}</span>
              <span>{invoices.length} Invoice(s)</span>
            </div>
          </div>

          {/* 2. Active Pipeline & Proposals (₹) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>2. Active Pipeline &amp; Proposals</span>
              <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-3 text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatInr(metrics.activePipelineTotal)}
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 font-mono flex items-center justify-between">
              <span>{quotations.length} Quotation(s)</span>
              <span>{crmLeads.length} CRM Lead(s)</span>
            </div>
          </div>

          {/* 3. Pending Approval Items (Badge count across all 5 tiers) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>3. Pending Approval Items (5 Tiers)</span>
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-3 text-2xl font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {metrics.pendingApprovalCount}
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 font-mono">
              Awaiting sequential sign-off across Tiers 2–5
            </div>
          </div>

          {/* 4. Active Tenders & RFPs (Count & Value) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>4. Active Tenders &amp; RFPs</span>
              <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {metrics.activeTendersCount}
              </span>
              <span className="text-sm font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                · {formatInr(metrics.activeTendersValue)}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 font-mono">
              {urgentTenders.length} tender(s) due within 7 days
            </div>
          </div>

          {/* 5. Monthly Payroll Outflow (₹) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>5. Monthly Payroll Outflow</span>
              <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-3 text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
              {formatInr(metrics.monthlyPayrollOutflow)}
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 font-mono">
              {payroll.length} Salary Sheet(s) generated
            </div>
          </div>

          {/* 6. Cash/Bank Liquidity (₹) */}
          <div className="p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>6. Cash / Bank Liquidity</span>
              <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div
              className={`mt-3 text-2xl font-mono font-bold tabular-nums ${
                metrics.cashBankLiquidity >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatInr(metrics.cashBankLiquidity)}
            </div>
            <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 font-mono flex items-center justify-between">
              <span>In: {formatInr(metrics.approvedReceiptsTotal + metrics.approvedInvoicesRevenue)}</span>
              <span>Out: {formatInr(metrics.approvedVouchersTotal)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* PART 3: QUICK ACTION LAUNCHPAD */}
      <section
        aria-label="Quick Action Launchpad"
        className="p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Quick Action Launchpad
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Directly initiate commercial proposals, GST billing, Tally vouchers, payroll, or tender entries.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            5-TIER WORKFLOW ENGINE ENFORCED
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          <button
            type="button"
            onClick={() => handleLaunchpadAction('quotations', 'new_quotation')}
            className="py-2.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>New Quotation</span>
          </button>

          <button
            type="button"
            onClick={() => handleLaunchpadAction('invoices', 'new_invoice')}
            className="py-2.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>New GST Invoice</span>
          </button>

          <button
            type="button"
            onClick={() => handleLaunchpadAction('vouchers_receipts', 'new_voucher')}
            className="py-2.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Payment Voucher</span>
          </button>

          <button
            type="button"
            onClick={() => handleLaunchpadAction('vouchers_receipts', 'new_receipt')}
            className="py-2.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Money Receipt</span>
          </button>

          <button
            type="button"
            onClick={() => handleLaunchpadAction('crm_tenders', 'new_crm_lead')}
            className="py-2.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Briefcase className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Log CRM Lead</span>
          </button>

          <button
            type="button"
            onClick={() => handleLaunchpadAction('crm_tenders', 'new_tender')}
            className="py-2.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Target className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Add Tender</span>
          </button>

          <button
            type="button"
            onClick={() => handleLaunchpadAction('payroll', 'new_payroll')}
            className="py-2.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Payroll Sheet</span>
          </button>
        </div>
      </section>

      {/* PART 3: REAL-TIME WORKFLOW WIDGETS (Approval Queue + Recent Activity Feed) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Approval Queue Widget (7 cols) */}
        <section
          aria-label="5-Tier Approval Queue"
          className="lg:col-span-7 p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between"
        >
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Operations &amp; Forwarded Executive Approval Queue
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Normal operations approve directly. Special cases forwarded by MD or Director require Board &amp; Chairman approval.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setQueueFilter('ALL')}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer ${
                    queueFilter === 'ALL'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-slate-100 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  All ({pendingApprovalQueue.length})
                </button>
                <button
                  type="button"
                  onClick={() => setQueueFilter('FORWARDED_ONLY')}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer ${
                    queueFilter === 'FORWARDED_ONLY'
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-slate-100 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Forwarded by MD/Director ({metrics.forwardedSpecialCount})
                </button>
              </div>
            </div>

            {visibleApprovalQueue.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-lg">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto mb-2 opacity-80" />
                <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {queueFilter === 'FORWARDED_ONLY'
                    ? 'Zero Special Cases Forwarded to Board / Chairman'
                    : 'Zero Pending Approval Items'}
                </div>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {queueFilter === 'FORWARDED_ONLY'
                    ? 'Only documents explicitly forwarded by Managing Director (MD) or Director appear here for Board and Chairman approval.'
                    : 'All Quotations, GST Tax Invoices, Tally Vouchers, Money Receipts, and Payroll Sheets are up to date.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {visibleApprovalQueue.map((item) => {
                  const userCanApprove = currentUser
                    ? canUserApproveRecord(
                        currentUser.roleTier,
                        item.status,
                        currentUser.roleTierNumber
                      )
                    : false;
                  const userCanForward = currentUser
                    ? canUserForwardToTopManagement(
                        currentUser.roleTier,
                        item.status,
                        item.isForwardedToTopManagement,
                        currentUser.roleTierNumber
                      )
                    : false;
                  const isChairman = currentUser?.roleTier === 'Admin Chairman';

                  return (
                    <div
                      key={`${item.collectionKey}-${item.id}`}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-mono">
                          <span className="text-amber-600 dark:text-amber-400 font-semibold whitespace-nowrap">
                            {item.code}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">{item.moduleLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-800 dark:text-slate-300 font-semibold whitespace-nowrap">
                            {formatInr(item.amount)}
                          </span>
                          {item.isForwardedToTopManagement && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                              Forwarded by {item.forwardedByRole || 'MD/Director'}
                            </span>
                          )}
                        </div>
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{item.title}</div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          State: <span className="text-amber-600 dark:text-amber-300 font-mono">{item.status}</span> ·
                          Initiated by {item.createdByName}
                        </div>
                        <TierStampBadgeStrip
                          status={item.status}
                          currentTier={item.currentTier}
                          history={item.history}
                          createdByName={item.createdByName}
                          onClick={() => setSelectedModalItem(item)}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {userCanApprove && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleQuickApprove(item, 'APPROVED')}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Approve
                            </button>
                            {userCanForward && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuickApprove(item, 'FORWARDED_TO_BOARD_CHAIRMAN')
                                }
                                title="Forward special case to Board & Chairman"
                                className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Send className="w-3 h-3" />
                                <span>Forward to Board/Chairman</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setReasonModalTarget({ mode: 'REJECT', item })}
                              className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/70 dark:hover:bg-red-900 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        {isChairman && !userCanApprove && (
                          <button
                            type="button"
                            onClick={() => handleQuickApprove(item, 'OVERRIDE_APPROVED')}
                            className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Final Override</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedModalItem(item)}
                          className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <span>Audit Trail</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setReasonModalTarget({ mode: 'DELETE', item })}
                          title="Delete record (Mandatory reason required)"
                          className="p-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900/80 border border-red-200 dark:border-red-800/80 text-red-600 dark:text-red-400 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Recent Activity Feed Widget (5 cols) */}
        <section
          aria-label="Real-Time Activity Feed"
          className="lg:col-span-5 p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  Recent Operations &amp; Audit Feed
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Real-time Firestore ledger &amp; workflow activity stream.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {recentActivityFeed.length} Event(s)
              </span>
            </div>

            {recentActivityFeed.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-lg">
                <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No Operational Activity Yet
                </div>
                <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                  System initialized with zero dummy records. Create your first Quotation, GST Invoice, or Voucher to populate the live audit stream.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {recentActivityFeed.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800/90 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 font-mono">
                      <span>
                        <strong className="text-slate-900 dark:text-slate-200">{ev.category}</strong> · {ev.code}
                      </span>
                      <span>
                        {new Date(ev.timestamp).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="text-slate-800 dark:text-slate-200">{ev.summary}</div>
                    <div className="text-[11px] text-slate-500">By {ev.actor}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {selectedModalItem && (
        <ApprovalWorkflowModal
          isOpen={true}
          onClose={() => setSelectedModalItem(null)}
          collectionKey={selectedModalItem.collectionKey}
          recordId={selectedModalItem.id}
          recordCode={selectedModalItem.code}
          recordTitle={selectedModalItem.title}
          currentStatus={selectedModalItem.status}
          currentTier={selectedModalItem.currentTier}
          history={selectedModalItem.history}
          createdByName={selectedModalItem.createdByName}
          isForwardedToTopManagement={selectedModalItem.isForwardedToTopManagement}
          forwardedByRole={selectedModalItem.forwardedByRole}
          forwardedByName={selectedModalItem.forwardedByName}
        />
      )}

      {reasonModalTarget && (
        <ActionReasonModal
          isOpen={true}
          mode={reasonModalTarget.mode}
          recordCode={reasonModalTarget.item.code}
          recordTitle={reasonModalTarget.item.title}
          onClose={() => setReasonModalTarget(null)}
          onConfirm={async (reason) => {
            if (reasonModalTarget.mode === 'DELETE') {
              await deleteRecord(
                reasonModalTarget.item.collectionKey,
                reasonModalTarget.item.id,
                reason
              );
            } else {
              await processApprovalAction(
                reasonModalTarget.item.collectionKey,
                reasonModalTarget.item.id,
                'REJECTED',
                reason
              );
            }
          }}
        />
      )}
    </div>
  );
};
