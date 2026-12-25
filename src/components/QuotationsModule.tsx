import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Printer,
  Search,
  CheckCircle2,
  ShieldAlert,
  History,
  FileText,
  XCircle,
  Trash2 as TrashIcon,
  Send,
  Download,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { LineItem, QuotationRecord, TaxMode } from '../types/erp';
import {
  calculateDocumentTotals,
  calculateLineItem,
  canUserApproveRecord,
  canUserForwardToTopManagement,
  formatInr,
} from '../utils/erpEngine';
import { exportDocumentToPdf, exportRegisterToPdf } from '../utils/pdfExport';
import { ApprovalWorkflowModal } from './ApprovalWorkflowDrawer';
import { PrintableDocumentModal } from './PrintableDocumentModal';
import { TierStampBadgeStrip } from './TierStampVisuals';
import { ActionReasonModal } from './ActionReasonModal';

export const QuotationsModule: React.FC = () => {
  const {
    currentUser,
    quotations,
    createQuotation,
    processApprovalAction,
    deleteRecord,
    quickCreateIntent,
    setQuickCreateIntent,
    companyProfile,
  } = useErp();

  const [showBuilder, setShowBuilder] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [clientName, setClientName] = useState('');
  const [clientGstin, setClientGstin] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [subject, setSubject] = useState('');
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });
  const [taxType, setTaxType] = useState<TaxMode>('INTRA_STATE_CGST_SGST');
  const [items, setItems] = useState<LineItem[]>([
    calculateLineItem(
      {
        id: 'item-1',
        description: '',
        hsnSacCode: '7308',
        unit: 'MT',
        quantity: 1,
        rate: 0,
        gstPercent: 18,
      },
      'INTRA_STATE_CGST_SGST'
    ),
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [auditModalRecord, setAuditModalRecord] = useState<QuotationRecord | null>(null);
  const [printRecord, setPrintRecord] = useState<QuotationRecord | null>(null);
  const [reasonModalState, setReasonModalState] = useState<{
    mode: 'DELETE' | 'REJECT';
    record: QuotationRecord;
  } | null>(null);

  useEffect(() => {
    if (quickCreateIntent === 'new_quotation') {
      setShowBuilder(true);
      setQuickCreateIntent(null);
    }
  }, [quickCreateIntent, setQuickCreateIntent]);

  const liveTotals = useMemo(
    () => calculateDocumentTotals(items, taxType),
    [items, taxType]
  );

  const handleItemChange = (
    index: number,
    field: keyof Pick<LineItem, 'description' | 'hsnSacCode' | 'unit' | 'quantity' | 'rate' | 'gstPercent'>,
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== index) return row;
        const updated = { ...row, [field]: value };
        return calculateLineItem(updated, taxType);
      })
    );
  };

  const handleAddRow = () => {
    if (items.length >= 20) return;
    setItems((prev) => [
      ...prev,
      calculateLineItem(
        {
          id: `item-${Date.now()}-${prev.length + 1}`,
          description: '',
          hsnSacCode: '7308',
          unit: 'Nos',
          quantity: 1,
          rate: 0,
          gstPercent: 18,
        },
        taxType
      ),
    ]);
  };

  const handleRemoveRow = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!clientName.trim() || !subject.trim()) {
      setFormError('Client Name and Proposal Subject are required.');
      return;
    }

    const validItems = liveTotals.items.filter(
      (i) => i.description.trim() && i.quantity > 0 && i.rate > 0
    );
    if (validItems.length === 0) {
      setFormError('Please add at least one line item with Description, Quantity > 0, and Rate > 0.');
      return;
    }

    setSubmitting(true);
    try {
      await createQuotation({
        clientName,
        clientGstin,
        clientAddress,
        subject,
        validUntil,
        taxType,
        items: validItems,
      });
      setClientName('');
      setClientGstin('');
      setClientAddress('');
      setSubject('');
      setItems([
        calculateLineItem(
          {
            id: 'item-1',
            description: '',
            hsnSacCode: '7308',
            unit: 'MT',
            quantity: 1,
            rate: 0,
            gstPercent: 18,
          },
          taxType
        ),
      ]);
      setShowBuilder(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save quotation.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredQuotations = useMemo(() => {
    return quotations.filter((q) => {
      const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter;
      const matchesSearch =
        !searchQuery.trim() ||
        q.quotationNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
        q.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        q.subject.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [quotations, statusFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Commercial Quotations &amp; Price Estimates
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Standalone commercial proposal builder with HSN/SAC GST breakdown and 5-tier approval gating before client dispatch.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {filteredQuotations.length > 0 && (
            <button
              type="button"
              onClick={() => void exportRegisterToPdf({ kind: 'quotations', records: filteredQuotations }, companyProfile)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Export Register PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowBuilder((prev) => !prev)}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showBuilder ? 'Close Quotation Builder' : 'New Quotation'}</span>
          </button>
        </div>
      </div>

      {/* Dynamic Itemized Quotation Builder */}
      {showBuilder && (
        <form
          onSubmit={handleCreateQuotation}
          className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-amber-500/40 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-display font-bold text-amber-600 dark:text-amber-400">
              Draft New Commercial Quotation (Firestore: quotations)
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Auto-routed to Tier 2 (Pending Manager Review)
            </span>
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Client / Organization Name *
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Assam PWD NH Division"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Client GSTIN (Optional)
              </label>
              <input
                type="text"
                value={clientGstin}
                onChange={(e) => setClientGstin(e.target.value.toUpperCase())}
                placeholder="18AABCA1234C1Z1"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Valid Until Date
              </label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                GST Tax Regime
              </label>
              <select
                value={taxType}
                onChange={(e) => setTaxType(e.target.value as TaxMode)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="INTRA_STATE_CGST_SGST">Intra-State Assam (CGST + SGST)</option>
                <option value="INTER_STATE_IGST">Inter-State Supply (IGST)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Proposal Subject / Project Scope *
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Supply & Fabrication of Industrial Steel Trusses"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Client Billing Address
              </label>
              <input
                type="text"
                value={clientAddress}
                onChange={(e) => setClientAddress(e.target.value)}
                placeholder="Dispur, Guwahati, Assam - 781006"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Itemized Line Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Itemized Line Estimate (HSN/SAC, Qty, Rate in ₹, GST %)
              </span>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-amber-700 dark:text-amber-300 text-xs font-mono rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Line Item</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 px-3 text-left">Item Description</th>
                    <th className="py-2 px-2 text-left w-24">HSN/SAC</th>
                    <th className="py-2 px-2 text-left w-20">Unit</th>
                    <th className="py-2 px-2 text-right w-24">Qty</th>
                    <th className="py-2 px-2 text-right w-32">Rate (₹)</th>
                    <th className="py-2 px-2 text-right w-24">GST %</th>
                    <th className="py-2 px-3 text-right w-36">Line Total (₹)</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {liveTotals.items.map((row, idx) => (
                    <tr key={row.id} className="bg-white dark:bg-[#0F172A]/40">
                      <td className="p-2">
                        <input
                          type="text"
                          required
                          value={row.description}
                          onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                          placeholder="Item specification"
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.hsnSacCode}
                          onChange={(e) => handleItemChange(idx, 'hsnSacCode', e.target.value)}
                          className="w-full px-2 py-1.5 font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={row.unit}
                          onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                          className="w-full px-2 py-1.5 font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="1"
                          step="any"
                          value={row.quantity}
                          onChange={(e) =>
                            handleItemChange(idx, 'quantity', parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2 py-1.5 font-mono text-right bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={row.rate}
                          onChange={(e) =>
                            handleItemChange(idx, 'rate', parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2 py-1.5 font-mono text-right bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <select
                          value={row.gstPercent}
                          onChange={(e) =>
                            handleItemChange(idx, 'gstPercent', parseFloat(e.target.value))
                          }
                          className="w-full px-2 py-1.5 font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        >
                          <option value={0}>0%</option>
                          <option value={5}>5%</option>
                          <option value={12}>12%</option>
                          <option value={18}>18%</option>
                          <option value={28}>28%</option>
                        </select>
                      </td>
                      <td className="p-2 px-3 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {formatInr(row.totalAmount, true)}
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          aria-label={`Remove line item ${idx + 1}`}
                          className="p-1 text-slate-500 hover:text-red-500 dark:hover:text-red-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals Summary & Submit */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-mono text-slate-700 dark:text-slate-300 space-x-4">
              <span>Taxable Subtotal: {formatInr(liveTotals.subtotal, true)}</span>
              {taxType === 'INTRA_STATE_CGST_SGST' ? (
                <>
                  <span>CGST: {formatInr(liveTotals.cgstTotal, true)}</span>
                  <span>SGST: {formatInr(liveTotals.sgstTotal, true)}</span>
                </>
              ) : (
                <span>IGST: {formatInr(liveTotals.igstTotal, true)}</span>
              )}
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                Grand Total: {formatInr(liveTotals.grandTotal, true)}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs rounded-lg cursor-pointer"
              >
                {submitting ? 'Saving to Firestore...' : 'Save Quotation & Route for Approval'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by LUIT-QTN code, client name, or subject..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
          {['ALL', 'Pending Manager Review', 'FINAL APPROVED & ACTIVE'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All Quotations' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Quotations Table */}
      {filteredQuotations.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 text-center">
          <FileText className="w-8 h-8 text-amber-500 dark:text-amber-400 mx-auto mb-2 opacity-80" />
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No Commercial Quotations Recorded
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Draft commercial estimates with itemized HSN/SAC rates and route them through the 5-tier approval line of command before official client dispatch.
          </p>
          <button
            type="button"
            onClick={() => setShowBuilder(true)}
            className="mt-4 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg cursor-pointer"
          >
            + Draft First Quotation
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-3 px-4 text-left">Quotation No</th>
                  <th className="py-3 px-4 text-left">Client &amp; Subject</th>
                  <th className="py-3 px-4 text-right">Subtotal (₹)</th>
                  <th className="py-3 px-4 text-right">Grand Total (₹)</th>
                  <th className="py-3 px-4 text-left">5-Tier Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredQuotations.map((q) => {
                  const canApprove = currentUser
                    ? canUserApproveRecord(
                        currentUser.roleTier,
                        q.status,
                        currentUser.roleTierNumber
                      )
                    : false;
                  const canForward = currentUser
                    ? canUserForwardToTopManagement(
                        currentUser.roleTier,
                        q.status,
                        q.isForwardedToTopManagement,
                        currentUser.roleTierNumber
                      )
                    : false;
                  const isChairman = currentUser?.roleTier === 'Admin Chairman';

                  return (
                    <tr key={q.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                        {q.quotationNo}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{q.clientName}</div>
                        <div className="text-slate-600 dark:text-slate-400">{q.subject}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {formatInr(q.subtotal, true)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatInr(q.grandTotal, true)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-mono ${
                              q.status === 'FINAL APPROVED & ACTIVE'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : q.status === 'REJECTED'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-300'
                            }`}
                          >
                            {q.status}
                          </span>
                          {q.isForwardedToTopManagement && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-semibold">
                              Forwarded to Board/Chairman
                            </span>
                          )}
                        </div>
                        <TierStampBadgeStrip
                          status={q.status}
                          currentTier={q.currentTier}
                          history={q.approval_history}
                          createdByName={q.createdByName}
                          onClick={() => setAuditModalRecord(q)}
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
                                    'quotations',
                                    q.id,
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
                                      'quotations',
                                      q.id,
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
                                  setReasonModalState({ mode: 'REJECT', record: q })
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
                            q.status !== 'FINAL APPROVED & ACTIVE' &&
                            q.status !== 'REJECTED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  processApprovalAction(
                                    'quotations',
                                    q.id,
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
                            onClick={() => setAuditModalRecord(q)}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Trail ({q.approval_history.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintRecord(q)}
                            aria-label={`Preview and print ${q.quotationNo}`}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void exportDocumentToPdf({ type: 'quotation', data: q }, companyProfile)}
                            aria-label={`Download PDF for ${q.quotationNo}`}
                            className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Export PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReasonModalState({ mode: 'DELETE', record: q })
                            }
                            title="Delete quotation (Mandatory reason required)"
                            className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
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

      {auditModalRecord && (
        <ApprovalWorkflowModal
          isOpen={true}
          onClose={() => setAuditModalRecord(null)}
          collectionKey="quotations"
          recordId={auditModalRecord.id}
          recordCode={auditModalRecord.quotationNo}
          recordTitle={`${auditModalRecord.clientName} — ${auditModalRecord.subject}`}
          currentStatus={auditModalRecord.status}
          currentTier={auditModalRecord.currentTier}
          history={auditModalRecord.approval_history}
          createdByName={auditModalRecord.createdByName}
          isForwardedToTopManagement={auditModalRecord.isForwardedToTopManagement}
          forwardedByRole={auditModalRecord.forwardedByRole}
          forwardedByName={auditModalRecord.forwardedByName}
        />
      )}

      {printRecord && (
        <PrintableDocumentModal
          payload={{ type: 'quotation', data: printRecord }}
          onClose={() => setPrintRecord(null)}
        />
      )}

      {reasonModalState && (
        <ActionReasonModal
          isOpen={true}
          mode={reasonModalState.mode}
          recordCode={reasonModalState.record.quotationNo}
          recordTitle={`${reasonModalState.record.clientName} — ${reasonModalState.record.subject}`}
          onClose={() => setReasonModalState(null)}
          onConfirm={async (reason) => {
            if (reasonModalState.mode === 'DELETE') {
              await deleteRecord('quotations', reasonModalState.record.id, reason);
            } else {
              await processApprovalAction(
                'quotations',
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
