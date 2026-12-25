import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDocumentPdf,
  buildPdfFilename,
  buildRegisterPdf,
  buildRegisterPdfFilename,
  formatPdfInr,
} from './pdfExport';
import {
  CrmLeadRecord,
  InvoiceRecord,
  PayrollSheetRecord,
  QuotationRecord,
  ReceiptRecord,
  TenderRecord,
  VoucherRecord,
} from '../types/erp';

const sampleInvoice: InvoiceRecord = {
  id: 'inv-1',
  invoiceNo: 'LUIT-INV-001',
  invoiceDate: '2026-12-11',
  dueDate: '2026-12-26',
  clientName: 'Brahmaputra Infrastructure Ltd',
  clientGstin: '18AABCB1234C1Z1',
  clientAddress: 'Bamunimaidan, Guwahati, Assam - 781021',
  placeOfSupply: '18-Assam',
  taxType: 'INTRA_STATE_CGST_SGST',
  subtotal: 250000,
  cgstTotal: 22500,
  sgstTotal: 22500,
  igstTotal: 0,
  grandTotal: 295000,
  items: [
    {
      id: 'line-1',
      description: 'Structural Steel Truss Fabrication',
      hsnSacCode: '7308',
      unit: 'MT',
      quantity: 5,
      rate: 50000,
      gstPercent: 18,
      taxableAmount: 250000,
      cgstAmount: 22500,
      sgstAmount: 22500,
      igstAmount: 0,
      totalAmount: 295000,
    },
  ],
  itemsSummary: '1 line item',
  status: 'FINAL APPROVED & ACTIVE',
  currentTier: 5,
  approval_history: [
    {
      tier: 5,
      tierLabel: 'Admin Chairman',
      userId: 'uid-admin',
      userName: 'Bhargav Barman',
      action: 'OVERRIDE_APPROVED',
      timestamp: '2026-12-11T10:00:00.000Z',
      remarks: 'Approved by Chairman',
    },
  ],
  createdByUid: 'uid-admin',
  createdByName: 'Bhargav Barman',
  createdAt: '2026-12-11T09:00:00.000Z',
};

const sampleVoucher: VoucherRecord = {
  id: 'pv-1',
  voucherNo: 'LUIT-PV-001',
  voucherDate: '2026-12-11',
  paidTo: 'North East Steel Traders',
  ledgerHead: 'Raw Material & Steel Procurement A/c',
  amount: 145000,
  paymentMode: 'NEFT / RTGS',
  referenceNo: 'SBIN2612119981',
  narration: 'Being advance payment for structural steel supply against PO-12.',
  status: 'FINAL APPROVED & ACTIVE',
  currentTier: 2,
  approval_history: [
    {
      tier: 2,
      tierLabel: 'Manager',
      userId: 'uid-mgr',
      userName: 'Amit Talukdar',
      action: 'APPROVED',
      timestamp: '2026-12-11T10:00:00.000Z',
      remarks: 'Verified PO and approved',
    },
  ],
  createdByUid: 'uid-staff',
  createdByName: 'Nur Haque Ali',
  createdAt: '2026-12-11T09:30:00.000Z',
};

const sampleReceipt: ReceiptRecord = {
  id: 'mr-1',
  receiptNo: 'LUIT-MR-001',
  receiptDate: '2026-12-11',
  receivedFrom: 'Oil India Limited',
  creditLedger: 'Client Project Milestone Realization A/c',
  amount: 500000,
  paymentMode: 'NEFT / RTGS',
  reference: 'RTGS-OIL-261211',
  narration: 'RA Bill #1 settlement received.',
  status: 'Pending Manager Review',
  currentTier: 2,
  approval_history: [],
  createdByUid: 'uid-admin',
  createdByName: 'Bhargav Barman',
  createdAt: '2026-12-11T10:00:00.000Z',
};

const sampleQuotation: QuotationRecord = {
  id: 'qtn-1',
  quotationNo: 'LUIT-QTN-001',
  clientName: 'Assam PWD NH Division',
  clientGstin: '18AABCA1234C1Z1',
  clientAddress: 'Dispur, Guwahati',
  subject: 'Supply of Industrial Bridge Girders',
  validUntil: '2027-01-10',
  taxType: 'INTER_STATE_IGST',
  subtotal: 100000,
  cgstTotal: 0,
  sgstTotal: 0,
  igstTotal: 18000,
  grandTotal: 118000,
  items: sampleInvoice.items,
  itemsSummary: '1 item',
  status: 'Pending Manager Review',
  currentTier: 2,
  approval_history: [],
  createdByUid: 'uid-admin',
  createdByName: 'Bhargav Barman',
  createdAt: '2026-12-11T08:00:00.000Z',
};

const samplePayroll: PayrollSheetRecord = {
  id: 'pay-1',
  sheetCode: 'LUIT-PAY-001',
  monthYear: 'December 2026',
  employeeCount: 1,
  totalGrossEarnings: 250000,
  totalDeductions: 2008,
  totalNetPayout: 247992,
  entries: [
    {
      userId: 'uid-admin',
      employeeCode: 'LUIT-EMP-001',
      fullName: 'Bhargav Barman',
      designation: 'Admin Chairman',
      basicSalary: 150000,
      hra: 60000,
      allowances: 40000,
      grossEarnings: 250000,
      pfDeduction: 1800,
      professionalTax: 208,
      totalDeductions: 2008,
      netPayout: 247992,
    },
  ],
  status: 'FINAL APPROVED & ACTIVE',
  currentTier: 5,
  approval_history: sampleInvoice.approval_history,
  createdByUid: 'uid-admin',
  createdByName: 'Bhargav Barman',
  createdAt: '2026-12-11T08:00:00.000Z',
};

const sampleTender: TenderRecord = {
  id: 'tnd-1',
  tenderReferenceNo: 'ASSAM/PWD/2026/09',
  issuingAuthority: 'Chief Engineer PWD Assam',
  projectTitle: 'Brahmaputra Logistics Park Fabrication',
  estimatedTenderValue: 15000000,
  emdAmount: 300000,
  submissionDeadline: '2026-12-20',
  tenderStatus: 'Submitted',
  createdByUid: 'uid-admin',
  createdByName: 'Bhargav Barman',
  createdAt: '2026-12-11T08:00:00.000Z',
};

const sampleLead: CrmLeadRecord = {
  id: 'crm-1',
  companyName: 'Numaligarh Refinery Ltd',
  contactPerson: 'Chief Manager Procurement',
  contactPhone: '+91 9864000000',
  contactEmail: 'proc@nrl.co.in',
  estimatedValue: 4500000,
  stage: 'Negotiation',
  sector: 'Oil & Gas EPC',
  notes: 'Steel pipeline supports tender follow-up',
  createdByUid: 'uid-admin',
  createdByName: 'Bhargav Barman',
  createdAt: '2026-12-11T08:00:00.000Z',
};

test('formatPdfInr uses ASCII Rs. prefix with Indian Lakh/Crore comma grouping', () => {
  assert.equal(formatPdfInr(295000, true), 'Rs. 2,95,000.00');
  assert.equal(formatPdfInr(15000000, false), 'Rs. 1,50,00,000');
  assert.equal(formatPdfInr(0, true), 'Rs. 0.00');
});

test('buildPdfFilename and buildRegisterPdfFilename generate clean sanitized PDF filenames', () => {
  assert.equal(buildPdfFilename({ type: 'invoice', data: sampleInvoice }), 'LGIPL_TAX_INVOICE_LUIT-INV-001.pdf');
  assert.equal(buildPdfFilename({ type: 'voucher', data: sampleVoucher }), 'LGIPL_PAYMENT_VOUCHER_LUIT-PV-001.pdf');
  assert.equal(buildPdfFilename({ type: 'receipt', data: sampleReceipt }), 'LGIPL_MONEY_RECEIPT_LUIT-MR-001.pdf');
  assert.equal(buildPdfFilename({ type: 'quotation', data: sampleQuotation }), 'LGIPL_QUOTATION_LUIT-QTN-001.pdf');
  assert.equal(buildPdfFilename({ type: 'payroll', data: samplePayroll }), 'LGIPL_PAYROLL_SHEET_LUIT-PAY-001.pdf');
  assert.equal(buildPdfFilename({ type: 'tender', data: sampleTender }), 'LGIPL_TENDER_DOSSIER_ASSAM_PWD_2026_09.pdf');
  assert.match(buildRegisterPdfFilename('vouchers'), /^LGIPL_TALLY_PAYMENT_VOUCHERS_REGISTER_\d{4}-\d{2}-\d{2}\.pdf$/);
});

test('buildDocumentPdf produces valid %PDF binaries for all 7 ERP document types', async () => {
  const payloads = [
    { type: 'invoice' as const, data: sampleInvoice },
    { type: 'quotation' as const, data: sampleQuotation },
    { type: 'voucher' as const, data: sampleVoucher },
    { type: 'receipt' as const, data: sampleReceipt },
    { type: 'payroll' as const, data: samplePayroll },
    { type: 'tender' as const, data: sampleTender },
    { type: 'crm_lead' as const, data: sampleLead },
  ];

  for (const payload of payloads) {
    const doc = await buildDocumentPdf(payload, { embedImages: false });
    const pdfStr = doc.output();
    assert.ok(pdfStr.startsWith('%PDF-'), `Expected valid PDF header for ${payload.type}`);
    assert.ok(pdfStr.length > 1500, `Expected substantial PDF output for ${payload.type}, got ${pdfStr.length}`);
    assert.ok(doc.getNumberOfPages() >= 1, `Expected at least 1 page for ${payload.type}`);
  }
});

test('buildRegisterPdf produces valid landscape PDF registers for all collections', async () => {
  const registers = [
    { kind: 'invoices' as const, records: [sampleInvoice] },
    { kind: 'quotations' as const, records: [sampleQuotation] },
    { kind: 'vouchers' as const, records: [sampleVoucher] },
    { kind: 'receipts' as const, records: [sampleReceipt] },
    { kind: 'payroll' as const, records: [samplePayroll] },
    { kind: 'tenders' as const, records: [sampleTender] },
    { kind: 'crm_leads' as const, records: [sampleLead] },
  ];

  for (const reg of registers) {
    const doc = await buildRegisterPdf(reg, { embedImages: false });
    const pdfStr = doc.output();
    assert.ok(pdfStr.startsWith('%PDF-'), `Expected valid PDF header for register ${reg.kind}`);
    assert.ok(pdfStr.length > 1500, `Expected non-empty register PDF for ${reg.kind}`);
  }
});
