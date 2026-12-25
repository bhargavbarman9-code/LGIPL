import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Crop,
  Eye,
  EyeOff,
  Save,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import { ErpUser, RoleTierName } from '../types/erp';
import { formatInr, getUserTierNumber } from '../utils/erpEngine';
import { computeNetMonthlySalary, validateAdminUserEdit } from '../utils/userManagement';
import { BLOOD_GROUP_OPTIONS } from '../utils/employeeQr';
import { readImageFileAsDataUrl } from '../utils/imageCrop';
import { PhotoCropModal } from './PhotoCropModal';

export interface AdminEditUserModalProps {
  user: ErpUser | null;
  allUsers: ErpUser[];
  onClose: () => void;
  onSave: (
    userId: string,
    updates: Partial<
      Pick<
        ErpUser,
        | 'employeeCode'
        | 'fullName'
        | 'email'
        | 'phone'
        | 'bloodGroup'
        | 'residentialAddress'
        | 'loginId'
        | 'designation'
        | 'roleTier'
        | 'roleTierNumber'
        | 'department'
        | 'status'
        | 'basicSalary'
        | 'hra'
        | 'allowances'
        | 'pfDeduction'
        | 'professionalTax'
        | 'bankName'
        | 'bankAccountNo'
        | 'ifscCode'
        | 'assignedPassword'
        | 'avatarUrl'
      >
    >
  ) => Promise<void>;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const AdminEditUserModal: React.FC<AdminEditUserModalProps> = ({
  user,
  allUsers,
  onClose,
  onSave,
}) => {
  const isMaster = user?.employeeCode === 'LUIT-EMP-001';

  const [employeeCode, setEmployeeCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('');
  const [roleTier, setRoleTier] = useState<RoleTierName>('');
  const [roleTierNumber, setRoleTierNumber] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'SUSPENDED'>('ACTIVE');

  const [loginId, setLoginId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [assignedPassword, setAssignedPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [basicSalary, setBasicSalary] = useState('0');
  const [hra, setHra] = useState('0');
  const [allowances, setAllowances] = useState('0');
  const [pfDeduction, setPfDeduction] = useState('0');
  const [professionalTax, setProfessionalTax] = useState('0');

  const [bankName, setBankName] = useState('');
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [cropSource, setCropSource] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!user) return;
    setEmployeeCode(user.employeeCode || '');
    setFullName(user.fullName || '');
    setDesignation(user.designation || '');
    setRoleTier(user.roleTier || '');
    setRoleTierNumber(String(getUserTierNumber(user)));
    setStatus(user.status);
    setLoginId(user.loginId || '');
    setEmail(user.email || '');
    setPhone(user.phone || '');
    setBloodGroup(user.bloodGroup || '');
    setResidentialAddress(user.residentialAddress || '');
    setAssignedPassword(user.assignedPassword || '');
    setShowPassword(false);
    setBasicSalary(String(user.basicSalary ?? 0));
    setHra(String(user.hra ?? 0));
    setAllowances(String(user.allowances ?? 0));
    setPfDeduction(String(user.pfDeduction ?? 0));
    setProfessionalTax(String(user.professionalTax ?? 0));
    setBankName(user.bankName || '');
    setBankAccountNo(user.bankAccountNo || '');
    setIfscCode(user.ifscCode || '');
    setAvatarUrl(user.avatarUrl || '');
    setCropSource(null);
    setError(null);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving && !cropSource) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, saving, cropSource, onClose]);

  const salarySummary = useMemo(
    () =>
      computeNetMonthlySalary({
        basicSalary: parseFloat(basicSalary) || 0,
        hra: parseFloat(hra) || 0,
        allowances: parseFloat(allowances) || 0,
        pfDeduction: parseFloat(pfDeduction) || 0,
        professionalTax: parseFloat(professionalTax) || 0,
      }),
    [basicSalary, hra, allowances, pfDeduction, professionalTax]
  );

  if (!user) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const rawDataUrl = await readImageFileAsDataUrl(file);
      setCropSource(rawDataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process photo.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validation = validateAdminUserEdit(user, allUsers, {
      employeeCode,
      fullName,
      loginId,
      email,
      phone,
      bloodGroup,
      residentialAddress,
      designation,
      department: '',
      roleTier,
      roleTierNumber: Number(roleTierNumber),
      status,
      assignedPassword,
      basicSalary: parseFloat(basicSalary) || 0,
      hra: parseFloat(hra) || 0,
      allowances: parseFloat(allowances) || 0,
      pfDeduction: parseFloat(pfDeduction) || 0,
      professionalTax: parseFloat(professionalTax) || 0,
      bankName,
      bankAccountNo,
      ifscCode,
      avatarUrl,
    });

    if (!validation.ok) {
      setError(validation.error);
      return;
    }

    setSaving(true);
    try {
      const s = validation.sanitized;
      await onSave(user.id, {
        employeeCode: s.employeeCode,
        fullName: s.fullName,
        loginId: s.loginId,
        email: s.email,
        phone: s.phone,
        bloodGroup: s.bloodGroup,
        residentialAddress: s.residentialAddress,
        designation: s.designation,
        department: '',
        roleTier: s.roleTier,
        roleTierNumber: s.roleTierNumber,
        status: s.status,
        assignedPassword: s.assignedPassword || undefined,
        basicSalary: s.basicSalary,
        hra: s.hra,
        allowances: s.allowances,
        pfDeduction: s.pfDeduction,
        professionalTax: s.professionalTax,
        bankName: s.bankName,
        bankAccountNo: s.bankAccountNo,
        ifscCode: s.ifscCode,
        avatarUrl: s.avatarUrl,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save user changes.');
    } finally {
      setSaving(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 bg-slate-900/70 dark:bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-edit-user-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden my-auto">
        {/* Sticky Header */}
        <div className="px-5 py-4 bg-slate-900 text-white border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
              <UserCog className="w-4 h-4 text-amber-400" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-400">
                Admin Chairman Full User Control · {user.employeeCode}
              </div>
              <h2
                id="admin-edit-user-title"
                className="text-sm sm:text-base font-display font-bold truncate flex items-center gap-1.5"
              >
                <span>Edit User: {user.fullName}</span>
                {isMaster && <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close edit user modal"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200"
              >
                {error}
              </div>
            )}

            {/* Profile Photo + Quick Identity Summary */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`${fullName} profile`}
                    className="w-14 h-14 rounded-full object-cover border-2 border-amber-500/60 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-700 dark:text-amber-300 font-display font-bold text-lg flex items-center justify-center shrink-0">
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
                  <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400 mt-0.5">
                    {employeeCode} · Tier {roleTierNumber || getUserTierNumber(user)}: {roleTier}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                </button>
                {avatarUrl && (
                  <>
                    <button
                      type="button"
                      onClick={() => setCropSource(avatarUrl)}
                      className="px-3 py-1.5 bg-[#0B1F4B] hover:bg-[#102A63] text-amber-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Crop className="w-3.5 h-3.5" />
                      <span>Crop / Adjust</span>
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

            {/* Section 1: Identity, Designation & Role Tier */}
            <div className="space-y-3">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                1. Identity, Designation &amp; Role Access
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
                <div>
                  <label
                    htmlFor="edit-user-fullname"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Full Name *
                  </label>
                  <input
                    id="edit-user-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter employee full name"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-user-designation"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Official Designation * (Admin Only)
                  </label>
                  <input
                    id="edit-user-designation"
                    type="text"
                    required
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    placeholder="Enter official designation manually"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-user-tiernumber"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Tier Level (1–5) * (Admin Only)
                  </label>
                  <input
                    id="edit-user-tiernumber"
                    type="number"
                    min={1}
                    max={5}
                    step={1}
                    required
                    disabled={isMaster}
                    value={roleTierNumber}
                    onChange={(e) => setRoleTierNumber(e.target.value)}
                    placeholder="Enter 1 to 5"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-user-roletier"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Assigned Portal Role * (Admin Only)
                  </label>
                  <input
                    id="edit-user-roletier"
                    type="text"
                    required
                    maxLength={60}
                    disabled={isMaster}
                    value={roleTier}
                    onChange={(e) => setRoleTier(e.target.value)}
                    placeholder="Type portal role manually"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-user-empcode"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Employee Code (LUIT-EMP-XXX) *
                  </label>
                  <input
                    id="edit-user-empcode"
                    type="text"
                    required
                    disabled={isMaster}
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                    placeholder="LUIT-EMP-002"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-user-status"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Account Status *
                  </label>
                  <select
                    id="edit-user-status"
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

            {/* Section 2: Login Credentials, Blood Group & Contact */}
            <div className="space-y-3">
              <div className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                2. Login Credentials, Blood Group &amp; Contact Information
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="edit-user-loginid"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Unique Login ID *
                  </label>
                  <input
                    id="edit-user-loginid"
                    type="text"
                    required
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    placeholder="e.g. DhurbaCTO"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-user-email"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Official Email *
                  </label>
                  <input
                    id="edit-user-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@luitglobal.com"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-user-phone"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Phone Number
                  </label>
                  <input
                    id="edit-user-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 9531289572"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-user-bloodgroup"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Blood Group (Printed on Employee QR &amp; ID Card)
                  </label>
                  <select
                    id="edit-user-bloodgroup"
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
                    htmlFor="edit-user-address"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Residential Address (Printed on Employee QR &amp; ID Card)
                  </label>
                  <input
                    id="edit-user-address"
                    type="text"
                    maxLength={300}
                    value={residentialAddress}
                    onChange={(e) => setResidentialAddress(e.target.value)}
                    placeholder="House No., Street, Locality, City, State - PIN"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-user-password"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Assigned Login Password (min 6 chars)
                  </label>
                  <div className="relative">
                    <input
                      id="edit-user-password"
                      type={showPassword ? 'text' : 'password'}
                      value={assignedPassword}
                      onChange={(e) => setAssignedPassword(e.target.value)}
                      placeholder="Leave unchanged or set new password"
                      className="w-full pl-3 pr-9 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Monthly Compensation & Bank Profile */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-1.5">
                <div className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  3. Monthly Compensation &amp; Bank Details (INR ₹)
                </div>
                <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                  Net Pay: {formatInr(salarySummary.net)} (Gross {formatInr(salarySummary.gross)} − Ded.{' '}
                  {formatInr(salarySummary.deductions)})
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label
                    htmlFor="edit-user-basic"
                    className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Basic Salary (₹)
                  </label>
                  <input
                    id="edit-user-basic"
                    type="number"
                    min="0"
                    step="any"
                    value={basicSalary}
                    onChange={(e) => setBasicSalary(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-user-hra"
                    className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                  >
                    HRA (₹)
                  </label>
                  <input
                    id="edit-user-hra"
                    type="number"
                    min="0"
                    step="any"
                    value={hra}
                    onChange={(e) => setHra(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-user-allowances"
                    className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Allowances (₹)
                  </label>
                  <input
                    id="edit-user-allowances"
                    type="number"
                    min="0"
                    step="any"
                    value={allowances}
                    onChange={(e) => setAllowances(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-user-pf"
                    className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                  >
                    PF Deduction (₹)
                  </label>
                  <input
                    id="edit-user-pf"
                    type="number"
                    min="0"
                    step="any"
                    value={pfDeduction}
                    onChange={(e) => setPfDeduction(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-user-pt"
                    className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Prof. Tax (₹)
                  </label>
                  <input
                    id="edit-user-pt"
                    type="number"
                    min="0"
                    step="any"
                    value={professionalTax}
                    onChange={(e) => setProfessionalTax(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="edit-user-bankname"
                    className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Bank Name
                  </label>
                  <input
                    id="edit-user-bankname"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="State Bank of India"
                    className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-user-bankacc"
                    className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Bank Account No
                  </label>
                  <input
                    id="edit-user-bankacc"
                    type="text"
                    value={bankAccountNo}
                    onChange={(e) => setBankAccountNo(e.target.value)}
                    placeholder="3098XXXXXXX"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-user-ifsc"
                    className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1"
                  >
                    IFSC Code
                  </label>
                  <input
                    id="edit-user-ifsc"
                    type="text"
                    value={ifscCode}
                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                    placeholder="SBIN0000078"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
              Changes sync immediately to Cloud Firestore &amp; Login Directory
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
                <span>{saving ? 'Saving Changes...' : 'Save All User Changes'}</span>
              </button>
            </div>
          </div>
        </form>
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
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
