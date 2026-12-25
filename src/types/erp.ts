export type RoleTierName = string;

export type ApprovalStatus =
  | 'Pending Manager Review'
  | 'Pending MD Review'
  | 'Pending Board Review'
  | 'Pending Chairman Review'
  | 'FINAL APPROVED & ACTIVE'
  | 'REJECTED';

export type TaxMode = 'INTRA_STATE_CGST_SGST' | 'INTER_STATE_IGST';

export type PaymentMode =
  | 'NEFT / RTGS'
  | 'IMPS'
  | 'Cheque'
  | 'Cash'
  | 'Corporate UPI';

export interface ApprovalHistoryEntry {
  tier: number;
  tierLabel: RoleTierName;
  userId: string;
  userName: string;
  action:
    | 'SUBMITTED'
    | 'APPROVED'
    | 'REJECTED'
    | 'OVERRIDE_APPROVED'
    | 'FORWARDED_TO_BOARD_CHAIRMAN';
  timestamp: string;
  remarks: string;
}

export interface LineItem {
  id: string;
  description: string;
  hsnSacCode: string;
  unit: string;
  quantity: number;
  rate: number;
  gstPercent: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalAmount: number;
}

export interface ErpUser {
  id: string;
  employeeCode: string; // LUIT-EMP-XXX
  loginId: string;
  email: string;
  phone?: string;
  bloodGroup?: string;
  residentialAddress?: string;
  fullName: string;
  designation: string;
  roleTier: RoleTierName;
  roleTierNumber?: number;
  department?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  basicSalary: number;
  hra: number;
  allowances: number;
  pfDeduction: number;
  professionalTax: number;
  bankName?: string;
  bankAccountNo?: string;
  ifscCode?: string;
  assignedPassword?: string;
  avatarUrl?: string;
  createdByUid: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CompanyCustomItem {
  id: string;
  label: string;
  value: string;
  showInFooter: boolean;
  showInDocuments: boolean;
}

export type CardFieldVisibilityKey =
  | 'showCompanyName'
  | 'showCityState'
  | 'showRegisteredAddress'
  | 'showCin'
  | 'showGstin'
  | 'showPan'
  | 'showContactNumbers'
  | 'showEmail'
  | 'showWebsite';

export type CardFieldVisibility = Record<CardFieldVisibilityKey, boolean>;

export interface CardDisplayConfig {
  icard: CardFieldVisibility;
  visitingCard: CardFieldVisibility;
}

export interface CompanyProfile {
  id: 'profile';
  companyName: string;
  shortName: string;
  registeredAddress: string;
  cityState: string;
  cin: string;
  gstin: string;
  pan: string;
  tan?: string;
  contactNumbers: string;
  email: string;
  website?: string;
  bankName: string;
  bankAccountNo: string;
  ifscCode: string;
  customItems: CompanyCustomItem[];
  cardDisplayConfig?: CardDisplayConfig;
  updatedBy?: string;
  updatedAt: string;
}

export interface QuotationRecord {
  id: string;
  quotationNo: string; // LUIT-QTN-XXX
  clientName: string;
  clientGstin?: string;
  clientAddress?: string;
  subject: string;
  validUntil?: string;
  taxType: TaxMode;
  subtotal: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  grandTotal: number;
  items?: LineItem[];
  itemsSummary?: string;
  status: ApprovalStatus;
  currentTier: number;
  isForwardedToTopManagement?: boolean;
  forwardedByRole?: RoleTierName;
  forwardedByName?: string;
  approval_history: ApprovalHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNo: string; // LUIT-INV-XXX
  invoiceDate: string;
  dueDate?: string;
  clientName: string;
  clientGstin: string;
  clientAddress: string;
  placeOfSupply?: string;
  taxType: TaxMode;
  subtotal: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  grandTotal: number;
  items?: LineItem[];
  itemsSummary?: string;
  status: ApprovalStatus;
  currentTier: number;
  isForwardedToTopManagement?: boolean;
  forwardedByRole?: RoleTierName;
  forwardedByName?: string;
  approval_history: ApprovalHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface VoucherRecord {
  id: string;
  voucherNo: string; // LUIT-PV-XXX
  voucherDate: string;
  paidTo: string;
  ledgerHead: string;
  amount: number;
  paymentMode: PaymentMode;
  referenceNo?: string;
  narration: string;
  linkedTenderId?: string;
  status: ApprovalStatus;
  currentTier: number;
  isForwardedToTopManagement?: boolean;
  forwardedByRole?: RoleTierName;
  forwardedByName?: string;
  approval_history: ApprovalHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ReceiptRecord {
  id: string;
  receiptNo: string; // LUIT-MR-XXX
  receiptDate: string;
  receivedFrom: string;
  creditLedger: string;
  amount: number;
  paymentMode: PaymentMode;
  reference: string;
  narration?: string;
  status: ApprovalStatus;
  currentTier: number;
  isForwardedToTopManagement?: boolean;
  forwardedByRole?: RoleTierName;
  forwardedByName?: string;
  approval_history: ApprovalHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PayrollEmployeeRow {
  userId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  basicSalary: number;
  hra: number;
  allowances: number;
  grossEarnings: number;
  pfDeduction: number;
  professionalTax: number;
  totalDeductions: number;
  netPayout: number;
  bankAccountNo?: string;
  ifscCode?: string;
}

export interface PayrollSheetRecord {
  id: string;
  sheetCode: string; // LUIT-PAY-XXX
  monthYear: string; // e.g. "November 2026"
  employeeCount: number;
  totalGrossEarnings: number;
  totalDeductions: number;
  totalNetPayout: number;
  disbursedVoucherNo?: string;
  entries?: PayrollEmployeeRow[];
  entriesSummary?: string;
  status: ApprovalStatus;
  currentTier: number;
  isForwardedToTopManagement?: boolean;
  forwardedByRole?: RoleTierName;
  forwardedByName?: string;
  approval_history: ApprovalHistoryEntry[];
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

export type CrmStage =
  | 'Discovery'
  | 'Proposal Sent'
  | 'Technical Evaluation'
  | 'Negotiation'
  | 'Won'
  | 'Lost';

export interface CrmLeadRecord {
  id: string;
  companyName: string;
  contactPerson: string;
  contactPhone?: string;
  contactEmail?: string;
  estimatedValue: number;
  stage: CrmStage;
  sector: string;
  notes?: string;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

export type TenderStatus =
  | 'Drafting Technical Bid'
  | 'EMD Paid'
  | 'Submitted'
  | 'Under Evaluation'
  | 'Awarded'
  | 'Archived';

export interface TenderRecord {
  id: string;
  tenderReferenceNo: string;
  issuingAuthority: string;
  projectTitle: string;
  estimatedTenderValue: number;
  emdAmount: number;
  submissionDeadline: string; // YYYY-MM-DD
  emdVoucherNo?: string;
  tenderStatus: TenderStatus;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ErpBackupDataBundle {
  users: ErpUser[];
  quotations: QuotationRecord[];
  invoices: InvoiceRecord[];
  vouchers: VoucherRecord[];
  receipts: ReceiptRecord[];
  payroll: PayrollSheetRecord[];
  crmLeads: CrmLeadRecord[];
  tenders: TenderRecord[];
}

export interface ErpBackupRecordCounts {
  users: number;
  quotations: number;
  invoices: number;
  vouchers: number;
  receipts: number;
  payroll: number;
  crmLeads: number;
  tenders: number;
  totalOperational: number;
}

export interface ErpBackupSnapshot {
  id: string;
  schemaVersion: '1.0';
  company: 'Luit Global Industries Private Limited';
  label: string;
  trigger: 'MANUAL' | 'PRE_FACTORY_RESET' | 'IMPORTED';
  createdAt: string;
  createdBy: string;
  byteSize: number;
  counts: ErpBackupRecordCounts;
  data: ErpBackupDataBundle;
}

export type ErpModuleTab =
  | 'dashboard'
  | 'quotations'
  | 'invoices'
  | 'payroll'
  | 'vouchers_receipts'
  | 'crm_tenders'
  | 'employee_qr'
  | 'user_management'
  | 'company_settings'
  | 'system_backup_reset';
