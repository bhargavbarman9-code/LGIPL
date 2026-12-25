import React, { useState } from 'react';
import {
  UserPlus,
  ShieldCheck,
  KeyRound,
  Lock,
  CheckCircle2,
  Info,
  RefreshCw,
  Edit3,
  Trash2,
  QrCode,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { ErpUser } from '../types/erp';
import { formatInr, getUserTierNumber } from '../utils/erpEngine';
import { isCloudSyncedUserId } from '../utils/authDirectory';
import { BLOOD_GROUP_OPTIONS } from '../utils/employeeQr';
import { firebaseConfig } from '../firebase';
import { AdminEditUserModal } from './AdminEditUserModal';
import { ActionReasonModal } from './ActionReasonModal';

export const UserManagementModule: React.FC = () => {
  const {
    currentUser,
    users,
    firebaseAuthConnected,
    emailAuthProviderStatus,
    createEmployeeAccount,
    updateEmployeeProfile,
    deleteEmployeeAccount,
    syncAllEmployeesToCloud,
    openEmployeeQrCard,
  } = useErp();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [fullName, setFullName] = useState('');
  const [loginId, setLoginId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [password, setPassword] = useState('');
  const [designation, setDesignation] = useState('');
  const [roleTier, setRoleTier] = useState('');
  const [roleTierNumber, setRoleTierNumber] = useState('');
  const [basicSalary, setBasicSalary] = useState('45000');
  const [hra, setHra] = useState('18000');
  const [allowances, setAllowances] = useState('12000');
  const [pfDeduction, setPfDeduction] = useState('1800');
  const [professionalTax, setProfessionalTax] = useState('208');
  const [bankName, setBankName] = useState('State Bank of India');
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [ifscCode, setIfscCode] = useState('SBIN0000078');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [newResetPassword, setNewResetPassword] = useState('');
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [editingUser, setEditingUser] = useState<ErpUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<ErpUser | null>(null);

  if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
    return (
      <div className="p-12 rounded-xl bg-white dark:bg-[#1E293B] border border-red-300 dark:border-red-800/60 text-center">
        <Lock className="w-8 h-8 text-red-500 dark:text-red-400 mx-auto mb-2" />
        <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
          Restricted Executive Access — Admin Chairman Only
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
          Only Admin Chairman Bhargav Barman holds authority to generate employee login IDs, assign 5-tier command roles, or reset ERP credentials.
        </p>
      </div>
    );
  }

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const parsedTier = Number(roleTierNumber);
    if (
      !fullName.trim() ||
      !loginId.trim() ||
      !email.trim() ||
      !password.trim() ||
      !designation.trim() ||
      !roleTier.trim() ||
      !roleTierNumber.trim()
    ) {
      setErrorMsg(
        'Full Name, Login ID, Email, Password, Official Designation, Tier Level (1–5), and Assigned Portal Role are mandatory.'
      );
      return;
    }
    if (!Number.isInteger(parsedTier) || parsedTier < 1 || parsedTier > 5) {
      setErrorMsg('Tier Level must be a whole number between 1 and 5.');
      return;
    }
    if (password.trim().length < 6) {
      setErrorMsg('Password must be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createEmployeeAccount({
        fullName,
        loginId,
        email,
        phone,
        bloodGroup,
        residentialAddress,
        password,
        designation,
        roleTier: roleTier.trim(),
        roleTierNumber: parsedTier,
        department: '',
        basicSalary: parseFloat(basicSalary) || 0,
        hra: parseFloat(hra) || 0,
        allowances: parseFloat(allowances) || 0,
        pfDeduction: parseFloat(pfDeduction) || 0,
        professionalTax: parseFloat(professionalTax) || 0,
        bankName,
        bankAccountNo,
        ifscCode,
      });

      setSuccessMsg(
        `Provisioned Employee ${created.employeeCode} (${created.fullName}) with Login ID "${created.loginId}" and Tier ${getUserTierNumber(created)}: "${created.roleTier}".`
      );
      setFullName('');
      setLoginId('');
      setEmail('');
      setPhone('');
      setPassword('');
      setBloodGroup('');
      setResidentialAddress('');
      setDesignation('');
      setRoleTier('');
      setRoleTierNumber('');
      setBankAccountNo('');
      setShowCreateForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to provision employee account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async (userId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!newResetPassword.trim() || newResetPassword.trim().length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    try {
      await updateEmployeeProfile(userId, { assignedPassword: newResetPassword.trim() });
      setResettingUserId(null);
      setNewResetPassword('');
      setSuccessMsg('Employee password updated and synced to LGIPL cloud directory.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  const handleSaveFullUserEdit: Parameters<typeof AdminEditUserModal>[0]['onSave'] = async (
    userId,
    updates
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    await updateEmployeeProfile(userId, updates);
    setSuccessMsg(
      `Updated user profile, role access, and credentials for ${updates.fullName || 'employee'} (${updates.employeeCode || ''}).`
    );
  };

  const handleInlineUpdate = async (
    user: ErpUser,
    updates: Parameters<typeof updateEmployeeProfile>[1],
    feedbackText: string
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await updateEmployeeProfile(user.id, updates);
      setSuccessMsg(feedbackText);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update employee.');
    }
  };

  const handleSyncAllCloud = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSyncingCloud(true);
    try {
      const result = await syncAllEmployeesToCloud();
      if (result.failed.length > 0) {
        setErrorMsg(`Synced ${result.synced} account(s), with issues: ${result.failed.join(' | ')}`);
      } else {
        setSuccessMsg(
          `Synced all ${result.synced} employee account(s) to Firebase Cloud Authentication & Login Directory. Employees can now sign in from any phone or computer.`
        );
      }
    } finally {
      setSyncingCloud(false);
    }
  };

  const unsyncedCount = users.filter((u) => !isCloudSyncedUserId(u.id)).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            Admin Chairman User &amp; Role Provisioning Panel
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Exclusively controlled by Admin Chairman. Provision accounts, edit full user profiles, designations, 5-tier approval roles, compensation, and credentials.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            disabled={syncingCloud}
            onClick={handleSyncAllCloud}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 ${syncingCloud ? 'animate-spin' : ''}`} />
            <span>
              {syncingCloud
                ? 'Syncing to Cloud...'
                : unsyncedCount > 0
                  ? `Sync ${unsyncedCount} Account(s) to Cloud Login`
                  : 'Re-Sync All Accounts to Cloud'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            <span>{showCreateForm ? 'Close Provisioning Form' : 'Provision New Employee Account'}</span>
          </button>
        </div>
      </div>

      {/* Firebase Console Email/Password Provider Info Guide */}
      <div className="p-4 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <div className="font-semibold text-slate-900 dark:text-white">
              Firebase Auth &amp; Firestore Cross-Device Login Sync (Project: {firebaseConfig.projectId}) ·{' '}
              <span className={firebaseAuthConnected ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                {firebaseAuthConnected ? 'Cloud Connected' : 'Connecting...'}
              </span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
              Employee accounts created below are provisioned into Firebase Authentication and indexed in{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">users</span> &amp;{' '}
              <span className="font-mono text-slate-800 dark:text-slate-200">login_directory</span> so staff can sign in from any phone or computer using their Login ID or Email.{' '}
              {emailAuthProviderStatus === 'console_setup_needed' && (
                <span>
                  To enable native Firebase Email/Password login in the Firebase Console: open{' '}
                  <span className="font-mono text-amber-700 dark:text-amber-300">
                    Firebase Console ➔ Authentication ➔ Sign-in method ➔ Email/Password ➔ Enable
                  </span>{' '}
                  for project <span className="font-mono text-slate-800 dark:text-slate-200">{firebaseConfig.projectId}</span>.
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700/70 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* New Employee Provisioning Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateEmployee}
          className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-amber-500/40 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-display font-bold text-amber-600 dark:text-amber-400">
              Generate New Employee Login ID &amp; Payroll Profile (LUIT-EMP-XXX)
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Issued by: Bhargav Barman (LUIT-EMP-001)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label htmlFor="emp-fullname" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Employee Full Name *
              </label>
              <input
                id="emp-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Pranjal Deka"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="emp-loginid" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Unique Login ID *
              </label>
              <input
                id="emp-loginid"
                type="text"
                required
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="Pranjal02"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="emp-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Official Email *
              </label>
              <input
                id="emp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pranjal@luitglobal.com"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="emp-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Phone Number
              </label>
              <input
                id="emp-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9531289572"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="emp-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assigned Password *
              </label>
              <input
                id="emp-password"
                type="text"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="emp-designation" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Official Designation * (Admin Entry)
              </label>
              <input
                id="emp-designation"
                type="text"
                required
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Type official designation manually"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="emp-tiernumber" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tier Level (1–5) * (Admin Only)
              </label>
              <input
                id="emp-tiernumber"
                type="number"
                min={1}
                max={5}
                step={1}
                required
                value={roleTierNumber}
                onChange={(e) => setRoleTierNumber(e.target.value)}
                placeholder="Enter 1 to 5"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label htmlFor="emp-roletier" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Assigned Portal Role * (Admin Only)
              </label>
              <input
                id="emp-roletier"
                type="text"
                required
                maxLength={60}
                value={roleTier}
                onChange={(e) => setRoleTier(e.target.value)}
                placeholder="Type portal role manually"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label htmlFor="emp-bloodgroup" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Blood Group
              </label>
              <select
                id="emp-bloodgroup"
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

            <div className="sm:col-span-3">
              <label htmlFor="emp-address" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Residential Address (Shown on Employee QR &amp; ID Card)
              </label>
              <input
                id="emp-address"
                type="text"
                maxLength={300}
                value={residentialAddress}
                onChange={(e) => setResidentialAddress(e.target.value)}
                placeholder="House No., Street, Locality, City, Assam - PIN"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Salary & Bank Setup */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
              Monthly Compensation &amp; Bank Disbursement Profile (INR ₹)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Basic Salary (₹)</label>
                <input
                  type="number"
                  value={basicSalary}
                  onChange={(e) => setBasicSalary(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">HRA (₹)</label>
                <input
                  type="number"
                  value={hra}
                  onChange={(e) => setHra(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Allowances (₹)</label>
                <input
                  type="number"
                  value={allowances}
                  onChange={(e) => setAllowances(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">PF Deduction (₹)</label>
                <input
                  type="number"
                  value={pfDeduction}
                  onChange={(e) => setPfDeduction(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Prof. Tax (₹)</label>
                <input
                  type="number"
                  value={professionalTax}
                  onChange={(e) => setProfessionalTax(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Bank Name</label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">Bank Account No</label>
                <input
                  type="text"
                  value={bankAccountNo}
                  onChange={(e) => setBankAccountNo(e.target.value)}
                  placeholder="3098XXXXXXX"
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">IFSC Code</label>
                <input
                  type="text"
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs rounded-lg cursor-pointer"
            >
              {submitting ? 'Provisioning Credentials...' : 'Generate Employee ID & Save to Firestore'}
            </button>
          </div>
        </form>
      )}

      {/* Provisioned Users Directory Table */}
      <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="py-3 px-2.5 text-left whitespace-nowrap">Employee Code</th>
                <th className="py-3 px-2.5 text-left">Full Name &amp; Designation</th>
                <th className="py-3 px-2.5 text-left">Login ID &amp; Email</th>
                <th className="py-3 px-2.5 text-left">Assigned 5-Tier Role</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">Net Monthly Salary</th>
                <th className="py-3 px-2.5 text-left whitespace-nowrap">Account Status</th>
                <th className="py-3 px-2.5 text-right whitespace-nowrap">Credential Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {users.map((u) => {
                const netPay =
                  u.basicSalary + u.hra + u.allowances - (u.pfDeduction + u.professionalTax);
                const isMaster = u.employeeCode === 'LUIT-EMP-001';

                return (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-2.5 font-mono font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                      {u.employeeCode}
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                        <span>{u.fullName}</span>
                        {isMaster && <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                        {u.bloodGroup && (
                          <span className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-[10px] font-mono font-bold text-red-700 dark:text-red-300">
                            {u.bloodGroup}
                          </span>
                        )}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        {u.designation}
                      </div>
                      {u.residentialAddress && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[200px] truncate" title={u.residentialAddress}>
                          {u.residentialAddress}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2.5 font-mono">
                      <div className="text-slate-800 dark:text-slate-200 whitespace-nowrap">ID: {u.loginId}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 break-all">
                        {u.email}
                      </div>
                      {u.phone && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          Ph: {u.phone}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2.5">
                      <div className="space-y-0.5">
                        <span
                          className={`font-mono font-semibold whitespace-nowrap ${
                            isMaster
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          Tier {getUserTierNumber(u)}: {u.roleTier}
                        </span>
                        {!isMaster && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            Assigned manually by Admin
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      {formatInr(netPay)}
                    </td>
                    <td className="py-3 px-2.5 font-mono whitespace-nowrap">
                      <div
                        className={
                          u.status === 'ACTIVE'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }
                      >
                        {u.status}
                      </div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          isCloudSyncedUserId(u.id)
                            ? 'text-slate-500 dark:text-slate-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isCloudSyncedUserId(u.id) ? 'Cloud Login Ready' : 'Pending Cloud Sync'}
                      </div>
                    </td>
                    <td className="py-3 px-2.5 text-right">
                      {resettingUserId === u.id ? (
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <input
                            type="text"
                            value={newResetPassword}
                            onChange={(e) => setNewResetPassword(e.target.value)}
                            placeholder="New password"
                            className="w-28 px-2 py-1 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handlePasswordReset(u.id)}
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded text-xs cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setResettingUserId(null)}
                            className="px-2 py-1 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-[190px]">
                          <button
                            type="button"
                            onClick={() => openEmployeeQrCard(u.id)}
                            aria-label={`View QR ID Card for ${u.fullName}`}
                            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-amber-300 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>QR ID</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUser(u)}
                            aria-label={`Edit user ${u.fullName}`}
                            className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 rounded text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit User</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResettingUserId(u.id);
                              setNewResetPassword(u.assignedPassword || '');
                            }}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Reset Password</span>
                          </button>
                          {!isMaster && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextStatus = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                                  void handleInlineUpdate(
                                    u,
                                    { status: nextStatus },
                                    `${u.fullName}'s account status changed to ${nextStatus}.`
                                  );
                                }}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded text-xs cursor-pointer"
                              >
                                {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingUser(u)}
                                aria-label={`Delete user ${u.fullName}`}
                                className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900/70 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 rounded text-xs inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full Admin User Editor Modal */}
      <AdminEditUserModal
        user={editingUser}
        allUsers={users}
        onClose={() => setEditingUser(null)}
        onSave={handleSaveFullUserEdit}
      />

      {/* Mandatory Reason Modal for Deleting Employee Account */}
      <ActionReasonModal
        isOpen={!!deletingUser}
        mode="DELETE"
        recordCode={deletingUser?.employeeCode || ''}
        recordTitle={
          deletingUser
            ? `${deletingUser.fullName} (${deletingUser.designation} · ${deletingUser.roleTier})`
            : ''
        }
        onClose={() => setDeletingUser(null)}
        onConfirm={async (reason) => {
          if (!deletingUser) return;
          setErrorMsg(null);
          setSuccessMsg(null);
          await deleteEmployeeAccount(deletingUser.id, reason);
          setSuccessMsg(
            `Deleted employee account ${deletingUser.employeeCode} (${deletingUser.fullName}) from LGIPL directory.`
          );
          setDeletingUser(null);
        }}
      />
    </div>
  );
};
