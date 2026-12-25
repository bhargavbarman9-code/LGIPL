import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Trash2,
  Upload,
  X,
  CheckCircle2,
  User,
  Save,
  HardDrive,
  DatabaseBackup,
  QrCode,
  Lock,
  Crop,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { getUserTierNumber } from '../utils/erpEngine';
import { BLOOD_GROUP_OPTIONS } from '../utils/employeeQr';
import { readImageFileAsDataUrl } from '../utils/imageCrop';
import { PhotoCropModal } from './PhotoCropModal';

interface ProfilePhotoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProfilePhotoModal: React.FC<ProfilePhotoModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateOwnProfile, optimizeStorage, setActiveTab, openEmployeeQrCard } = useErp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [designation, setDesignation] = useState('');
  const [loginId, setLoginId] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNo, setBankAccountNo] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && currentUser) {
      setFullName(currentUser.fullName || '');
      setEmail(currentUser.email || '');
      setPhone(currentUser.phone || '');
      setBloodGroup(currentUser.bloodGroup || '');
      setResidentialAddress(currentUser.residentialAddress || '');
      setDesignation(currentUser.designation || '');
      setLoginId(currentUser.loginId || '');
      setBankName(currentUser.bankName || '');
      setBankAccountNo(currentUser.bankAccountNo || '');
      setIfscCode(currentUser.ifscCode || '');
      setPreviewUrl(null);
      setCropSource(null);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cropSource) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, cropSource, onClose]);

  if (!isOpen || !currentUser) return null;

  const activeAvatar = previewUrl !== null ? previewUrl : currentUser.avatarUrl || '';
  const initials = (fullName || currentUser.fullName)
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const rawDataUrl = await readImageFileAsDataUrl(file);
      setCropSource(rawDataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setPreviewUrl('');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const isChairmanUser = currentUser.roleTier === 'Admin Chairman';
      await updateOwnProfile({
        fullName,
        ...(isChairmanUser ? { email, loginId, designation } : {}),
        phone,
        bloodGroup,
        residentialAddress,
        bankName,
        bankAccountNo,
        ifscCode,
        ...(previewUrl !== null ? { avatarUrl: previewUrl } : {}),
      });
      setPreviewUrl(null);
      setSuccessMsg('Your profile details and photo have been saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleOptimizeStorage = () => {
    const res = optimizeStorage();
    setSuccessMsg(
      `Storage optimized. Cleared ${res.removedEntries} cached deletion log(s) and redundant local keys.`
    );
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-photo-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[88vh] flex flex-col bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="shrink-0 px-6 py-4 bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
              EMPLOYEE PROFILE &amp; SETTINGS · {currentUser.employeeCode}
            </div>
            <h2
              id="profile-photo-modal-title"
              className="text-base font-display font-bold text-slate-900 dark:text-white"
            >
              Edit Personal Profile, Photo &amp; Contact Details
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="px-3 py-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-lg bg-slate-200/70 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        </div>

        <form onSubmit={handleSaveProfile} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Avatar + Quick Upload Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-4">
              <div className="w-18 h-18 rounded-full border-2 border-amber-500/60 bg-slate-100 dark:bg-[#0F172A] overflow-hidden shrink-0 flex items-center justify-center">
                {activeAvatar ? (
                  <img
                    src={activeAvatar}
                    alt={fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-amber-600 dark:text-amber-400">
                    <User className="w-5 h-5 mb-0.5 opacity-80" />
                    <span className="text-xs font-mono font-bold">{initials}</span>
                  </div>
                )}
              </div>

              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {fullName || currentUser.fullName}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {designation || currentUser.designation} · Tier{' '}
                  {getUserTierNumber(currentUser)} ({currentUser.roleTier})
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                  {activeAvatar ? 'Custom profile photo active' : 'Using initials avatar'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                aria-label="Choose profile photo file"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Upload Photo</span>
              </button>
              {activeAvatar && (
                <>
                  <button
                    type="button"
                    onClick={() => setCropSource(activeAvatar)}
                    className="py-2 px-3 bg-[#0B1F4B] hover:bg-[#102A63] text-amber-300 text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>Crop / Adjust</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="py-2 px-3 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-200 text-xs font-medium rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-700 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Editable Personal & Contact Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-edit-fullname"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Full Name *
              </label>
              <input
                id="profile-edit-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-loginid"
                className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                <span>Login ID *</span>
                {currentUser.roleTier !== 'Admin Chairman' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-600 dark:text-amber-400">
                    <Lock className="w-3 h-3" />
                    Admin Only
                  </span>
                )}
              </label>
              <input
                id="profile-edit-loginid"
                type="text"
                required
                disabled={currentUser.roleTier !== 'Admin Chairman'}
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-65 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-email"
                className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                <span>Official Email *</span>
                {currentUser.roleTier !== 'Admin Chairman' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-600 dark:text-amber-400">
                    <Lock className="w-3 h-3" />
                    Admin Only
                  </span>
                )}
              </label>
              <input
                id="profile-edit-email"
                type="email"
                required
                disabled={currentUser.roleTier !== 'Admin Chairman'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-65 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-phone"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Phone / Mobile Number
              </label>
              <input
                id="profile-edit-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9531289572"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-designation"
                className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                <span>Official Designation *</span>
                {currentUser.roleTier !== 'Admin Chairman' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-600 dark:text-amber-400">
                    <Lock className="w-3 h-3" />
                    Admin Only
                  </span>
                )}
              </label>
              <input
                id="profile-edit-designation"
                type="text"
                required
                disabled={currentUser.roleTier !== 'Admin Chairman'}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="Assigned manually by Admin"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 disabled:opacity-65 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-roletier-readonly"
                className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                <span>5-Tier Command Hierarchy Role</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-600 dark:text-amber-400">
                  <Lock className="w-3 h-3" />
                  Admin Only
                </span>
              </label>
              <input
                id="profile-edit-roletier-readonly"
                type="text"
                disabled
                value={`Tier ${getUserTierNumber(currentUser)}: ${currentUser.roleTier}`}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-100 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 opacity-75 cursor-not-allowed"
              />
            </div>

            <div>
              <label
                htmlFor="profile-edit-bloodgroup"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Blood Group
              </label>
              <select
                id="profile-edit-bloodgroup"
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
                htmlFor="profile-edit-address"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Residential Address
              </label>
              <input
                id="profile-edit-address"
                type="text"
                maxLength={300}
                value={residentialAddress}
                onChange={(e) => setResidentialAddress(e.target.value)}
                placeholder="House No., Street, Locality, City, State - PIN"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Bank Details */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
              Bank Disbursement Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={bankAccountNo}
                  onChange={(e) => setBankAccountNo(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  IFSC Code
                </label>
                <input
                  type="text"
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Storage Optimization & Backup / Factory Reset Utility */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Clean up cached logs or manage Backup Storage &amp; Factory Reset.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  openEmployeeQrCard(currentUser.id);
                }}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-800 text-xs font-mono text-amber-800 dark:text-amber-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>My I-Card &amp; Visiting Card</span>
              </button>
              <button
                type="button"
                onClick={handleOptimizeStorage}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <HardDrive className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Optimize Local Storage</span>
              </button>
              {currentUser.roleTier === 'Admin Chairman' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setActiveTab('system_backup_reset');
                  }}
                  className="px-3 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/60 border border-red-300 dark:border-red-800 text-xs font-mono text-red-700 dark:text-red-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <DatabaseBackup className="w-3.5 h-3.5" />
                  <span>Backup &amp; Factory Reset</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving Profile...' : 'Save Profile Changes'}</span>
            </button>
          </div>
        </form>
      </div>

      <PhotoCropModal
        isOpen={Boolean(cropSource)}
        imageSrc={cropSource}
        title="Crop & Adjust Your Profile Picture"
        onCancel={() => setCropSource(null)}
        onApply={(croppedUrl) => {
          setPreviewUrl(croppedUrl);
          setCropSource(null);
          setSuccessMsg('Photo cropped and adjusted. Click "Save Profile Changes" to apply.');
        }}
      />
    </div>
  );
};
