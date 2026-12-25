import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, Send, Download, CheckCircle2, Loader2 } from 'lucide-react';
import {
  amountToIndianWords,
  formatInr,
  getCrmLeadStampStatuses,
  getTenderStampStatuses,
} from '../utils/erpEngine';
import {
  ExportableDocumentPayload,
  exportDocumentToPdf,
  getDocumentDisplayMeta,
} from '../utils/pdfExport';
import {
  formatCompanyContactLine,
  formatCompanyStatutoryLine,
} from '../utils/companyProfile';
import { useErp } from '../context/ErpContext';
import { TierStampSealGrid } from './TierStampVisuals';

export type PrintablePayload = ExportableDocumentPayload;

interface PrintableDocumentModalProps {
  payload: PrintablePayload | null;
  onClose: () => void;
}

export const PrintableDocumentModal: React.FC<PrintableDocumentModalProps> = ({
  payload,
  onClose,
}) => {
  const { companyProfile } = useErp();
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!payload) return;
    document.body.classList.add('lgipl-printing-modal');
    setDownloadSuccess(null);
    setDownloadError(null);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('lgipl-printing-modal');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [payload, onClose]);

  if (!payload) return null;

  const meta = getDocumentDisplayMeta(payload);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setDownloadError(null);
    setDownloadSuccess(null);
    try {
      const filename = await exportDocumentToPdf(payload, companyProfile);
      setDownloadSuccess(`Saved ${filename}`);
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to generate PDF. Try Print instead.'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const isCompactVoucherOrReceipt =
    payload.type === 'voucher' ||
    payload.type === 'receipt' ||
    payload.type === 'tender' ||
    payload.type === 'crm_lead';

  const isForwarded =
    'isForwardedToTopManagement' in payload.data && payload.data.isForwardedToTopManagement;

  const modalContent = (
    <div
      onClick={onClose}
      className="lgipl-print-portal fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Corporate Letterhead PDF Preview — ${meta.code}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          isCompactVoucherOrReceipt ? 'max-w-2xl' : 'max-w-3xl'
        } max-h-[90vh] flex flex-col bg-white text-slate-900 rounded-xl shadow-2xl overflow-hidden border border-slate-300 print-sheet`}
      >
        {/* Sticky Top Action Bar (Always Accessible in Viewport, Hidden in Print) */}
        <div className="no-print shrink-0 px-4 sm:px-5 py-3 bg-[#0F172A] text-slate-100 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs font-mono text-amber-400 truncate max-w-full sm:max-w-[45%]">
            {meta.title} · {meta.code}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPdf}
              className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer border border-slate-700"
            >
              <Printer className="w-3.5 h-3.5 text-amber-400" />
              <span>Print A4</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="px-3 py-1.5 bg-slate-800 hover:bg-red-600 text-slate-100 hover:text-white font-semibold text-xs rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {(downloadSuccess || downloadError) && (
          <div
            className={`no-print shrink-0 px-5 py-2 text-xs flex items-center gap-2 border-b ${
              downloadError
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
            }`}
          >
            {!downloadError && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
            <span className="font-mono">{downloadError || downloadSuccess}</span>
          </div>
        )}

        {/* Scrollable Printable Letterhead Body */}
        <div className="print-sheet-body flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-slate-900">
          {/* Corporate Letterhead Header — Aligned & Crystal Clear */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b-2 border-slate-900">
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-xl border border-slate-300 bg-white p-1 shrink-0 flex items-center justify-center overflow-hidden shadow-2xs">
                <img
                  src="/assets/aistudio/lgipl_logo_cropped.png"
                  alt="LGIPL Official Logo"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <div className="text-lg sm:text-xl font-display font-bold text-slate-950 tracking-tight uppercase">
                  {companyProfile.companyName}
                </div>
                <p className="text-[11px] text-slate-700">
                  Registered Office: {companyProfile.registeredAddress}
                </p>
                <p className="text-[11px] font-mono text-slate-700">
                  {formatCompanyStatutoryLine(companyProfile)}
                </p>
                <p className="text-[11px] font-mono text-slate-600">
                  {formatCompanyContactLine(companyProfile)}
                </p>
              </div>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <div className="text-sm sm:text-base font-display font-bold uppercase tracking-wider text-slate-900">
                {meta.title}
              </div>
              <div className="text-[10px] text-slate-500 font-medium">{meta.subtitle}</div>
              <div className="text-xs font-mono text-slate-700 mt-0.5">
                Doc No: <strong className="text-slate-950">{meta.code}</strong>
              </div>
              <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                Status: <strong>{meta.status}</strong>
              </div>
              {isForwarded && (
                <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-mono font-semibold">
                  <Send className="w-2.5 h-2.5" />
                  <span>
                    Forwarded by{' '}
                    {'forwardedByRole' in payload.data ? payload.data.forwardedByRole : 'MD/Director'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* INVOICE OR QUOTATION VIEW */}
          {(payload.type === 'invoice' || payload.type === 'quotation') && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                <div>
                  <div className="font-semibold text-slate-500 uppercase mb-0.5">
                    {payload.type === 'invoice' ? 'Billed To (Buyer / Recipient)' : 'Addressed To'}
                  </div>
                  <div className="text-sm font-bold text-slate-950">
                    {payload.data.clientName}
                  </div>
                  <div className="text-slate-700 mt-0.5">
                    {payload.data.clientAddress || 'Guwahati, Assam'}
                  </div>
                  <div className="font-mono text-slate-800 mt-0.5">
                    Client GSTIN: {payload.data.clientGstin || 'URP (Unregistered)'}
                  </div>
                </div>
                <div className="sm:text-right space-y-1 font-mono">
                  <div>
                    Date:{' '}
                    <strong>
                      {payload.type === 'invoice'
                        ? payload.data.invoiceDate
                        : payload.data.createdAt.slice(0, 10)}
                    </strong>
                  </div>
                  {payload.type === 'invoice' && payload.data.dueDate && (
                    <div>
                      Due Date: <strong>{payload.data.dueDate}</strong>
                    </div>
                  )}
                  {payload.type === 'invoice' && payload.data.placeOfSupply && (
                    <div>
                      Place of Supply: <strong>{payload.data.placeOfSupply}</strong>
                    </div>
                  )}
                  {payload.type === 'quotation' && (
                    <div>
                      Subject: <strong>{payload.data.subject}</strong>
                    </div>
                  )}
                  <div>
                    Tax Regime:{' '}
                    <strong>
                      {payload.data.taxType === 'INTRA_STATE_CGST_SGST'
                        ? 'Intra-State (CGST + SGST)'
                        : 'Inter-State (IGST)'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-900 text-white border-b border-slate-900">
                      <th className="py-1.5 px-2.5 text-left border-r border-slate-700">#</th>
                      <th className="py-1.5 px-2.5 text-left border-r border-slate-700">
                        Description of Goods / Services
                      </th>
                      <th className="py-1.5 px-2.5 text-left border-r border-slate-700">HSN/SAC</th>
                      <th className="py-1.5 px-2.5 text-right border-r border-slate-700">Qty</th>
                      <th className="py-1.5 px-2.5 text-right border-r border-slate-700">Rate (₹)</th>
                      <th className="py-1.5 px-2.5 text-right border-r border-slate-700">Taxable (₹)</th>
                      <th className="py-1.5 px-2.5 text-right border-r border-slate-700">GST %</th>
                      <th className="py-1.5 px-2.5 text-right">Total (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono">
                    {(payload.data.items || []).map((item, i) => (
                      <tr key={item.id || i} className={i % 2 === 1 ? 'bg-slate-50' : ''}>
                        <td className="py-1.5 px-2.5 border-r border-slate-300">{i + 1}</td>
                        <td className="py-1.5 px-2.5 font-sans font-medium text-slate-900 border-r border-slate-300">
                          {item.description}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-300">{item.hsnSacCode}</td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-300">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-300">
                          {formatInr(item.rate, true)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-300">
                          {formatInr(item.taxableAmount, true)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-300">
                          {item.gstPercent}%
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-semibold text-slate-950">
                          {formatInr(item.totalAmount, true)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Tax Summary & Amount in Words */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-slate-500 block">Amount Chargeable (in words):</span>
                    <strong className="text-slate-900 font-semibold">
                      {amountToIndianWords(payload.data.grandTotal)}
                    </strong>
                  </div>
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono text-[11px] space-y-0.5">
                    <div className="font-sans font-semibold text-slate-800">
                      Corporate Bank Remittance Details:
                    </div>
                    <div>Bank: {companyProfile.bankName}</div>
                    <div>
                      Current A/c No: {companyProfile.bankAccountNo} · IFSC: {companyProfile.ifscCode}
                    </div>
                  </div>
                </div>

                <div className="space-y-1 text-xs font-mono bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Taxable Subtotal:</span>
                    <span>{formatInr(payload.data.subtotal, true)}</span>
                  </div>
                  {payload.data.taxType === 'INTRA_STATE_CGST_SGST' ? (
                    <>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Add: CGST:</span>
                        <span>{formatInr(payload.data.cgstTotal || 0, true)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Add: SGST:</span>
                        <span>{formatInr(payload.data.sgstTotal || 0, true)}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Add: IGST:</span>
                      <span>{formatInr(payload.data.igstTotal || 0, true)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1.5 border-t border-slate-300 text-sm font-bold text-slate-950">
                    <span>Grand Total (INR):</span>
                    <span>{formatInr(payload.data.grandTotal, true)}</span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TALLY PAYMENT VOUCHER (DEBIT) — AUTHENTIC DOUBLE-ENTRY TALLY LAYOUT */}
          {payload.type === 'voucher' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-slate-50 rounded-lg border border-slate-300 font-mono">
                <div>
                  Payment Voucher No: <strong className="text-slate-950">{payload.data.voucherNo}</strong>
                </div>
                <div className="sm:text-right">
                  Voucher Date: <strong className="text-slate-950">{payload.data.voucherDate}</strong>
                </div>
                <div>
                  Paid To: <strong className="font-sans text-slate-950">{payload.data.paidTo}</strong>
                </div>
                <div className="sm:text-right">
                  Mode: <strong>{payload.data.paymentMode}</strong> · Ref: <strong>{payload.data.referenceNo}</strong>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="py-2 px-3 text-left border-r border-slate-700">
                        Particulars (Tally Double-Entry Ledger)
                      </th>
                      <th className="py-2 px-3 text-right border-r border-slate-700 w-32">Debit (Dr.)</th>
                      <th className="py-2 px-3 text-right w-32">Credit (Cr.)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-2.5 px-3 border-r border-slate-300">
                        <div className="font-semibold text-slate-950">
                          Dr. &nbsp;{payload.data.ledgerHead}
                        </div>
                        <div className="text-[11px] text-slate-600 pl-6">
                          Beneficiary / Party: {payload.data.paidTo}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-950 border-r border-slate-300">
                        {formatInr(payload.data.amount, true)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-400">—</td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td className="py-2.5 px-3 border-r border-slate-300">
                        <div className="font-medium text-slate-900 pl-3">
                          To &nbsp;{payload.data.paymentMode} Settlement A/c
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 pl-8">
                          UTR / Cheque Ref: {payload.data.referenceNo}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-400 border-r border-slate-300">—</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-950">
                        {formatInr(payload.data.amount, true)}
                      </td>
                    </tr>
                    <tr className="bg-slate-100 font-bold">
                      <td className="py-2 px-3 border-r border-slate-300 text-slate-900">
                        TOTAL BALANCED VOUCHER VALUE
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-950 border-r border-slate-300">
                        {formatInr(payload.data.amount, true)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-950">
                        {formatInr(payload.data.amount, true)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                <div>
                  <span className="text-slate-500">Amount (in words): </span>
                  <strong className="text-slate-950">{amountToIndianWords(payload.data.amount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Tally Narration: </span>
                  <span className="text-slate-800">{payload.data.narration}</span>
                </div>
              </div>
            </div>
          )}

          {/* OFFICIAL MONEY RECEIPT (CREDIT) VIEW */}
          {payload.type === 'receipt' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-slate-50 rounded-lg border border-slate-300 font-mono">
                <div>
                  Receipt No: <strong className="text-emerald-800">{payload.data.receiptNo}</strong>
                </div>
                <div className="sm:text-right">
                  Receipt Date: <strong className="text-slate-950">{payload.data.receiptDate}</strong>
                </div>
              </div>

              <div className="p-4 bg-white rounded-lg border border-slate-300 space-y-3">
                <p className="text-sm leading-relaxed text-slate-900">
                  Received with thanks from{' '}
                  <strong className="underline">{payload.data.receivedFrom}</strong> a sum of{' '}
                  <strong className="font-mono text-emerald-800">
                    {formatInr(payload.data.amount, true)}
                  </strong>{' '}
                  (<em>{amountToIndianWords(payload.data.amount)}</em>) via{' '}
                  <strong>{payload.data.paymentMode}</strong> (Reference:{' '}
                  <span className="font-mono">{payload.data.reference}</span>) credited towards{' '}
                  <strong>{payload.data.creditLedger}</strong>.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200 font-mono text-[11px]">
                  <div>Credit Ledger: {payload.data.creditLedger}</div>
                  <div className="sm:text-right font-bold text-sm text-emerald-800">
                    Sum Credited: {formatInr(payload.data.amount, true)}
                  </div>
                </div>

                {payload.data.narration && (
                  <p className="text-xs text-slate-600 pt-1">
                    <strong>Narration / Remarks:</strong> {payload.data.narration}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* MONTHLY SALARY & PAYROLL SHEET VIEW */}
          {payload.type === 'payroll' && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200 font-mono">
                <div>
                  Payroll Month: <strong>{payload.data.monthYear}</strong>
                </div>
                <div>
                  Active Headcount: <strong>{payload.data.employeeCount} Employee(s)</strong>
                </div>
                <div className="sm:text-right">
                  Net Payout: <strong>{formatInr(payload.data.totalNetPayout, true)}</strong>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse border border-slate-300">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="py-1.5 px-2.5 text-left border-r border-slate-700">Emp Code</th>
                      <th className="py-1.5 px-2.5 text-left border-r border-slate-700">
                        Employee &amp; Designation
                      </th>
                      <th className="py-1.5 px-2.5 text-right border-r border-slate-700">
                        Gross Earnings (₹)
                      </th>
                      <th className="py-1.5 px-2.5 text-right border-r border-slate-700">
                        PF + PT Ded. (₹)
                      </th>
                      <th className="py-1.5 px-2.5 text-right">Net Payout (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono">
                    {(payload.data.entries || []).map((row, idx) => (
                      <tr key={row.userId} className={idx % 2 === 1 ? 'bg-slate-50' : ''}>
                        <td className="py-1.5 px-2.5 border-r border-slate-300">{row.employeeCode}</td>
                        <td className="py-1.5 px-2.5 font-sans border-r border-slate-300">
                          <strong>{row.fullName}</strong> · {row.designation}
                        </td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-300">
                          {formatInr(row.grossEarnings)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-300">
                          {formatInr(row.totalDeductions)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-semibold text-slate-950">
                          {formatInr(row.netPayout)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                Net Disbursable Salary in Words:{' '}
                <strong>{amountToIndianWords(payload.data.totalNetPayout)}</strong>
              </div>
            </div>
          )}

          {/* TENDER / RFP DOSSIER VIEW */}
          {payload.type === 'tender' && (
            <table className="w-full text-xs border-collapse border border-slate-300">
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 w-48 border-r border-slate-300">
                    Tender Reference No
                  </th>
                  <td className="py-2 px-3 font-mono font-bold">{payload.data.tenderReferenceNo}</td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Project Title
                  </th>
                  <td className="py-2 px-3 font-semibold">{payload.data.projectTitle}</td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Issuing Authority
                  </th>
                  <td className="py-2 px-3">{payload.data.issuingAuthority}</td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Estimated Tender Value
                  </th>
                  <td className="py-2 px-3 font-mono font-bold">
                    {formatInr(payload.data.estimatedTenderValue, true)} (
                    {amountToIndianWords(payload.data.estimatedTenderValue)})
                  </td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Required EMD Amount
                  </th>
                  <td className="py-2 px-3 font-mono">
                    {formatInr(payload.data.emdAmount, true)} (Linked Voucher:{' '}
                    {payload.data.emdVoucherNo || 'Not Generated'})
                  </td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Submission Deadline
                  </th>
                  <td className="py-2 px-3 font-mono">{payload.data.submissionDeadline}</td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Current Bid Stage
                  </th>
                  <td className="py-2 px-3 font-semibold">{payload.data.tenderStatus}</td>
                </tr>
              </tbody>
            </table>
          )}

          {/* CRM COMMERCIAL LEAD BRIEF VIEW */}
          {payload.type === 'crm_lead' && (
            <table className="w-full text-xs border-collapse border border-slate-300">
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 w-48 border-r border-slate-300">
                    Client / Company
                  </th>
                  <td className="py-2 px-3 font-bold">{payload.data.companyName}</td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Industry Sector
                  </th>
                  <td className="py-2 px-3">{payload.data.sector}</td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Contact Person
                  </th>
                  <td className="py-2 px-3">
                    {payload.data.contactPerson} · {payload.data.contactPhone || '—'} ·{' '}
                    {payload.data.contactEmail || '—'}
                  </td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Estimated Deal Value
                  </th>
                  <td className="py-2 px-3 font-mono font-bold">
                    {formatInr(payload.data.estimatedValue, true)} (
                    {amountToIndianWords(payload.data.estimatedValue)})
                  </td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Pipeline Stage
                  </th>
                  <td className="py-2 px-3 font-semibold">{payload.data.stage}</td>
                </tr>
                <tr>
                  <th className="py-2 px-3 text-left bg-slate-100 border-r border-slate-300">
                    Requirement Notes
                  </th>
                  <td className="py-2 px-3">{payload.data.notes || '—'}</td>
                </tr>
              </tbody>
            </table>
          )}

          {/* SIGNATORY & OFFICIAL RUBBER STAMP BLOCK (ONLY STAMP, SIGNED NAME, AND DESIGNATION) */}
          <div className="pt-2">
            {payload.type === 'tender' ? (
              <TierStampSealGrid
                status="FINAL APPROVED & ACTIVE"
                currentTier={5}
                customStamps={getTenderStampStatuses(
                  payload.data.tenderStatus,
                  payload.data.createdByName
                )}
                variant="print"
              />
            ) : payload.type === 'crm_lead' ? (
              <TierStampSealGrid
                status="FINAL APPROVED & ACTIVE"
                currentTier={5}
                customStamps={getCrmLeadStampStatuses(
                  payload.data.stage,
                  payload.data.createdByName
                )}
                variant="print"
              />
            ) : (
              <TierStampSealGrid
                status={payload.data.status}
                currentTier={payload.data.currentTier}
                history={payload.data.approval_history}
                createdByName={payload.data.createdByName}
                variant="print"
              />
            )}
          </div>

          {/* Official Corporate Footer Line */}
          <div className="pt-2 border-t border-slate-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="font-semibold text-slate-800">
              For {companyProfile.companyName} · {companyProfile.cityState}
            </div>
            <div className="font-mono">{meta.status}</div>
          </div>
        </div>

        {/* Sticky Bottom Close Bar (Hidden in Print) */}
        <div className="no-print shrink-0 px-5 py-2.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-mono">
            Press ESC or click outside to close preview
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Close Preview
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
