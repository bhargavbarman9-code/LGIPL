import React, { useEffect, useState } from 'react';
import {
  Building2,
  ShieldAlert,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Landmark,
  FileBadge2,
  Phone,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { CompanyCustomItem, CompanyProfile } from '../types/erp';
import {
  DEFAULT_COMPANY_PROFILE,
  formatCompanyContactLine,
  formatCompanyFooterLine,
  formatCompanyStatutoryLine,
  MAX_CUSTOM_COMPANY_ITEMS,
} from '../utils/companyProfile';
import { OFFICIAL_LGIPL_LOGO_SRC } from './LoginGateway';

const QUICK_CUSTOM_PRESETS: { label: string; placeholder: string }[] = [
  { label: 'MSME / Udyam', placeholder: 'UDYAM-AS-03-0000000' },
  { label: 'Trade License', placeholder: 'GMC/TL/2026/00000' },
  { label: 'IEC Code', placeholder: 'AABCL2026A' },
  { label: 'ISO Certified', placeholder: 'ISO 9001:2015' },
  { label: 'Branch Office', placeholder: 'Dispur, Guwahati - 781006' },
];

export const CompanySettingsModule: React.FC = () => {
  const { currentUser, companyProfile, updateCompanyProfile } = useErp();

  const [draft, setDraft] = useState<CompanyProfile>(companyProfile);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Sync draft when remote companyProfile updates (unless user has unsaved edits)
  useEffect(() => {
    if (!hasUnsavedChanges) {
      setDraft(companyProfile);
    }
  }, [companyProfile, hasUnsavedChanges]);

  // Strict RBAC Gate: ONLY Admin Chairman may view or edit Company Settings
  if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
    return (
      <div className="max-w-xl mx-auto mt-10 p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-red-200 dark:border-red-900/60 shadow-sm text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-full bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400" />
        </div>
        <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
          Restricted Access — Admin Chairman Only
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Editing registered corporate address, GSTIN, CIN, PAN, bank remittance details, and
          statutory footer items is exclusively reserved for the{' '}
          <strong className="text-slate-900 dark:text-slate-200">Admin Chairman</strong>.
        </p>
      </div>
    );
  }

  const updateField = <K extends keyof CompanyProfile>(field: K, value: CompanyProfile[K]) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setHasUnsavedChanges(true);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleAddCustomItem = (presetLabel = '') => {
    const items = draft.customItems || [];
    if (items.length >= MAX_CUSTOM_COMPANY_ITEMS) {
      setErrorMsg(`Maximum of ${MAX_CUSTOM_COMPANY_ITEMS} custom company items reached.`);
      return;
    }
    const newItem: CompanyCustomItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: presetLabel,
      value: '',
      showInFooter: true,
      showInDocuments: true,
    };
    updateField('customItems', [...items, newItem]);
  };

  const handleUpdateCustomItem = (
    id: string,
    patch: Partial<Pick<CompanyCustomItem, 'label' | 'value' | 'showInFooter' | 'showInDocuments'>>
  ) => {
    const nextItems = (draft.customItems || []).map((item) =>
      item.id === id ? { ...item, ...patch } : item
    );
    updateField('customItems', nextItems);
  };

  const handleDeleteCustomItem = (id: string) => {
    const nextItems = (draft.customItems || []).filter((item) => item.id !== id);
    updateField('customItems', nextItems);
  };

  const handleResetToDefaults = () => {
    setDraft({
      ...DEFAULT_COMPANY_PROFILE,
      customItems: [],
    });
    setHasUnsavedChanges(true);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const saved = await updateCompanyProfile(draft);
      setDraft(saved);
      setHasUnsavedChanges(false);
      setSuccessMsg(
        'Company details saved and synced across the ERP footer, Login Gateway, GST Invoices, Tally Vouchers, and all PDF exports.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save company settings.');
    } finally {
      setSaving(false);
    }
  };

  const customItems = draft.customItems || [];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-amber-600 dark:text-amber-400 mb-1">
            <Building2 className="w-3.5 h-3.5" />
            <span>ADMIN CHAIRMAN EXCLUSIVE GOVERNANCE</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
            Company Profile &amp; Statutory Settings
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Manage registered address, GSTIN, CIN, PAN, contact numbers, corporate bank account, and
            custom statutory items displayed on all invoices, vouchers, receipts, PDFs, and footers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetToDefaults}
            disabled={saving}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to LGIPL Defaults</span>
          </button>
          <button
            type="submit"
            form="company-settings-form"
            disabled={saving}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shadow-xs"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{saving ? 'Saving Profile...' : 'Save Company Profile'}</span>
          </button>
        </div>
      </div>

      {/* Status Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200 flex items-center gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Live Corporate Letterhead & Footer Preview */}
      <section className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#0F172A]/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Live Letterhead &amp; ERP Footer Preview</span>
          </div>
          {hasUnsavedChanges && (
            <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 font-semibold">
              Unsaved changes
            </span>
          )}
        </div>

        <div className="p-4 sm:p-5 bg-white text-slate-900 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 pb-3 border-b-2 border-slate-900">
            <div className="w-14 h-14 rounded-xl border border-slate-300 bg-white p-1 shrink-0 flex items-center justify-center">
              <img
                src={OFFICIAL_LGIPL_LOGO_SRC}
                alt="Company Emblem Preview"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-base sm:text-lg font-display font-bold text-slate-950 tracking-tight uppercase">
                {draft.companyName || 'Company Legal Name'}
              </div>
              <p className="text-[11px] text-slate-700">
                Registered Office: {draft.registeredAddress || 'Registered Address'}
              </p>
              <p className="text-[11px] font-mono text-slate-700 break-words">
                {formatCompanyStatutoryLine(draft)}
              </p>
              <p className="text-[11px] font-mono text-slate-600 break-words">
                {formatCompanyContactLine(draft)}
              </p>
            </div>
          </div>

          <div className="pt-1 text-[11px] font-mono text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 break-words">
            <span className="font-sans font-semibold text-slate-700 mr-1.5">Footer Bar:</span>
            {formatCompanyFooterLine(draft)}
          </div>
        </div>
      </section>

      {/* Main Company Settings Form */}
      <form id="company-settings-form" onSubmit={handleSave} className="space-y-6">
        {/* Section 1: Corporate Identity & Registered Office */}
        <section className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <Building2 className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              1. Corporate Identity &amp; Registered Office Address
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="company-legal-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Company Legal Name *
              </label>
              <input
                id="company-legal-name"
                type="text"
                required
                maxLength={160}
                value={draft.companyName}
                onChange={(e) => updateField('companyName', e.target.value)}
                placeholder="Luit Global Industries Private Limited"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="company-short-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Sidebar Brand Title
              </label>
              <input
                id="company-short-name"
                type="text"
                maxLength={60}
                value={draft.shortName}
                onChange={(e) => updateField('shortName', e.target.value)}
                placeholder="LUIT GLOBAL ERP"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="company-registered-address"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Registered Office Address *
              </label>
              <input
                id="company-registered-address"
                type="text"
                required
                maxLength={300}
                value={draft.registeredAddress}
                onChange={(e) => updateField('registeredAddress', e.target.value)}
                placeholder="GS Road, Guwahati, Assam - 781005"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="company-city-state"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                City &amp; State (Header / Signatory Footer)
              </label>
              <input
                id="company-city-state"
                type="text"
                maxLength={80}
                value={draft.cityState}
                onChange={(e) => updateField('cityState', e.target.value)}
                placeholder="Guwahati, Assam"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </section>

        {/* Section 2: Statutory Registrations (CIN, GSTIN, PAN, TAN) */}
        <section className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <FileBadge2 className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              2. Statutory Registrations (CIN, GSTIN, PAN &amp; TAN)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="company-cin"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                CIN Number *
              </label>
              <input
                id="company-cin"
                type="text"
                required
                maxLength={40}
                value={draft.cin}
                onChange={(e) => updateField('cin', e.target.value.toUpperCase())}
                placeholder="U03221AS2026PTC030401"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="company-gstin"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                GSTIN *
              </label>
              <input
                id="company-gstin"
                type="text"
                required
                maxLength={25}
                value={draft.gstin}
                onChange={(e) => updateField('gstin', e.target.value.toUpperCase())}
                placeholder="18AABCL2026A1Z5"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="company-pan"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Company PAN *
              </label>
              <input
                id="company-pan"
                type="text"
                required
                maxLength={20}
                value={draft.pan}
                onChange={(e) => updateField('pan', e.target.value.toUpperCase())}
                placeholder="AABCL2026A"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="company-tan"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                TAN (Optional)
              </label>
              <input
                id="company-tan"
                type="text"
                maxLength={20}
                value={draft.tan || ''}
                onChange={(e) => updateField('tan', e.target.value.toUpperCase())}
                placeholder="SHLL01234A"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Contact Details & Corporate Bank Remittance */}
        <section className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 p-5 space-y-5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <Phone className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              3. Official Contact &amp; Corporate Bank Remittance
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="company-contact-numbers"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Contact Number(s) *
              </label>
              <input
                id="company-contact-numbers"
                type="text"
                required
                maxLength={80}
                value={draft.contactNumbers}
                onChange={(e) => updateField('contactNumbers', e.target.value)}
                placeholder="9531289572 / 8753982598"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="company-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Official Email *
              </label>
              <input
                id="company-email"
                type="email"
                required
                maxLength={120}
                value={draft.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="lgipl@outlook.com"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label
                htmlFor="company-website"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Website (Optional)
              </label>
              <input
                id="company-website"
                type="text"
                maxLength={120}
                value={draft.website || ''}
                onChange={(e) => updateField('website', e.target.value)}
                placeholder="www.luitglobal.com"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
              <Landmark className="w-3.5 h-3.5 text-amber-500" />
              <span>Bank Account Details (Printed on GST Invoices &amp; Quotations)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="company-bank-name"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Bank Name &amp; Branch *
                </label>
                <input
                  id="company-bank-name"
                  type="text"
                  required
                  maxLength={140}
                  value={draft.bankName}
                  onChange={(e) => updateField('bankName', e.target.value)}
                  placeholder="State Bank of India, Guwahati Main Branch"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label
                  htmlFor="company-bank-account"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Current Account Number *
                </label>
                <input
                  id="company-bank-account"
                  type="text"
                  required
                  maxLength={40}
                  value={draft.bankAccountNo}
                  onChange={(e) => updateField('bankAccountNo', e.target.value)}
                  placeholder="30984125789"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label
                  htmlFor="company-ifsc"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  IFSC Code *
                </label>
                <input
                  id="company-ifsc"
                  type="text"
                  required
                  maxLength={20}
                  value={draft.ifscCode}
                  onChange={(e) => updateField('ifscCode', e.target.value.toUpperCase())}
                  placeholder="SBIN0000078"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Custom Statutory, License & Footer Items (Add / Edit / Delete) */}
        <section className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                4. Additional Company Items (MSME, Trade License, IEC, Branch, etc.)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Add, edit, or delete custom items ({customItems.length} / {MAX_CUSTOM_COMPANY_ITEMS}{' '}
                used). Choose whether each item appears in the ERP Footer and/or on PDFs &amp;
                Invoices.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleAddCustomItem('')}
              disabled={customItems.length >= MAX_CUSTOM_COMPANY_ITEMS}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Custom Item</span>
            </button>
          </div>

          {/* Quick-Add Preset Row */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Quick add:</span>
            {QUICK_CUSTOM_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={customItems.length >= MAX_CUSTOM_COMPANY_ITEMS}
                onClick={() => handleAddCustomItem(preset.label)}
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-amber-50 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400 text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-40"
              >
                + {preset.label}
              </button>
            ))}
          </div>

          {customItems.length === 0 ? (
            <div className="p-6 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
              No extra company items added yet. Click <strong>Add Custom Item</strong> or select a
              quick preset above to include MSME/Udyam, Trade License, IEC Code, or Branch details.
            </div>
          ) : (
            <div className="space-y-3">
              {customItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F172A]/80 border border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-3 items-end"
                >
                  <div className="lg:col-span-3">
                    <label
                      htmlFor={`custom-item-label-${item.id}`}
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Item #{idx + 1} Label *
                    </label>
                    <input
                      id={`custom-item-label-${item.id}`}
                      type="text"
                      maxLength={50}
                      value={item.label}
                      onChange={(e) => handleUpdateCustomItem(item.id, { label: e.target.value })}
                      placeholder="e.g., MSME / Udyam"
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-[#1E293B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="lg:col-span-4">
                    <label
                      htmlFor={`custom-item-value-${item.id}`}
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Value *
                    </label>
                    <input
                      id={`custom-item-value-${item.id}`}
                      type="text"
                      maxLength={140}
                      value={item.value}
                      onChange={(e) => handleUpdateCustomItem(item.id, { value: e.target.value })}
                      placeholder="e.g., UDYAM-AS-03-0099112"
                      className="w-full px-3 py-1.5 text-xs font-mono bg-white dark:bg-[#1E293B] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="lg:col-span-4 flex flex-wrap items-center gap-4 pb-1">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.showInFooter}
                        onChange={(e) =>
                          handleUpdateCustomItem(item.id, { showInFooter: e.target.checked })
                        }
                        className="rounded border-slate-300 dark:border-slate-600 text-amber-500 focus:ring-amber-500"
                      />
                      <span>Show in Footer</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.showInDocuments}
                        onChange={(e) =>
                          handleUpdateCustomItem(item.id, { showInDocuments: e.target.checked })
                        }
                        className="rounded border-slate-300 dark:border-slate-600 text-amber-500 focus:ring-amber-500"
                      />
                      <span>Show on PDFs</span>
                    </label>
                  </div>

                  <div className="lg:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomItem(item.id)}
                      aria-label={`Delete custom item ${item.label || idx + 1}`}
                      className="p-2 text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom Submit Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {companyProfile.updatedAt
              ? `Last saved: ${new Date(companyProfile.updatedAt).toLocaleString('en-IN')}${
                  companyProfile.updatedBy ? ` by ${companyProfile.updatedBy}` : ''
                }`
              : 'Using default LGIPL statutory profile'}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving to Cloud...' : 'Save Company Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
