import React, { useEffect, useState } from 'react';
import {
  Plus,
  Briefcase,
  Target,
  AlertTriangle,
  CreditCard,
  Trash2,
  Printer,
  Download,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { CrmStage, TenderStatus } from '../types/erp';
import {
  formatInr,
  getCrmLeadStampStatuses,
  getDaysUntilDeadline,
  getTenderStampStatuses,
} from '../utils/erpEngine';
import { exportDocumentToPdf, exportRegisterToPdf } from '../utils/pdfExport';
import { TierStampBadgeStrip } from './TierStampVisuals';
import { ActionReasonModal } from './ActionReasonModal';
import { PrintableDocumentModal, PrintablePayload } from './PrintableDocumentModal';

const CRM_STAGES: CrmStage[] = [
  'Discovery',
  'Proposal Sent',
  'Technical Evaluation',
  'Negotiation',
  'Won',
  'Lost',
];

const TENDER_STATUSES: TenderStatus[] = [
  'Drafting Technical Bid',
  'EMD Paid',
  'Submitted',
  'Under Evaluation',
  'Awarded',
  'Archived',
];

export const CrmTendersModule: React.FC = () => {
  const {
    crmLeads,
    tenders,
    createCrmLead,
    updateCrmLeadStage,
    createTender,
    updateTenderStatus,
    generateEmdVoucherForTender,
    deleteRecord,
    quickCreateIntent,
    setQuickCreateIntent,
    companyProfile,
  } = useErp();

  const [deleteTarget, setDeleteTarget] = useState<{
    collectionKey: 'tenders' | 'crm_leads';
    recordId: string;
    recordCode: string;
    recordTitle: string;
  } | null>(null);
  const [printPayload, setPrintPayload] = useState<PrintablePayload | null>(null);

  const [subView, setSubView] = useState<'tenders' | 'crm'>('tenders');
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [showTenderForm, setShowTenderForm] = useState(false);

  // CRM Lead Form
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [estimatedValue, setEstimatedValue] = useState('');
  const [stage, setStage] = useState<CrmStage>('Discovery');
  const [sector, setSector] = useState('Infrastructure & EPC');
  const [notes, setNotes] = useState('');

  // Tender Form
  const [tenderReferenceNo, setTenderReferenceNo] = useState('');
  const [issuingAuthority, setIssuingAuthority] = useState('');
  const [projectTitle, setProjectTitle] = useState('');
  const [estimatedTenderValue, setEstimatedTenderValue] = useState('');
  const [emdAmount, setEmdAmount] = useState('');
  const [submissionDeadline, setSubmissionDeadline] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5); // Default 5 days out to demonstrate 7-day deadline monitor
    return d.toISOString().slice(0, 10);
  });
  const [tenderStatus, setTenderStatus] = useState<TenderStatus>('Drafting Technical Bid');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (quickCreateIntent === 'new_crm_lead') {
      setSubView('crm');
      setShowLeadForm(true);
      setShowTenderForm(false);
      setQuickCreateIntent(null);
    } else if (quickCreateIntent === 'new_tender') {
      setSubView('tenders');
      setShowTenderForm(true);
      setShowLeadForm(false);
      setQuickCreateIntent(null);
    }
  }, [quickCreateIntent, setQuickCreateIntent]);

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const val = parseFloat(estimatedValue);
    if (!companyName.trim() || !contactPerson.trim() || !Number.isFinite(val) || val < 0) {
      setErrorMsg('Company Name, Contact Person, and valid Estimated Deal Value (₹) are required.');
      return;
    }
    setSubmitting(true);
    try {
      await createCrmLead({
        companyName,
        contactPerson,
        contactPhone,
        contactEmail,
        estimatedValue: val,
        stage,
        sector,
        notes,
      });
      setCompanyName('');
      setContactPerson('');
      setContactPhone('');
      setContactEmail('');
      setEstimatedValue('');
      setNotes('');
      setShowLeadForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to log CRM lead.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTenderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const val = parseFloat(estimatedTenderValue);
    const emd = parseFloat(emdAmount);
    if (
      !tenderReferenceNo.trim() ||
      !issuingAuthority.trim() ||
      !projectTitle.trim() ||
      !Number.isFinite(val) ||
      !Number.isFinite(emd)
    ) {
      setErrorMsg('All Tender fields, Estimated Value (₹), and EMD Amount (₹) are required.');
      return;
    }

    setSubmitting(true);
    try {
      await createTender({
        tenderReferenceNo,
        issuingAuthority,
        projectTitle,
        estimatedTenderValue: val,
        emdAmount: emd,
        submissionDeadline,
        tenderStatus,
      });
      setTenderReferenceNo('');
      setIssuingAuthority('');
      setProjectTitle('');
      setEstimatedTenderValue('');
      setEmdAmount('');
      setShowTenderForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to register Tender.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Sales CRM Pipeline &amp; Government/Enterprise Tender Registry
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Track commercial opportunities (`crm_leads`) and bid deadlines (`tenders`) with automated 7-day alerts and EMD voucher generation.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setSubView('tenders')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subView === 'tenders'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              Tender Registry ({tenders.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('crm')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subView === 'crm'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              CRM Pipeline ({crmLeads.length})
            </button>
          </div>

          {subView === 'tenders' ? (
            <>
              {tenders.length > 0 && (
                <button
                  type="button"
                  onClick={() => void exportRegisterToPdf({ kind: 'tenders', records: tenders }, companyProfile)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Export Register PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowTenderForm((prev) => !prev)}
                className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Tender / RFP</span>
              </button>
            </>
          ) : (
            <>
              {crmLeads.length > 0 && (
                <button
                  type="button"
                  onClick={() => void exportRegisterToPdf({ kind: 'crm_leads', records: crmLeads }, companyProfile)}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Export Register PDF</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowLeadForm((prev) => !prev)}
                className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Log CRM Lead</span>
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {/* TENDERS SUB-VIEW */}
      {subView === 'tenders' && (
        <div className="space-y-5">
          {showTenderForm && (
            <form
              onSubmit={handleTenderSubmit}
              className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-emerald-500/40 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-display font-bold text-emerald-600 dark:text-emerald-400">
                  Register New Government / Enterprise Tender (Firestore: tenders)
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  7-Day Deadline Warning &amp; EMD Voucher Linked
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tender Reference Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={tenderReferenceNo}
                    onChange={(e) => setTenderReferenceNo(e.target.value)}
                    placeholder="ASSAM/PWD/NH-37/2026/09"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Issuing Authority / Department *
                  </label>
                  <input
                    type="text"
                    required
                    value={issuingAuthority}
                    onChange={(e) => setIssuingAuthority(e.target.value)}
                    placeholder="Chief Engineer, PWD (Roads) Assam"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Submission Deadline Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={submissionDeadline}
                    onChange={(e) => setSubmissionDeadline(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Project Title / Scope of Work *
                  </label>
                  <input
                    type="text"
                    required
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="Construction & Industrial Steel Fabrication for Brahmaputra Logistics Park"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Estimated Tender Value (₹) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={estimatedTenderValue}
                    onChange={(e) => setEstimatedTenderValue(e.target.value)}
                    placeholder="15000000"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Required EMD Amount (₹) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={emdAmount}
                    onChange={(e) => setEmdAmount(e.target.value)}
                    placeholder="300000"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-600 dark:text-slate-400">Initial Bid Stage:</label>
                  <select
                    value={tenderStatus}
                    onChange={(e) => setTenderStatus(e.target.value as TenderStatus)}
                    className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {TENDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTenderForm(false)}
                    className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-xs rounded-lg cursor-pointer"
                  >
                    {submitting ? 'Saving Tender...' : 'Register Tender'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {tenders.length === 0 ? (
            <div className="p-12 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 text-center">
              <Target className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto mb-2 opacity-80" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No Active Tenders Registered
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Register government and corporate RFPs to monitor 7-day bid deadlines and generate linked Earnest Money Deposit (`LUIT-PV-XXX`) vouchers.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-3 px-4 text-left">Tender Ref No</th>
                      <th className="py-3 px-4 text-left">Project &amp; Authority</th>
                      <th className="py-3 px-4 text-right">Tender Value (₹)</th>
                      <th className="py-3 px-4 text-right">EMD Amount (₹)</th>
                      <th className="py-3 px-4 text-left">Submission Deadline</th>
                      <th className="py-3 px-4 text-left">Stage</th>
                      <th className="py-3 px-4 text-right">EMD Voucher Integration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {tenders.map((t) => {
                      const daysLeft = getDaysUntilDeadline(t.submissionDeadline);
                      const isUrgent = daysLeft <= 7 && t.tenderStatus !== 'Archived';

                      return (
                        <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-mono font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            {t.tenderReferenceNo}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{t.projectTitle}</div>
                            <div className="text-slate-600 dark:text-slate-400">{t.issuingAuthority}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                            {formatInr(t.estimatedTenderValue)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-600 dark:text-amber-300">
                            {formatInr(t.emdAmount)}
                          </td>
                          <td className="py-3 px-4 font-mono whitespace-nowrap">
                            <div className={isUrgent ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-700 dark:text-slate-300'}>
                              {t.submissionDeadline}
                            </div>
                            {isUrgent && (
                              <div className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-300">
                                <AlertTriangle className="w-3 h-3" />
                                <span>{daysLeft <= 0 ? 'Due Today' : `${daysLeft}d left`}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={t.tenderStatus}
                              onChange={(e) =>
                                updateTenderStatus(t.id, e.target.value as TenderStatus)
                              }
                              aria-label={`Status for tender ${t.tenderReferenceNo}`}
                              className="px-2.5 py-1 bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100"
                            >
                              {TENDER_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            <TierStampBadgeStrip
                              customStamps={getTenderStampStatuses(t.tenderStatus, t.createdByName)}
                            />
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {t.emdVoucherNo ? (
                                <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                                  Linked: {t.emdVoucherNo}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => generateEmdVoucherForTender(t.id, 'NEFT / RTGS')}
                                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-lg text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Generate EMD Voucher</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setPrintPayload({ type: 'tender', data: t })}
                                aria-label={`Preview and print tender ${t.tenderReferenceNo}`}
                                className="px-2 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void exportDocumentToPdf({ type: 'tender', data: t }, companyProfile)}
                                aria-label={`Download PDF for tender ${t.tenderReferenceNo}`}
                                className="px-2 py-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Export PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteTarget({
                                    collectionKey: 'tenders',
                                    recordId: t.id,
                                    recordCode: t.tenderReferenceNo,
                                    recordTitle: `${t.projectTitle} (${t.issuingAuthority})`,
                                  })
                                }
                                title="Delete tender (Mandatory reason required)"
                                className="px-2 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded-lg text-xs inline-flex items-center gap-1 cursor-pointer"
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

      {/* CRM PIPELINE SUB-VIEW */}
      {subView === 'crm' && (
        <div className="space-y-5">
          {showLeadForm && (
            <form
              onSubmit={handleLeadSubmit}
              className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-amber-500/40 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-display font-bold text-amber-600 dark:text-amber-400">
                  Log New Commercial Opportunity (Firestore: crm_leads)
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">B2B &amp; PSU Pipeline</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client / Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Numaligarh Refinery Ltd (NRL)"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Primary Contact Person *
                  </label>
                  <input
                    type="text"
                    required
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    placeholder="Chief Manager (Procurement)"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Estimated Deal Value (₹) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={estimatedValue}
                    onChange={(e) => setEstimatedValue(e.target.value)}
                    placeholder="4500000"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 98640 00000"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="procurement@client.in"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Industry Sector
                  </label>
                  <input
                    type="text"
                    value={sector}
                    onChange={(e) => setSector(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Pipeline Stage
                  </label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as CrmStage)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  >
                    {CRM_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Requirement Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Scope details, technical specifications, and delivery schedule..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLeadForm(false)}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs rounded-lg cursor-pointer"
                >
                  {submitting ? 'Saving Lead...' : 'Save CRM Lead'}
                </button>
              </div>
            </form>
          )}

          {crmLeads.length === 0 ? (
            <div className="p-12 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 text-center">
              <Briefcase className="w-8 h-8 text-amber-500 dark:text-amber-400 mx-auto mb-2 opacity-80" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No CRM Pipeline Leads Logged
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
                Log commercial opportunities to track deal value across Discovery, Proposal Sent, Technical Evaluation, Negotiation, and Won stages.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-3 px-4 text-left">Company &amp; Sector</th>
                      <th className="py-3 px-4 text-left">Contact Person</th>
                      <th className="py-3 px-4 text-left">Notes</th>
                      <th className="py-3 px-4 text-right">Estimated Value (₹)</th>
                      <th className="py-3 px-4 text-left">Pipeline Stage</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {crmLeads.map((lead) => (
                      <tr key={lead.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{lead.companyName}</div>
                          <div className="text-slate-600 dark:text-slate-400">{lead.sector}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800 dark:text-slate-200">{lead.contactPerson}</div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {lead.contactPhone || lead.contactEmail || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-xs truncate">
                          {lead.notes || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400">
                          {formatInr(lead.estimatedValue)}
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={lead.stage}
                            onChange={(e) =>
                              updateCrmLeadStage(lead.id, e.target.value as CrmStage)
                            }
                            aria-label={`Stage for ${lead.companyName}`}
                            className="px-2.5 py-1 bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-xs text-slate-900 dark:text-slate-100"
                          >
                            {CRM_STAGES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                          <TierStampBadgeStrip
                            customStamps={getCrmLeadStampStatuses(lead.stage, lead.createdByName)}
                          />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPrintPayload({ type: 'crm_lead', data: lead })}
                              aria-label={`Preview and print CRM lead ${lead.companyName}`}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void exportDocumentToPdf({ type: 'crm_lead', data: lead }, companyProfile)}
                              aria-label={`Download PDF for CRM lead ${lead.companyName}`}
                              className="px-2 py-1 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 rounded text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Export PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteTarget({
                                  collectionKey: 'crm_leads',
                                  recordId: lead.id,
                                  recordCode: lead.stage,
                                  recordTitle: `${lead.companyName} (${lead.contactPerson})`,
                                })
                              }
                              title="Delete CRM lead (Mandatory reason required)"
                              className="px-2.5 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 rounded text-xs inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {printPayload && (
        <PrintableDocumentModal
          payload={printPayload}
          onClose={() => setPrintPayload(null)}
        />
      )}

      {deleteTarget && (
        <ActionReasonModal
          isOpen={true}
          mode="DELETE"
          recordCode={deleteTarget.recordCode}
          recordTitle={deleteTarget.recordTitle}
          onClose={() => setDeleteTarget(null)}
          onConfirm={async (reason) => {
            await deleteRecord(deleteTarget.collectionKey, deleteTarget.recordId, reason);
          }}
        />
      )}
    </div>
  );
};
