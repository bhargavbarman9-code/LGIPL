import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Camera,
  Crop,
  IdCard,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  CardDisplayConfig,
  CardFieldVisibilityKey,
  CompanyProfile,
  ErpUser,
} from '../types/erp';
import { getUserTierNumber } from '../utils/erpEngine';
import {
  DEFAULT_CARD_FIELD_VISIBILITY,
  normalizeCardDisplayConfig,
  validateCompanyProfile,
} from '../utils/companyProfile';
import { validateAdminUserEdit } from '../utils/userManagement';
import { BLOOD_GROUP_OPTIONS } from '../utils/employeeQr';
import { readImageFileAsDataUrl } from '../utils/imageCrop';
import { PhotoCropModal } from './PhotoCropModal';

export interface AdminCardEditorModalProps {
  isOpen: boolean;
  user: ErpUser | null;
  allUsers: ErpUser[];
  companyProfile: CompanyProfile;
  onClose: () => void;
  onSaveBoth: (payload: {
    companyUpdates: Partial<CompanyProfile>;
    userId: string;
    userUpdates: Partial<ErpUser>;
  }) => Promise<void>;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

const CardFieldToggles: React.FC<{
  fieldKey: CardFieldVisibilityKey;
  fieldLabel: string;
  config: CardDisplayConfig;
  onToggle: (card: 'icard' | 'visitingCard', key: CardFieldVisibilityKey) => void;
}> = ({ fieldKey, fieldLabel, config, onToggle }) => {
  const showIcard = config.icard[fieldKey];
  const showVisiting = config.visitingCard[fieldKey];

  return (
    <div className="inline-flex items-center gap-1.5 shrink-0">
      <label
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono cursor-pointer select-none transition-colors ${
          showIcard
            ? 'bg-[#0B1F4B]/10 dark:bg-[#0B1F4B]/80 border-[#0B1F4B]/40 dark:border-amber-400/50 text-[#0B1F4B] dark:text-amber-300 font-semibold'
            : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500 line-through'
        }`}
        title={showIcard ? `Shown on I-Card — click to remove` : `Removed from I-Card — click to add`}
      >
        <input
          type="checkbox"
          checked={showIcard}
          onChange={() => onToggle('icard', fieldKey)}
          aria-label={`Show ${fieldLabel} on I-Card`}
          className="w-3 h-3 accent-[#0B1F4B] dark:accent-amber-400 cursor-pointer"
        />
        <span>I-Card</span>
      </label>
      <label
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono cursor-pointer select-none transition-colors ${
          showVisiting
            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400/60 dark:border-emerald-600/60 text-emerald-800 dark:text-emerald-300 font-semibold'
            : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500 line-through'
        }`}
        title={
          showVisiting
            ? `Shown on Visiting Card — click to remove`
            : `Removed from Visiting Card — click to add`
        }
      >
        <input
          type="checkbox"
          checked={showVisiting}
          onChange={() => onToggle('visitingCard', fieldKey)}
          aria-label={`Show ${fieldLabel} on Visiting Card`}
          className="w-3 h-3 accent-emerald-600 dark:accent-emerald-400 cursor-pointer"
        />
        <span>Visiting</span>
      </label>
    </div>
  );
};

export const AdminCardEditorModal: React.FC<AdminCardEditorModalProps> = ({
  isOpen,
  user,
  allUsers,
  companyProfile,
  onClose,
  onSaveBoth,
}) => {
  const isMaster = user?.employeeCode === 'LUIT-EMP-001';

  // Company & Statutory fields (printed on BOTH I-Card & Visiting Card)
  const [companyName, setCompanyName] = useState('');
  const [registeredAddress, setRegisteredAddress] = useState('');
  const [cityState, setCityState] = useState('');
  const [cin, setCin] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [contactNumbers, setContactNumbers] = useState('');
  const [companyEmail, setCompanyEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [cardDisplayConfig, setCardDisplayConfig] = useState<CardDisplayConfig>(() =>
    normalizeCardDisplayConfig(companyProfile.cardDisplayConfig)
  );

  // Employee Cardholder fields (printed on BOTH I-Card & Visiting Card)
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [roleTierNumber, setRoleTierNumber] = useState('');
  const [roleTier, setRoleTier] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [phone, setPhone] = useState('');
  const [employeeEmail, setEmployeeEmail] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'SUSPENDED'>('ACTIVE');
  const [avatarUrl, setAvatarUrl] = useState('');

  const [cropSource, setCropSource] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    setCompanyName(companyProfile.companyName || '');
    setRegisteredAddress(companyProfile.registeredAddress || '');
    setCityState(companyProfile.cityState || '');
    setCin(companyProfile.cin || '');
    setGstin(companyProfile.gstin || '');
    setPan(companyProfile.pan || '');
    setContactNumbers(companyProfile.contactNumbers || '');
    setCompanyEmail(companyProfile.email || '');
    setWebsite(companyProfile.website || '');
    setCardDisplayConfig(normalizeCardDisplayConfig(companyProfile.cardDisplayConfig));

    setFullName(user.fullName || '');
    setDesignation(user.designation || '');
    setEmployeeCode(user.employeeCode || '');
    setRoleTierNumber(String(getUserTierNumber(user)));
    setRoleTier(user.roleTier || '');
    setBloodGroup(user.bloodGroup || '');
    setPhone(user.phone || '');
    setEmployeeEmail(user.email || '');
    setResidentialAddress(user.residentialAddress || '');
    setStatus(user.status);
    setAvatarUrl(user.avatarUrl || '');
    setCropSource(null);
    setErrorMsg(null);
  }, [isOpen, user, companyProfile]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !cropSource) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, cropSource, onClose]);

  if (!isOpen || !user) return null;

  const handleToggleCardField = (
    card: 'icard' | 'visitingCard',
    key: CardFieldVisibilityKey
  ) => {
    setCardDisplayConfig((prev) => ({
      ...prev,
      [card]: {
        ...prev[card],
        [key]: !prev[card][key],
      },
    }));
  };

  const handleShowAllOnBoth = () => {
    setCardDisplayConfig({
      icard: { ...DEFAULT_CARD_FIELD_VISIBILITY },
      visitingCard: { ...DEFAULT_CARD_FIELD_VISIBILITY },
    });
  };

  const handleHideStatutory = (card: 'icard' | 'visitingCard') => {
    setCardDisplayConfig((prev) => ({
      ...prev,
      [card]: {
        ...prev[card],
        showCin: false,
        showGstin: false,
        showPan: false,
      },
    }));
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      setCropSource(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load image file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const companyCheck = validateCompanyProfile({
      ...companyProfile,
      companyName,
      registeredAddress,
      cityState,
      cin,
      gstin,
      pan,
      contactNumbers,
      email: companyEmail,
      website,
      cardDisplayConfig,
    });
    if (!companyCheck.ok) {
      setErrorMsg(`Company Details: ${companyCheck.error}`);
      return;
    }

    const userCheck = validateAdminUserEdit(user, allUsers, {
      employeeCode,
      fullName,
      loginId: user.loginId,
      email: employeeEmail,
      phone,
      bloodGroup,
      residentialAddress,
      designation,
      department: '',
      roleTier,
      roleTierNumber: Number(roleTierNumber),
      status,
      assignedPassword: user.assignedPassword || '',
      basicSalary: user.basicSalary,
      hra: user.hra,
      allowances: user.allowances,
      pfDeduction: user.pfDeduction,
      professionalTax: user.professionalTax,
      bankName: user.bankName || '',
      bankAccountNo: user.bankAccountNo || '',
      ifscCode: user.ifscCode || '',
      avatarUrl,
    });
    if (!userCheck.ok) {
      setErrorMsg(`Employee Card Details: ${userCheck.error}`);
      return;
    }

    setSaving(true);
    try {
      const s = userCheck.sanitized;
      await onSaveBoth({
        companyUpdates: {
          ...companyProfile,
          companyName: companyCheck.sanitized.companyName,
          registeredAddress: companyCheck.sanitized.registeredAddress,
          cityState: companyCheck.sanitized.cityState,
          cin: companyCheck.sanitized.cin,
          gstin: companyCheck.sanitized.gstin,
          pan: companyCheck.sanitized.pan,
          contactNumbers: companyCheck.sanitized.contactNumbers,
          email: companyCheck.sanitized.email,
          website: companyCheck.sanitized.website,
          cardDisplayConfig: companyCheck.sanitized.cardDisplayConfig,
        },
        userId: user.id,
        userUpdates: {
          employeeCode: s.employeeCode,
          fullName: s.fullName,
          designation: s.designation,
          department: '',
          roleTier: s.roleTier,
          roleTierNumber: s.roleTierNumber,
          status: s.status,
          email: s.email,
          phone: s.phone,
          bloodGroup: s.bloodGroup,
          residentialAddress: s.residentialAddress,
          avatarUrl: s.avatarUrl,
        },
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save card details.');
    } finally {
      setSaving(false);
    }
  };

  const modalContent = (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-card-editor-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && !saving && !cropSource) onClose();
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden my-auto"
        >
          {/* Sticky Header */}
          <div className="px-5 py-4 bg-[#0B1F4B] text-white border-b-2 border-amber-500 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
                <IdCard className="w-4 h-4 text-amber-300" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
                  Admin Chairman Master Card Editor · Syncs Both I-Card &amp; Visiting Card
                </div>
                <h2
                  id="admin-card-editor-title"
                  className="text-sm sm:text-base font-display font-bold truncate flex items-center gap-1.5"
                >
                  <span>Edit I-Card &amp; Visiting Card Details ({user.fullName})</span>
                  {isMaster && <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Close card editor modal"
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200"
                >
                  {errorMsg}
                </div>
              )}

              {/* Section 1: Company Name, Address, CIN, GSTIN, PAN & Corporate Contact */}
              <div className="space-y-3.5" data-testid="card-company-visibility-section">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#0B1F4B] dark:text-amber-400 shrink-0" />
                    <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      1. Company &amp; Statutory Details — Add / Remove on I-Card &amp; Visiting Card
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleShowAllOnBoth}
                      className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Add All to Both
                    </button>
                    <button
                      type="button"
                      onClick={() => handleHideStatutory('icard')}
                      className="px-2.5 py-1 rounded-md bg-[#0B1F4B]/10 hover:bg-[#0B1F4B]/20 dark:bg-[#0B1F4B]/70 dark:hover:bg-[#0B1F4B] border border-[#0B1F4B]/30 dark:border-amber-400/40 text-[10px] font-mono font-semibold text-[#0B1F4B] dark:text-amber-300 cursor-pointer"
                    >
                      Hide CIN/GST/PAN (I-Card)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleHideStatutory('visitingCard')}
                      className="px-2.5 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 border border-emerald-400/50 dark:border-emerald-700 text-[10px] font-mono font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer"
                    >
                      Hide CIN/GST/PAN (Visiting)
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Check or uncheck <strong className="text-[#0B1F4B] dark:text-amber-300">I-Card</strong> and{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">Visiting</strong> beside any field below to independently add or remove it from your Employee I-Card and Visiting Card (previews &amp; exported PDFs).
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-company-name"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Company Legal Name *
                      </label>
                      <CardFieldToggles
                        fieldKey="showCompanyName"
                        fieldLabel="Company Legal Name"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-company-name"
                      type="text"
                      required
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-city-state"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        City &amp; State
                      </label>
                      <CardFieldToggles
                        fieldKey="showCityState"
                        fieldLabel="City & State"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-city-state"
                      type="text"
                      value={cityState}
                      onChange={(e) => setCityState(e.target.value)}
                      placeholder="Guwahati, Assam"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-cin"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        CIN Number *
                      </label>
                      <CardFieldToggles
                        fieldKey="showCin"
                        fieldLabel="CIN Number"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-cin"
                      type="text"
                      required
                      value={cin}
                      onChange={(e) => setCin(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-company-address"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Registered Corporate Address *
                      </label>
                      <CardFieldToggles
                        fieldKey="showRegisteredAddress"
                        fieldLabel="Registered Corporate Address"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-company-address"
                      type="text"
                      required
                      value={registeredAddress}
                      onChange={(e) => setRegisteredAddress(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-gstin"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        GSTIN Number *
                      </label>
                      <CardFieldToggles
                        fieldKey="showGstin"
                        fieldLabel="GSTIN Number"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-gstin"
                      type="text"
                      required
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-pan"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        PAN Number *
                      </label>
                      <CardFieldToggles
                        fieldKey="showPan"
                        fieldLabel="PAN Number"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-pan"
                      type="text"
                      required
                      value={pan}
                      onChange={(e) => setPan(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-company-phone"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Company Contact Numbers *
                      </label>
                      <CardFieldToggles
                        fieldKey="showContactNumbers"
                        fieldLabel="Company Contact Numbers"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-company-phone"
                      type="text"
                      required
                      value={contactNumbers}
                      onChange={(e) => setContactNumbers(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-company-email"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Company Email *
                      </label>
                      <CardFieldToggles
                        fieldKey="showEmail"
                        fieldLabel="Company Email"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-company-email"
                      type="email"
                      required
                      value={companyEmail}
                      onChange={(e) => setCompanyEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="card-edit-company-website"
                        className="text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Company Website (Optional)
                      </label>
                      <CardFieldToggles
                        fieldKey="showWebsite"
                        fieldLabel="Company Website"
                        config={cardDisplayConfig}
                        onToggle={handleToggleCardField}
                      />
                    </div>
                    <input
                      id="card-edit-company-website"
                      type="text"
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="www.luitglobal.com"
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Cardholder Profile Photo & Employee Details */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                  <IdCard className="w-4 h-4 text-[#0B1F4B] dark:text-amber-400" />
                  <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    2. Employee Cardholder Details &amp; Portrait Photo
                  </h3>
                </div>

                {/* Photo Bar with Crop/Adjust */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={fullName}
                        className="w-14 h-16 rounded-xl object-cover object-top border-2 border-amber-500 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-16 rounded-xl bg-[#0B1F4B] border-2 border-amber-500 text-amber-300 font-display font-bold text-lg flex items-center justify-center shrink-0">
                        {getInitials(fullName || user.fullName)}
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-display font-bold text-slate-900 dark:text-white">
                        {fullName || user.fullName}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400">
                        {designation || 'Designation'}
                      </div>
                      <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 mt-0.5">
                        {employeeCode} · Tier {roleTierNumber}: {roleTier}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoFileSelected}
                      aria-label="Upload employee portrait photo"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>{avatarUrl ? 'Upload New Photo' : 'Upload Photo'}</span>
                    </button>
                    {avatarUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => setCropSource(avatarUrl)}
                          className="px-3 py-1.5 bg-[#0B1F4B] hover:bg-[#102A63] text-amber-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Crop / Adjust Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          className="px-2.5 py-1.5 bg-red-50 dark:bg-red-950/60 hover:bg-red-100 dark:hover:bg-red-900/60 border border-red-200 dark:border-red-800 rounded-lg text-xs font-medium text-red-700 dark:text-red-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
                  <div>
                    <label
                      htmlFor="card-edit-emp-name"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Employee Full Name *
                    </label>
                    <input
                      id="card-edit-emp-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-edit-emp-designation"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Official Designation *
                    </label>
                    <input
                      id="card-edit-emp-designation"
                      type="text"
                      required
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-edit-emp-code"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Employee ID (LUIT-EMP-XXX) *
                    </label>
                    <input
                      id="card-edit-emp-code"
                      type="text"
                      required
                      disabled={isMaster}
                      value={employeeCode}
                      onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-edit-emp-tier"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Tier Level (1–5) * (Admin Only)
                    </label>
                    <input
                      id="card-edit-emp-tier"
                      type="number"
                      min={1}
                      max={5}
                      step={1}
                      required
                      disabled={isMaster}
                      value={roleTierNumber}
                      onChange={(e) => setRoleTierNumber(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-edit-emp-role"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Assigned Portal Role * (Admin Only)
                    </label>
                    <input
                      id="card-edit-emp-role"
                      type="text"
                      required
                      maxLength={60}
                      disabled={isMaster}
                      value={roleTier}
                      onChange={(e) => setRoleTier(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-edit-emp-phone"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Employee Phone Number
                    </label>
                    <input
                      id="card-edit-emp-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-edit-emp-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Employee Official Email *
                    </label>
                    <input
                      id="card-edit-emp-email"
                      type="email"
                      required
                      value={employeeEmail}
                      onChange={(e) => setEmployeeEmail(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-edit-emp-blood"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Blood Group
                    </label>
                    <select
                      id="card-edit-emp-blood"
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Not Specified</option>
                      {BLOOD_GROUP_OPTIONS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="card-edit-emp-address"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Employee Residential Address (Printed on I-Card &amp; QR)
                    </label>
                    <input
                      id="card-edit-emp-address"
                      type="text"
                      maxLength={300}
                      value={residentialAddress}
                      onChange={(e) => setResidentialAddress(e.target.value)}
                      placeholder="House No., Street, Locality, City, State - PIN"
                      className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="card-edit-emp-status"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Card / Account Status *
                    </label>
                    <select
                      id="card-edit-emp-status"
                      value={status}
                      disabled={isMaster}
                      onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'SUSPENDED')}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
                Saves both Company Statutory Info &amp; Employee Card Profile immediately
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-display font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving Cards...' : 'Save I-Card & Visiting Card'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <PhotoCropModal
        isOpen={Boolean(cropSource)}
        imageSrc={cropSource}
        title={`Crop & Adjust Photo — ${fullName || user.fullName}`}
        onCancel={() => setCropSource(null)}
        onApply={(croppedUrl) => {
          setAvatarUrl(croppedUrl);
          setCropSource(null);
        }}
      />
    </>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
