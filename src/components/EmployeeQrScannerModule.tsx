import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Briefcase,
  Camera,
  CameraOff,
  CheckCircle2,
  CreditCard,
  Download,
  Droplets,
  Edit3,
  FileDown,
  History,
  IdCard,
  Mail,
  MapPin,
  Phone,
  QrCode,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { ErpUser } from '../types/erp';
import {
  buildEmployeeQrPayload,
  exportEmployeeIdCardPdf,
  exportEmployeeVisitingCardPdf,
  generateEmployeeQrDataUrl,
  resolveScannedEmployee,
  ScannedEmployeeVerification,
} from '../utils/employeeQr';
import { getEffectiveCardFields } from '../utils/companyProfile';
import { OFFICIAL_LGIPL_LOGO_SRC } from './LoginGateway';
import { AdminCardEditorModal } from './AdminCardEditorModal';

type SubTab = 'icard' | 'visiting' | 'scanner';

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function decodeImageFileWithJsQr(file: File): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file is not a valid image.'));
      img.onload = () => {
        const pad = 24;
        const maxSide = 1200;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const drawW = Math.max(1, Math.round(img.width * scale));
        const drawH = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = drawW + pad * 2;
        canvas.height = drawH + pad * 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas decoding is unavailable in this browser.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, pad, pad, drawW, drawH);

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        resolve(decoded?.data || null);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const EmployeeQrScannerModule: React.FC = () => {
  const {
    currentUser,
    users,
    companyProfile,
    selectedQrUserId,
    setSelectedQrUserId,
    updateEmployeeProfile,
    updateCompanyProfile,
  } = useErp();

  const isChairman = currentUser?.roleTier === 'Admin Chairman';

  const [subTab, setSubTab] = useState<SubTab>('icard');
  const [searchQuery, setSearchQuery] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrLoading, setQrLoading] = useState<boolean>(false);
  const [exportingIcard, setExportingIcard] = useState<boolean>(false);
  const [exportingVisiting, setExportingVisiting] = useState<boolean>(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [editingCardUser, setEditingCardUser] = useState<ErpUser | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  // Scanner states
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [scanResult, setScanResult] = useState<ScannedEmployeeVerification | null>(null);
  const [scanHistory, setScanHistory] = useState<ScannedEmployeeVerification[]>([]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const availableUsers = useMemo(() => {
    if (!currentUser) return [];
    if (isChairman) return users;
    return [currentUser];
  }, [currentUser, isChairman, users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return availableUsers;
    return availableUsers.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.employeeCode.toLowerCase().includes(q) ||
        u.designation.toLowerCase().includes(q) ||
        (u.bloodGroup || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
    );
  }, [availableUsers, searchQuery]);

  const selectedUser: ErpUser | null = useMemo(() => {
    if (!currentUser) return null;
    if (selectedQrUserId) {
      const match = availableUsers.find((u) => u.id === selectedQrUserId);
      if (match) return match;
    }
    return availableUsers[0] || currentUser;
  }, [availableUsers, currentUser, selectedQrUserId]);

  const qrPayload = useMemo(() => {
    if (!selectedUser) return '';
    return buildEmployeeQrPayload(selectedUser, companyProfile);
  }, [selectedUser, companyProfile]);

  const icardFields = useMemo(
    () => getEffectiveCardFields(companyProfile, 'icard'),
    [companyProfile]
  );

  const visitingFields = useMemo(
    () => getEffectiveCardFields(companyProfile, 'visitingCard'),
    [companyProfile]
  );

  useEffect(() => {
    let cancelled = false;
    if (!selectedUser) {
      setQrDataUrl('');
      return;
    }
    setQrLoading(true);
    generateEmployeeQrDataUrl(selectedUser, companyProfile, 440)
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedUser, companyProfile]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (subTab !== 'scanner' && cameraActive) {
      stopCamera();
    }
  }, [subTab, cameraActive, stopCamera]);

  const processScannedText = useCallback(
    (rawText: string) => {
      const result = resolveScannedEmployee(rawText, users, companyProfile);
      setScanResult(result);
      setScanHistory((prev) => [result, ...prev].slice(0, 12));
    },
    [users, companyProfile]
  );

  const startCamera = async () => {
    setCameraError(null);
    setUploadError(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Live camera access is unavailable in this browser. Use "Upload QR Image" or "Manual / USB Scanner Input" below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(async () => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Autoplay may already be active
        }

        const scanFrame = () => {
          const v = videoRef.current;
          const c = scanCanvasRef.current;
          if (!v || !c || !mediaStreamRef.current) return;

          if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const imgData = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (code?.data) {
                processScannedText(code.data);
                stopCamera();
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch (err) {
      stopCamera();
      setCameraError(
        err instanceof Error
          ? `Camera could not be started (${err.message}). You can upload a QR photo or paste/scan via USB scanner below.`
          : 'Camera permission was denied or no camera was detected.'
      );
    }
  };

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setCameraError(null);
    try {
      const decoded = await decodeImageFileWithJsQr(file);
      if (!decoded) {
        setUploadError(
          'No QR code could be detected in the uploaded image. Please ensure the QR code is clear and unobstructed.'
        );
      } else {
        processScannedText(decoded);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to decode QR image.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleManualScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    const text = manualInput.trim();
    if (!text) return;
    processScannedText(text);
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl || !selectedUser) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `LGIPL_QR_${selectedUser.employeeCode.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setFeedbackMsg(`Downloaded QR code PNG for ${selectedUser.employeeCode}.`);
  };

  const handleDownloadIdCardPdf = async () => {
    if (!selectedUser) return;
    setExportingIcard(true);
    setFeedbackMsg(null);
    try {
      const filename = await exportEmployeeIdCardPdf(selectedUser, companyProfile);
      setFeedbackMsg(`Downloaded official Employee I-Card PDF (${filename}).`);
    } catch {
      setFeedbackMsg('Failed to generate Employee I-Card PDF.');
    } finally {
      setExportingIcard(false);
    }
  };

  const handleDownloadVisitingCardPdf = async () => {
    if (!selectedUser) return;
    setExportingVisiting(true);
    setFeedbackMsg(null);
    try {
      const filename = await exportEmployeeVisitingCardPdf(selectedUser, companyProfile);
      setFeedbackMsg(`Downloaded official Corporate Visiting Card PDF (${filename}).`);
    } catch {
      setFeedbackMsg('Failed to generate Visiting Card PDF.');
    } finally {
      setExportingVisiting(false);
    }
  };

  const handleTestVerifyCard = () => {
    if (!selectedUser) return;
    const payload = buildEmployeeQrPayload(selectedUser, companyProfile);
    processScannedText(payload);
    setSubTab('scanner');
  };

  if (!currentUser) return null;

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tab Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <IdCard className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <span>Employee I-Card, Visiting Card &amp; QR Scanner</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Download your official print-ready Corporate I-Card PDF, Visiting Card PDF, and Scannable QR Code — or scan any employee card to verify identity instantly.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Employee Card and Scanner views"
          className="inline-flex flex-wrap p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800/90 border border-slate-300/70 dark:border-slate-700 self-start lg:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'icard'}
            onClick={() => setSubTab('icard')}
            className={`px-3.5 py-2 rounded-lg text-xs font-display font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'icard'
                ? 'bg-white dark:bg-[#0F172A] text-amber-700 dark:text-amber-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Employee I-Card</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'visiting'}
            onClick={() => setSubTab('visiting')}
            className={`px-3.5 py-2 rounded-lg text-xs font-display font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'visiting'
                ? 'bg-white dark:bg-[#0F172A] text-amber-700 dark:text-amber-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>Visiting Card</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'scanner'}
            onClick={() => setSubTab('scanner')}
            className={`px-3.5 py-2 rounded-lg text-xs font-display font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'scanner'
                ? 'bg-white dark:bg-[#0F172A] text-amber-700 dark:text-amber-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span>QR Code Scanner</span>
          </button>
        </div>
      </div>

      {/* Universal Card Download Center (Available for Everyone in the Portal) */}
      {selectedUser && subTab !== 'scanner' && (
        <section
          aria-label="Employee I-Card and Visiting Card Download Section"
          className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-amber-500/40 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="space-y-1 min-w-0">
            <div className="text-[11px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold">
              Portal Download Center · Ready for {selectedUser.fullName} ({selectedUser.employeeCode})
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Every portal member can download their print-ready Corporate <strong>I-Card PDF</strong> (Front &amp; QR Back) and <strong>Visiting Card PDF</strong> (92mm × 54mm Front &amp; QR Back) with crop marks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadIdCardPdf}
              disabled={exportingIcard}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-display font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>{exportingIcard ? 'Generating I-Card...' : 'Download I-Card PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadVisitingCardPdf}
              disabled={exportingVisiting}
              className="px-4 py-2 bg-[#0B1F4B] hover:bg-[#102A63] dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 text-white font-display font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>
                {exportingVisiting ? 'Generating Visiting Card...' : 'Download Visiting Card PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadQrPng}
              disabled={!qrDataUrl}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#0F172A] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Download QR PNG</span>
            </button>

            {isChairman && (
              <button
                type="button"
                onClick={() => setEditingCardUser(selectedUser)}
                className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 border border-amber-400/70 dark:border-amber-700 text-amber-900 dark:text-amber-300 text-xs font-display font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit I-Card &amp; Visiting Card</span>
              </button>
            )}
          </div>
        </section>
      )}

      {feedbackMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-[11px] font-mono underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TABS 1 & 2: EMPLOYEE I-CARD & VISITING CARD */}
      {(subTab === 'icard' || subTab === 'visiting') && selectedUser && (
        <div className={`grid grid-cols-1 ${isChairman ? 'xl:grid-cols-12' : ''} gap-6`}>
          {/* Left Employee Selector List (Admin Chairman) */}
          {isChairman && (
            <div className="xl:col-span-4 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden shadow-xs">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-display font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    LGIPL Employee Directory ({availableUsers.length})
                  </h2>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, ID, phone, blood group..."
                    aria-label="Search employees for I-Card and Visiting Card"
                    className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[580px] overflow-y-auto">
                {filteredUsers.map((emp) => {
                  const isSelected = emp.id === selectedUser.id;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => setSelectedQrUserId(emp.id)}
                      className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-50/90 dark:bg-amber-500/10 border-l-4 border-amber-500'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {emp.avatarUrl ? (
                          <img
                            src={emp.avatarUrl}
                            alt={emp.fullName}
                            className="w-9 h-9 rounded-full object-cover object-top border border-amber-500/60 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 text-amber-700 dark:text-amber-400 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(emp.fullName)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {emp.fullName}
                          </div>
                          <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                            {emp.employeeCode}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {emp.designation}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {emp.bloodGroup && (
                          <span className="px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-[10px] font-mono font-bold text-red-700 dark:text-red-300">
                            {emp.bloodGroup}
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-mono ${
                            emp.status === 'ACTIVE'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {emp.status}
                        </span>
                      </div>
                    </button>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No matching employees found.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Right Card Preview Area */}
          <div className={`${isChairman ? 'xl:col-span-8' : 'max-w-4xl mx-auto w-full'} space-y-5`}>
            {/* SUB-TAB 1: EMPLOYEE I-CARD PREVIEW */}
            {subTab === 'icard' && (
              <>
                <div className="rounded-2xl bg-white dark:bg-[#1E293B] border-2 border-[#102A63]/40 dark:border-[#1E3A8A]/70 shadow-sm overflow-hidden">
                  {/* Top Corporate Dark Navy Blue Banner */}
                  <div
                    data-testid="icard-navy-header"
                    className="px-6 py-4 bg-[#0B1F4B] text-white border-b-4 border-amber-500 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-xl bg-white p-1.5 border-2 border-amber-400 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                        {!logoFailed ? (
                          <img
                            src={OFFICIAL_LGIPL_LOGO_SRC}
                            alt="LGIPL Logo"
                            onError={() => setLogoFailed(true)}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span className="text-xs font-display font-bold text-amber-600">LGI</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                          Official Corporate Employee Identity Card (I-Card)
                        </div>
                        {icardFields.companyName && (
                          <div className="text-sm sm:text-base font-display font-bold truncate">
                            {icardFields.companyName}
                          </div>
                        )}
                        {icardFields.statutoryLine && (
                          <div className="text-[11px] font-mono text-blue-100/90 truncate">
                            {icardFields.statutoryLine}
                          </div>
                        )}
                        {icardFields.addressLine && (
                          <div className="text-[10px] text-blue-200/80 truncate mt-0.5">
                            {icardFields.addressLine}
                          </div>
                        )}
                        {icardFields.contactLine && (
                          <div className="text-[10px] font-mono text-amber-200/90 truncate mt-0.5">
                            {icardFields.contactLine}
                          </div>
                        )}
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border shrink-0 ${
                        selectedUser.status === 'ACTIVE'
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                          : 'bg-red-500/20 border-red-400/50 text-red-300'
                      }`}
                    >
                      {selectedUser.status}
                    </span>
                  </div>

                  {/* Card Body: Portrait Photo & Details + Scannable QR Code */}
                  <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                    <div className="md:col-span-7 space-y-5">
                      <div className="flex items-center gap-4">
                        <div className="w-20 h-24 rounded-xl p-0.5 bg-linear-to-br from-amber-400 to-amber-600 shadow-xs shrink-0">
                          <div className="w-full h-full rounded-[10px] bg-white dark:bg-[#0F172A] overflow-hidden flex items-center justify-center">
                            {selectedUser.avatarUrl ? (
                              <img
                                src={selectedUser.avatarUrl}
                                alt={selectedUser.fullName}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <span className="text-amber-700 dark:text-amber-400 font-display font-bold text-2xl">
                                {getInitials(selectedUser.fullName)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white leading-tight">
                            {selectedUser.fullName}
                          </h2>
                          <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                            {selectedUser.designation}
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-1 rounded-md bg-[#0B1F4B] border border-amber-400/50 text-xs font-mono font-bold text-amber-300">
                              ID: {selectedUser.employeeCode}
                            </span>
                            <span className="px-2.5 py-1 rounded-md bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs font-mono font-bold text-red-700 dark:text-red-300 inline-flex items-center gap-1">
                              <Droplets className="w-3.5 h-3.5" />
                              <span>Blood Group: {selectedUser.bloodGroup || 'Not Specified'}</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                          <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Phone className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            <span>Phone Number</span>
                          </div>
                          <div className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100 mt-1">
                            {selectedUser.phone ? (
                              <a href={`tel:${selectedUser.phone}`} className="hover:underline">
                                {selectedUser.phone}
                              </a>
                            ) : (
                              <span className="text-slate-400 font-sans font-normal">
                                Not Provided
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                          <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Mail className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            <span>Official Email</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-900 dark:text-slate-100 mt-1 break-words">
                            {selectedUser.email}
                          </div>
                        </div>

                        <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                          <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <MapPin className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            <span>Residential Address</span>
                          </div>
                          <div className="text-xs text-slate-900 dark:text-slate-100 mt-1 leading-relaxed">
                            {selectedUser.residentialAddress || (
                              <span className="text-slate-400">
                                Not Provided — update in Profile or User Management to print on I-Card
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                              5-Tier Authority Role
                            </div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                              {selectedUser.roleTier}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                              Portal Login ID
                            </div>
                            <div className="text-xs font-mono font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                              {selectedUser.loginId}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right: High-Contrast Scannable QR Code */}
                    <div className="md:col-span-5 flex flex-col items-center justify-center p-5 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-3 text-center">
                        Scan QR to View Employee Details
                      </div>

                      <div className="p-3 bg-white rounded-xl border-2 border-slate-200 shadow-xs">
                        {qrLoading || !qrDataUrl ? (
                          <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-500 font-mono">
                            Generating QR...
                          </div>
                        ) : (
                          <img
                            src={qrDataUrl}
                            alt={`Employee QR Code for ${selectedUser.fullName} (${selectedUser.employeeCode})`}
                            data-testid="employee-qr-image"
                            className="w-48 h-48 object-contain block"
                          />
                        )}
                      </div>

                      <div className="mt-3 text-center">
                        <div className="text-sm font-mono font-bold text-slate-900 dark:text-white">
                          {selectedUser.employeeCode}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-[220px] leading-snug">
                          Works with the built-in LGIPL QR Scanner and any smartphone camera.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Secondary Footer Actions */}
                  <div className="px-6 py-3.5 bg-slate-50 dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleTestVerifyCard}
                        className="px-3.5 py-2 bg-[#0B1F4B] hover:bg-[#102A63] text-amber-300 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ScanLine className="w-3.5 h-3.5" />
                        <span>Verify in Scanner</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSubTab('visiting')}
                        className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Briefcase className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Preview Visiting Card</span>
                      </button>
                    </div>

                    {isChairman && (
                      <button
                        type="button"
                        onClick={() => setEditingCardUser(selectedUser)}
                        className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Card Details</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Encoded QR Payload Preview */}
                <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 p-4 space-y-2 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-display font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Encoded QR Payload (Shown Upon Scanning)
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Plain-Text Structured Format
                    </span>
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed overflow-x-auto">
                    {qrPayload}
                  </pre>
                </div>
              </>
            )}

            {/* SUB-TAB 2: OFFICIAL CORPORATE VISITING CARD PREVIEW (FRONT & BACK) */}
            {subTab === 'visiting' && (
              <div className="space-y-5" data-testid="visiting-card-preview">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* VISITING CARD FRONT */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Visiting Card — Front Side (92mm × 54mm)
                    </div>
                    <div
                      data-testid="visiting-card-front"
                      className="relative rounded-2xl bg-white text-slate-900 border-2 border-slate-300 dark:border-slate-500 shadow-md p-5 min-h-[240px] flex flex-col justify-between overflow-hidden"
                    >
                      <div className="absolute left-2.5 top-4 bottom-4 w-1 rounded-full bg-amber-600" />
                      <div className="pl-3 space-y-3">
                        {/* Company Logo + Brand */}
                        <div className="flex items-center gap-3 pb-3 border-b border-slate-200">
                          <div className="w-11 h-11 rounded-lg bg-white p-1 border border-slate-300 shadow-2xs flex items-center justify-center shrink-0 overflow-hidden">
                            {!logoFailed ? (
                              <img
                                src={OFFICIAL_LGIPL_LOGO_SRC}
                                alt="LGIPL Logo"
                                onError={() => setLogoFailed(true)}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-[10px] font-display font-bold text-amber-600">
                                LGI
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            {visitingFields.companyName && (
                              <div className="text-xs font-display font-bold tracking-wide uppercase leading-snug text-slate-900">
                                {visitingFields.companyName}
                              </div>
                            )}
                            {visitingFields.cin && (
                              <div className="text-[10px] font-mono font-semibold text-amber-700">
                                CIN: {visitingFields.cin}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Person Name & Designation */}
                        <div>
                          <div className="text-lg font-display font-bold text-slate-900 leading-tight">
                            {selectedUser.fullName}
                          </div>
                          <div className="text-xs font-semibold text-amber-700 mt-0.5">
                            {selectedUser.designation}
                          </div>
                        </div>
                      </div>

                      {/* Contact Info Footer */}
                      <div className="pl-3 pt-3 space-y-1 text-[11px]">
                        <div className="flex items-center justify-between gap-2 font-mono text-slate-800">
                          <span>
                            {selectedUser.phone || visitingFields.contactNumbers
                              ? `Ph: ${selectedUser.phone || visitingFields.contactNumbers}`
                              : ''}
                          </span>
                          <span className="font-bold text-amber-700">{selectedUser.employeeCode}</span>
                        </div>
                        <div className="font-mono text-slate-700 break-words">
                          {selectedUser.email}
                        </div>
                        {visitingFields.addressLine && (
                          <div className="text-[10px] text-slate-500 leading-snug pt-0.5">
                            {visitingFields.addressLine}
                          </div>
                        )}
                        {visitingFields.website && (
                          <div className="text-[10px] font-mono text-amber-700 leading-snug">
                            {visitingFields.website}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* VISITING CARD BACK (WITH QR CODE) */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Visiting Card — Back Side (Scannable QR)
                    </div>
                    <div
                      data-testid="visiting-card-back"
                      className="rounded-2xl bg-white text-slate-900 border-2 border-slate-300 dark:border-slate-500 shadow-md overflow-hidden min-h-[240px] flex flex-col justify-between"
                    >
                      <div className="px-4 py-2.5 bg-white border-b-2 border-amber-500">
                        <div className="text-[10px] font-display font-bold uppercase tracking-wider text-slate-900 truncate">
                          {visitingFields.companyName || 'Official Corporate Visiting Card'}
                        </div>
                      </div>

                      <div className="p-4 flex items-center justify-between gap-4 flex-1">
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="w-11 h-11 rounded-lg bg-white p-1 border border-amber-500 flex items-center justify-center overflow-hidden shadow-2xs">
                            {!logoFailed ? (
                              <img
                                src={OFFICIAL_LGIPL_LOGO_SRC}
                                alt="LGIPL Logo"
                                onError={() => setLogoFailed(true)}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="text-[10px] font-display font-bold text-amber-600">
                                LGI
                              </span>
                            )}
                          </div>
                          {visitingFields.addressLine && (
                            <div>
                              <div className="text-[11px] font-bold text-slate-900">
                                Registered Corporate Office
                              </div>
                              <div className="text-[10px] text-slate-600 leading-snug mt-0.5">
                                {visitingFields.addressLine}
                              </div>
                            </div>
                          )}
                          {(visitingFields.contactNumbers ||
                            visitingFields.email ||
                            visitingFields.website ||
                            visitingFields.gstin ||
                            visitingFields.pan) && (
                            <div className="text-[10px] font-mono text-slate-700 space-y-0.5">
                              {visitingFields.contactNumbers && (
                                <div>Ph: {visitingFields.contactNumbers}</div>
                              )}
                              {visitingFields.email && (
                                <div className="break-words">{visitingFields.email}</div>
                              )}
                              {visitingFields.website && (
                                <div className="text-amber-700 break-words">
                                  {visitingFields.website}
                                </div>
                              )}
                              {visitingFields.gstin && (
                                <div className="text-slate-500">
                                  GSTIN: {visitingFields.gstin}
                                </div>
                              )}
                              {visitingFields.pan && (
                                <div className="text-slate-500">PAN: {visitingFields.pan}</div>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col items-center shrink-0">
                          <div className="p-2 bg-slate-50 rounded-xl border border-slate-300">
                            {qrLoading || !qrDataUrl ? (
                              <div className="w-24 h-24 flex items-center justify-center text-[10px] font-mono text-slate-500">
                                Loading...
                              </div>
                            ) : (
                              <img
                                src={qrDataUrl}
                                alt={`Visiting Card QR for ${selectedUser.fullName}`}
                                className="w-24 h-24 object-contain block"
                              />
                            )}
                          </div>
                          <div className="text-[10px] font-mono font-bold text-slate-900 mt-1.5">
                            {selectedUser.employeeCode}
                          </div>
                          <div className="text-[9px] text-slate-500">Scan to verify</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Switch & Edit Bar */}
                <div className="p-4 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    The exported Visiting Card PDF includes exact <strong>92mm × 54mm</strong> Front &amp; Back layouts with corner trim marks ready for print shops.
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSubTab('icard')}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Back to I-Card</span>
                    </button>
                    {isChairman && (
                      <button
                        type="button"
                        onClick={() => setEditingCardUser(selectedUser)}
                        className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/70 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Card Details</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: LIVE QR CODE SCANNER */}
      {subTab === 'scanner' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Column: Camera + Upload Image + Manual / USB Input */}
          <div className="xl:col-span-5 space-y-5">
            {/* 1. Live Camera Scanner */}
            <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h2 className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    1. Live Camera QR Scanner
                  </h2>
                </div>
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Start Camera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-3 py-1.5 bg-red-600 hover:bg-red-500 text-white font-display font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CameraOff className="w-3.5 h-3.5" />
                    <span>Stop Camera</span>
                  </button>
                )}
              </div>

              <div className="p-4 space-y-3">
                <div className="relative aspect-4/3 w-full rounded-xl bg-slate-950 overflow-hidden border border-slate-700 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                  />
                  <canvas ref={scanCanvasRef} className="hidden" />

                  {cameraActive ? (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-48 h-48 border-2 border-amber-400/90 rounded-xl shadow-[0_0_0_9999px_rgba(15,23,42,0.45)]" />
                    </div>
                  ) : (
                    <div className="text-center px-6 space-y-2">
                      <ScanLine className="w-10 h-10 text-amber-400/70 mx-auto" />
                      <div className="text-xs font-semibold text-slate-200">
                        Camera Scanner Ready
                      </div>
                      <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                        Click &ldquo;Start Camera&rdquo; and point at any LGIPL I-Card or Visiting Card QR Code to automatically read Employee ID, Blood Group, Phone, and Address.
                      </p>
                    </div>
                  )}
                </div>

                {cameraError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200"
                  >
                    {cameraError}
                  </div>
                )}
              </div>
            </div>

            {/* 2. Upload QR Code Image */}
            <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h2 className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  2. Scan From QR Image File
                </h2>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Upload a saved Employee QR PNG/JPG or photo of an I-Card / Visiting Card to decode instantly without a webcam.
              </p>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="qr-image-upload"
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQrImage}
                  aria-label="Upload QR code image to scan"
                  className="block w-full text-xs text-slate-700 dark:text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-slate-300 dark:file:border-slate-700 file:text-xs file:font-semibold file:bg-slate-100 dark:file:bg-[#0F172A] file:text-slate-800 dark:file:text-slate-200 hover:file:bg-slate-200 dark:hover:file:bg-slate-800 file:cursor-pointer cursor-pointer"
                />
              </div>
              {uploadError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200"
                >
                  {uploadError}
                </div>
              )}
            </div>

            {/* 3. Manual / USB Handheld Scanner Input */}
            <form
              onSubmit={handleManualScanSubmit}
              className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <label
                  htmlFor="manual-qr-input"
                  className="text-xs font-display font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200"
                >
                  3. Manual Lookup / USB Scanner Input
                </label>
              </div>
              <textarea
                id="manual-qr-input"
                rows={3}
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Enter Employee ID (e.g. LUIT-EMP-001) or paste scanned QR text..."
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 font-display font-bold text-xs rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Verify Employee QR / ID</span>
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Verified Employee Details Card + Scan History */}
          <div className="xl:col-span-7 space-y-5">
            <div
              data-testid="qr-scan-result-panel"
              className="rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden"
            >
              {!scanResult ? (
                <div className="p-12 text-center space-y-2.5">
                  <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
                    <ScanLine className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                  </div>
                  <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                    Awaiting Employee QR Scan
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    Scan any I-Card or Visiting Card QR code using the live camera, upload a QR image, or enter an Employee ID (`LUIT-EMP-001`) to display verified identity, Blood Group, Phone Number, and Residential Address.
                  </p>
                </div>
              ) : scanResult.verificationStatus === 'UNRECOGNIZED' || !scanResult.data ? (
                <div className="p-6 space-y-3">
                  <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 flex items-start gap-3">
                    <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-mono font-bold uppercase text-red-700 dark:text-red-300">
                        UNRECOGNIZED QR CODE
                      </div>
                      <p className="text-xs text-red-700 dark:text-red-200 mt-1">
                        {scanResult.error || 'Could not verify this QR code as an LGIPL employee ID.'}
                      </p>
                    </div>
                  </div>
                  <pre className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-400 whitespace-pre-wrap break-all">
                    {scanResult.rawText}
                  </pre>
                </div>
              ) : (
                <div>
                  <div
                    className={`px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b ${
                      scanResult.verificationStatus === 'VERIFIED_ACTIVE'
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : scanResult.verificationStatus === 'SUSPENDED_ACCOUNT'
                          ? 'bg-red-700 text-white border-red-800'
                          : 'bg-amber-600 text-slate-950 border-amber-700'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {scanResult.verificationStatus === 'VERIFIED_ACTIVE' ? (
                        <ShieldCheck className="w-5 h-5 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-5 h-5 shrink-0" />
                      )}
                      <div>
                        <div className="text-xs font-mono font-bold uppercase tracking-wider">
                          {scanResult.verificationStatus === 'VERIFIED_ACTIVE'
                            ? 'VERIFIED ACTIVE EMPLOYEE'
                            : scanResult.verificationStatus === 'SUSPENDED_ACCOUNT'
                              ? 'SUSPENDED EMPLOYEE ACCOUNT'
                              : 'QR CARD DECODED (EMBEDDED DETAILS)'}
                        </div>
                        <div className="text-[11px] opacity-90">
                          {scanResult.data.companyName}
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] font-mono opacity-90">
                      Scanned: {new Date(scanResult.scannedAt).toLocaleTimeString()}
                    </div>
                  </div>

                  <div className="p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-4">
                        {scanResult.matchedUser?.avatarUrl ? (
                          <img
                            src={scanResult.matchedUser.avatarUrl}
                            alt={scanResult.data.fullName}
                            className="w-16 h-20 rounded-xl object-cover object-top border-2 border-amber-500 shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-[#0F172A] border-2 border-amber-500/60 text-amber-700 dark:text-amber-400 font-display font-bold text-xl flex items-center justify-center shrink-0">
                            {getInitials(scanResult.data.fullName || scanResult.data.employeeCode)}
                          </div>
                        )}
                        <div>
                          <div className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400">
                            Employee ID: {scanResult.data.employeeCode}
                          </div>
                          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                            {scanResult.data.fullName || 'Unlisted Employee'}
                          </h2>
                          <div className="text-xs text-slate-600 dark:text-slate-400">
                            {scanResult.data.designation || 'Designation N/A'}
                          </div>
                        </div>
                      </div>

                      <div className="px-4 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-center shrink-0">
                        <div className="text-[10px] font-mono uppercase text-red-600 dark:text-red-300 flex items-center justify-center gap-1">
                          <Droplets className="w-3 h-3" />
                          <span>Blood Group</span>
                        </div>
                        <div className="text-lg font-mono font-bold text-red-700 dark:text-red-200 mt-0.5">
                          {scanResult.data.bloodGroup || 'N/A'}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Phone Number</span>
                        </div>
                        <div className="text-sm font-mono font-semibold text-slate-900 dark:text-white mt-1">
                          {scanResult.data.phone ? (
                            <a
                              href={`tel:${scanResult.data.phone}`}
                              className="text-amber-700 dark:text-amber-400 hover:underline"
                            >
                              {scanResult.data.phone}
                            </a>
                          ) : (
                            'Not Provided'
                          )}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Official Email</span>
                        </div>
                        <div className="text-xs font-mono text-slate-900 dark:text-white mt-1.5 break-words">
                          {scanResult.data.email || 'Not Provided'}
                        </div>
                      </div>

                      <div className="sm:col-span-2 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>Residential Address</span>
                        </div>
                        <div className="text-xs text-slate-900 dark:text-slate-100 mt-1 leading-relaxed">
                          {scanResult.data.residentialAddress || 'Not Provided'}
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                          Role Tier
                        </div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {scanResult.data.roleTier || 'Standard Staff'}
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
                        <div className="text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                          Account Status
                        </div>
                        <div
                          className={`text-xs font-mono font-bold mt-0.5 ${
                            scanResult.data.status === 'ACTIVE'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {scanResult.data.status}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {scanHistory.length > 0 && (
              <div className="rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
                <div className="px-4 py-3 bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-display font-bold text-slate-700 dark:text-slate-300">
                    <History className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Recent Scans ({scanHistory.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScanHistory([])}
                    className="text-[11px] font-mono text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear Log</span>
                  </button>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {scanHistory.map((item, idx) => (
                    <button
                      key={`${item.scannedAt}-${idx}`}
                      type="button"
                      onClick={() => setScanResult(item)}
                      className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {item.data
                            ? `${item.data.employeeCode} · ${item.data.fullName || 'Unknown'}`
                            : 'Unrecognized QR'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {item.data?.bloodGroup ? `BG: ${item.data.bloodGroup} · ` : ''}
                          {item.data?.phone || item.verificationStatus}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {new Date(item.scannedAt).toLocaleTimeString()}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin Chairman Unified Card Editor (Company + Employee for I-Card & Visiting Card) */}
      {isChairman && (
        <AdminCardEditorModal
          isOpen={Boolean(editingCardUser)}
          user={editingCardUser}
          allUsers={users}
          companyProfile={companyProfile}
          onClose={() => setEditingCardUser(null)}
          onSaveBoth={async ({ companyUpdates, userId, userUpdates }) => {
            await updateCompanyProfile(companyUpdates);
            await updateEmployeeProfile(userId, userUpdates);
            setFeedbackMsg(
              `Saved Company & Cardholder changes and refreshed both I-Card and Visiting Card for ${userUpdates.fullName || 'employee'}.`
            );
          }}
        />
      )}
    </div>
  );
};
