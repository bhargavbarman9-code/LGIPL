import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Printer,
  Search,
  CheckCircle2,
  ShieldAlert,
  History,
  Receipt,
  XCircle,
  Send,
  Download,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { InvoiceRecord, LineItem, TaxMode } from '../types/erp';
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

export const InvoicesModule: React.FC = () => {
  const {
    currentUser,
    invoices,
    createInvoice,
    processApprovalAction,
    deleteRecord,
    quickCreateIntent,
    setQuickCreateIntent,
    companyProfile,
  } = useErp();

  const [showBuilder, setShowBuilder] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().slice(0, 10);
  });
  const [clientName, setClientName] = useState('');
  const [clientGstin, setClientGstin] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState('18-Assam');
  const [taxType, setTaxType] = useState<TaxMode>('INTRA_STATE_CGST_SGST');
  const [items, setItems] = useState<LineItem[]>([
    calculateLineItem(
      {
        id: 'inv-item-1',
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

  const [auditModalRecord, setAuditModalRecord] = useState<InvoiceRecord | null>(null);
  const [printRecord, setPrintRecord] = useState<InvoiceRecord | null>(null);
  const [reasonModalState, setReasonModalState] = useState<{
    mode: 'DELETE' | 'REJECT';
    record: InvoiceRecord;
  } | null>(null);

  useEffect(() => {
    if (quickCreateIntent === 'new_invoice') {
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
    field: keyof Pick<
      LineItem,
      'description' | 'hsnSacCode' | 'unit' | 'quantity' | 'rate' | 'gstPercent'
    >,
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
          id: `inv-item-${Date.now()}-${prev.length + 1}`,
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

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!clientName.trim() || !clientGstin.trim() || !clientAddress.trim()) {
      setFormError('Client Name, Client GSTIN, and Billing Address are mandatory for GST compliance.');
      return;
    }

    const validItems = liveTotals.items.filter(
      (i) => i.description.trim() && i.quantity > 0 && i.rate > 0
    );
    if (validItems.length === 0) {
      setFormError('Please enter at least one valid line item with Description, Quantity, and Rate.');
      return;
    }

    setSubmitting(true);
    try {
      await createInvoice({
        invoiceDate,
        dueDate,
        clientName,
        clientGstin,
        clientAddress,
        placeOfSupply,
        taxType,
        items: validItems,
      });
      setClientName('');
      setClientGstin('');
      setClientAddress('');
      setItems([
        calculateLineItem(
          {
            id: 'inv-item-1',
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
      setFormError(err instanceof Error ? err.message : 'Failed to save GST Invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const matchesStatus = statusFilter === 'ALL' || inv.status === statusFilter;
      const matchesSearch =
        !searchQuery.trim() ||
        inv.invoiceNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.clientGstin.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [invoices, statusFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            GST Tax Invoices &amp; Compliance Billing (LUIT-INV-XXX)
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Independent GST billing ledger with CGST/SGST/IGST breakdown, 5-tier approval workflow, and corporate letterhead PDF export.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {filteredInvoices.length > 0 && (
            <button
              type="button"
              onClick={() => void exportRegisterToPdf({ kind: 'invoices', records: filteredInvoices }, companyProfile)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Export Register PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowBuilder((prev) => !prev)}
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{showBuilder ? 'Close Invoice Builder' : 'New GST Invoice'}</span>
          </button>
        </div>
      </div>

      {/* GST Invoice Creation Form */}
      {showBuilder && (
        <form
          onSubmit={handleCreateInvoice}
          className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-emerald-500/40 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-display font-bold text-emerald-600 dark:text-emerald-400">
              Generate New GST Tax Invoice (Firestore: invoices)
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Supplier GSTIN: {companyProfile.gstin}
            </span>
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="inv-client-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Client Legal Name *
              </label>
              <input
                id="inv-client-name"
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Brahmaputra Infrastructure Ltd"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="inv-client-gstin" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Client GSTIN *
              </label>
              <input
                id="inv-client-gstin"
                type="text"
                required
                value={clientGstin}
                onChange={(e) => setClientGstin(e.target.value.toUpperCase())}
                placeholder="18AABCB1234C1Z1"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="inv-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Invoice Date *
              </label>
              <input
                id="inv-date"
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="inv-tax-type" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Supply Tax Regime
              </label>
              <select
                id="inv-tax-type"
                value={taxType}
                onChange={(e) => setTaxType(e.target.value as TaxMode)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="INTRA_STATE_CGST_SGST">Intra-State (CGST + SGST)</option>
                <option value="INTER_STATE_IGST">Inter-State (IGST)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="inv-client-address" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Client Registered Billing Address *
              </label>
              <input
                id="inv-client-address"
                type="text"
                required
                value={clientAddress}
                onChange={(e) => setClientAddress(e.target.value)}
                placeholder="Industrial Area, Bamunimaidan, Guwahati, Assam - 781021"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="inv-place-supply" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Place of Supply &amp; Due Date
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="inv-place-supply"
                  type="text"
                  value={placeOfSupply}
                  onChange={(e) => setPlaceOfSupply(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  aria-label="Invoice Due Date"
                  className="w-full px-2.5 py-2 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* HSN/SAC Line Item Builder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Taxable Goods / Services Line Items
              </span>
              <button
                type="button"
                onClick={handleAddRow}
                className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-emerald-700 dark:text-emerald-300 text-xs font-mono rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add HSN/SAC Line</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 px-3 text-left">Description</th>
                    <th className="py-2 px-2 text-left w-24">HSN/SAC</th>
                    <th className="py-2 px-2 text-left w-20">Unit</th>
                    <th className="py-2 px-2 text-right w-24">Qty</th>
                    <th className="py-2 px-2 text-right w-32">Rate (₹)</th>
                    <th className="py-2 px-2 text-right w-24">GST %</th>
                    <th className="py-2 px-3 text-right w-36">Total (₹)</th>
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
                          aria-label={`Item ${idx + 1} Description`}
                          value={row.description}
                          onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                          placeholder="Heavy Structural Fabrication / Supply"
                          className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          aria-label={`Item ${idx + 1} HSN Code`}
                          value={row.hsnSacCode}
                          onChange={(e) => handleItemChange(idx, 'hsnSacCode', e.target.value)}
                          className="w-full px-2 py-1.5 font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          aria-label={`Item ${idx + 1} Unit`}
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
                          aria-label={`Item ${idx + 1} Quantity`}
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
                          aria-label={`Item ${idx + 1} Rate`}
                          value={row.rate}
                          onChange={(e) =>
                            handleItemChange(idx, 'rate', parseFloat(e.target.value) || 0)
                          }
                          className="w-full px-2 py-1.5 font-mono text-right bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="p-2">
                        <select
                          aria-label={`Item ${idx + 1} GST Rate`}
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
                          aria-label={`Delete invoice row ${idx + 1}`}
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

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-mono text-slate-700 dark:text-slate-300 space-x-4">
              <span>Taxable Value: {formatInr(liveTotals.subtotal, true)}</span>
              {taxType === 'INTRA_STATE_CGST_SGST' ? (
                <>
                  <span>CGST: {formatInr(liveTotals.cgstTotal, true)}</span>
                  <span>SGST: {formatInr(liveTotals.sgstTotal, true)}</span>
                </>
              ) : (
                <span>IGST: {formatInr(liveTotals.igstTotal, true)}</span>
              )}
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                Invoice Total: {formatInr(liveTotals.grandTotal, true)}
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
                className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs rounded-lg cursor-pointer"
              >
                {submitting ? 'Generating Invoice...' : 'Generate GST Tax Invoice'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by LUIT-INV-XXX, Client Name, or GSTIN..."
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
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {st === 'ALL' ? 'All Tax Invoices' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Invoices Table */}
      {filteredInvoices.length === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 text-center">
          <Receipt className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2 opacity-80" />
          <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            No GST Tax Invoices Issued Yet
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Create compliant GST tax invoices (`LUIT-INV-XXX`) with automated CGST/SGST/IGST calculations and corporate letterhead PDF printing.
          </p>
          <button
            type="button"
            onClick={() => setShowBuilder(true)}
            className="mt-4 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-lg cursor-pointer"
          >
            + Issue First GST Invoice
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-3 px-3 text-left">Invoice No</th>
                  <th className="py-3 px-3 text-left">Date</th>
                  <th className="py-3 px-3 text-left">Client &amp; GSTIN</th>
                  <th className="py-3 px-3 text-right">Taxable (₹)</th>
                  <th className="py-3 px-3 text-right">GST Breakdown (₹)</th>
                  <th className="py-3 px-3 text-right">Total Amount (₹)</th>
                  <th className="py-3 px-3 text-left">5-Tier Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredInvoices.map((inv) => {
                  const canApprove = currentUser
                    ? canUserApproveRecord(
                        currentUser.roleTier,
                        inv.status,
                        currentUser.roleTierNumber
                      )
                    : false;
                  const canForward = currentUser
                    ? canUserForwardToTopManagement(
                        currentUser.roleTier,
                        inv.status,
                        inv.isForwardedToTopManagement,
                        currentUser.roleTierNumber
                      )
                    : false;
                  const isChairman = currentUser?.roleTier === 'Admin Chairman';

                  return (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-3 font-mono font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {inv.invoiceNo}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {inv.invoiceDate}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{inv.clientName}</div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          GSTIN: {inv.clientGstin} · {inv.placeOfSupply}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatInr(inv.subtotal, true)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {inv.taxType === 'INTRA_STATE_CGST_SGST'
                          ? `CGST ${formatInr(inv.cgstTotal || 0)} + SGST ${formatInr(
                              inv.sgstTotal || 0
                            )}`
                          : `IGST ${formatInr(inv.igstTotal || 0)}`}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                        {formatInr(inv.grandTotal, true)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-mono ${
                              inv.status === 'FINAL APPROVED & ACTIVE'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : inv.status === 'REJECTED'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-300'
                            }`}
                          >
                            {inv.status}
                          </span>
                          {inv.isForwardedToTopManagement && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-semibold">
                              Forwarded to Board/Chairman
                            </span>
                          )}
                        </div>
                        <TierStampBadgeStrip
                          status={inv.status}
                          currentTier={inv.currentTier}
                          history={inv.approval_history}
                          createdByName={inv.createdByName}
                          onClick={() => setAuditModalRecord(inv)}
                        />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-[240px]">
                          {canApprove && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  processApprovalAction(
                                    'invoices',
                                    inv.id,
                                    'APPROVED',
                                    `Approved by ${currentUser?.fullName} (${currentUser?.roleTier})`
                                  )
                                }
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              {canForward && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    processApprovalAction(
                                      'invoices',
                                      inv.id,
                                      'FORWARDED_TO_BOARD_CHAIRMAN',
                                      `Special case forwarded by ${currentUser?.roleTier} (${currentUser?.fullName}) for Board & Chairman approval`
                                    )
                                  }
                                  title="Forward special case to Board & Chairman for approval"
                                  className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                                >
                                  <Send className="w-3 h-3" />
                                  <span>Forward to Board/Chairman</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setReasonModalState({ mode: 'REJECT', record: inv })
                                }
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/70 dark:hover:bg-red-900 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}
                          {isChairman &&
                            !canApprove &&
                            inv.status !== 'FINAL APPROVED & ACTIVE' &&
                            inv.status !== 'REJECTED' && (
                              <button
                                type="button"
                                onClick={() =>
                                  processApprovalAction(
                                    'invoices',
                                    inv.id,
                                    'OVERRIDE_APPROVED',
                                    'Admin Chairman Master Override Approval'
                                  )
                                }
                                className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                                <span>Override</span>
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => setAuditModalRecord(inv)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Trail ({inv.approval_history.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintRecord(inv)}
                            aria-label={`Preview and print ${inv.invoiceNo}`}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void exportDocumentToPdf({ type: 'invoice', data: inv }, companyProfile)}
                            aria-label={`Download PDF for ${inv.invoiceNo}`}
                            className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded text-xs font-medium flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Export PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setReasonModalState({ mode: 'DELETE', record: inv })
                            }
                            title="Delete invoice (Mandatory reason required)"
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

      {auditModalRecord && (
        <ApprovalWorkflowModal
          isOpen={true}
          onClose={() => setAuditModalRecord(null)}
          collectionKey="invoices"
          recordId={auditModalRecord.id}
          recordCode={auditModalRecord.invoiceNo}
          recordTitle={`${auditModalRecord.clientName} (${auditModalRecord.clientGstin})`}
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
          payload={{ type: 'invoice', data: printRecord }}
          onClose={() => setPrintRecord(null)}
        />
      )}

      {reasonModalState && (
        <ActionReasonModal
          isOpen={true}
          mode={reasonModalState.mode}
          recordCode={reasonModalState.record.invoiceNo}
          recordTitle={`${reasonModalState.record.clientName} (${reasonModalState.record.clientGstin})`}
          onClose={() => setReasonModalState(null)}
          onConfirm={async (reason) => {
            if (reasonModalState.mode === 'DELETE') {
              await deleteRecord('invoices', reasonModalState.record.id, reason);
            } else {
              await processApprovalAction(
                'invoices',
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
