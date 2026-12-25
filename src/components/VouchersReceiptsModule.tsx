import React, { useEffect, useState } from 'react';
import {
  Plus,
  CreditCard,
  Wallet,
  CheckCircle2,
  ShieldAlert,
  History,
  Printer,
  XCircle,
  Trash2,
  Send,
  Download,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { PaymentMode, ReceiptRecord, VoucherRecord } from '../types/erp';
import {
  canUserApproveRecord,
  canUserForwardToTopManagement,
  formatInr,
} from '../utils/erpEngine';
import { exportDocumentToPdf, exportRegisterToPdf } from '../utils/pdfExport';
import { ApprovalWorkflowModal } from './ApprovalWorkflowDrawer';
import { PrintableDocumentModal } from './PrintableDocumentModal';
import { TierStampBadgeStrip } from './TierStampVisuals';
import { ActionReasonModal } from './ActionReasonModal';

const LEDGER_HEADS_DEBIT = [
  'Raw Material & Steel Procurement A/c',
  'Site Civil & Infrastructure Execution A/c',
  'Plant & Machinery Fuel / Maintenance A/c',
  'Earnest Money Deposit (EMD) A/c',
  'Salaries & Wages A/c',
  'Office & Administrative Overheads A/c',
  'Logistics & Freight Outward A/c',
];

const LEDGER_HEADS_CREDIT = [
  'Client Project Milestone Realization A/c',
  'Government Tender Mobilization Advance A/c',
  'Invoice Settlement Receivable A/c',
  'EMD Refund Realization A/c',
  'Capital Infusion / Treasury Credit A/c',
];

export const VouchersReceiptsModule: React.FC = () => {
  const {
    currentUser,
    vouchers,
    receipts,
    createVoucher,
    createReceipt,
    processApprovalAction,
    deleteRecord,
    quickCreateIntent,
    setQuickCreateIntent,
    companyProfile,
  } = useErp();

  const [subView, setSubView] = useState<'vouchers' | 'receipts'>('vouchers');
  const [showVoucherForm, setShowVoucherForm] = useState(false);
  const [showReceiptForm, setShowReceiptForm] = useState(false);

  // Payment Voucher (Debit) Form State
  const [voucherDate, setVoucherDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paidTo, setPaidTo] = useState('');
  const [ledgerHead, setLedgerHead] = useState(LEDGER_HEADS_DEBIT[0]);
  const [voucherAmount, setVoucherAmount] = useState<string>('');
  const [voucherMode, setVoucherMode] = useState<PaymentMode>('NEFT / RTGS');
  const [voucherRef, setVoucherRef] = useState('');
  const [voucherNarration, setVoucherNarration] = useState('');

  // Money Receipt (Credit) Form State
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receivedFrom, setReceivedFrom] = useState('');
  const [creditLedger, setCreditLedger] = useState(LEDGER_HEADS_CREDIT[0]);
  const [receiptAmount, setReceiptAmount] = useState<string>('');
  const [receiptMode, setReceiptMode] = useState<PaymentMode>('NEFT / RTGS');
  const [receiptRef, setReceiptRef] = useState('');
  const [receiptNarration, setReceiptNarration] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [auditVoucher, setAuditVoucher] = useState<VoucherRecord | null>(null);
  const [auditReceipt, setAuditReceipt] = useState<ReceiptRecord | null>(null);
  const [printVoucher, setPrintVoucher] = useState<VoucherRecord | null>(null);
  const [printReceipt, setPrintReceipt] = useState<ReceiptRecord | null>(null);
  const [reasonModalState, setReasonModalState] = useState<{
    mode: 'DELETE' | 'REJECT';
    collectionKey: 'vouchers' | 'receipts';
    recordId: string;
    recordCode: string;
    recordTitle: string;
  } | null>(null);

  useEffect(() => {
    if (quickCreateIntent === 'new_voucher') {
      setSubView('vouchers');
      setShowVoucherForm(true);
      setShowReceiptForm(false);
      setQuickCreateIntent(null);
    } else if (quickCreateIntent === 'new_receipt') {
      setSubView('receipts');
      setShowReceiptForm(true);
      setShowVoucherForm(false);
      setQuickCreateIntent(null);
    }
  }, [quickCreateIntent, setQuickCreateIntent]);

  const handleVoucherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amt = parseFloat(voucherAmount);
    if (!paidTo.trim() || !voucherNarration.trim() || !Number.isFinite(amt) || amt <= 0) {
      setFormError('Paid To, valid Amount (₹ > 0), and Narration are required.');
      return;
    }

    setSubmitting(true);
    try {
      await createVoucher({
        voucherDate,
        paidTo,
        ledgerHead,
        amount: amt,
        paymentMode: voucherMode,
        referenceNo: voucherRef || 'UTR-PENDING',
        narration: voucherNarration,
      });
      setPaidTo('');
      setVoucherAmount('');
      setVoucherRef('');
      setVoucherNarration('');
      setShowVoucherForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create Payment Voucher.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amt = parseFloat(receiptAmount);
    if (!receivedFrom.trim() || !receiptRef.trim() || !Number.isFinite(amt) || amt <= 0) {
      setFormError('Received From, valid Amount (₹ > 0), and Reference No are required.');
      return;
    }

    setSubmitting(true);
    try {
      await createReceipt({
        receiptDate,
        receivedFrom,
        creditLedger,
        amount: amt,
        paymentMode: receiptMode,
        reference: receiptRef,
        narration: receiptNarration,
      });
      setReceivedFrom('');
      setReceiptAmount('');
      setReceiptRef('');
      setReceiptNarration('');
      setShowReceiptForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create Money Receipt.');
    } finally {
      setSubmitting(false);
    }
  };

  const isChairman = currentUser?.roleTier === 'Admin Chairman';

  return (
    <div className="space-y-6">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Tally Payment Vouchers (Debit) &amp; Money Receipts (Credit)
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Double-entry Tally-equivalent ledger vouchers (LUIT-PV-XXX) and receipts (LUIT-MR-XXX) governed by the 5-tier approval engine.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setSubView('vouchers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subView === 'vouchers'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Payment Vouchers ({vouchers.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('receipts')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subView === 'receipts'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Money Receipts ({receipts.length})
            </button>
          </div>

          {subView === 'vouchers' ? (
            <>
              {vouchers.length > 0 && (
                <button
                  type="button"
                  onClick={() => void exportRegisterToPdf({ kind: 'vouchers', records: vouchers }, companyProfile)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Export Register PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowVoucherForm((prev) => !prev)}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Payment Voucher</span>
              </button>
            </>
          ) : (
            <>
              {receipts.length > 0 && (
                <button
                  type="button"
                  onClick={() => void exportRegisterToPdf({ kind: 'receipts', records: receipts }, companyProfile)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Export Register PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowReceiptForm((prev) => !prev)}
                className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Money Receipt</span>
              </button>
            </>
          )}
        </div>
      </div>

      {formError && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
          {formError}
        </div>
      )}

      {/* PAYMENT VOUCHERS VIEW */}
      {subView === 'vouchers' && (
        <div className="space-y-5">
          {showVoucherForm && (
            <form
              onSubmit={handleVoucherSubmit}
              className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-amber-500/40 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-display font-bold text-amber-600 dark:text-amber-400">
                  Log Tally Payment Voucher — Debit Entry (LUIT-PV-XXX)
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Firestore: vouchers</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Paid To (Beneficiary / Party Name) *
                  </label>
                  <input
                    type="text"
                    required
                    value={paidTo}
                    onChange={(e) => setPaidTo(e.target.value)}
                    placeholder="e.g. North East Steel Traders"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Expense / Party Ledger Head *
                  </label>
                  <select
                    value={ledgerHead}
                    onChange={(e) => setLedgerHead(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {LEDGER_HEADS_DEBIT.map((lh) => (
                      <option key={lh} value={lh}>
                        {lh}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Debit Amount (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={voucherAmount}
                    onChange={(e) => setVoucherAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Voucher Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={voucherDate}
                    onChange={(e) => setVoucherDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Mode *
                  </label>
                  <select
                    value={voucherMode}
                    onChange={(e) => setVoucherMode(e.target.value as PaymentMode)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="NEFT / RTGS">NEFT / RTGS</option>
                    <option value="IMPS">IMPS</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                    <option value="Corporate UPI">Corporate UPI</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    UTR / Cheque Reference No
                  </label>
                  <input
                    type="text"
                    value={voucherRef}
                    onChange={(e) => setVoucherRef(e.target.value)}
                    placeholder="SBIN2611119821"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tally Voucher Narration *
                </label>
                <input
                  type="text"
                  required
                  value={voucherNarration}
                  onChange={(e) => setVoucherNarration(e.target.value)}
                  placeholder="Being payment towards structural steel plates supply against PO..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowVoucherForm(false)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs rounded-lg cursor-pointer"
                >
                  {submitting ? 'Saving Voucher...' : 'Record Payment Voucher'}
                </button>
              </div>
            </form>
          )}

          {vouchers.length === 0 ? (
            <div className="p-12 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 text-center">
              <CreditCard className="w-8 h-8 text-amber-500 dark:text-amber-400 mx-auto mb-2 opacity-80" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No Payment Vouchers Recorded
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Log debit payment vouchers (`LUIT-PV-XXX`) for vendor settlements, site expenses, or EMD deposits.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-3 px-4 text-left">Voucher No</th>
                      <th className="py-3 px-4 text-left">Date</th>
                      <th className="py-3 px-4 text-left">Paid To &amp; Ledger Head</th>
                      <th className="py-3 px-4 text-left">Mode &amp; Narration</th>
                      <th className="py-3 px-4 text-right">Debit Amount (₹)</th>
                      <th className="py-3 px-4 text-left">5-Tier Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {vouchers.map((v) => {
                      const canApprove = currentUser
                        ? canUserApproveRecord(
                            currentUser.roleTier,
                            v.status,
                            currentUser.roleTierNumber
                          )
                        : false;
                      const canForward = currentUser
                        ? canUserForwardToTopManagement(
                            currentUser.roleTier,
                            v.status,
                            v.isForwardedToTopManagement,
                            currentUser.roleTierNumber
                          )
                        : false;

                      return (
                        <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-mono font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                            {v.voucherNo}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {v.voucherDate}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{v.paidTo}</div>
                            <div className="text-slate-600 dark:text-slate-400">{v.ledgerHead}</div>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="font-mono text-slate-700 dark:text-slate-300">{v.paymentMode}</div>
                            <div className="text-slate-600 dark:text-slate-400 truncate">{v.narration}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatInr(v.amount, true)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`font-mono ${
                                  v.status === 'FINAL APPROVED & ACTIVE'
                                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                    : v.status === 'REJECTED'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-amber-600 dark:text-amber-300'
                                }`}
                              >
                                {v.status}
                              </span>
                              {v.isForwardedToTopManagement && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-semibold">
                                  Forwarded to Board/Chairman
                                </span>
                              )}
                            </div>
                            <TierStampBadgeStrip
                              status={v.status}
                              currentTier={v.currentTier}
                              history={v.approval_history}
                              createdByName={v.createdByName}
                              onClick={() => setAuditVoucher(v)}
                            />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-[240px]">
                              {canApprove && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      processApprovalAction(
                                        'vouchers',
                                        v.id,
                                        'APPROVED',
                                        `Approved by ${currentUser?.fullName} (${currentUser?.roleTier})`
                                      )
                                    }
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Approve</span>
                                  </button>
                                  {canForward && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        processApprovalAction(
                                          'vouchers',
                                          v.id,
                                          'FORWARDED_TO_BOARD_CHAIRMAN',
                                          `Special case forwarded by ${currentUser?.roleTier} (${currentUser?.fullName}) for Board & Chairman approval`
                                        )
                                      }
                                      title="Forward special case to Board & Chairman for approval"
                                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>Forward to Board/Chairman</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReasonModalState({
                                        mode: 'REJECT',
                                        collectionKey: 'vouchers',
                                        recordId: v.id,
                                        recordCode: v.voucherNo,
                                        recordTitle: `${v.paidTo} (${v.ledgerHead})`,
                                      })
                                    }
                                    className="px-2.5 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/70 dark:hover:bg-red-900 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              )}
                              {isChairman &&
                                !canApprove &&
                                v.status !== 'FINAL APPROVED & ACTIVE' &&
                                v.status !== 'REJECTED' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      processApprovalAction(
                                        'vouchers',
                                        v.id,
                                        'OVERRIDE_APPROVED',
                                        'Admin Chairman Master Override Approval'
                                      )
                                    }
                                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                    <span>Override</span>
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => setAuditVoucher(v)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>Trail ({v.approval_history.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintVoucher(v)}
                                aria-label={`Preview and print ${v.voucherNo}`}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void exportDocumentToPdf({ type: 'voucher', data: v }, companyProfile)}
                                aria-label={`Download PDF for ${v.voucherNo}`}
                                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Export PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setReasonModalState({
                                    mode: 'DELETE',
                                    collectionKey: 'vouchers',
                                    recordId: v.id,
                                    recordCode: v.voucherNo,
                                    recordTitle: `${v.paidTo} (${v.ledgerHead})`,
                                  })
                                }
                                title="Delete voucher (Mandatory reason required)"
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MONEY RECEIPTS VIEW */}
      {subView === 'receipts' && (
        <div className="space-y-5">
          {showReceiptForm && (
            <form
              onSubmit={handleReceiptSubmit}
              className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-emerald-500/40 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-display font-bold text-emerald-600 dark:text-emerald-400">
                  Issue Official Money Receipt — Credit Entry (LUIT-MR-XXX)
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">Firestore: receipts</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Received From (Client / Remitter) *
                  </label>
                  <input
                    type="text"
                    required
                    value={receivedFrom}
                    onChange={(e) => setReceivedFrom(e.target.value)}
                    placeholder="e.g. Oil India Limited / NHIDCL"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Credit Ledger Head *
                  </label>
                  <select
                    value={creditLedger}
                    onChange={(e) => setCreditLedger(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {LEDGER_HEADS_CREDIT.map((lh) => (
                      <option key={lh} value={lh}>
                        {lh}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Credit Amount Received (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={receiptAmount}
                    onChange={(e) => setReceiptAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Receipt Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={receiptDate}
                    onChange={(e) => setReceiptDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Remittance Mode *
                  </label>
                  <select
                    value={receiptMode}
                    onChange={(e) => setReceiptMode(e.target.value as PaymentMode)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    <option value="NEFT / RTGS">NEFT / RTGS</option>
                    <option value="IMPS">IMPS</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                    <option value="Corporate UPI">Corporate UPI</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Transaction / UTR Reference *
                  </label>
                  <input
                    type="text"
                    required
                    value={receiptRef}
                    onChange={(e) => setReceiptRef(e.target.value)}
                    placeholder="RTGS-SBIN2611110094"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Receipt Narration / Remarks
                </label>
                <input
                  type="text"
                  value={receiptNarration}
                  onChange={(e) => setReceiptNarration(e.target.value)}
                  placeholder="Milestone realization against RA Bill #1..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReceiptForm(false)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs rounded-lg cursor-pointer"
                >
                  {submitting ? 'Saving Receipt...' : 'Issue Money Receipt'}
                </button>
              </div>
            </form>
          )}

          {receipts.length === 0 ? (
            <div className="p-12 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 text-center">
              <Wallet className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2 opacity-80" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No Money Receipts Recorded
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Issue official credit money receipts (`LUIT-MR-XXX`) with printable corporate letterhead and 5-tier approval verification.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-3 px-4 text-left">Receipt No</th>
                      <th className="py-3 px-4 text-left">Date</th>
                      <th className="py-3 px-4 text-left">Received From &amp; Credit Ledger</th>
                      <th className="py-3 px-4 text-left">Reference</th>
                      <th className="py-3 px-4 text-right">Credit Amount (₹)</th>
                      <th className="py-3 px-4 text-left">5-Tier Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {receipts.map((r) => {
                      const canApprove = currentUser
                        ? canUserApproveRecord(
                            currentUser.roleTier,
                            r.status,
                            currentUser.roleTierNumber
                          )
                        : false;
                      const canForward = currentUser
                        ? canUserForwardToTopManagement(
                            currentUser.roleTier,
                            r.status,
                            r.isForwardedToTopManagement,
                            currentUser.roleTierNumber
                          )
                        : false;

                      return (
                        <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-mono font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {r.receiptNo}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {r.receiptDate}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{r.receivedFrom}</div>
                            <div className="text-slate-600 dark:text-slate-400">{r.creditLedger}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                            {r.paymentMode} · {r.reference}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatInr(r.amount, true)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`font-mono ${
                                  r.status === 'FINAL APPROVED & ACTIVE'
                                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                    : r.status === 'REJECTED'
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-amber-600 dark:text-amber-300'
                                }`}
                              >
                                {r.status}
                              </span>
                              {r.isForwardedToTopManagement && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-semibold">
                                  Forwarded to Board/Chairman
                                </span>
                              )}
                            </div>
                            <TierStampBadgeStrip
                              status={r.status}
                              currentTier={r.currentTier}
                              history={r.approval_history}
                              createdByName={r.createdByName}
                              onClick={() => setAuditReceipt(r)}
                            />
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-[240px]">
                              {canApprove && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      processApprovalAction(
                                        'receipts',
                                        r.id,
                                        'APPROVED',
                                        `Approved by ${currentUser?.fullName} (${currentUser?.roleTier})`
                                      )
                                    }
                                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Approve</span>
                                  </button>
                                  {canForward && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        processApprovalAction(
                                          'receipts',
                                          r.id,
                                          'FORWARDED_TO_BOARD_CHAIRMAN',
                                          `Special case forwarded by ${currentUser?.roleTier} (${currentUser?.fullName}) for Board & Chairman approval`
                                        )
                                      }
                                      title="Forward special case to Board & Chairman for approval"
                                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                    >
                                      <Send className="w-3 h-3" />
                                      <span>Forward to Board/Chairman</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReasonModalState({
                                        mode: 'REJECT',
                                        collectionKey: 'receipts',
                                        recordId: r.id,
                                        recordCode: r.receiptNo,
                                        recordTitle: `${r.receivedFrom} (${r.creditLedger})`,
                                      })
                                    }
                                    className="px-2.5 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/70 dark:hover:bg-red-900 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </button>
                                </>
                              )}
                              {isChairman &&
                                !canApprove &&
                                r.status !== 'FINAL APPROVED & ACTIVE' &&
                                r.status !== 'REJECTED' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      processApprovalAction(
                                        'receipts',
                                        r.id,
                                        'OVERRIDE_APPROVED',
                                        'Admin Chairman Master Override Approval'
                                      )
                                    }
                                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                    <span>Override</span>
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => setAuditReceipt(r)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>Trail ({r.approval_history.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setPrintReceipt(r)}
                                aria-label={`Preview and print ${r.receiptNo}`}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void exportDocumentToPdf({ type: 'receipt', data: r }, companyProfile)}
                                aria-label={`Download PDF for ${r.receiptNo}`}
                                className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Export PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setReasonModalState({
                                    mode: 'DELETE',
                                    collectionKey: 'receipts',
                                    recordId: r.id,
                                    recordCode: r.receiptNo,
                                    recordTitle: `${r.receivedFrom} (${r.creditLedger})`,
                                  })
                                }
                                title="Delete money receipt (Mandatory reason required)"
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded text-xs flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {auditVoucher && (
        <ApprovalWorkflowModal
          isOpen={true}
          onClose={() => setAuditVoucher(null)}
          collectionKey="vouchers"
          recordId={auditVoucher.id}
          recordCode={auditVoucher.voucherNo}
          recordTitle={`${auditVoucher.paidTo} (${auditVoucher.ledgerHead})`}
          currentStatus={auditVoucher.status}
          currentTier={auditVoucher.currentTier}
          history={auditVoucher.approval_history}
          createdByName={auditVoucher.createdByName}
          isForwardedToTopManagement={auditVoucher.isForwardedToTopManagement}
          forwardedByRole={auditVoucher.forwardedByRole}
          forwardedByName={auditVoucher.forwardedByName}
        />
      )}

      {auditReceipt && (
        <ApprovalWorkflowModal
          isOpen={true}
          onClose={() => setAuditReceipt(null)}
          collectionKey="receipts"
          recordId={auditReceipt.id}
          recordCode={auditReceipt.receiptNo}
          recordTitle={`${auditReceipt.receivedFrom} (${auditReceipt.creditLedger})`}
          currentStatus={auditReceipt.status}
          currentTier={auditReceipt.currentTier}
          history={auditReceipt.approval_history}
          createdByName={auditReceipt.createdByName}
          isForwardedToTopManagement={auditReceipt.isForwardedToTopManagement}
          forwardedByRole={auditReceipt.forwardedByRole}
          forwardedByName={auditReceipt.forwardedByName}
        />
      )}

      {printVoucher && (
        <PrintableDocumentModal
          payload={{ type: 'voucher', data: printVoucher }}
          onClose={() => setPrintVoucher(null)}
        />
      )}

      {printReceipt && (
        <PrintableDocumentModal
          payload={{ type: 'receipt', data: printReceipt }}
          onClose={() => setPrintReceipt(null)}
        />
      )}

      {reasonModalState && (
        <ActionReasonModal
          isOpen={true}
          mode={reasonModalState.mode}
          recordCode={reasonModalState.recordCode}
          recordTitle={reasonModalState.recordTitle}
          onClose={() => setReasonModalState(null)}
          onConfirm={async (reason) => {
            if (reasonModalState.mode === 'DELETE') {
              await deleteRecord(
                reasonModalState.collectionKey,
                reasonModalState.recordId,
                reason
              );
            } else {
              await processApprovalAction(
                reasonModalState.collectionKey,
                reasonModalState.recordId,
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
