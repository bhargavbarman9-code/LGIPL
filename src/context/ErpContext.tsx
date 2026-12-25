import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  getSecondaryAdminAuth,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ApprovalStatus,
  CompanyProfile,
  CrmLeadRecord,
  CrmStage,
  ErpBackupSnapshot,
  ErpModuleTab,
  ErpUser,
  InvoiceRecord,
  LineItem,
  PaymentMode,
  PayrollSheetRecord,
  QuotationRecord,
  ReceiptRecord,
  RoleTierName,
  TaxMode,
  TenderRecord,
  TenderStatus,
  VoucherRecord,
} from '../types/erp';
import {
  calculateDocumentTotals,
  computeMonthlyPayroll,
  generateNextCode,
  getUserTierNumber,
  transitionApprovalState,
} from '../utils/erpEngine';
import {
  buildBackupFilename,
  createBackupSnapshot,
  MAX_VAULT_BACKUPS,
  validateBackupPayload,
} from '../utils/backupReset';
import {
  buildLoginDirectoryDocs,
  findMatchingLocalUser,
  isCloudSyncedUserId,
  isEmailIdentifier,
  isValidLookupKeyFormat,
  LoginDirectoryEntry,
  mapFirebaseAuthErrorToMessage,
  normalizeLookupKey,
} from '../utils/authDirectory';
import { validateAdminUserEdit } from '../utils/userManagement';
import { DEFAULT_COMPANY_PROFILE, validateCompanyProfile } from '../utils/companyProfile';
import { normalizeBloodGroup } from '../utils/employeeQr';

const MASTER_ADMIN_USER: ErpUser = {
  id: 'master-chairman-bhargav09',
  employeeCode: 'LUIT-EMP-001',
  loginId: 'Bhargav09',
  email: 'bhargav09@luitglobal.com',
  phone: '9531289572',
  bloodGroup: '',
  residentialAddress: 'GS Road, Guwahati, Assam - 781005',
  fullName: 'Bhargav Barman',
  designation: 'Admin Chairman',
  roleTier: 'Admin Chairman',
  roleTierNumber: 5,
  department: 'Executive Chairman Office',
  status: 'ACTIVE',
  basicSalary: 150000,
  hra: 60000,
  allowances: 40000,
  pfDeduction: 1800,
  professionalTax: 208,
  bankName: 'State Bank of India - Guwahati Main Branch',
  bankAccountNo: '30984125789',
  ifscCode: 'SBIN0000078',
  assignedPassword: 'Lgipl@2026',
  createdByUid: 'master-chairman-bhargav09',
  createdAt: '2026-11-11T00:00:00.000Z',
};

const STORAGE_KEYS = {
  SESSION_USER_ID: 'lgipl_erp_active_user_id_v1',
  THEME: 'lgipl_erp_theme_v1',
  USERS: 'lgipl_erp_users_v1',
  QUOTATIONS: 'lgipl_erp_quotations_v1',
  INVOICES: 'lgipl_erp_invoices_v1',
  VOUCHERS: 'lgipl_erp_vouchers_v1',
  RECEIPTS: 'lgipl_erp_receipts_v1',
  PAYROLL: 'lgipl_erp_payroll_v1',
  CRM_LEADS: 'lgipl_erp_crm_leads_v1',
  TENDERS: 'lgipl_erp_tenders_v1',
  DELETION_HISTORY: 'lgipl_erp_deletion_history_v1',
  BACKUP_VAULT: 'lgipl_erp_backup_vault_v1',
  COMPANY_PROFILE: 'lgipl_erp_company_profile_v1',
};

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveStored<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues
  }
}

export type ApprovalCollectionKey =
  | 'quotations'
  | 'invoices'
  | 'vouchers'
  | 'receipts'
  | 'payroll';

export type DeletableCollectionKey =
  | ApprovalCollectionKey
  | 'crm_leads'
  | 'tenders';

export interface DeletionAuditEntry {
  id: string;
  collectionKey: DeletableCollectionKey;
  recordId: string;
  recordCode: string;
  recordTitle: string;
  reason: string;
  deletedBy: string;
  deletedAt: string;
}

export type ThemeMode = 'dark' | 'light';

interface ErpContextValue {
  currentUser: ErpUser | null;
  authLoading: boolean;
  firebaseAuthConnected: boolean;
  emailAuthProviderStatus: 'unknown' | 'enabled' | 'console_setup_needed';
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (mode: ThemeMode) => void;
  activeTab: ErpModuleTab;
  setActiveTab: (tab: ErpModuleTab) => void;
  selectedQrUserId: string | null;
  setSelectedQrUserId: (userId: string | null) => void;
  openEmployeeQrCard: (userId: string) => void;
  quickCreateIntent: string | null;
  setQuickCreateIntent: (intent: string | null) => void;
  users: ErpUser[];
  quotations: QuotationRecord[];
  invoices: InvoiceRecord[];
  vouchers: VoucherRecord[];
  receipts: ReceiptRecord[];
  payroll: PayrollSheetRecord[];
  crmLeads: CrmLeadRecord[];
  tenders: TenderRecord[];
  deletionHistory: DeletionAuditEntry[];
  backupVault: ErpBackupSnapshot[];
  companyProfile: CompanyProfile;
  updateCompanyProfile: (updates: Partial<CompanyProfile>) => Promise<CompanyProfile>;
  signInWithCredentials: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signInWithGoogleAdmin: () => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  updateOwnProfilePhoto: (avatarUrl: string) => Promise<void>;
  updateOwnProfile: (
    updates: Partial<
      Pick<
        ErpUser,
        | 'fullName'
        | 'email'
        | 'phone'
        | 'bloodGroup'
        | 'residentialAddress'
        | 'designation'
        | 'department'
        | 'loginId'
        | 'bankName'
        | 'bankAccountNo'
        | 'ifscCode'
        | 'avatarUrl'
      >
    >
  ) => Promise<void>;
  optimizeStorage: () => { removedEntries: number };
  createBackupInStorage: (
    label?: string,
    trigger?: ErpBackupSnapshot['trigger']
  ) => ErpBackupSnapshot;
  downloadBackupSnapshot: (snapshot?: ErpBackupSnapshot) => void;
  deleteBackupSnapshot: (backupId: string) => void;
  restoreFromBackupSnapshot: (
    snapshot: ErpBackupSnapshot,
    options?: { restoreUsers?: boolean }
  ) => Promise<{ restoredCount: number }>;
  importBackupJsonText: (
    jsonText: string,
    options?: { saveToVault?: boolean; restoreImmediately?: boolean }
  ) => Promise<{ ok: boolean; snapshot?: ErpBackupSnapshot; error?: string }>;
  executeFactoryReset: (options: {
    reason: string;
    saveBackupBeforeReset: boolean;
    downloadBackupBeforeReset: boolean;
    backupLabel?: string;
    eraseNonMasterUsers: boolean;
  }) => Promise<{
    erasedCounts: {
      quotations: number;
      invoices: number;
      vouchers: number;
      receipts: number;
      payroll: number;
      crmLeads: number;
      tenders: number;
      employees: number;
      deletionLogs: number;
    };
    savedBackup?: ErpBackupSnapshot;
    firestoreDeletedCount: number;
  }>;
  createQuotation: (input: {
    clientName: string;
    clientGstin: string;
    clientAddress: string;
    subject: string;
    validUntil: string;
    taxType: TaxMode;
    items: LineItem[];
  }) => Promise<QuotationRecord>;
  createInvoice: (input: {
    invoiceDate: string;
    dueDate: string;
    clientName: string;
    clientGstin: string;
    clientAddress: string;
    placeOfSupply: string;
    taxType: TaxMode;
    items: LineItem[];
  }) => Promise<InvoiceRecord>;
  createVoucher: (input: {
    voucherDate: string;
    paidTo: string;
    ledgerHead: string;
    amount: number;
    paymentMode: PaymentMode;
    referenceNo: string;
    narration: string;
    linkedTenderId?: string;
  }) => Promise<VoucherRecord>;
  createReceipt: (input: {
    receiptDate: string;
    receivedFrom: string;
    creditLedger: string;
    amount: number;
    paymentMode: PaymentMode;
    reference: string;
    narration: string;
  }) => Promise<ReceiptRecord>;
  createPayrollSheet: (monthYear: string) => Promise<PayrollSheetRecord>;
  disburseApprovedPayroll: (payrollId: string) => Promise<VoucherRecord>;
  createCrmLead: (input: {
    companyName: string;
    contactPerson: string;
    contactPhone: string;
    contactEmail: string;
    estimatedValue: number;
    stage: CrmStage;
    sector: string;
    notes: string;
  }) => Promise<CrmLeadRecord>;
  updateCrmLeadStage: (leadId: string, stage: CrmStage) => Promise<void>;
  createTender: (input: {
    tenderReferenceNo: string;
    issuingAuthority: string;
    projectTitle: string;
    estimatedTenderValue: number;
    emdAmount: number;
    submissionDeadline: string;
    tenderStatus: TenderStatus;
  }) => Promise<TenderRecord>;
  updateTenderStatus: (tenderId: string, status: TenderStatus) => Promise<void>;
  generateEmdVoucherForTender: (tenderId: string, paymentMode: PaymentMode) => Promise<VoucherRecord>;
  processApprovalAction: (
    collectionKey: ApprovalCollectionKey,
    recordId: string,
    action: 'APPROVED' | 'REJECTED' | 'OVERRIDE_APPROVED' | 'FORWARDED_TO_BOARD_CHAIRMAN',
    remarks: string
  ) => Promise<void>;
  deleteRecord: (
    collectionKey: DeletableCollectionKey,
    recordId: string,
    reason: string
  ) => Promise<void>;
  createEmployeeAccount: (input: {
    fullName: string;
    loginId: string;
    email: string;
    phone?: string;
    bloodGroup?: string;
    residentialAddress?: string;
    password: string;
    designation: string;
    roleTier: RoleTierName;
    roleTierNumber: number;
    department: string;
    basicSalary: number;
    hra: number;
    allowances: number;
    pfDeduction: number;
    professionalTax: number;
    bankName: string;
    bankAccountNo: string;
    ifscCode: string;
  }) => Promise<ErpUser>;
  updateEmployeeProfile: (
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
  deleteEmployeeAccount: (userId: string, reason: string) => Promise<void>;
  syncAllEmployeesToCloud: () => Promise<{ synced: number; failed: string[] }>;
}

const ErpContext = createContext<ErpContextValue | null>(null);

export const ErpProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Initialize with ONLY ONE master administrator profile and ZERO operational dummy records
  const [users, setUsers] = useState<ErpUser[]>(() => {
    const stored = loadStored<ErpUser[]>(STORAGE_KEYS.USERS, [MASTER_ADMIN_USER]);
    const hasMaster = stored.some(
      (u) =>
        u.email.toLowerCase() === MASTER_ADMIN_USER.email.toLowerCase() ||
        u.loginId.toLowerCase() === MASTER_ADMIN_USER.loginId.toLowerCase()
    );
    return hasMaster ? stored : [MASTER_ADMIN_USER, ...stored];
  });

  const [quotations, setQuotations] = useState<QuotationRecord[]>(() =>
    loadStored<QuotationRecord[]>(STORAGE_KEYS.QUOTATIONS, [])
  );
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() =>
    loadStored<InvoiceRecord[]>(STORAGE_KEYS.INVOICES, [])
  );
  const [vouchers, setVouchers] = useState<VoucherRecord[]>(() =>
    loadStored<VoucherRecord[]>(STORAGE_KEYS.VOUCHERS, [])
  );
  const [receipts, setReceipts] = useState<ReceiptRecord[]>(() =>
    loadStored<ReceiptRecord[]>(STORAGE_KEYS.RECEIPTS, [])
  );
  const [payroll, setPayroll] = useState<PayrollSheetRecord[]>(() =>
    loadStored<PayrollSheetRecord[]>(STORAGE_KEYS.PAYROLL, [])
  );
  const [crmLeads, setCrmLeads] = useState<CrmLeadRecord[]>(() =>
    loadStored<CrmLeadRecord[]>(STORAGE_KEYS.CRM_LEADS, [])
  );
  const [tenders, setTenders] = useState<TenderRecord[]>(() =>
    loadStored<TenderRecord[]>(STORAGE_KEYS.TENDERS, [])
  );
  const [deletionHistory, setDeletionHistory] = useState<DeletionAuditEntry[]>(() =>
    loadStored<DeletionAuditEntry[]>(STORAGE_KEYS.DELETION_HISTORY, [])
  );
  const [backupVault, setBackupVault] = useState<ErpBackupSnapshot[]>(() =>
    loadStored<ErpBackupSnapshot[]>(STORAGE_KEYS.BACKUP_VAULT, [])
  );
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(() => {
    const stored = loadStored<Partial<CompanyProfile> | null>(STORAGE_KEYS.COMPANY_PROFILE, null);
    return stored ? { ...DEFAULT_COMPANY_PROFILE, ...stored, id: 'profile' } : DEFAULT_COMPANY_PROFILE;
  });

  const [currentUserId, setCurrentUserId] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEYS.SESSION_USER_ID)
  );
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [firebaseAuthConnected, setFirebaseAuthConnected] = useState<boolean>(false);
  const [emailAuthProviderStatus, setEmailAuthProviderStatus] = useState<
    'unknown' | 'enabled' | 'console_setup_needed'
  >('unknown');
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });
  const [activeTab, setActiveTab] = useState<ErpModuleTab>('dashboard');
  const [selectedQrUserId, setSelectedQrUserId] = useState<string | null>(null);
  const [quickCreateIntent, setQuickCreateIntent] = useState<string | null>(null);

  const openEmployeeQrCard = (userId: string) => {
    setSelectedQrUserId(userId);
    setActiveTab('employee_qr');
  };

  const broadcastRef = useRef<BroadcastChannel | null>(null);

  // Sync theme with <html class="dark"> and body data-theme
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    root.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode);
  };

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const currentUser = useMemo(() => {
    if (!currentUserId) return null;
    const exact = users.find((u) => u.id === currentUserId);
    if (exact) return exact;
    const fbUser = auth.currentUser;
    if (fbUser) {
      const byUid = users.find((u) => u.id === fbUser.uid);
      if (byUid) return byUid;
      const fbEmail = (fbUser.email || '').toLowerCase();
      if (fbEmail) {
        const byEmail = users.find((u) => u.email.toLowerCase() === fbEmail);
        if (byEmail) return byEmail;
      }
    }
    return null;
  }, [currentUserId, users, firebaseAuthConnected]);

  // Persist state locally and broadcast across tabs for instant zero-latency sync
  useEffect(() => {
    saveStored(STORAGE_KEYS.USERS, users);
  }, [users]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.QUOTATIONS, quotations);
  }, [quotations]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.INVOICES, invoices);
  }, [invoices]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.VOUCHERS, vouchers);
  }, [vouchers]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.RECEIPTS, receipts);
  }, [receipts]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.PAYROLL, payroll);
  }, [payroll]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.CRM_LEADS, crmLeads);
  }, [crmLeads]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.TENDERS, tenders);
  }, [tenders]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.DELETION_HISTORY, deletionHistory);
  }, [deletionHistory]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.BACKUP_VAULT, backupVault);
  }, [backupVault]);
  useEffect(() => {
    saveStored(STORAGE_KEYS.COMPANY_PROFILE, companyProfile);
  }, [companyProfile]);

  // Real-time listener for public corporate letterhead/statutory profile (readable on login & workspace; writable ONLY by Admin Chairman)
  useEffect(() => {
    const profileRef = doc(db, 'company_settings', 'profile');
    const unsub = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<CompanyProfile>;
          setCompanyProfile({
            ...DEFAULT_COMPANY_PROFILE,
            ...data,
            id: 'profile',
            customItems: Array.isArray(data.customItems) ? data.customItems : [],
          });
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, 'company_settings/profile');
        } catch {
          // Handled gracefully with local fallback
        }
      }
    );
    return () => unsub();
  }, []);

  // Cross-tab BroadcastChannel listener
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('lgipl_erp_realtime_sync');
    broadcastRef.current = channel;
    channel.onmessage = (event) => {
      const { type } = event.data || {};
      if (type === 'SYNC_ALL') {
        setUsers(loadStored(STORAGE_KEYS.USERS, [MASTER_ADMIN_USER]));
        setQuotations(loadStored(STORAGE_KEYS.QUOTATIONS, []));
        setInvoices(loadStored(STORAGE_KEYS.INVOICES, []));
        setVouchers(loadStored(STORAGE_KEYS.VOUCHERS, []));
        setReceipts(loadStored(STORAGE_KEYS.RECEIPTS, []));
        setPayroll(loadStored(STORAGE_KEYS.PAYROLL, []));
        setCrmLeads(loadStored(STORAGE_KEYS.CRM_LEADS, []));
        setTenders(loadStored(STORAGE_KEYS.TENDERS, []));
        setDeletionHistory(loadStored(STORAGE_KEYS.DELETION_HISTORY, []));
        setBackupVault(loadStored(STORAGE_KEYS.BACKUP_VAULT, []));
        const storedCompany = loadStored<Partial<CompanyProfile> | null>(
          STORAGE_KEYS.COMPANY_PROFILE,
          null
        );
        if (storedCompany) {
          setCompanyProfile({ ...DEFAULT_COMPANY_PROFILE, ...storedCompany, id: 'profile' });
        }
      }
    };
    return () => {
      channel.close();
    };
  }, []);

  const notifyBroadcast = () => {
    broadcastRef.current?.postMessage({ type: 'SYNC_ALL', timestamp: Date.now() });
  };

  const masterAutoConnectAttemptedRef = useRef(false);
  const autoCloudSyncRunningRef = useRef(false);
  const loginDirHealAttemptedRef = useRef(false);

  const syncLoginDirectoryForUser = async (user: ErpUser) => {
    if (!auth.currentUser) return;
    const entries = buildLoginDirectoryDocs(user);
    for (const entry of entries) {
      await syncDocToFirestore(
        'login_directory',
        entry.lookupKey,
        entry as unknown as Record<string, unknown>,
        OperationType.WRITE
      );
    }
  };

  const ensureMasterAdminFirebaseAuth = async (
    email: string,
    password: string
  ): Promise<boolean> => {
    if (auth.currentUser) {
      setFirebaseAuthConnected(true);
      setEmailAuthProviderStatus('enabled');
      return true;
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();
    if (!cleanEmail || cleanPass.length < 6) return false;
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
      setFirebaseAuthConnected(true);
      setEmailAuthProviderStatus('enabled');
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/operation-not-allowed') {
        setEmailAuthProviderStatus('console_setup_needed');
        return false;
      }
      if (
        cleanEmail === MASTER_ADMIN_USER.email &&
        (code === 'auth/user-not-found' || code === 'auth/invalid-credential')
      ) {
        try {
          await createUserWithEmailAndPassword(auth, cleanEmail, cleanPass);
          setFirebaseAuthConnected(true);
          setEmailAuthProviderStatus('enabled');
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }
  };

  const provisionOrFetchEmployeeAuthUid = async (
    email: string,
    password: string
  ): Promise<{ uid?: string; errorCode?: string }> => {
    const secondaryAuth = getSecondaryAdminAuth();
    try {
      const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
      setEmailAuthProviderStatus('enabled');
      return { uid: cred.user.uid };
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/operation-not-allowed') {
        setEmailAuthProviderStatus('console_setup_needed');
        return { errorCode: code };
      }
      if (code === 'auth/email-already-in-use') {
        try {
          const existingCred = await signInWithEmailAndPassword(secondaryAuth, email, password);
          setEmailAuthProviderStatus('enabled');
          return { uid: existingCred.user.uid };
        } catch (signInErr: unknown) {
          return { errorCode: (signInErr as { code?: string })?.code || code };
        }
      }
      return { errorCode: code || 'auth/unknown' };
    } finally {
      try {
        await secondaryAuth.signOut();
      } catch {
        // Ignore secondary signout errors
      }
    }
  };

  // Monitor Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        setFirebaseAuthConnected(true);
        setEmailAuthProviderStatus('enabled');
        const fbEmail = (fbUser.email || '').toLowerCase();
        const isMasterEmail =
          fbEmail === 'bhargavbarman9@gmail.com' ||
          fbEmail === 'bhargav09@luitglobal.com';
        if (isMasterEmail) {
          const existingLocalMaster = loadStored<ErpUser[]>(STORAGE_KEYS.USERS, [
            MASTER_ADMIN_USER,
          ]).find(
            (u) =>
              u.employeeCode === 'LUIT-EMP-001' ||
              u.email.toLowerCase() === MASTER_ADMIN_USER.email
          );
          const masterProfile: ErpUser = {
            ...(existingLocalMaster || MASTER_ADMIN_USER),
            id: fbUser.uid,
            email: existingLocalMaster?.email || MASTER_ADMIN_USER.email,
            roleTier: 'Admin Chairman',
            status: 'ACTIVE',
          };
          setUsers((prev) => {
            const withoutOldMaster = prev.filter(
              (u) =>
                u.employeeCode !== 'LUIT-EMP-001' &&
                u.email.toLowerCase() !== MASTER_ADMIN_USER.email &&
                u.id !== fbUser.uid
            );
            return [masterProfile, ...withoutOldMaster];
          });
          setCurrentUserId((prevId) => {
            if (!prevId || prevId === MASTER_ADMIN_USER.id || prevId === existingLocalMaster?.id) {
              localStorage.setItem(STORAGE_KEYS.SESSION_USER_ID, fbUser.uid);
              return fbUser.uid;
            }
            return prevId;
          });
          try {
            await setDoc(doc(db, 'users', fbUser.uid), JSON.parse(JSON.stringify(masterProfile)), {
              merge: true,
            });
            const dirEntries = buildLoginDirectoryDocs(masterProfile);
            for (const entry of dirEntries) {
              await setDoc(doc(db, 'login_directory', entry.lookupKey), entry, { merge: true });
            }
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.WRITE, `users/${fbUser.uid}`);
            } catch {
              // Handled & logged
            }
          }
        } else {
          // Restore non-admin employee session cleanly on page reload or cleared localStorage
          try {
            const empSnap = await getDoc(doc(db, 'users', fbUser.uid));
            if (empSnap.exists()) {
              const empProfile: ErpUser = {
                ...(empSnap.data() as ErpUser),
                id: fbUser.uid,
              };
              if (empProfile.status === 'ACTIVE') {
                setUsers((prev) => {
                  const filtered = prev.filter(
                    (u) =>
                      u.id !== empProfile.id &&
                      u.employeeCode !== empProfile.employeeCode &&
                      u.email.toLowerCase() !== empProfile.email.toLowerCase()
                  );
                  return [...filtered, empProfile];
                });
                setCurrentUserId((prevId) => {
                  if (!prevId || prevId !== fbUser.uid) {
                    localStorage.setItem(STORAGE_KEYS.SESSION_USER_ID, fbUser.uid);
                    return fbUser.uid;
                  }
                  return prevId;
                });
              }
            }
          } catch {
            // Keep existing local state if Firestore read fails temporarily
          }
        }
      } else {
        setFirebaseAuthConnected(false);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Auto-connect existing Master Admin Chairman local session to Firebase Auth so local employees sync automatically
  useEffect(() => {
    if (authLoading || firebaseAuthConnected || masterAutoConnectAttemptedRef.current) return;
    if (!currentUser) return;
    if (
      currentUser.roleTier === 'Admin Chairman' &&
      (currentUser.employeeCode === 'LUIT-EMP-001' ||
        currentUser.email.toLowerCase() === MASTER_ADMIN_USER.email)
    ) {
      masterAutoConnectAttemptedRef.current = true;
      void ensureMasterAdminFirebaseAuth(
        currentUser.email,
        currentUser.assignedPassword || 'Lgipl@2026'
      );
    }
  }, [authLoading, firebaseAuthConnected, currentUser]);

  // Attach real-time Firestore `onSnapshot` listeners across all 8 collections when Firebase Auth is active
  useEffect(() => {
    if (!firebaseAuthConnected || !auth.currentUser) return;

    const fbUid = auth.currentUser.uid;
    const fbEmail = (auth.currentUser.email || '').toLowerCase();
    const isBootstrapAdmin =
      fbEmail === 'bhargavbarman9@gmail.com' || fbEmail === 'bhargav09@luitglobal.com';
    const isAdminListener = isBootstrapAdmin || currentUser?.roleTier === 'Admin Chairman';

    const unsubscribers: (() => void)[] = [];

    // 1. Users listener
    const usersQuery = isAdminListener
      ? collection(db, 'users')
      : query(collection(db, 'users'), where('id', '==', fbUid));

    unsubscribers.push(
      onSnapshot(
        usersQuery,
        (snap) => {
          if (!snap.empty) {
            const remoteUsers = snap.docs.map((d) => ({
              ...(d.data() as ErpUser),
              id: d.id,
            }));
            setUsers((prev) => {
              if (isAdminListener) {
                // Cloud Firestore is authoritative for synced users; keep any purely local unsynced entries
                const remoteMap = new Map<string, ErpUser>();
                remoteUsers.forEach((ru) => {
                  const byCode = Array.from(remoteMap.values()).find(
                    (existing) => existing.employeeCode === ru.employeeCode
                  );
                  if (byCode) {
                    if (byCode.id === fbUid && ru.id !== fbUid) return;
                    if (isCloudSyncedUserId(byCode.id) && !isCloudSyncedUserId(ru.id)) return;
                    remoteMap.delete(byCode.id);
                  }
                  remoteMap.set(ru.id, ru);
                });
                const remoteCodes = new Set(Array.from(remoteMap.values()).map((u) => u.employeeCode));
                const remoteEmails = new Set(
                  Array.from(remoteMap.values()).map((u) => u.email.toLowerCase())
                );
                const unsyncedLocals = prev.filter(
                  (u) =>
                    !isCloudSyncedUserId(u.id) &&
                    !remoteCodes.has(u.employeeCode) &&
                    !remoteEmails.has(u.email.toLowerCase())
                );
                return [...Array.from(remoteMap.values()), ...unsyncedLocals];
              }
              const map = new Map(prev.map((u) => [u.id, u]));
              remoteUsers.forEach((ru) => {
                map.set(ru.id, ru);
              });
              return Array.from(map.values());
            });
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'users');
          } catch {
            // Logged structured FirestoreErrorInfo
          }
        }
      )
    );

    // Helper for approval collections
    const attachApprovalCollection = <T extends { id: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ) => {
      const q = isBootstrapAdmin
        ? collection(db, colName)
        : query(collection(db, colName), where('currentTier', '>=', 1));
      unsubscribers.push(
        onSnapshot(
          q,
          (snap) => {
            const docs = snap.docs.map((d) => d.data() as T);
            if (docs.length > 0) {
              setter((prev) => {
                const map = new Map(prev.map((item) => [item.id, item]));
                docs.forEach((d) => map.set(d.id, d));
                return Array.from(map.values());
              });
            }
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, colName);
            } catch {
              // Logged structured FirestoreErrorInfo
            }
          }
        )
      );
    };

    attachApprovalCollection<QuotationRecord>('quotations', setQuotations);
    attachApprovalCollection<InvoiceRecord>('invoices', setInvoices);
    attachApprovalCollection<VoucherRecord>('vouchers', setVouchers);
    attachApprovalCollection<ReceiptRecord>('receipts', setReceipts);
    attachApprovalCollection<PayrollSheetRecord>('payroll', setPayroll);

    // CRM Leads listener
    const crmQuery = isBootstrapAdmin
      ? collection(db, 'crm_leads')
      : query(collection(db, 'crm_leads'), where('estimatedValue', '>=', 0));
    unsubscribers.push(
      onSnapshot(
        crmQuery,
        (snap) => {
          const docs = snap.docs.map((d) => d.data() as CrmLeadRecord);
          if (docs.length > 0) {
            setCrmLeads((prev) => {
              const map = new Map(prev.map((item) => [item.id, item]));
              docs.forEach((d) => map.set(d.id, d));
              return Array.from(map.values());
            });
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'crm_leads');
          } catch {
            // Logged
          }
        }
      )
    );

    // Tenders listener
    const tendersQuery = isBootstrapAdmin
      ? collection(db, 'tenders')
      : query(collection(db, 'tenders'), where('estimatedTenderValue', '>=', 0));
    unsubscribers.push(
      onSnapshot(
        tendersQuery,
        (snap) => {
          const docs = snap.docs.map((d) => d.data() as TenderRecord);
          if (docs.length > 0) {
            setTenders((prev) => {
              const map = new Map(prev.map((item) => [item.id, item]));
              docs.forEach((d) => map.set(d.id, d));
              return Array.from(map.values());
            });
          }
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'tenders');
          } catch {
            // Logged
          }
        }
      )
    );

    return () => {
      unsubscribers.forEach((u) => u());
    };
  }, [firebaseAuthConnected, currentUser?.roleTier]);

  // Helper to write to Firestore when authenticated, catching and reporting via handleFirestoreError
  async function syncDocToFirestore(
    collectionName: string,
    docId: string,
    payload: Record<string, unknown>,
    op: OperationType = OperationType.WRITE
  ) {
    if (!auth.currentUser) return;
    try {
      const cleanPayload = JSON.parse(JSON.stringify(payload));
      await setDoc(doc(db, collectionName, docId), cleanPayload, { merge: true });
    } catch (error) {
      try {
        handleFirestoreError(error, op, `${collectionName}/${docId}`);
      } catch {
        // Structured FirestoreErrorInfo logged
      }
    }
  }

  const signInWithCredentials = async (
    identifier: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const trimmedId = identifier.trim();
    const trimmedPass = password.trim();

    if (!trimmedId || !trimmedPass) {
      return { ok: false, error: 'Please enter both your LGIPL User ID / Email and Password.' };
    }

    // 1. Check local directory cache first (handles Login ID like "Manoj@2026", Email, or Employee Code)
    const localMatchedUser = findMatchingLocalUser(users, trimmedId);

    if (localMatchedUser && localMatchedUser.status === 'SUSPENDED') {
      return {
        ok: false,
        error: 'This employee account has been suspended by the Admin Chairman.',
      };
    }

    const fetchCloudDirectoryEntry = async (
      rawId: string
    ): Promise<{ entry: LoginDirectoryEntry | null; suspended: boolean }> => {
      const key = normalizeLookupKey(rawId);
      if (!isValidLookupKeyFormat(key)) {
        return { entry: null, suspended: false };
      }
      try {
        const dirSnap = await getDoc(doc(db, 'login_directory', key));
        if (dirSnap.exists()) {
          const entry = dirSnap.data() as LoginDirectoryEntry;
          return { entry, suspended: entry.status === 'SUSPENDED' };
        }
      } catch {
        // Proceed with fallback if offline
      }
      return { entry: null, suspended: false };
    };

    // 2. Resolve email across devices:
    //    - Login IDs with "@" like "Manoj@2026" are NOT emails (isEmailIdentifier === false)
    //      and always resolve cleanly via `/login_directory/{lookupKey}`.
    //    - Genuine email addresses like "manoj@luitglobal.com" authenticate directly, with
    //      a fallback lookup in `/login_directory` if needed.
    let resolvedEmail = '';
    let cloudLookupEntry: LoginDirectoryEntry | null = null;
    let checkedCloudDirectory = false;

    if (isEmailIdentifier(trimmedId)) {
      resolvedEmail = trimmedId.toLowerCase();
    } else if (localMatchedUser) {
      resolvedEmail = localMatchedUser.email.trim().toLowerCase();
    } else {
      const lookupKey = normalizeLookupKey(trimmedId);
      if (lookupKey === 'bhargav09' || lookupKey === 'luit-emp-001') {
        resolvedEmail = MASTER_ADMIN_USER.email;
      } else {
        checkedCloudDirectory = true;
        const lookup = await fetchCloudDirectoryEntry(trimmedId);
        if (lookup.suspended) {
          return {
            ok: false,
            error: 'This employee account has been suspended by the Admin Chairman.',
          };
        }
        if (lookup.entry) {
          cloudLookupEntry = lookup.entry;
          resolvedEmail = lookup.entry.email.trim().toLowerCase();
        }
      }
    }

    if (!resolvedEmail) {
      return {
        ok: false,
        error:
          'Unrecognized LGIPL User ID or Email. Please ask the Admin Chairman to provision and cloud-sync your account in User Management.',
      };
    }

    // 3. Authenticate against Firebase Authentication (works across every phone/laptop/browser)
    try {
      let cred;
      try {
        cred = await signInWithEmailAndPassword(auth, resolvedEmail, trimmedPass);
      } catch (signInErr: unknown) {
        const signInCode = (signInErr as { code?: string })?.code;
        const isRecoverableLookupMiss =
          signInCode === 'auth/user-not-found' ||
          signInCode === 'auth/invalid-credential' ||
          signInCode === 'auth/invalid-email';

        // Defense-in-depth: if initial email came from local cache or a Login ID resembling an email,
        // consult live cloud `login_directory` and retry once if a different email is mapped.
        if (isRecoverableLookupMiss && !checkedCloudDirectory) {
          checkedCloudDirectory = true;
          const fallbackLookup = await fetchCloudDirectoryEntry(trimmedId);
          if (fallbackLookup.suspended) {
            return {
              ok: false,
              error: 'This employee account has been suspended by the Admin Chairman.',
            };
          }
          if (fallbackLookup.entry) {
            const cloudEmail = fallbackLookup.entry.email.trim().toLowerCase();
            if (cloudEmail && cloudEmail !== resolvedEmail) {
              cloudLookupEntry = fallbackLookup.entry;
              resolvedEmail = cloudEmail;
              cred = await signInWithEmailAndPassword(auth, resolvedEmail, trimmedPass);
            }
          }
        }

        if (!cred) {
          // Bootstrap Master Admin Chairman into Firebase Auth on first login if not yet created
          const masterExpectedPass =
            users.find((u) => u.employeeCode === 'LUIT-EMP-001')?.assignedPassword || 'Lgipl@2026';
          if (
            resolvedEmail === MASTER_ADMIN_USER.email &&
            trimmedPass === masterExpectedPass &&
            (signInCode === 'auth/user-not-found' || signInCode === 'auth/invalid-credential')
          ) {
            cred = await createUserWithEmailAndPassword(auth, resolvedEmail, trimmedPass);
          } else {
            throw signInErr;
          }
        }
      }

      setEmailAuthProviderStatus('enabled');
      setFirebaseAuthConnected(true);

      const fbUid = cred.user.uid;
      let resolvedProfile: ErpUser | null = null;

      try {
        const userSnap = await getDoc(doc(db, 'users', fbUid));
        if (userSnap.exists()) {
          resolvedProfile = {
            ...(userSnap.data() as ErpUser),
            id: fbUid,
          };
        }
      } catch {
        // Fallback to local or master profile if Firestore read is temporarily unavailable
      }

      if (resolvedProfile && resolvedProfile.status === 'SUSPENDED') {
        await firebaseSignOut(auth);
        return {
          ok: false,
          error: 'This employee account has been suspended by the Admin Chairman.',
        };
      }

      if (!resolvedProfile) {
        if (resolvedEmail === MASTER_ADMIN_USER.email) {
          resolvedProfile = {
            ...(localMatchedUser || MASTER_ADMIN_USER),
            id: fbUid,
            roleTier: 'Admin Chairman',
            status: 'ACTIVE',
          };
          await syncDocToFirestore(
            'users',
            fbUid,
            resolvedProfile as unknown as Record<string, unknown>,
            OperationType.WRITE
          );
          await syncLoginDirectoryForUser(resolvedProfile);
        } else if (localMatchedUser) {
          resolvedProfile = {
            ...localMatchedUser,
            id: fbUid,
          };
        } else {
          // Construct clean active profile from cloud lookup if doc was delayed
          resolvedProfile = {
            id: fbUid,
            employeeCode: cloudLookupEntry?.employeeCode || 'LUIT-EMP-002',
            loginId: cloudLookupEntry?.loginId || trimmedId,
            email: resolvedEmail,
            fullName: cloudLookupEntry?.loginId || resolvedEmail.split('@')[0],
            designation: 'LGIPL Executive',
            roleTier: 'Manager',
            department: 'Operations',
            status: 'ACTIVE',
            basicSalary: 0,
            hra: 0,
            allowances: 0,
            pfDeduction: 0,
            professionalTax: 0,
            createdByUid: fbUid,
            createdAt: new Date().toISOString(),
          };
        }
      }

      const finalProfile = resolvedProfile;
      setUsers((prev) => {
        const filtered = prev.filter(
          (u) =>
            u.id !== finalProfile.id &&
            u.employeeCode !== finalProfile.employeeCode &&
            u.email.toLowerCase() !== finalProfile.email.toLowerCase()
        );
        return [...filtered, finalProfile];
      });
      setCurrentUserId(finalProfile.id);
      localStorage.setItem(STORAGE_KEYS.SESSION_USER_ID, finalProfile.id);
      return { ok: true };
    } catch (authErr: unknown) {
      const code = (authErr as { code?: string })?.code;
      if (code === 'auth/operation-not-allowed') {
        setEmailAuthProviderStatus('console_setup_needed');
      }

      // Offline / pre-sync local fallback ONLY when matched locally on the same device
      if (localMatchedUser) {
        const expectedPassword = localMatchedUser.assignedPassword || 'Lgipl@2026';
        if (trimmedPass === expectedPassword) {
          setCurrentUserId(localMatchedUser.id);
          localStorage.setItem(STORAGE_KEYS.SESSION_USER_ID, localMatchedUser.id);
          setActiveTab('dashboard');
          return { ok: true };
        }
        return {
          ok: false,
          error: 'Invalid password for this LGIPL account. Please verify your credentials.',
        };
      }

      return {
        ok: false,
        error: mapFirebaseAuthErrorToMessage(code),
      };
    }
  };

  const signInWithGoogleAdmin = async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const email = (result.user.email || '').toLowerCase();
      // Link to Admin Chairman profile if Bhargav Barman or matched employee
      const matched =
        users.find((u) => u.email.toLowerCase() === email) || MASTER_ADMIN_USER;
      setFirebaseAuthConnected(true);
      setCurrentUserId(matched.id);
      localStorage.setItem(STORAGE_KEYS.SESSION_USER_ID, matched.id);
      setActiveTab('dashboard');
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Google Workspace Sign-In cancelled.',
      };
    }
  };

  const signOut = async () => {
    try {
      if (auth.currentUser) {
        await firebaseSignOut(auth);
      }
    } catch {
      // Ignore signout error
    }
    setCurrentUserId(null);
    localStorage.removeItem(STORAGE_KEYS.SESSION_USER_ID);
    setActiveTab('dashboard');
  };

  const getCreatorIdentity = () => {
    const actor = currentUser || MASTER_ADMIN_USER;
    const uid = auth.currentUser?.uid || actor.id;
    return {
      uid,
      fullName: actor.fullName,
      roleTier: actor.roleTier,
      tierNumber: getUserTierNumber(actor),
    };
  };

  const createQuotation: ErpContextValue['createQuotation'] = async (input) => {
    const actor = getCreatorIdentity();
    const totals = calculateDocumentTotals(input.items, input.taxType);
    const quotationNo = generateNextCode(
      'LUIT-QTN',
      quotations.map((q) => q.quotationNo)
    );
    const now = new Date().toISOString();
    const id = `qtn-${Date.now()}`;

    const initialStatus: ApprovalStatus = 'Pending Manager Review';
    const record: QuotationRecord = {
      id,
      quotationNo,
      clientName: input.clientName.trim(),
      clientGstin: input.clientGstin.trim() || 'URP',
      clientAddress: input.clientAddress.trim(),
      subject: input.subject.trim(),
      validUntil: input.validUntil,
      taxType: input.taxType,
      subtotal: totals.subtotal,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      grandTotal: totals.grandTotal,
      items: totals.items,
      itemsSummary: totals.itemsSummary,
      status: initialStatus,
      currentTier: 2,
      approval_history: [
        {
          tier: actor.tierNumber,
          tierLabel: actor.roleTier,
          userId: actor.uid,
          userName: actor.fullName,
          action: 'SUBMITTED',
          timestamp: now,
          remarks: 'Initial commercial quotation drafted and routed to Tier 2 (Manager).',
        },
      ],
      createdByUid: actor.uid,
      createdByName: actor.fullName,
      createdAt: now,
    };

    setQuotations((prev) => [record, ...prev]);
    notifyBroadcast();
    await syncDocToFirestore('quotations', id, record as unknown as Record<string, unknown>, OperationType.CREATE);
    return record;
  };

  const createInvoice: ErpContextValue['createInvoice'] = async (input) => {
    const actor = getCreatorIdentity();
    const totals = calculateDocumentTotals(input.items, input.taxType);
    const invoiceNo = generateNextCode(
      'LUIT-INV',
      invoices.map((i) => i.invoiceNo)
    );
    const now = new Date().toISOString();
    const id = `inv-${Date.now()}`;

    const record: InvoiceRecord = {
      id,
      invoiceNo,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate,
      clientName: input.clientName.trim(),
      clientGstin: input.clientGstin.trim(),
      clientAddress: input.clientAddress.trim(),
      placeOfSupply: input.placeOfSupply.trim() || '18-Assam',
      taxType: input.taxType,
      subtotal: totals.subtotal,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      grandTotal: totals.grandTotal,
      items: totals.items,
      itemsSummary: totals.itemsSummary,
      status: 'Pending Manager Review',
      currentTier: 2,
      approval_history: [
        {
          tier: actor.tierNumber,
          tierLabel: actor.roleTier,
          userId: actor.uid,
          userName: actor.fullName,
          action: 'SUBMITTED',
          timestamp: now,
          remarks: 'GST Tax Invoice generated and routed to Tier 2 (Manager).',
        },
      ],
      createdByUid: actor.uid,
      createdByName: actor.fullName,
      createdAt: now,
    };

    setInvoices((prev) => [record, ...prev]);
    notifyBroadcast();
    await syncDocToFirestore('invoices', id, record as unknown as Record<string, unknown>, OperationType.CREATE);
    return record;
  };

  const createVoucher: ErpContextValue['createVoucher'] = async (input) => {
    const actor = getCreatorIdentity();
    const voucherNo = generateNextCode(
      'LUIT-PV',
      vouchers.map((v) => v.voucherNo)
    );
    const now = new Date().toISOString();
    const id = `pv-${Date.now()}`;

    const record: VoucherRecord = {
      id,
      voucherNo,
      voucherDate: input.voucherDate,
      paidTo: input.paidTo.trim(),
      ledgerHead: input.ledgerHead.trim(),
      amount: Math.max(0, Number(input.amount) || 0),
      paymentMode: input.paymentMode,
      referenceNo: input.referenceNo.trim(),
      narration: input.narration.trim(),
      linkedTenderId: input.linkedTenderId,
      status: 'Pending Manager Review',
      currentTier: 2,
      approval_history: [
        {
          tier: actor.tierNumber,
          tierLabel: actor.roleTier,
          userId: actor.uid,
          userName: actor.fullName,
          action: 'SUBMITTED',
          timestamp: now,
          remarks: 'Debit Payment Voucher logged and routed to Tier 2 (Manager).',
        },
      ],
      createdByUid: actor.uid,
      createdByName: actor.fullName,
      createdAt: now,
    };

    setVouchers((prev) => [record, ...prev]);
    notifyBroadcast();
    await syncDocToFirestore('vouchers', id, record as unknown as Record<string, unknown>, OperationType.CREATE);
    return record;
  };

  const createReceipt: ErpContextValue['createReceipt'] = async (input) => {
    const actor = getCreatorIdentity();
    const receiptNo = generateNextCode(
      'LUIT-MR',
      receipts.map((r) => r.receiptNo)
    );
    const now = new Date().toISOString();
    const id = `mr-${Date.now()}`;

    const record: ReceiptRecord = {
      id,
      receiptNo,
      receiptDate: input.receiptDate,
      receivedFrom: input.receivedFrom.trim(),
      creditLedger: input.creditLedger.trim(),
      amount: Math.max(0, Number(input.amount) || 0),
      paymentMode: input.paymentMode,
      reference: input.reference.trim(),
      narration: input.narration.trim(),
      status: 'Pending Manager Review',
      currentTier: 2,
      approval_history: [
        {
          tier: actor.tierNumber,
          tierLabel: actor.roleTier,
          userId: actor.uid,
          userName: actor.fullName,
          action: 'SUBMITTED',
          timestamp: now,
          remarks: 'Credit Money Receipt logged and routed to Tier 2 (Manager).',
        },
      ],
      createdByUid: actor.uid,
      createdByName: actor.fullName,
      createdAt: now,
    };

    setReceipts((prev) => [record, ...prev]);
    notifyBroadcast();
    await syncDocToFirestore('receipts', id, record as unknown as Record<string, unknown>, OperationType.CREATE);
    return record;
  };

  const createPayrollSheet: ErpContextValue['createPayrollSheet'] = async (monthYear) => {
    const actor = getCreatorIdentity();
    const computed = computeMonthlyPayroll(users);
    const sheetCode = generateNextCode(
      'LUIT-PAY',
      payroll.map((p) => p.sheetCode)
    );
    const now = new Date().toISOString();
    const id = `pay-${Date.now()}`;

    const record: PayrollSheetRecord = {
      id,
      sheetCode,
      monthYear: monthYear.trim(),
      employeeCount: computed.employeeCount,
      totalGrossEarnings: computed.totalGrossEarnings,
      totalDeductions: computed.totalDeductions,
      totalNetPayout: computed.totalNetPayout,
      entries: computed.entries,
      entriesSummary: computed.entriesSummary,
      status: 'Pending Manager Review',
      currentTier: 2,
      approval_history: [
        {
          tier: actor.tierNumber,
          tierLabel: actor.roleTier,
          userId: actor.uid,
          userName: actor.fullName,
          action: 'SUBMITTED',
          timestamp: now,
          remarks: `Monthly Salary Sheet (${monthYear}) generated for ${computed.employeeCount} active employee(s).`,
        },
      ],
      createdByUid: actor.uid,
      createdByName: actor.fullName,
      createdAt: now,
    };

    setPayroll((prev) => [record, ...prev]);
    notifyBroadcast();
    await syncDocToFirestore('payroll', id, record as unknown as Record<string, unknown>, OperationType.CREATE);
    return record;
  };

  const disburseApprovedPayroll: ErpContextValue['disburseApprovedPayroll'] = async (payrollId) => {
    const target = payroll.find((p) => p.id === payrollId);
    if (!target) throw new Error('Payroll sheet not found.');
    if (target.status !== 'FINAL APPROVED & ACTIVE') {
      throw new Error('Salary sheet must complete 5-tier approval before voucher disbursement.');
    }

    const voucher = await createVoucher({
      voucherDate: new Date().toISOString().slice(0, 10),
      paidTo: `LGIPL Employee Salary Disbursement (${target.monthYear})`,
      ledgerHead: 'Salaries & Wages A/c',
      amount: target.totalNetPayout,
      paymentMode: 'NEFT / RTGS',
      referenceNo: target.sheetCode,
      narration: `Disbursement against approved Salary Sheet ${target.sheetCode} for ${target.monthYear} (${target.employeeCount} employees).`,
    });

    const updatedAt = new Date().toISOString();
    setPayroll((prev) =>
      prev.map((p) =>
        p.id === payrollId ? { ...p, disbursedVoucherNo: voucher.voucherNo, updatedAt } : p
      )
    );
    notifyBroadcast();
    await syncDocToFirestore(
      'payroll',
      payrollId,
      { ...target, disbursedVoucherNo: voucher.voucherNo, updatedAt },
      OperationType.UPDATE
    );
    return voucher;
  };

  const createCrmLead: ErpContextValue['createCrmLead'] = async (input) => {
    const actor = getCreatorIdentity();
    const now = new Date().toISOString();
    const id = `lead-${Date.now()}`;

    const record: CrmLeadRecord = {
      id,
      companyName: input.companyName.trim(),
      contactPerson: input.contactPerson.trim(),
      contactPhone: input.contactPhone.trim(),
      contactEmail: input.contactEmail.trim(),
      estimatedValue: Math.max(0, Number(input.estimatedValue) || 0),
      stage: input.stage,
      sector: input.sector.trim(),
      notes: input.notes.trim(),
      createdByUid: actor.uid,
      createdByName: actor.fullName,
      createdAt: now,
    };

    setCrmLeads((prev) => [record, ...prev]);
    notifyBroadcast();
    await syncDocToFirestore('crm_leads', id, record as unknown as Record<string, unknown>, OperationType.CREATE);
    return record;
  };

  const updateCrmLeadStage: ErpContextValue['updateCrmLeadStage'] = async (leadId, stage) => {
    const target = crmLeads.find((l) => l.id === leadId);
    if (!target) return;
    const updatedAt = new Date().toISOString();
    const updated = { ...target, stage, updatedAt };
    setCrmLeads((prev) => prev.map((l) => (l.id === leadId ? updated : l)));
    notifyBroadcast();
    await syncDocToFirestore('crm_leads', leadId, updated as unknown as Record<string, unknown>, OperationType.UPDATE);
  };

  const createTender: ErpContextValue['createTender'] = async (input) => {
    const actor = getCreatorIdentity();
    const now = new Date().toISOString();
    const id = `tnd-${Date.now()}`;

    const record: TenderRecord = {
      id,
      tenderReferenceNo: input.tenderReferenceNo.trim(),
      issuingAuthority: input.issuingAuthority.trim(),
      projectTitle: input.projectTitle.trim(),
      estimatedTenderValue: Math.max(0, Number(input.estimatedTenderValue) || 0),
      emdAmount: Math.max(0, Number(input.emdAmount) || 0),
      submissionDeadline: input.submissionDeadline,
      tenderStatus: input.tenderStatus,
      createdByUid: actor.uid,
      createdByName: actor.fullName,
      createdAt: now,
    };

    setTenders((prev) => [record, ...prev]);
    notifyBroadcast();
    await syncDocToFirestore('tenders', id, record as unknown as Record<string, unknown>, OperationType.CREATE);
    return record;
  };

  const updateTenderStatus: ErpContextValue['updateTenderStatus'] = async (tenderId, tenderStatus) => {
    const target = tenders.find((t) => t.id === tenderId);
    if (!target) return;
    const updatedAt = new Date().toISOString();
    const updated = { ...target, tenderStatus, updatedAt };
    setTenders((prev) => prev.map((t) => (t.id === tenderId ? updated : t)));
    notifyBroadcast();
    await syncDocToFirestore('tenders', tenderId, updated as unknown as Record<string, unknown>, OperationType.UPDATE);
  };

  const generateEmdVoucherForTender: ErpContextValue['generateEmdVoucherForTender'] = async (
    tenderId,
    paymentMode
  ) => {
    const target = tenders.find((t) => t.id === tenderId);
    if (!target) throw new Error('Tender not found.');

    const voucher = await createVoucher({
      voucherDate: new Date().toISOString().slice(0, 10),
      paidTo: target.issuingAuthority,
      ledgerHead: 'Earnest Money Deposit (EMD) A/c',
      amount: target.emdAmount,
      paymentMode,
      referenceNo: target.tenderReferenceNo,
      narration: `EMD Security Deposit for Tender ${target.tenderReferenceNo} - ${target.projectTitle}`,
      linkedTenderId: target.id,
    });

    const updatedAt = new Date().toISOString();
    const updatedTender: TenderRecord = {
      ...target,
      emdVoucherNo: voucher.voucherNo,
      tenderStatus: 'EMD Paid',
      updatedAt,
    };

    setTenders((prev) => prev.map((t) => (t.id === tenderId ? updatedTender : t)));
    notifyBroadcast();
    await syncDocToFirestore(
      'tenders',
      tenderId,
      updatedTender as unknown as Record<string, unknown>,
      OperationType.UPDATE
    );
    return voucher;
  };

  const processApprovalAction: ErpContextValue['processApprovalAction'] = async (
    collectionKey,
    recordId,
    action,
    remarks
  ) => {
    if (!currentUser) throw new Error('Must be logged in to perform approval actions.');
    const actor = {
      id: auth.currentUser?.uid || currentUser.id,
      fullName: currentUser.fullName,
      roleTier: currentUser.roleTier,
      roleTierNumber: getUserTierNumber(currentUser),
    };
    const updatedAt = new Date().toISOString();

    const applyTransition = <
      T extends {
        id: string;
        status: ApprovalStatus;
        currentTier: number;
        isForwardedToTopManagement?: boolean;
        forwardedByRole?: RoleTierName;
        forwardedByName?: string;
        approval_history: QuotationRecord['approval_history'];
        updatedAt?: string;
      }
    >(
      list: T[],
      setter: React.Dispatch<React.SetStateAction<T[]>>
    ): T | null => {
      const target = list.find((item) => item.id === recordId);
      if (!target) return null;

      const next = transitionApprovalState({
        currentStatus: target.status,
        currentTier: target.currentTier,
        existingHistory: target.approval_history || [],
        actor,
        action,
        remarks,
        timestamp: updatedAt,
        isForwardedToTopManagement: target.isForwardedToTopManagement,
      });

      const updatedRecord: T = {
        ...target,
        status: next.status,
        currentTier: next.currentTier,
        isForwardedToTopManagement: next.isForwardedToTopManagement,
        ...(action === 'FORWARDED_TO_BOARD_CHAIRMAN'
          ? {
              forwardedByRole: actor.roleTier,
              forwardedByName: actor.fullName,
            }
          : {}),
        approval_history: next.approval_history,
        updatedAt,
      };

      setter((prev) => prev.map((item) => (item.id === recordId ? updatedRecord : item)));
      return updatedRecord;
    };

    let updatedDoc: unknown = null;
    if (collectionKey === 'quotations') {
      updatedDoc = applyTransition(quotations, setQuotations);
    } else if (collectionKey === 'invoices') {
      updatedDoc = applyTransition(invoices, setInvoices);
    } else if (collectionKey === 'vouchers') {
      updatedDoc = applyTransition(vouchers, setVouchers);
    } else if (collectionKey === 'receipts') {
      updatedDoc = applyTransition(receipts, setReceipts);
    } else if (collectionKey === 'payroll') {
      updatedDoc = applyTransition(payroll, setPayroll);
    }

    notifyBroadcast();
    if (updatedDoc) {
      await syncDocToFirestore(
        collectionKey,
        recordId,
        updatedDoc as Record<string, unknown>,
        OperationType.UPDATE
      );
    }
  };

  const deleteRecord: ErpContextValue['deleteRecord'] = async (
    collectionKey,
    recordId,
    reason
  ) => {
    if (!currentUser) {
      throw new Error('Must be signed in to delete records.');
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      throw new Error('Deletion reason is mandatory. Cannot delete a record without a reason.');
    }

    let recordCode: string = recordId;
    let recordTitle: string = collectionKey;

    if (collectionKey === 'quotations') {
      const target = quotations.find((q) => q.id === recordId);
      if (target) {
        recordCode = target.quotationNo;
        recordTitle = `${target.clientName} — ${target.subject}`;
      }
      setQuotations((prev) => prev.filter((q) => q.id !== recordId));
    } else if (collectionKey === 'invoices') {
      const target = invoices.find((i) => i.id === recordId);
      if (target) {
        recordCode = target.invoiceNo;
        recordTitle = `${target.clientName} (${target.clientGstin})`;
      }
      setInvoices((prev) => prev.filter((i) => i.id !== recordId));
    } else if (collectionKey === 'vouchers') {
      const target = vouchers.find((v) => v.id === recordId);
      if (target) {
        recordCode = target.voucherNo;
        recordTitle = `${target.paidTo} (${target.ledgerHead})`;
      }
      setVouchers((prev) => prev.filter((v) => v.id !== recordId));
    } else if (collectionKey === 'receipts') {
      const target = receipts.find((r) => r.id === recordId);
      if (target) {
        recordCode = target.receiptNo;
        recordTitle = `${target.receivedFrom} (${target.creditLedger})`;
      }
      setReceipts((prev) => prev.filter((r) => r.id !== recordId));
    } else if (collectionKey === 'payroll') {
      const target = payroll.find((p) => p.id === recordId);
      if (target) {
        recordCode = target.sheetCode;
        recordTitle = `${target.monthYear} Salary Sheet`;
      }
      setPayroll((prev) => prev.filter((p) => p.id !== recordId));
    } else if (collectionKey === 'crm_leads') {
      const target = crmLeads.find((l) => l.id === recordId);
      if (target) {
        recordCode = target.stage;
        recordTitle = `${target.companyName} (${target.contactPerson})`;
      }
      setCrmLeads((prev) => prev.filter((l) => l.id !== recordId));
    } else if (collectionKey === 'tenders') {
      const target = tenders.find((t) => t.id === recordId);
      if (target) {
        recordCode = target.tenderReferenceNo;
        recordTitle = `${target.projectTitle} (${target.issuingAuthority})`;
      }
      setTenders((prev) => prev.filter((t) => t.id !== recordId));
    }

    const auditEntry: DeletionAuditEntry = {
      id: `del-${Date.now()}`,
      collectionKey,
      recordId,
      recordCode,
      recordTitle,
      reason: cleanReason,
      deletedBy: `${currentUser.fullName} · ${currentUser.roleTier}`,
      deletedAt: new Date().toISOString(),
    };
    setDeletionHistory((prev) => [auditEntry, ...prev].slice(0, 25));
    notifyBroadcast();

    if (auth.currentUser) {
      try {
        await deleteDoc(doc(db, collectionKey, recordId));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `${collectionKey}/${recordId}`);
        } catch {
          // Structured error logged
        }
      }
    }
  };

  const createEmployeeAccount: ErpContextValue['createEmployeeAccount'] = async (input) => {
    if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
      throw new Error('Only Admin Chairman (Bhargav Barman) can provision employee credentials.');
    }

    const cleanEmail = input.email.trim().toLowerCase();
    const cleanLoginId = input.loginId.trim().slice(0, 64);
    const cleanPassword = input.password.trim();
    const normalizedLoginKey = normalizeLookupKey(cleanLoginId);

    if (!isEmailIdentifier(cleanEmail) || cleanEmail.length > 120) {
      throw new Error('Please enter a valid Official Email address (e.g., name@luitglobal.com).');
    }

    if (cleanLoginId.length < 2 || !isValidLookupKeyFormat(normalizedLoginKey)) {
      throw new Error('Login ID must contain at least 2 letters or numbers.');
    }

    const duplicate = users.find(
      (u) =>
        u.email.toLowerCase() === cleanEmail ||
        u.loginId.toLowerCase() === cleanLoginId.toLowerCase() ||
        normalizeLookupKey(u.loginId) === normalizedLoginKey
    );
    if (duplicate) {
      throw new Error(
        'An employee with this Login ID (or matching lookup key) or Email already exists in LGIPL directory.'
      );
    }

    // Ensure Admin Chairman Firebase Auth session is active so Firestore writes succeed immediately
    await ensureMasterAdminFirebaseAuth(
      currentUser.email,
      currentUser.assignedPassword || 'Lgipl@2026'
    );

    const employeeCode = generateNextCode(
      'LUIT-EMP',
      users.map((u) => u.employeeCode)
    );
    const now = new Date().toISOString();

    // Provision real Firebase Auth Email/Password account so employee can sign in on ANY device
    let newUid = `emp-${Date.now()}`;
    const authProvision = await provisionOrFetchEmployeeAuthUid(cleanEmail, cleanPassword);
    if (authProvision.uid) {
      newUid = authProvision.uid;
    } else if (
      authProvision.errorCode &&
      authProvision.errorCode !== 'auth/operation-not-allowed' &&
      authProvision.errorCode !== 'auth/network-request-failed'
    ) {
      throw new Error(mapFirebaseAuthErrorToMessage(authProvision.errorCode));
    }

    const cleanBloodGroup = normalizeBloodGroup(input.bloodGroup);
    const cleanAddress = (input.residentialAddress || '').trim().slice(0, 300);
    const cleanPhone = (input.phone || '').trim().slice(0, 32);
    const cleanRoleTier = input.roleTier.trim().slice(0, 60);
    if (cleanRoleTier.length < 2) {
      throw new Error('Assigned Portal Role must be entered manually by Admin Chairman (min 2 characters).');
    }
    const parsedTierNumber = Number(input.roleTierNumber);
    if (!Number.isInteger(parsedTierNumber) || parsedTierNumber < 1 || parsedTierNumber > 5) {
      throw new Error('Tier Level must be a whole number between 1 and 5.');
    }

    const newEmployee: ErpUser = {
      id: newUid,
      employeeCode,
      loginId: cleanLoginId,
      email: cleanEmail,
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(cleanBloodGroup ? { bloodGroup: cleanBloodGroup } : {}),
      ...(cleanAddress ? { residentialAddress: cleanAddress } : {}),
      fullName: input.fullName.trim().slice(0, 120),
      designation: input.designation.trim().slice(0, 100),
      roleTier: cleanRoleTier,
      roleTierNumber: parsedTierNumber,
      department: input.department.trim().slice(0, 80),
      status: 'ACTIVE',
      basicSalary: Math.max(0, Number(input.basicSalary) || 0),
      hra: Math.max(0, Number(input.hra) || 0),
      allowances: Math.max(0, Number(input.allowances) || 0),
      pfDeduction: Math.max(0, Number(input.pfDeduction) || 0),
      professionalTax: Math.max(0, Number(input.professionalTax) || 0),
      bankName: input.bankName.trim().slice(0, 100),
      bankAccountNo: input.bankAccountNo.trim().slice(0, 40),
      ifscCode: input.ifscCode.trim().toUpperCase().slice(0, 20),
      assignedPassword: cleanPassword.slice(0, 64),
      createdByUid: auth.currentUser?.uid || currentUser.id,
      createdAt: now,
    };

    setUsers((prev) => [...prev, newEmployee]);
    notifyBroadcast();
    await syncDocToFirestore(
      'users',
      newUid,
      newEmployee as unknown as Record<string, unknown>,
      OperationType.CREATE
    );
    await syncLoginDirectoryForUser(newEmployee);
    return newEmployee;
  };

  const syncAllEmployeesToCloud: ErpContextValue['syncAllEmployeesToCloud'] = async () => {
    if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
      return { synced: 0, failed: ['Only Admin Chairman can sync employee accounts to cloud.'] };
    }

    const connected = await ensureMasterAdminFirebaseAuth(
      currentUser.email,
      currentUser.assignedPassword || 'Lgipl@2026'
    );
    if (!connected || !auth.currentUser) {
      return {
        synced: 0,
        failed: ['Could not connect Admin Chairman to Firebase Cloud Authentication.'],
      };
    }

    let synced = 0;
    const failed: string[] = [];
    const updatedUsersList: ErpUser[] = [];

    for (const emp of users) {
      let targetUser = { ...emp };
      const isMaster =
        emp.employeeCode === 'LUIT-EMP-001' ||
        emp.email.toLowerCase() === MASTER_ADMIN_USER.email;

      if (isMaster) {
        targetUser = {
          ...emp,
          id: auth.currentUser.uid,
        };
      } else if (!isCloudSyncedUserId(emp.id)) {
        const pass = (emp.assignedPassword || 'Lgipl@Staff2026').trim();
        const prov = await provisionOrFetchEmployeeAuthUid(emp.email.trim().toLowerCase(), pass);
        if (prov.uid) {
          targetUser = {
            ...emp,
            id: prov.uid,
            createdByUid: auth.currentUser.uid,
            updatedAt: new Date().toISOString(),
          };
        } else {
          failed.push(
            `${emp.loginId} (${emp.email}): ${mapFirebaseAuthErrorToMessage(prov.errorCode)}`
          );
          updatedUsersList.push(emp);
          continue;
        }
      }

      try {
        await setDoc(
          doc(db, 'users', targetUser.id),
          JSON.parse(JSON.stringify(targetUser)),
          { merge: true }
        );
        const dirEntries = buildLoginDirectoryDocs(targetUser);
        for (const entry of dirEntries) {
          await setDoc(doc(db, 'login_directory', entry.lookupKey), entry, { merge: true });
        }
        synced += 1;
        updatedUsersList.push(targetUser);
      } catch (err) {
        failed.push(
          `${emp.loginId}: ${err instanceof Error ? err.message : 'Firestore sync failed'}`
        );
        updatedUsersList.push(targetUser);
      }
    }

    setUsers(updatedUsersList);
    saveStored(STORAGE_KEYS.USERS, updatedUsersList);
    notifyBroadcast();
    return { synced, failed };
  };

  // Automatically push any locally-created unsynced employees to Firebase Auth + Cloud Firestore once Admin Chairman connects
  useEffect(() => {
    if (!firebaseAuthConnected || !auth.currentUser || !currentUser) return;
    if (currentUser.roleTier !== 'Admin Chairman') return;
    if (autoCloudSyncRunningRef.current) return;
    const hasUnsynced = users.some((u) => !isCloudSyncedUserId(u.id));
    if (hasUnsynced) {
      autoCloudSyncRunningRef.current = true;
      void syncAllEmployeesToCloud().finally(() => {
        autoCloudSyncRunningRef.current = false;
      });
      return;
    }

    // One-time self-healing verification per Admin session: ensure every cloud-synced employee
    // has up-to-date `/login_directory/{lookupKey}` entries so cross-device login never fails.
    if (loginDirHealAttemptedRef.current || users.length === 0) return;
    loginDirHealAttemptedRef.current = true;
    void (async () => {
      for (const emp of users) {
        if (!isCloudSyncedUserId(emp.id)) continue;
        const expectedEntries = buildLoginDirectoryDocs(emp);
        for (const entry of expectedEntries) {
          try {
            const snap = await getDoc(doc(db, 'login_directory', entry.lookupKey));
            const existing = snap.exists() ? (snap.data() as LoginDirectoryEntry) : null;
            if (
              !existing ||
              existing.email !== entry.email ||
              existing.status !== entry.status ||
              existing.userId !== entry.userId
            ) {
              await setDoc(doc(db, 'login_directory', entry.lookupKey), entry, { merge: true });
            }
          } catch {
            // Ignore transient lookup errors during background heal
          }
        }
      }
    })();
  }, [firebaseAuthConnected, currentUser?.id, users.length]);

  const updateEmployeeProfile: ErpContextValue['updateEmployeeProfile'] = async (
    userId,
    updates
  ) => {
    if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
      throw new Error('Only Admin Chairman can modify employee profiles.');
    }
    const target = users.find((u) => u.id === userId);
    if (!target) {
      throw new Error('Employee account not found.');
    }

    // Validate merged changes against Firestore blueprint constraints & uniqueness rules
    const validation = validateAdminUserEdit(target, users, {
      employeeCode: updates.employeeCode ?? target.employeeCode,
      fullName: updates.fullName ?? target.fullName,
      loginId: updates.loginId ?? target.loginId,
      email: updates.email ?? target.email,
      phone: updates.phone ?? (target.phone || ''),
      bloodGroup: updates.bloodGroup !== undefined ? updates.bloodGroup : (target.bloodGroup || ''),
      residentialAddress:
        updates.residentialAddress !== undefined
          ? updates.residentialAddress
          : (target.residentialAddress || ''),
      designation: updates.designation ?? target.designation,
      department: updates.department ?? (target.department || ''),
      roleTier: updates.roleTier ?? target.roleTier,
      roleTierNumber: updates.roleTierNumber ?? getUserTierNumber(target),
      status: updates.status ?? target.status,
      assignedPassword: updates.assignedPassword ?? (target.assignedPassword || ''),
      basicSalary: updates.basicSalary ?? target.basicSalary,
      hra: updates.hra ?? target.hra,
      allowances: updates.allowances ?? target.allowances,
      pfDeduction: updates.pfDeduction ?? target.pfDeduction,
      professionalTax: updates.professionalTax ?? target.professionalTax,
      bankName: updates.bankName ?? (target.bankName || ''),
      bankAccountNo: updates.bankAccountNo ?? (target.bankAccountNo || ''),
      ifscCode: updates.ifscCode ?? (target.ifscCode || ''),
      avatarUrl: updates.avatarUrl !== undefined ? updates.avatarUrl : target.avatarUrl,
    });

    if (!validation.ok) {
      throw new Error(validation.error);
    }

    const sanitized = validation.sanitized;

    await ensureMasterAdminFirebaseAuth(
      currentUser.email,
      currentUser.assignedPassword || 'Lgipl@2026'
    );

    let effectiveUid = target.id;
    const oldEmail = target.email.trim().toLowerCase();
    const newEmail = sanitized.email;
    const emailChanged = newEmail !== oldEmail;
    const oldPassword = (target.assignedPassword || '').trim();
    const newPassword = updates.assignedPassword?.trim();
    const passwordChanged = Boolean(newPassword && newPassword.length >= 6 && newPassword !== oldPassword);
    const effectivePassword = newPassword || oldPassword || 'Lgipl@Staff2026';

    // Propagate password reset or email change to Firebase Auth ONLY when password/email actually changed
    // or when the employee has not yet been provisioned into Firebase Auth.
    const isSelf =
      target.id === auth.currentUser?.uid ||
      oldEmail === (auth.currentUser?.email || '').toLowerCase();

    if (passwordChanged || (!isCloudSyncedUserId(target.id) && effectivePassword.length >= 6)) {
      if (isSelf && auth.currentUser) {
        if (passwordChanged && newPassword) {
          try {
            await updatePassword(auth.currentUser, newPassword);
          } catch {
            throw new Error(
              'Could not update your Master Admin cloud password because your login session needs re-authentication. Please sign out, sign back in, and retry.'
            );
          }
        }
      } else {
        const secondaryAuth = getSecondaryAdminAuth();
        let authSyncSucceeded = false;
        let lastAuthErrorCode: string | undefined;
        const targetPassToSet = passwordChanged && newPassword ? newPassword : effectivePassword;

        try {
          if (!emailChanged && isCloudSyncedUserId(target.id) && oldPassword) {
            try {
              const cred = await signInWithEmailAndPassword(secondaryAuth, oldEmail, oldPassword);
              if (passwordChanged && newPassword) {
                await updatePassword(cred.user, newPassword);
              }
              effectiveUid = cred.user.uid;
              authSyncSucceeded = true;
            } catch {
              const prov = await provisionOrFetchEmployeeAuthUid(newEmail, targetPassToSet);
              if (prov.uid) {
                effectiveUid = prov.uid;
                authSyncSucceeded = true;
              } else {
                lastAuthErrorCode = prov.errorCode;
              }
            }
          } else {
            const prov = await provisionOrFetchEmployeeAuthUid(newEmail, targetPassToSet);
            if (prov.uid) {
              effectiveUid = prov.uid;
              authSyncSucceeded = true;
            } else {
              lastAuthErrorCode = prov.errorCode;
            }
          }
        } finally {
          try {
            await secondaryAuth.signOut();
          } catch {
            // Ignore secondary signout errors
          }
        }

        if (
          passwordChanged &&
          !authSyncSucceeded &&
          lastAuthErrorCode !== 'auth/operation-not-allowed' &&
          lastAuthErrorCode !== 'auth/network-request-failed'
        ) {
          throw new Error(
            'Could not sync the new password to Firebase Cloud Authentication because the existing cloud password did not match. Ask the user to verify their current password or provision with a new official email.'
          );
        }
      }
    } else if (emailChanged && !isSelf && effectivePassword.length >= 6) {
      const prov = await provisionOrFetchEmployeeAuthUid(newEmail, effectivePassword);
      if (prov.uid) effectiveUid = prov.uid;
    }

    const updatedAt = new Date().toISOString();
    const updatedUser: ErpUser = {
      ...target,
      employeeCode: sanitized.employeeCode,
      fullName: sanitized.fullName,
      loginId: sanitized.loginId,
      email: sanitized.email,
      phone: sanitized.phone,
      bloodGroup: sanitized.bloodGroup,
      residentialAddress: sanitized.residentialAddress,
      designation: sanitized.designation,
      department: sanitized.department,
      roleTier: sanitized.roleTier,
      roleTierNumber: sanitized.roleTierNumber,
      status: sanitized.status,
      basicSalary: sanitized.basicSalary,
      hra: sanitized.hra,
      allowances: sanitized.allowances,
      pfDeduction: sanitized.pfDeduction,
      professionalTax: sanitized.professionalTax,
      bankName: sanitized.bankName,
      bankAccountNo: sanitized.bankAccountNo,
      ifscCode: sanitized.ifscCode,
      assignedPassword: sanitized.assignedPassword || target.assignedPassword,
      ...(sanitized.avatarUrl !== undefined ? { avatarUrl: sanitized.avatarUrl } : {}),
      id: effectiveUid,
      updatedAt,
    };

    setUsers((prev) => prev.map((u) => (u.id === userId ? updatedUser : u)));
    notifyBroadcast();

    if (auth.currentUser) {
      // Remove stale login_directory keys if loginId or employeeCode changed
      const oldLookupKeys = new Set(
        [normalizeLookupKey(target.loginId), normalizeLookupKey(target.employeeCode)].filter(
          Boolean
        )
      );
      const newLookupKeys = new Set(
        [
          normalizeLookupKey(updatedUser.loginId),
          normalizeLookupKey(updatedUser.employeeCode),
        ].filter(Boolean)
      );
      for (const oldKey of oldLookupKeys) {
        if (!newLookupKeys.has(oldKey)) {
          try {
            await deleteDoc(doc(db, 'login_directory', oldKey));
          } catch {
            // Ignore missing lookup doc
          }
        }
      }

      // If UID changed (e.g. email migrated to a new Firebase Auth account), remove old Firestore user doc
      if (effectiveUid !== target.id) {
        try {
          await deleteDoc(doc(db, 'users', target.id));
        } catch {
          // Ignore if old doc did not exist in Firestore
        }
      }
    }

    await syncDocToFirestore(
      'users',
      effectiveUid,
      updatedUser as unknown as Record<string, unknown>,
      OperationType.WRITE
    );
    await syncLoginDirectoryForUser(updatedUser);
  };

  const deleteEmployeeAccount: ErpContextValue['deleteEmployeeAccount'] = async (
    userId,
    reason
  ) => {
    if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
      throw new Error('Only Admin Chairman can delete employee accounts.');
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      throw new Error('A mandatory audit reason is required before deleting an employee account.');
    }

    const target = users.find((u) => u.id === userId);
    if (!target) return;

    if (
      target.employeeCode === 'LUIT-EMP-001' ||
      target.id === currentUser.id ||
      target.email.toLowerCase() === MASTER_ADMIN_USER.email.toLowerCase()
    ) {
      throw new Error('Master Admin Chairman (LUIT-EMP-001) cannot be deleted.');
    }

    setUsers((prev) => prev.filter((u) => u.id !== userId));
    notifyBroadcast();

    if (auth.currentUser) {
      try {
        await deleteDoc(doc(db, 'users', target.id));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.DELETE, `users/${target.id}`);
        } catch {
          // Structured error logged
        }
      }
      const lookupKeys = [
        normalizeLookupKey(target.loginId),
        normalizeLookupKey(target.employeeCode),
      ].filter(Boolean);
      for (const key of lookupKeys) {
        try {
          await deleteDoc(doc(db, 'login_directory', key));
        } catch {
          // Ignore missing lookup entry
        }
      }
    }
  };

  const updateOwnProfile: ErpContextValue['updateOwnProfile'] = async (updates) => {
    if (!currentUser) {
      throw new Error('You must be signed in to update your profile.');
    }
    const isChairmanUser = currentUser.roleTier === 'Admin Chairman';
    const cleanUpdates: Partial<ErpUser> = {};
    if (updates.fullName !== undefined) {
      const name = updates.fullName.trim().slice(0, 120);
      if (name.length < 2) throw new Error('Full Name must be at least 2 characters.');
      cleanUpdates.fullName = name;
    }
    if (isChairmanUser && updates.email !== undefined) {
      const email = updates.email.trim().toLowerCase().slice(0, 120);
      if (!isEmailIdentifier(email)) {
        throw new Error('Please enter a valid Official Email address.');
      }
      cleanUpdates.email = email;
    }
    if (updates.phone !== undefined) {
      cleanUpdates.phone = updates.phone.trim().slice(0, 32);
    }
    if (updates.bloodGroup !== undefined) {
      cleanUpdates.bloodGroup = normalizeBloodGroup(updates.bloodGroup);
    }
    if (updates.residentialAddress !== undefined) {
      cleanUpdates.residentialAddress = updates.residentialAddress.trim().slice(0, 300);
    }
    if (isChairmanUser) {
      if (updates.designation !== undefined) {
        const desig = updates.designation.trim().slice(0, 100);
        if (desig.length >= 2) cleanUpdates.designation = desig;
      }
      if (updates.department !== undefined) {
        cleanUpdates.department = updates.department.trim().slice(0, 80);
      }
      if (updates.loginId !== undefined) {
        const lid = updates.loginId.trim().slice(0, 64);
        const normKey = normalizeLookupKey(lid);
        if (lid.length >= 2 && isValidLookupKeyFormat(normKey)) {
          cleanUpdates.loginId = lid;
        }
      }
    }
    if (updates.bankName !== undefined) {
      cleanUpdates.bankName = updates.bankName.trim().slice(0, 100);
    }
    if (updates.bankAccountNo !== undefined) {
      cleanUpdates.bankAccountNo = updates.bankAccountNo.trim().slice(0, 40);
    }
    if (updates.ifscCode !== undefined) {
      cleanUpdates.ifscCode = updates.ifscCode.trim().toUpperCase().slice(0, 20);
    }
    if (updates.avatarUrl !== undefined) {
      cleanUpdates.avatarUrl = updates.avatarUrl.trim().slice(0, 30000);
    }

    const updatedAt = new Date().toISOString();
    const updatedUser: ErpUser = {
      ...currentUser,
      ...cleanUpdates,
      updatedAt,
    };
    setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? updatedUser : u)));
    notifyBroadcast();
    await syncDocToFirestore(
      'users',
      currentUser.id,
      updatedUser as unknown as Record<string, unknown>,
      OperationType.UPDATE
    );
    if (isChairmanUser && (cleanUpdates.loginId || cleanUpdates.email)) {
      const oldKey = normalizeLookupKey(currentUser.loginId);
      const newKey = normalizeLookupKey(updatedUser.loginId);
      if (auth.currentUser && oldKey && oldKey !== newKey) {
        try {
          await deleteDoc(doc(db, 'login_directory', oldKey));
        } catch {
          // Ignore missing stale key
        }
      }
      await syncLoginDirectoryForUser(updatedUser);
    }
  };

  const updateOwnProfilePhoto: ErpContextValue['updateOwnProfilePhoto'] = async (
    avatarUrl
  ) => {
    await updateOwnProfile({ avatarUrl });
  };

  const optimizeStorage: ErpContextValue['optimizeStorage'] = () => {
    const previousDelCount = deletionHistory.length;
    setDeletionHistory([]);
    try {
      localStorage.removeItem(STORAGE_KEYS.DELETION_HISTORY);
      // Remove any stale legacy keys not belonging to active v1 keys
      const validKeys = new Set<string>(Object.values(STORAGE_KEYS));
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && !validKeys.has(k) && k.startsWith('lgipl_')) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore storage error
    }
    notifyBroadcast();
    return { removedEntries: previousDelCount };
  };

  const createBackupInStorage: ErpContextValue['createBackupInStorage'] = (
    label,
    trigger = 'MANUAL'
  ) => {
    const actorName = currentUser
      ? `${currentUser.fullName} (${currentUser.employeeCode})`
      : 'Admin Chairman';

    const snapshot = createBackupSnapshot({
      data: {
        users,
        quotations,
        invoices,
        vouchers,
        receipts,
        payroll,
        crmLeads,
        tenders,
      },
      label,
      trigger,
      createdBy: actorName,
    });

    const nextVault = [snapshot, ...backupVault].slice(0, MAX_VAULT_BACKUPS);
    setBackupVault(nextVault);
    saveStored(STORAGE_KEYS.BACKUP_VAULT, nextVault);
    notifyBroadcast();
    return snapshot;
  };

  const downloadBackupSnapshot: ErpContextValue['downloadBackupSnapshot'] = (snapshot) => {
    const targetSnapshot =
      snapshot ||
      createBackupSnapshot({
        data: {
          users,
          quotations,
          invoices,
          vouchers,
          receipts,
          payroll,
          crmLeads,
          tenders,
        },
        label: 'Downloaded LGIPL ERP Backup',
        trigger: 'MANUAL',
        createdBy: currentUser
          ? `${currentUser.fullName} (${currentUser.employeeCode})`
          : 'Admin Chairman',
      });

    const blob = new Blob([JSON.stringify(targetSnapshot, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildBackupFilename(targetSnapshot.createdAt);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const deleteBackupSnapshot: ErpContextValue['deleteBackupSnapshot'] = (backupId) => {
    const nextVault = backupVault.filter((b) => b.id !== backupId);
    setBackupVault(nextVault);
    saveStored(STORAGE_KEYS.BACKUP_VAULT, nextVault);
    notifyBroadcast();
  };

  const restoreFromBackupSnapshot: ErpContextValue['restoreFromBackupSnapshot'] = async (
    snapshot,
    options = { restoreUsers: true }
  ) => {
    if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
      throw new Error('Only Admin Chairman can restore ERP backups.');
    }

    const bundle = snapshot.data;
    const restoredQuotations = Array.isArray(bundle.quotations) ? bundle.quotations : [];
    const restoredInvoices = Array.isArray(bundle.invoices) ? bundle.invoices : [];
    const restoredVouchers = Array.isArray(bundle.vouchers) ? bundle.vouchers : [];
    const restoredReceipts = Array.isArray(bundle.receipts) ? bundle.receipts : [];
    const restoredPayroll = Array.isArray(bundle.payroll) ? bundle.payroll : [];
    const restoredCrmLeads = Array.isArray(bundle.crmLeads) ? bundle.crmLeads : [];
    const restoredTenders = Array.isArray(bundle.tenders) ? bundle.tenders : [];

    let nextUsers = users;
    if (options.restoreUsers !== false && Array.isArray(bundle.users) && bundle.users.length > 0) {
      const hasMaster = bundle.users.some(
        (u) =>
          u.employeeCode === 'LUIT-EMP-001' ||
          u.email.toLowerCase() === MASTER_ADMIN_USER.email.toLowerCase()
      );
      nextUsers = hasMaster ? bundle.users : [currentUser, ...bundle.users];
      setUsers(nextUsers);
      saveStored(STORAGE_KEYS.USERS, nextUsers);
    }

    setQuotations(restoredQuotations);
    setInvoices(restoredInvoices);
    setVouchers(restoredVouchers);
    setReceipts(restoredReceipts);
    setPayroll(restoredPayroll);
    setCrmLeads(restoredCrmLeads);
    setTenders(restoredTenders);

    saveStored(STORAGE_KEYS.QUOTATIONS, restoredQuotations);
    saveStored(STORAGE_KEYS.INVOICES, restoredInvoices);
    saveStored(STORAGE_KEYS.VOUCHERS, restoredVouchers);
    saveStored(STORAGE_KEYS.RECEIPTS, restoredReceipts);
    saveStored(STORAGE_KEYS.PAYROLL, restoredPayroll);
    saveStored(STORAGE_KEYS.CRM_LEADS, restoredCrmLeads);
    saveStored(STORAGE_KEYS.TENDERS, restoredTenders);
    notifyBroadcast();

    // Sync restored collections to Firestore if connected
    if (auth.currentUser) {
      const syncList = async (colName: string, records: { id: string }[]) => {
        for (const rec of records) {
          await syncDocToFirestore(
            colName,
            rec.id,
            rec as unknown as Record<string, unknown>,
            OperationType.WRITE
          );
        }
      };

      await syncList('quotations', restoredQuotations);
      await syncList('invoices', restoredInvoices);
      await syncList('vouchers', restoredVouchers);
      await syncList('receipts', restoredReceipts);
      await syncList('payroll', restoredPayroll);
      await syncList('crm_leads', restoredCrmLeads);
      await syncList('tenders', restoredTenders);
      if (options.restoreUsers !== false) {
        await syncList('users', nextUsers);
      }
    }

    const restoredCount =
      restoredQuotations.length +
      restoredInvoices.length +
      restoredVouchers.length +
      restoredReceipts.length +
      restoredPayroll.length +
      restoredCrmLeads.length +
      restoredTenders.length;

    return { restoredCount };
  };

  const importBackupJsonText: ErpContextValue['importBackupJsonText'] = async (
    jsonText,
    options = { saveToVault: true, restoreImmediately: false }
  ) => {
    try {
      const parsed = JSON.parse(jsonText);
      const actor = currentUser
        ? `${currentUser.fullName} (${currentUser.employeeCode})`
        : 'Admin Chairman';
      const validation = validateBackupPayload(parsed, actor);
      if (!validation.ok) {
        return { ok: false, error: validation.error };
      }

      const importedSnapshot = validation.snapshot;
      if (options.saveToVault !== false) {
        const nextVault = [importedSnapshot, ...backupVault].slice(0, MAX_VAULT_BACKUPS);
        setBackupVault(nextVault);
        saveStored(STORAGE_KEYS.BACKUP_VAULT, nextVault);
        notifyBroadcast();
      }

      if (options.restoreImmediately) {
        await restoreFromBackupSnapshot(importedSnapshot, { restoreUsers: true });
      }

      return { ok: true, snapshot: importedSnapshot };
    } catch {
      return {
        ok: false,
        error: 'Could not parse JSON file. Please select a valid LGIPL ERP backup (.json) file.',
      };
    }
  };

  const executeFactoryReset: ErpContextValue['executeFactoryReset'] = async (options) => {
    if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
      throw new Error('Only Admin Chairman holds master authority to execute a Factory Reset.');
    }

    const cleanReason = options.reason.trim();
    if (cleanReason.length < 3) {
      throw new Error('A mandatory audit reason is required before executing Factory Reset.');
    }

    let savedBackup: ErpBackupSnapshot | undefined;
    if (options.saveBackupBeforeReset) {
      const label =
        options.backupLabel?.trim() ||
        `Pre-Factory Reset Backup (${new Date().toISOString().slice(0, 10)}) — ${cleanReason.slice(0, 48)}`;
      savedBackup = createBackupInStorage(label, 'PRE_FACTORY_RESET');
    }

    if (options.downloadBackupBeforeReset) {
      downloadBackupSnapshot(savedBackup);
    }

    const nonMasterEmployees = users.filter(
      (u) =>
        u.employeeCode !== 'LUIT-EMP-001' &&
        u.id !== currentUser.id &&
        u.email.toLowerCase() !== MASTER_ADMIN_USER.email.toLowerCase()
    );

    const erasedCounts = {
      quotations: quotations.length,
      invoices: invoices.length,
      vouchers: vouchers.length,
      receipts: receipts.length,
      payroll: payroll.length,
      crmLeads: crmLeads.length,
      tenders: tenders.length,
      employees: options.eraseNonMasterUsers ? nonMasterEmployees.length : 0,
      deletionLogs: deletionHistory.length,
    };

    // Erase all operational collections in React state
    setQuotations([]);
    setInvoices([]);
    setVouchers([]);
    setReceipts([]);
    setPayroll([]);
    setCrmLeads([]);
    setTenders([]);
    setDeletionHistory([]);

    // Preserve only the Master Admin Chairman profile if erasing non-master employee accounts
    const masterUserToKeep =
      users.find(
        (u) =>
          u.employeeCode === 'LUIT-EMP-001' ||
          u.id === currentUser.id ||
          u.email.toLowerCase() === MASTER_ADMIN_USER.email.toLowerCase()
      ) || MASTER_ADMIN_USER;

    if (options.eraseNonMasterUsers) {
      setUsers([masterUserToKeep]);
      saveStored(STORAGE_KEYS.USERS, [masterUserToKeep]);
    }

    // Immediately erase all operational localStorage keys while keeping Backup Vault & active Admin session intact
    saveStored(STORAGE_KEYS.QUOTATIONS, []);
    saveStored(STORAGE_KEYS.INVOICES, []);
    saveStored(STORAGE_KEYS.VOUCHERS, []);
    saveStored(STORAGE_KEYS.RECEIPTS, []);
    saveStored(STORAGE_KEYS.PAYROLL, []);
    saveStored(STORAGE_KEYS.CRM_LEADS, []);
    saveStored(STORAGE_KEYS.TENDERS, []);
    saveStored(STORAGE_KEYS.DELETION_HISTORY, []);

    // Purge operational collections in Firestore if Firebase Auth is connected
    let firestoreDeletedCount = 0;
    if (auth.currentUser) {
      const operationalCollections = [
        'quotations',
        'invoices',
        'vouchers',
        'receipts',
        'payroll',
        'crm_leads',
        'tenders',
      ];

      const deleteCollectionDocs = async (colName: string, skipIds: Set<string> = new Set()) => {
        try {
          const snap = await getDocs(collection(db, colName));
          const docsToDelete = snap.docs.filter((d) => !skipIds.has(d.id));
          for (let i = 0; i < docsToDelete.length; i += 400) {
            const batch = writeBatch(db);
            const slice = docsToDelete.slice(i, i + 400);
            slice.forEach((docSnap) => batch.delete(docSnap.ref));
            await batch.commit();
            firestoreDeletedCount += slice.length;
          }
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.DELETE, colName);
          } catch {
            // Structured error logged
          }
        }
      };

      for (const col of operationalCollections) {
        await deleteCollectionDocs(col);
      }

      if (options.eraseNonMasterUsers) {
        const keepIds = new Set<string>([
          masterUserToKeep.id,
          currentUser.id,
          auth.currentUser.uid,
          MASTER_ADMIN_USER.id,
        ]);
        await deleteCollectionDocs('users', keepIds);

        const keepLookupKeys = new Set<string>(
          [
            normalizeLookupKey(masterUserToKeep.loginId),
            normalizeLookupKey(masterUserToKeep.employeeCode),
            normalizeLookupKey(MASTER_ADMIN_USER.loginId),
            normalizeLookupKey(MASTER_ADMIN_USER.employeeCode),
          ].filter(Boolean)
        );
        await deleteCollectionDocs('login_directory', keepLookupKeys);
      }
    }

    notifyBroadcast();
    return {
      erasedCounts,
      savedBackup,
      firestoreDeletedCount,
    };
  };

  const updateCompanyProfile: ErpContextValue['updateCompanyProfile'] = async (updates) => {
    if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
      throw new Error('Restricted Access: Only Admin Chairman can edit company details.');
    }

    const merged: Partial<CompanyProfile> = {
      ...companyProfile,
      ...updates,
      id: 'profile',
    };
    const validation = validateCompanyProfile(merged, currentUser.fullName);
    if (!validation.ok) {
      throw new Error(validation.error);
    }

    const sanitized = validation.sanitized;

    // Ensure Chairman Firebase Auth session is live for cloud persistence
    if (!auth.currentUser) {
      await ensureMasterAdminFirebaseAuth(
        currentUser.email,
        currentUser.assignedPassword || 'Lgipl@2026'
      );
    }

    setCompanyProfile(sanitized);
    saveStored(STORAGE_KEYS.COMPANY_PROFILE, sanitized);
    notifyBroadcast();

    if (auth.currentUser) {
      const cleanPayload = JSON.parse(JSON.stringify(sanitized));
      await setDoc(doc(db, 'company_settings', 'profile'), cleanPayload, { merge: false });
    }

    return sanitized;
  };

  return (
    <ErpContext.Provider
      value={{
        currentUser,
        authLoading,
        firebaseAuthConnected,
        emailAuthProviderStatus,
        theme,
        toggleTheme,
        setTheme,
        activeTab,
        setActiveTab,
        selectedQrUserId,
        setSelectedQrUserId,
        openEmployeeQrCard,
        quickCreateIntent,
        setQuickCreateIntent,
        users,
        quotations,
        invoices,
        vouchers,
        receipts,
        payroll,
        crmLeads,
        tenders,
        deletionHistory,
        backupVault,
        companyProfile,
        updateCompanyProfile,
        signInWithCredentials,
        signInWithGoogleAdmin,
        signOut,
        updateOwnProfilePhoto,
        updateOwnProfile,
        optimizeStorage,
        createBackupInStorage,
        downloadBackupSnapshot,
        deleteBackupSnapshot,
        restoreFromBackupSnapshot,
        importBackupJsonText,
        executeFactoryReset,
        createQuotation,
        createInvoice,
        createVoucher,
        createReceipt,
        createPayrollSheet,
        disburseApprovedPayroll,
        createCrmLead,
        updateCrmLeadStage,
        createTender,
        updateTenderStatus,
        generateEmdVoucherForTender,
        processApprovalAction,
        deleteRecord,
        createEmployeeAccount,
        updateEmployeeProfile,
        deleteEmployeeAccount,
        syncAllEmployeesToCloud,
      }}
    >
      {children}
    </ErpContext.Provider>
  );
};

export function useErp() {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErp must be used within ErpProvider');
  return ctx;
}
