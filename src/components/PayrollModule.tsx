import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Plus,
  CheckCircle2,
  ShieldAlert,
  History,
  CreditCard,
  Edit3,
  Check,
  X,
  Printer,
  XCircle,
  Trash2,
  Send,
  Download,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { ErpUser, PayrollSheetRecord } from '../types/erp';
import {
  canUserApproveRecord,
  canUserForwardToTopManagement,
  computeMonthlyPayroll,
  formatInr,
} from '../utils/erpEngine';
import { exportDocumentToPdf, exportRegisterToPdf } from '../utils/pdfExport';
import { ApprovalWorkflowModal } from './ApprovalWorkflowDrawer';
import { PrintableDocumentModal } from './PrintableDocumentModal';
import { TierStampBadgeStrip } from './TierStampVisuals';
import { ActionReasonModal } from './ActionReasonModal';

export const PayrollModule: React.FC = () => {
  const {
    currentUser,
    users,
    payroll,
    createPayrollSheet,
    disburseApprovedPayroll,
    processApprovalAction,
    deleteRecord,
    updateEmployeeProfile,
    quickCreateIntent,
    setQuickCreateIntent,
    companyProfile,
  } = useErp();

  const [monthYear, setMonthYear] = useState('November 2026');
  const [showSheetGenerator, setShowSheetGenerator] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [auditModalRecord, setAuditModalRecord] = useState<PayrollSheetRecord | null>(null);
  const [printPayroll, setPrintPayroll] = useState<PayrollSheetRecord | null>(null);
  const [reasonModalState, setReasonModalState] = useState<{
    mode: 'DELETE' | 'REJECT';
    record: PayrollSheetRecord;
  } | null>(null);

  // Inline Employee Salary Structure Editor (Admin Chairman)
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editBasic, setEditBasic] = useState<number>(0);
  const [editHra, setEditHra] = useState<number>(0);
  const [editAllowances, setEditAllowances] = useState<number>(0);
  const [editPf, setEditPf] = useState<number>(0);
  const [editPtax, setEditPtax] = useState<number>(0);
  const [editBankAcc, setEditBankAcc] = useState<string>('');
  const [editIfsc, setEditIfsc] = useState<string>('');

  useEffect(() => {
    if (quickCreateIntent === 'new_payroll') {
      setShowSheetGenerator(true);
      setQuickCreateIntent(null);
    }
  }, [quickCreateIntent, setQuickCreateIntent]);

  const livePreview = useMemo(() => computeMonthlyPayroll(users), [users]);
  const isChairman = currentUser?.roleTier === 'Admin Chairman';

  const startEditEmployee = (u: ErpUser) => {
    setEditingUserId(u.id);
    setEditBasic(u.basicSalary);
    setEditHra(u.hra);
    setEditAllowances(u.allowances);
    setEditPf(u.pfDeduction);
    setEditPtax(u.professionalTax);
    setEditBankAcc(u.bankAccountNo || '');
    setEditIfsc(u.ifscCode || '');
  };

  const saveEmployeeSalary = async (userId: string) => {
    await updateEmployeeProfile(userId, {
      basicSalary: editBasic,
      hra: editHra,
      allowances: editAllowances,
      pfDeduction: editPf,
      professionalTax: editPtax,
      bankAccountNo: editBankAcc,
      ifscCode: editIfsc.toUpperCase(),
    });
    setEditingUserId(null);
  };

  const handleGenerateSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!monthYear.trim()) {
      setErrorMsg('Please specify the Payroll Month & Year.');
      return;
    }
    setSubmitting(true);
    try {
      await createPayrollSheet(monthYear);
      setShowSheetGenerator(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate salary sheet.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisburse = async (payrollId: string) => {
    setErrorMsg(null);
    try {
      await disburseApprovedPayroll(payrollId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Disbursement failed.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Employee Master Directory &amp; Monthly Payroll Sheets
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Manage employee salary structures (Basic, HRA, Allowances, PF, Professional Tax, Bank Details) and generate 5-tier approved monthly salary sheets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {payroll.length > 0 && (
            <button
              type="button"
              onClick={() => void exportRegisterToPdf({ kind: 'payroll', records: payroll }, companyProfile)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Export Register PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSheetGenerator((prev) => !prev)}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showSheetGenerator ? 'Close Sheet Generator' : 'Generate Monthly Salary Sheet'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Monthly Salary Sheet Generator Form */}
      {showSheetGenerator && (
        <form
          onSubmit={handleGenerateSheet}
          className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-amber-500/40 shadow-sm space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-display font-bold text-amber-600 dark:text-amber-400">
                Auto-Generate Monthly Salary Sheet (Firestore: payroll)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Computes Gross Earnings, PF &amp; Professional Tax Deductions, and Net Payout across all {livePreview.employeeCount} active LGIPL employee(s).
              </p>
            </div>
            <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
              Net Disbursable Payout: <strong>{formatInr(livePreview.totalNetPayout)}</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
            <div>
              <label htmlFor="payroll-month-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Payroll Month &amp; Year *
              </label>
              <input
                id="payroll-month-input"
                type="text"
                required
                value={monthYear}
                onChange={(e) => setMonthYear(e.target.value)}
                placeholder="November 2026"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs font-mono">
              <span className="text-slate-500 dark:text-slate-400 block">Gross Earnings</span>
              <span className="text-slate-900 dark:text-slate-100 font-semibold">
                {formatInr(livePreview.totalGrossEarnings)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs font-mono">
              <span className="text-slate-500 dark:text-slate-400 block">Total Deductions (PF + PT)</span>
              <span className="text-red-600 dark:text-red-300 font-semibold">
                {formatInr(livePreview.totalDeductions)}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSheetGenerator(false)}
                className="px-3.5 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs rounded-lg cursor-pointer whitespace-nowrap"
              >
                {submitting ? 'Generating...' : 'Commit Salary Sheet'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Employee Master Compensation Directory */}
      <section aria-label="Employee Master Payroll Directory" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
            Employee Master Compensation Directory ({users.length} Profile{users.length === 1 ? '' : 's'})
          </h2>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {isChairman
              ? 'Click Edit on any employee row to update Basic, HRA, Allowances, PF, PT, or Bank A/c.'
              : 'Read-only view (Admin Chairman manages salary structures)'}
          </span>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-3 px-3 text-left">Emp Code</th>
                  <th className="py-3 px-3 text-left">Employee &amp; Role Tier</th>
                  <th className="py-3 px-3 text-right">Basic (₹)</th>
                  <th className="py-3 px-3 text-right">HRA (₹)</th>
                  <th className="py-3 px-3 text-right">Allowances (₹)</th>
                  <th className="py-3 px-3 text-right">PF + PT Ded. (₹)</th>
                  <th className="py-3 px-3 text-right">Net Monthly (₹)</th>
                  <th className="py-3 px-3 text-left">Bank A/c &amp; IFSC</th>
                  {isChairman && <th className="py-3 px-3 text-right">Edit</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {users.map((u) => {
                  const isEditing = editingUserId === u.id;
                  const gross = u.basicSalary + u.hra + u.allowances;
                  const ded = u.pfDeduction + u.professionalTax;
                  const net = Math.max(0, gross - ded);

                  return (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-mono font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                        {u.employeeCode}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{u.fullName}</div>
                        <div className="text-slate-600 dark:text-slate-400">
                          {u.designation} · {u.roleTier}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editBasic}
                            onChange={(e) => setEditBasic(parseFloat(e.target.value) || 0)}
                            className="w-24 px-2 py-1 text-right bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-white"
                          />
                        ) : (
                          formatInr(u.basicSalary)
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editHra}
                            onChange={(e) => setEditHra(parseFloat(e.target.value) || 0)}
                            className="w-20 px-2 py-1 text-right bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-white"
                          />
                        ) : (
                          formatInr(u.hra)
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {isEditing ? (
                          <input
                            type="number"
                            value={editAllowances}
                            onChange={(e) => setEditAllowances(parseFloat(e.target.value) || 0)}
                            className="w-20 px-2 py-1 text-right bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-white"
                          />
                        ) : (
                          formatInr(u.allowances)
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-red-600 dark:text-red-300">
                        {isEditing ? (
                          <div className="flex items-center justify-end gap-1">
                            <input
                              type="number"
                              value={editPf}
                              onChange={(e) => setEditPf(parseFloat(e.target.value) || 0)}
                              title="PF Deduction"
                              className="w-16 px-1.5 py-1 text-right bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-white"
                            />
                            <input
                              type="number"
                              value={editPtax}
                              onChange={(e) => setEditPtax(parseFloat(e.target.value) || 0)}
                              title="Professional Tax"
                              className="w-14 px-1.5 py-1 text-right bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-white"
                            />
                          </div>
                        ) : (
                          `${formatInr(ded)} (PF ${formatInr(u.pfDeduction)})`
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatInr(net)}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              value={editBankAcc}
                              onChange={(e) => setEditBankAcc(e.target.value)}
                              placeholder="A/c No"
                              className="w-28 px-2 py-1 bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-white"
                            />
                            <input
                              type="text"
                              value={editIfsc}
                              onChange={(e) => setEditIfsc(e.target.value)}
                              placeholder="IFSC"
                              className="w-24 px-2 py-1 bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-white"
                            />
                          </div>
                        ) : u.bankAccountNo ? (
                          `${u.bankAccountNo} · ${u.ifscCode || ''}`
                        ) : (
                          'Not Set'
                        )}
                      </td>
                      {isChairman && (
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => saveEmployeeSalary(u.id)}
                                aria-label="Save compensation changes"
                                className="p-1.5 bg-emerald-600 text-white rounded hover:bg-emerald-500 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingUserId(null)}
                                aria-label="Cancel compensation edit"
                                className="p-1.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => startEditEmployee(u)}
                              aria-label={`Edit compensation for ${u.fullName}`}
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Generated Monthly Payroll Sheets */}
      <section aria-label="Generated Monthly Salary Sheets" className="space-y-3">
        <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
          Monthly Payroll Sheets Ledger ({payroll.length})
        </h2>

        {payroll.length === 0 ? (
          <div className="p-10 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 text-center">
            <Users className="w-8 h-8 text-amber-500 dark:text-amber-400 mx-auto mb-2 opacity-80" />
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No Monthly Salary Sheets Generated Yet
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Generate a monthly salary sheet to compute Gross Earnings, PF/PT deductions, and Net Payout across active staff and route for 5-tier approval before salary voucher disbursement.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3 px-4 text-left">Sheet Code</th>
                    <th className="py-3 px-4 text-left">Month &amp; Headcount</th>
                    <th className="py-3 px-4 text-right">Gross Earnings (₹)</th>
                    <th className="py-3 px-4 text-right">Deductions (₹)</th>
                    <th className="py-3 px-4 text-right">Net Payout (₹)</th>
                    <th className="py-3 px-4 text-left">5-Tier Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {payroll.map((sheet) => {
                    const canApprove = currentUser
                      ? canUserApproveRecord(
                          currentUser.roleTier,
                          sheet.status,
                          currentUser.roleTierNumber
                        )
                      : false;
                    const canForward = currentUser
                      ? canUserForwardToTopManagement(
                          currentUser.roleTier,
                          sheet.status,
                          sheet.isForwardedToTopManagement,
                          currentUser.roleTierNumber
                        )
                      : false;

                    return (
                      <tr key={sheet.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                          {sheet.sheetCode}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{sheet.monthYear}</div>
                          <div className="text-slate-600 dark:text-slate-400">
                            {sheet.employeeCount} Active Employee(s)
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatInr(sheet.totalGrossEarnings)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-red-600 dark:text-red-300">
                          {formatInr(sheet.totalDeductions)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatInr(sheet.totalNetPayout)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-mono ${
                                sheet.status === 'FINAL APPROVED & ACTIVE'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                  : sheet.status === 'REJECTED'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-300'
                              }`}
                            >
                              {sheet.status}
                            </span>
                            {sheet.isForwardedToTopManagement && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-semibold">
                                Forwarded to Board/Chairman
                              </span>
                            )}
                          </div>
                          {sheet.disbursedVoucherNo && (
                            <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-300">
                              Disbursed via {sheet.disbursedVoucherNo}
                            </div>
                          )}
                          <TierStampBadgeStrip
                            status={sheet.status}
                            currentTier={sheet.currentTier}
                            history={sheet.approval_history}
                            createdByName={sheet.createdByName}
                            onClick={() => setAuditModalRecord(sheet)}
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
                                      'payroll',
                                      sheet.id,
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
                                        'payroll',
                                        sheet.id,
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
                                    setReasonModalState({ mode: 'REJECT', record: sheet })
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
                              sheet.status !== 'FINAL APPROVED & ACTIVE' &&
                              sheet.status !== 'REJECTED' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    processApprovalAction(
                                      'payroll',
                                      sheet.id,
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
                            {sheet.status === 'FINAL APPROVED & ACTIVE' &&
                              !sheet.disbursedVoucherNo && (
                                <button
                                  type="button"
                                  onClick={() => handleDisburse(sheet.id)}
                                  className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Disburse Payment Voucher</span>
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => setAuditModalRecord(sheet)}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>Trail ({sheet.approval_history.length})</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintPayroll(sheet)}
                              aria-label={`Preview and print ${sheet.sheetCode}`}
                              className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void exportDocumentToPdf({ type: 'payroll', data: sheet }, companyProfile)}
                              aria-label={`Download PDF for ${sheet.sheetCode}`}
                              className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Export PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setReasonModalState({ mode: 'DELETE', record: sheet })
                              }
                              title="Delete salary sheet (Mandatory reason required)"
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
      </section>

      {auditModalRecord && (
        <ApprovalWorkflowModal
          isOpen={true}
          onClose={() => setAuditModalRecord(null)}
          collectionKey="payroll"
          recordId={auditModalRecord.id}
          recordCode={auditModalRecord.sheetCode}
          recordTitle={`${auditModalRecord.monthYear} Salary Sheet`}
          currentStatus={auditModalRecord.status}
          currentTier={auditModalRecord.currentTier}
          history={auditModalRecord.approval_history}
          createdByName={auditModalRecord.createdByName}
          isForwardedToTopManagement={auditModalRecord.isForwardedToTopManagement}
          forwardedByRole={auditModalRecord.forwardedByRole}
          forwardedByName={auditModalRecord.forwardedByName}
        />
      )}

      {printPayroll && (
        <PrintableDocumentModal
          payload={{ type: 'payroll', data: printPayroll }}
          onClose={() => setPrintPayroll(null)}
        />
      )}

      {reasonModalState && (
        <ActionReasonModal
          isOpen={true}
          mode={reasonModalState.mode}
          recordCode={reasonModalState.record.sheetCode}
          recordTitle={`${reasonModalState.record.monthYear} Salary Sheet`}
          onClose={() => setReasonModalState(null)}
          onConfirm={async (reason) => {
            if (reasonModalState.mode === 'DELETE') {
              await deleteRecord('payroll', reasonModalState.record.id, reason);
            } else {
              await processApprovalAction(
                'payroll',
                reasonModalState.record.id,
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
