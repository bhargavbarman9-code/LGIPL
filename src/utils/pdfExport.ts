import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CompanyProfile,
  CrmLeadRecord,
  InvoiceRecord,
  PayrollSheetRecord,
  QuotationRecord,
  ReceiptRecord,
  TenderRecord,
  VoucherRecord,
} from '../types/erp';
import {
  amountToIndianWords,
  getCrmLeadStampStatuses,
  getTenderStampStatuses,
  getTierStampStatuses,
  TierStampState,
} from './erpEngine';
import {
  DEFAULT_COMPANY_PROFILE,
  formatCompanyContactLine,
  formatCompanyStatutoryLine,
} from './companyProfile';

export type ExportableDocumentPayload =
  | { type: 'invoice'; data: InvoiceRecord }
  | { type: 'quotation'; data: QuotationRecord }
  | { type: 'receipt'; data: ReceiptRecord }
  | { type: 'voucher'; data: VoucherRecord }
  | { type: 'payroll'; data: PayrollSheetRecord }
  | { type: 'tender'; data: TenderRecord }
  | { type: 'crm_lead'; data: CrmLeadRecord };

export type RegisterExportPayload =
  | { kind: 'invoices'; records: InvoiceRecord[] }
  | { kind: 'quotations'; records: QuotationRecord[] }
  | { kind: 'vouchers'; records: VoucherRecord[] }
  | { kind: 'receipts'; records: ReceiptRecord[] }
  | { kind: 'payroll'; records: PayrollSheetRecord[] }
  | { kind: 'tenders'; records: TenderRecord[] }
  | { kind: 'crm_leads'; records: CrmLeadRecord[] };

const LOGO_URL = '/assets/aistudio/lgipl_logo_cropped.png';

const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const SLATE_200: [number, number, number] = [226, 232, 240];
const SLATE_50: [number, number, number] = [248, 250, 252];
const AMBER_700: [number, number, number] = [180, 83, 9];
const EMERALD_700: [number, number, number] = [4, 120, 87];

const imageDataUrlCache = new Map<string, string | null>();

/**
 * Formats an INR amount with Indian Lakh/Crore grouping using ASCII "Rs."
 * so built-in PDF Helvetica fonts render cleanly without missing Unicode glyph artifacts.
 */
export function formatPdfInr(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
  return `Rs. ${formatted}`;
}

function sanitizeFilenameSegment(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'DOCUMENT';
}

export function getDocumentDisplayMeta(payload: ExportableDocumentPayload): {
  title: string;
  subtitle: string;
  code: string;
  status: string;
} {
  switch (payload.type) {
    case 'invoice':
      return {
        title: 'TAX INVOICE',
        subtitle: 'Original for Recipient · GST Compliant',
        code: payload.data.invoiceNo,
        status: payload.data.status,
      };
    case 'quotation':
      return {
        title: 'COMMERCIAL QUOTATION',
        subtitle: 'Official Price Estimate & Proposal',
        code: payload.data.quotationNo,
        status: payload.data.status,
      };
    case 'voucher':
      return {
        title: 'TALLY PAYMENT VOUCHER',
        subtitle: 'Debit Accounting Voucher (Double-Entry)',
        code: payload.data.voucherNo,
        status: payload.data.status,
      };
    case 'receipt':
      return {
        title: 'OFFICIAL MONEY RECEIPT',
        subtitle: 'Credit Treasury Receipt Voucher',
        code: payload.data.receiptNo,
        status: payload.data.status,
      };
    case 'payroll':
      return {
        title: 'MONTHLY PAYROLL SHEET',
        subtitle: `Salary Register · ${payload.data.monthYear}`,
        code: payload.data.sheetCode,
        status: payload.data.status,
      };
    case 'tender':
      return {
        title: 'TENDER / RFP DOSSIER',
        subtitle: 'Bid Tracking & EMD Summary',
        code: payload.data.tenderReferenceNo,
        status: payload.data.tenderStatus,
      };
    case 'crm_lead':
      return {
        title: 'CRM OPPORTUNITY BRIEF',
        subtitle: `Sales Pipeline · ${payload.data.sector}`,
        code: sanitizeFilenameSegment(payload.data.companyName),
        status: payload.data.stage,
      };
  }
}

export function buildPdfFilename(payload: ExportableDocumentPayload): string {
  const meta = getDocumentDisplayMeta(payload);
  const typePrefix: Record<ExportableDocumentPayload['type'], string> = {
    invoice: 'TAX_INVOICE',
    quotation: 'QUOTATION',
    voucher: 'PAYMENT_VOUCHER',
    receipt: 'MONEY_RECEIPT',
    payroll: 'PAYROLL_SHEET',
    tender: 'TENDER_DOSSIER',
    crm_lead: 'CRM_LEAD',
  };
  return `LGIPL_${typePrefix[payload.type]}_${sanitizeFilenameSegment(meta.code)}.pdf`;
}

export function buildRegisterPdfFilename(kind: RegisterExportPayload['kind']): string {
  const dateTag = new Date().toISOString().slice(0, 10);
  const map: Record<RegisterExportPayload['kind'], string> = {
    invoices: 'GST_TAX_INVOICES_REGISTER',
    quotations: 'COMMERCIAL_QUOTATIONS_REGISTER',
    vouchers: 'TALLY_PAYMENT_VOUCHERS_REGISTER',
    receipts: 'MONEY_RECEIPTS_REGISTER',
    payroll: 'MONTHLY_PAYROLL_REGISTER',
    tenders: 'TENDER_REGISTRY_REPORT',
    crm_leads: 'CRM_PIPELINE_REPORT',
  };
  return `LGIPL_${map[kind]}_${dateTag}.pdf`;
}

async function loadImageAsDataUrl(src: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }
  if (imageDataUrlCache.has(src)) {
    return imageDataUrlCache.get(src) || null;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const rawW = img.naturalWidth || img.width || 256;
        const rawH = img.naturalHeight || img.height || 256;
        const maxDim = 360;
        const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
        const targetW = Math.max(1, Math.round(rawW * scale));
        const targetH = Math.max(1, Math.round(rawH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          imageDataUrlCache.set(src, null);
          resolve(null);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/png');
        imageDataUrlCache.set(src, dataUrl);
        resolve(dataUrl);
      } catch {
        imageDataUrlCache.set(src, null);
        resolve(null);
      }
    };
    img.onerror = () => {
      imageDataUrlCache.set(src, null);
      resolve(null);
    };
    img.src = src;
  });
}

function getLastAutoTableY(doc: jsPDF, fallbackY: number): number {
  const withAutoTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return typeof withAutoTable.lastAutoTable?.finalY === 'number'
    ? withAutoTable.lastAutoTable.finalY
    : fallbackY;
}

function drawCorporateHeader(
  doc: jsPDF,
  logoDataUrl: string | null,
  title: string,
  subtitle: string,
  docCode: string,
  statusText: string,
  profile: CompanyProfile,
  forwardedBadge?: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;

  // Top gold & slate executive accent bar
  doc.setFillColor(...SLATE_900);
  doc.rect(0, 0, pageWidth, 4, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 4, pageWidth, 1.2, 'F');

  let textStartX = margin;
  if (logoDataUrl) {
    doc.setDrawColor(...SLATE_200);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, 9, 19, 19, 2, 2, 'FD');
    try {
      doc.addImage(logoDataUrl, 'PNG', margin + 1, 10, 17, 17, undefined, 'FAST');
    } catch {
      // Ignore image encoding failure and continue with crisp typography
    }
    textStartX = margin + 23;
  }

  const maxLeftWidth = pageWidth - margin * 2 - (logoDataUrl ? 23 : 0) - 56;
  const companyTitle = (profile.companyName || DEFAULT_COMPANY_PROFILE.companyName).toUpperCase();
  const addressLine = `Registered Office: ${profile.registeredAddress || DEFAULT_COMPANY_PROFILE.registeredAddress}`;
  const statutoryLine = formatCompanyStatutoryLine(profile, '  |  ');
  const contactLine = formatCompanyContactLine(profile, '  |  ');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...SLATE_900);
  doc.text(companyTitle, textStartX, 14.5, { maxWidth: maxLeftWidth });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...SLATE_700);
  doc.text(addressLine, textStartX, 19, { maxWidth: maxLeftWidth });

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.1);
  const statutoryLines = doc.splitTextToSize(statutoryLine, maxLeftWidth);
  doc.text(statutoryLines.slice(0, 2), textStartX, 23);
  const contactY = 23 + Math.min(2, statutoryLines.length) * 3.4 + 0.6;
  doc.text(contactLine, textStartX, contactY, { maxWidth: maxLeftWidth });

  // Right-side document title block
  const rightX = pageWidth - margin;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...SLATE_900);
  doc.text(title, rightX, 14.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_500);
  doc.text(subtitle, rightX, 18.5, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_900);
  doc.text(`Doc No: ${docCode}`, rightX, 23, { align: 'right' });

  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...(statusText === 'FINAL APPROVED & ACTIVE' ? EMERALD_700 : AMBER_700));
  doc.text(`Status: ${statusText}`, rightX, 27, { align: 'right' });

  let dividerY = Math.max(31.5, contactY + 3.5);
  if (forwardedBadge) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...AMBER_700);
    doc.text(forwardedBadge, rightX, 30.8, { align: 'right' });
    dividerY = Math.max(dividerY, 33.5);
  }

  doc.setDrawColor(...SLATE_900);
  doc.setLineWidth(0.6);
  doc.line(margin, dividerY, pageWidth - margin, dividerY);
  doc.setLineWidth(0.2);

  return dividerY + 5;
}

function drawFooterOnAllPages(doc: jsPDF, statusLabel: string, profile: CompanyProfile) {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const footerLeft = `For ${profile.companyName || DEFAULT_COMPANY_PROFILE.companyName} · ${
    profile.cityState || DEFAULT_COMPANY_PROFILE.cityState
  } (CIN: ${profile.cin || DEFAULT_COMPANY_PROFILE.cin})`;

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...SLATE_200);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(...SLATE_700);
    doc.text(footerLeft, margin, pageHeight - 8.5, { maxWidth: pageWidth - margin * 2 - 58 });

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_500);
    doc.text(`${statusLabel}  |  Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, {
      align: 'right',
    });
  }
}

function drawSignatoryStampsBlock(
  doc: jsPDF,
  stamps: TierStampState[],
  stampImages: Map<string, string | null>,
  startY: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const approvedStamps = stamps.filter((s) => s.isApproved);

  let y = startY;
  if (y + 38 > pageHeight - 18) {
    doc.addPage();
    y = 20;
  }

  if (approvedStamps.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_500);
    doc.text('Awaiting Authorized Signatory & Official Stamp', pageWidth - margin, y + 8, {
      align: 'right',
    });
    return y + 14;
  }

  const slotWidth = 42;
  const gap = 8;
  const maxPerRow = Math.min(4, approvedStamps.length);
  const totalRowWidth = maxPerRow * slotWidth + (maxPerRow - 1) * gap;
  let currentX = pageWidth - margin - totalRowWidth;
  let rowY = y + 2;

  approvedStamps.forEach((stamp, index) => {
    if (index > 0 && index % 4 === 0) {
      rowY += 34;
      if (rowY + 34 > pageHeight - 18) {
        doc.addPage();
        rowY = 20;
      }
      currentX = pageWidth - margin - totalRowWidth;
    }

    const centerX = currentX + slotWidth / 2;
    const stampImg = stampImages.get(stamp.stampImageSrc) || null;
    if (stampImg) {
      try {
        doc.addImage(stampImg, 'PNG', centerX - 11, rowY, 22, 22, undefined, 'FAST');
      } catch {
        // Fallback to clean text if stamp image cannot be embedded
      }
    }

    const displayName = stamp.approvedBy || stamp.signatoryName || stamp.roleTier;
    doc.setFont('times', 'bolditalic');
    doc.setFontSize(9.5);
    doc.setTextColor(...SLATE_900);
    doc.text(displayName, centerX, rowY + 23.5, { align: 'center', maxWidth: slotWidth });

    doc.setDrawColor(...SLATE_700);
    doc.setLineWidth(0.35);
    doc.line(currentX + 3, rowY + 25.2, currentX + slotWidth - 3, rowY + 25.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_900);
    doc.text(stamp.roleTier, centerX, rowY + 29, { align: 'center', maxWidth: slotWidth });

    currentX += slotWidth + gap;
  });

  return rowY + 34;
}

function getStampsForPayload(payload: ExportableDocumentPayload): TierStampState[] {
  if (payload.type === 'tender') {
    return getTenderStampStatuses(payload.data.tenderStatus, payload.data.createdByName);
  }
  if (payload.type === 'crm_lead') {
    return getCrmLeadStampStatuses(payload.data.stage, payload.data.createdByName);
  }
  return getTierStampStatuses(
    payload.data.status,
    payload.data.currentTier,
    payload.data.approval_history,
    payload.data.createdByName
  );
}

/**
 * Pure/isomorphic builder that creates a configured jsPDF instance for any ERP document.
 * Works both in browser (with logo + official rubber stamps) and in headless Node unit tests.
 */
export async function buildDocumentPdf(
  payload: ExportableDocumentPayload,
  options?: { embedImages?: boolean; companyProfile?: CompanyProfile }
): Promise<jsPDF> {
  const shouldEmbedImages = options?.embedImages ?? typeof window !== 'undefined';
  const profile = options?.companyProfile || DEFAULT_COMPANY_PROFILE;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  const meta = getDocumentDisplayMeta(payload);
  const stamps = getStampsForPayload(payload);

  const logoDataUrl = shouldEmbedImages ? await loadImageAsDataUrl(LOGO_URL) : null;
  const stampImageMap = new Map<string, string | null>();
  if (shouldEmbedImages) {
    const uniqueSrcs = Array.from(
      new Set(stamps.filter((s) => s.isApproved).map((s) => s.stampImageSrc))
    );
    await Promise.all(
      uniqueSrcs.map(async (src) => {
        stampImageMap.set(src, await loadImageAsDataUrl(src));
      })
    );
  }

  const forwardedBadge =
    'isForwardedToTopManagement' in payload.data && payload.data.isForwardedToTopManagement
      ? `Forwarded by ${payload.data.forwardedByRole || 'MD/Director'} for Board & Chairman Approval`
      : undefined;

  let cursorY = drawCorporateHeader(
    doc,
    logoDataUrl,
    meta.title,
    meta.subtitle,
    meta.code,
    meta.status,
    profile,
    forwardedBadge
  );

  // 1. GST TAX INVOICE or COMMERCIAL QUOTATION
  if (payload.type === 'invoice' || payload.type === 'quotation') {
    const isInvoice = payload.type === 'invoice';
    const d = payload.data;

    // Party & Document Metadata Card
    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, cursorY, contentWidth, 26, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_500);
    doc.text(isInvoice ? 'BILLED TO (BUYER / RECIPIENT)' : 'ADDRESSED TO (CLIENT)', margin + 3.5, cursorY + 5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...SLATE_900);
    doc.text(d.clientName || '—', margin + 3.5, cursorY + 10.5, { maxWidth: 96 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_700);
    doc.text(d.clientAddress || 'Guwahati, Assam', margin + 3.5, cursorY + 15.5, { maxWidth: 96 });

    doc.setFont('courier', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_900);
    doc.text(`Client GSTIN: ${d.clientGstin || 'URP (Unregistered)'}`, margin + 3.5, cursorY + 22);

    // Right column metadata
    const rightMetaX = pageWidth - margin - 3.5;
    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_700);
    const dateVal = isInvoice ? payload.data.invoiceDate : payload.data.createdAt.slice(0, 10);
    doc.text(`${isInvoice ? 'Invoice Date' : 'Proposal Date'}: ${dateVal}`, rightMetaX, cursorY + 6.5, {
      align: 'right',
    });

    if (isInvoice) {
      doc.text(`Due Date: ${payload.data.dueDate || '—'}`, rightMetaX, cursorY + 11.5, {
        align: 'right',
      });
      doc.text(`Place of Supply: ${payload.data.placeOfSupply || '18-Assam'}`, rightMetaX, cursorY + 16.5, {
        align: 'right',
      });
    } else {
      doc.text(`Valid Until: ${payload.data.validUntil || '—'}`, rightMetaX, cursorY + 11.5, {
        align: 'right',
      });
      doc.text(
        `Subject: ${(payload.data.subject || '').slice(0, 42)}`,
        rightMetaX,
        cursorY + 16.5,
        { align: 'right' }
      );
    }

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE_900);
    doc.text(
      d.taxType === 'INTRA_STATE_CGST_SGST'
        ? 'Tax Regime: Intra-State (CGST + SGST)'
        : 'Tax Regime: Inter-State (IGST)',
      rightMetaX,
      cursorY + 22,
      { align: 'right' }
    );

    cursorY += 31;

    // Itemized HSN/SAC Table
    const rows = (d.items || []).map((item, idx) => [
      String(idx + 1),
      item.description,
      item.hsnSacCode || '—',
      `${item.quantity} ${item.unit}`,
      formatPdfInr(item.rate, true),
      formatPdfInr(item.taxableAmount, true),
      `${item.gstPercent}%`,
      formatPdfInr(item.totalAmount, true),
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['#', 'Description of Goods / Services', 'HSN/SAC', 'Qty', 'Rate', 'Taxable', 'GST', 'Total']],
      body: rows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.3,
        textColor: SLATE_900,
        lineColor: SLATE_200,
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: SLATE_900,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8,
      },
      alternateRowStyles: { fillColor: SLATE_50 },
      columnStyles: {
        0: { halign: 'center', cellWidth: 8 },
        1: { halign: 'left', cellWidth: 54 },
        2: { halign: 'center', cellWidth: 18, font: 'courier' },
        3: { halign: 'right', cellWidth: 18, font: 'courier' },
        4: { halign: 'right', cellWidth: 22, font: 'courier' },
        5: { halign: 'right', cellWidth: 24, font: 'courier' },
        6: { halign: 'right', cellWidth: 12, font: 'courier' },
        7: { halign: 'right', cellWidth: 26, font: 'courier', fontStyle: 'bold' },
      },
    });

    cursorY = getLastAutoTableY(doc, cursorY + 20) + 6;

    // Two-column Tax Breakdown & Bank Details
    const pageHeight = doc.internal.pageSize.getHeight();
    if (cursorY + 42 > pageHeight - 20) {
      doc.addPage();
      cursorY = 20;
    }

    const leftColW = 104;
    const rightColX = margin + leftColW + 6;
    const rightColW = contentWidth - leftColW - 6;

    // Amount in words
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_500);
    doc.text('Amount Chargeable (in Indian Words):', margin, cursorY + 3);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_900);
    const wordsLines = doc.splitTextToSize(amountToIndianWords(d.grandTotal), leftColW);
    doc.text(wordsLines, margin, cursorY + 7.5);

    const bankBoxY = cursorY + 10 + wordsLines.length * 4;
    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, bankBoxY, leftColW, 18, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_900);
    doc.text('LGIPL Corporate Bank Remittance Details:', margin + 3, bankBoxY + 5);
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...SLATE_700);
    doc.text(`Bank: ${profile.bankName || DEFAULT_COMPANY_PROFILE.bankName}`, margin + 3, bankBoxY + 10);
    doc.text(
      `Current A/c No: ${profile.bankAccountNo || DEFAULT_COMPANY_PROFILE.bankAccountNo}  |  IFSC: ${
        profile.ifscCode || DEFAULT_COMPANY_PROFILE.ifscCode
      }`,
      margin + 3,
      bankBoxY + 14.5
    );

    // Tax Summary Box
    const taxBoxHeight = d.taxType === 'INTRA_STATE_CGST_SGST' ? 30 : 25;
    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(rightColX, cursorY, rightColW, taxBoxHeight, 1.5, 1.5, 'FD');

    let ty = cursorY + 5.5;
    const drawSummaryRow = (label: string, val: string, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 9 : 8);
      doc.setTextColor(...(bold ? SLATE_900 : SLATE_700));
      doc.text(label, rightColX + 3, ty);
      doc.setFont('courier', bold ? 'bold' : 'normal');
      doc.text(val, rightColX + rightColW - 3, ty, { align: 'right' });
      ty += bold ? 6 : 5;
    };

    drawSummaryRow('Taxable Subtotal:', formatPdfInr(d.subtotal, true));
    if (d.taxType === 'INTRA_STATE_CGST_SGST') {
      drawSummaryRow('Add: CGST:', formatPdfInr(d.cgstTotal || 0, true));
      drawSummaryRow('Add: SGST:', formatPdfInr(d.sgstTotal || 0, true));
    } else {
      drawSummaryRow('Add: IGST:', formatPdfInr(d.igstTotal || 0, true));
    }
    doc.setDrawColor(...SLATE_900);
    doc.line(rightColX + 3, ty - 2.5, rightColX + rightColW - 3, ty - 2.5);
    ty += 2;
    drawSummaryRow('Grand Total:', formatPdfInr(d.grandTotal, true), true);

    cursorY = Math.max(bankBoxY + 22, cursorY + taxBoxHeight + 6);
  }

  // 2. TALLY PAYMENT VOUCHER (DEBIT)
  if (payload.type === 'voucher') {
    const v = payload.data;

    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, cursorY, contentWidth, 20, 2, 2, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_900);
    doc.text(`Voucher No: ${v.voucherNo}`, margin + 4, cursorY + 6.5);
    doc.text(`Voucher Date: ${v.voucherDate}`, pageWidth - margin - 4, cursorY + 6.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_700);
    doc.text(`Paid To (Beneficiary): ${v.paidTo}`, margin + 4, cursorY + 13);
    doc.setFont('courier', 'normal');
    doc.text(`Mode: ${v.paymentMode}  |  UTR / Ref: ${v.referenceNo}`, pageWidth - margin - 4, cursorY + 13, {
      align: 'right',
    });

    cursorY += 25;

    // Authentic Tally Double-Entry Accounting Table (Particulars / Debit / Credit)
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['Particulars (Tally Double-Entry Ledger)', 'Account Type', 'Debit (Dr.)', 'Credit (Cr.)']],
      body: [
        [
          `Dr.  ${v.ledgerHead}\n      Party / Beneficiary: ${v.paidTo}`,
          'Expense / Party Ledger',
          formatPdfInr(v.amount, true),
          '—',
        ],
        [
          `To   ${v.paymentMode} Settlement A/c\n      Bank Ref / UTR: ${v.referenceNo}`,
          'Bank / Cash Treasury',
          '—',
          formatPdfInr(v.amount, true),
        ],
        [
          'TOTAL VOUCHER VALUE',
          'Balanced Double-Entry',
          formatPdfInr(v.amount, true),
          formatPdfInr(v.amount, true),
        ],
      ],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 3,
        textColor: SLATE_900,
        lineColor: SLATE_200,
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: SLATE_900,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.row.index === 2) {
          hookData.cell.styles.fontStyle = 'bold';
          hookData.cell.styles.fillColor = SLATE_50;
        }
      },
      columnStyles: {
        0: { cellWidth: 88 },
        1: { cellWidth: 38, textColor: SLATE_700 },
        2: { halign: 'right', cellWidth: 28, font: 'courier', fontStyle: 'bold' },
        3: { halign: 'right', cellWidth: 28, font: 'courier', fontStyle: 'bold' },
      },
    });

    cursorY = getLastAutoTableY(doc, cursorY + 35) + 6;

    // Amount in Words + Tally Narration Box
    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, cursorY, contentWidth, 24, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_700);
    doc.text('Amount (in Indian Words):', margin + 4, cursorY + 6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_900);
    doc.text(amountToIndianWords(v.amount), margin + 4, cursorY + 11, { maxWidth: contentWidth - 8 });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_700);
    doc.text('Tally Narration:', margin + 4, cursorY + 17.5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...SLATE_900);
    doc.text(v.narration || '—', margin + 28, cursorY + 17.5, { maxWidth: contentWidth - 32 });

    cursorY += 30;
  }

  // 3. OFFICIAL MONEY RECEIPT (CREDIT)
  if (payload.type === 'receipt') {
    const r = payload.data;

    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, cursorY, contentWidth, 20, 2, 2, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...EMERALD_700);
    doc.text(`Receipt No: ${r.receiptNo}`, margin + 4, cursorY + 6.5);
    doc.setTextColor(...SLATE_900);
    doc.text(`Receipt Date: ${r.receiptDate}`, pageWidth - margin - 4, cursorY + 6.5, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`Received With Thanks From: ${r.receivedFrom}`, margin + 4, cursorY + 13.5);
    doc.setFont('courier', 'bold');
    doc.setTextColor(...EMERALD_700);
    doc.text(`Amount: ${formatPdfInr(r.amount, true)}`, pageWidth - margin - 4, cursorY + 13.5, {
      align: 'right',
    });

    cursorY += 25;

    // Formal Receipt Acknowledgement & Double-Entry Credit Table
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['Particulars (Treasury Credit Receipt)', 'Remittance Details', 'Credit Amount']],
      body: [
        [
          `Credit Ledger: ${r.creditLedger}\nRemitter: ${r.receivedFrom}`,
          `Mode: ${r.paymentMode}\nRef / UTR: ${r.reference}`,
          formatPdfInr(r.amount, true),
        ],
        [
          `Narration: ${r.narration || 'Amount received and credited to company treasury account.'}`,
          'Verified Credit Entry',
          formatPdfInr(r.amount, true),
        ],
      ],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 3.2,
        textColor: SLATE_900,
        lineColor: SLATE_200,
        lineWidth: 0.25,
      },
      headStyles: {
        fillColor: SLATE_900,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.row.index === 1) {
          hookData.cell.styles.fillColor = SLATE_50;
          hookData.cell.styles.fontStyle = 'bold';
        }
      },
      columnStyles: {
        0: { cellWidth: 96 },
        1: { cellWidth: 52, font: 'courier', fontSize: 8 },
        2: { halign: 'right', cellWidth: 34, font: 'courier', fontStyle: 'bold' },
      },
    });

    cursorY = getLastAutoTableY(doc, cursorY + 30) + 6;

    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, cursorY, contentWidth, 16, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_500);
    doc.text('Sum Received (in Indian Words):', margin + 4, cursorY + 5.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...SLATE_900);
    doc.text(amountToIndianWords(r.amount), margin + 4, cursorY + 11.5, { maxWidth: contentWidth - 8 });

    cursorY += 22;
  }

  // 4. MONTHLY PAYROLL & SALARY SHEET
  if (payload.type === 'payroll') {
    const p = payload.data;

    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, cursorY, contentWidth, 16, 2, 2, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_900);
    doc.text(`Payroll Month: ${p.monthYear}`, margin + 4, cursorY + 6.5);
    doc.text(`Active Headcount: ${p.employeeCount} Employee(s)`, margin + 72, cursorY + 6.5);
    doc.setTextColor(...EMERALD_700);
    doc.text(`Net Payout: ${formatPdfInr(p.totalNetPayout, true)}`, pageWidth - margin - 4, cursorY + 6.5, {
      align: 'right',
    });

    doc.setFont('courier', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...SLATE_700);
    doc.text(
      `Gross Earnings: ${formatPdfInr(p.totalGrossEarnings, true)}   |   Total Deductions (PF + PT): ${formatPdfInr(
        p.totalDeductions,
        true
      )}${p.disbursedVoucherNo ? `   |   Disbursed Voucher: ${p.disbursedVoucherNo}` : ''}`,
      margin + 4,
      cursorY + 12.5
    );

    cursorY += 21;

    const payrollRows = (p.entries || []).map((row) => [
      row.employeeCode,
      `${row.fullName}\n${row.designation}`,
      formatPdfInr(row.basicSalary, false),
      formatPdfInr(row.hra + row.allowances, false),
      formatPdfInr(row.grossEarnings, false),
      formatPdfInr(row.totalDeductions, false),
      formatPdfInr(row.netPayout, false),
    ]);

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['Emp Code', 'Employee & Designation', 'Basic', 'HRA+Allow.', 'Gross', 'PF + PT', 'Net Payout']],
      body: payrollRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.8,
        cellPadding: 2.2,
        textColor: SLATE_900,
        lineColor: SLATE_200,
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: SLATE_900,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: { fillColor: SLATE_50 },
      columnStyles: {
        0: { cellWidth: 24, font: 'courier' },
        1: { cellWidth: 48 },
        2: { halign: 'right', cellWidth: 21, font: 'courier' },
        3: { halign: 'right', cellWidth: 23, font: 'courier' },
        4: { halign: 'right', cellWidth: 22, font: 'courier' },
        5: { halign: 'right', cellWidth: 20, font: 'courier' },
        6: { halign: 'right', cellWidth: 24, font: 'courier', fontStyle: 'bold' },
      },
    });

    cursorY = getLastAutoTableY(doc, cursorY + 28) + 6;

    doc.setFillColor(...SLATE_50);
    doc.setDrawColor(...SLATE_200);
    doc.roundedRect(margin, cursorY, contentWidth, 13, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...SLATE_900);
    doc.text(
      `Net Disbursable Salary in Words: ${amountToIndianWords(p.totalNetPayout)}`,
      margin + 3.5,
      cursorY + 8,
      { maxWidth: contentWidth - 7 }
    );

    cursorY += 18;
  }

  // 5. TENDER / RFP DOSSIER
  if (payload.type === 'tender') {
    const t = payload.data;
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['Tender Field', 'Official Record Details']],
      body: [
        ['Tender Reference No', t.tenderReferenceNo],
        ['Project Title / Scope', t.projectTitle],
        ['Issuing Authority / Dept', t.issuingAuthority],
        ['Estimated Tender Value', `${formatPdfInr(t.estimatedTenderValue, true)} (${amountToIndianWords(t.estimatedTenderValue)})`],
        ['Required EMD Amount', `${formatPdfInr(t.emdAmount, true)} (${amountToIndianWords(t.emdAmount)})`],
        ['Submission Deadline', t.submissionDeadline],
        ['Current Bid Stage', t.tenderStatus],
        ['Linked EMD Payment Voucher', t.emdVoucherNo || 'Not yet generated'],
        ['Registered By', `${t.createdByName} on ${t.createdAt.slice(0, 10)}`],
      ],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 3,
        textColor: SLATE_900,
        lineColor: SLATE_200,
      },
      headStyles: { fillColor: SLATE_900, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold', fillColor: SLATE_50 },
        1: { cellWidth: contentWidth - 54 },
      },
    });
    cursorY = getLastAutoTableY(doc, cursorY + 40) + 8;
  }

  // 6. CRM COMMERCIAL LEAD BRIEF
  if (payload.type === 'crm_lead') {
    const l = payload.data;
    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [['CRM Opportunity Field', 'Commercial Details']],
      body: [
        ['Client / Organization', l.companyName],
        ['Industry Sector', l.sector],
        ['Primary Contact Person', l.contactPerson],
        ['Contact Phone / Email', `${l.contactPhone || '—'}  |  ${l.contactEmail || '—'}`],
        ['Estimated Deal Value', `${formatPdfInr(l.estimatedValue, true)} (${amountToIndianWords(l.estimatedValue)})`],
        ['Current Pipeline Stage', l.stage],
        ['Requirement Notes', l.notes || '—'],
        ['Logged By', `${l.createdByName} on ${l.createdAt.slice(0, 10)}`],
      ],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: 3,
        textColor: SLATE_900,
        lineColor: SLATE_200,
      },
      headStyles: { fillColor: SLATE_900, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 54, fontStyle: 'bold', fillColor: SLATE_50 },
        1: { cellWidth: contentWidth - 54 },
      },
    });
    cursorY = getLastAutoTableY(doc, cursorY + 40) + 8;
  }

  // Official Signatory & Approved Tier Rubber Stamps Block
  drawSignatoryStampsBlock(doc, stamps, stampImageMap, cursorY);

  // Corporate Footer on Every Page
  drawFooterOnAllPages(doc, meta.status, profile);

  return doc;
}

/**
 * Downloads a single ERP document directly as a corporate A4 PDF using jsPDF.
 */
export async function exportDocumentToPdf(
  payload: ExportableDocumentPayload,
  companyProfile?: CompanyProfile
): Promise<string> {
  const doc = await buildDocumentPdf(payload, { embedImages: true, companyProfile });
  const filename = buildPdfFilename(payload);
  doc.save(filename);
  return filename;
}

/**
 * Builds a complete multi-row Register PDF (landscape A4) for any module ledger.
 */
export async function buildRegisterPdf(
  payload: RegisterExportPayload,
  options?: { embedImages?: boolean; companyProfile?: CompanyProfile }
): Promise<jsPDF> {
  const shouldEmbedImages = options?.embedImages ?? typeof window !== 'undefined';
  const profile = options?.companyProfile || DEFAULT_COMPANY_PROFILE;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const margin = 14;
  const logoDataUrl = shouldEmbedImages ? await loadImageAsDataUrl(LOGO_URL) : null;
  const today = new Date().toISOString().slice(0, 10);

  let title = '';
  let subtitle = '';
  let head: string[][] = [];
  let body: string[][] = [];
  let summaryLine = '';

  switch (payload.kind) {
    case 'invoices': {
      title = 'GST TAX INVOICES REGISTER';
      subtitle = `Complete GST Billing Ledger (${payload.records.length} Invoice(s))`;
      head = [['Invoice No', 'Date', 'Client & GSTIN', 'Regime', 'Taxable', 'GST', 'Grand Total', 'Status']];
      body = payload.records.map((inv) => [
        inv.invoiceNo,
        inv.invoiceDate,
        `${inv.clientName} (${inv.clientGstin})`,
        inv.taxType === 'INTRA_STATE_CGST_SGST' ? 'CGST+SGST' : 'IGST',
        formatPdfInr(inv.subtotal, true),
        formatPdfInr((inv.cgstTotal || 0) + (inv.sgstTotal || 0) + (inv.igstTotal || 0), true),
        formatPdfInr(inv.grandTotal, true),
        inv.status,
      ]);
      const sumTotal = payload.records.reduce((s, r) => s + r.grandTotal, 0);
      summaryLine = `Total Invoiced Value: ${formatPdfInr(sumTotal, true)} (${amountToIndianWords(sumTotal)})`;
      break;
    }
    case 'quotations': {
      title = 'COMMERCIAL QUOTATIONS REGISTER';
      subtitle = `Commercial Proposals & Price Estimates (${payload.records.length} Quotation(s))`;
      head = [['Quotation No', 'Date', 'Client', 'Subject', 'Subtotal', 'Grand Total', 'Status']];
      body = payload.records.map((q) => [
        q.quotationNo,
        q.createdAt.slice(0, 10),
        q.clientName,
        q.subject,
        formatPdfInr(q.subtotal, true),
        formatPdfInr(q.grandTotal, true),
        q.status,
      ]);
      const sumTotal = payload.records.reduce((s, r) => s + r.grandTotal, 0);
      summaryLine = `Total Quoted Value: ${formatPdfInr(sumTotal, true)} (${amountToIndianWords(sumTotal)})`;
      break;
    }
    case 'vouchers': {
      title = 'TALLY PAYMENT VOUCHERS REGISTER (DEBIT)';
      subtitle = `Double-Entry Disbursement Register (${payload.records.length} Voucher(s))`;
      head = [['Voucher No', 'Date', 'Paid To', 'Ledger Head', 'Mode & Ref', 'Debit Amount', 'Status']];
      body = payload.records.map((v) => [
        v.voucherNo,
        v.voucherDate,
        v.paidTo,
        v.ledgerHead,
        `${v.paymentMode} / ${v.referenceNo}`,
        formatPdfInr(v.amount, true),
        v.status,
      ]);
      const sumTotal = payload.records.reduce((s, r) => s + r.amount, 0);
      summaryLine = `Total Debit Vouchers: ${formatPdfInr(sumTotal, true)} (${amountToIndianWords(sumTotal)})`;
      break;
    }
    case 'receipts': {
      title = 'OFFICIAL MONEY RECEIPTS REGISTER (CREDIT)';
      subtitle = `Treasury Credit Realization Register (${payload.records.length} Receipt(s))`;
      head = [['Receipt No', 'Date', 'Received From', 'Credit Ledger', 'Mode & Ref', 'Credit Amount', 'Status']];
      body = payload.records.map((r) => [
        r.receiptNo,
        r.receiptDate,
        r.receivedFrom,
        r.creditLedger,
        `${r.paymentMode} / ${r.reference}`,
        formatPdfInr(r.amount, true),
        r.status,
      ]);
      const sumTotal = payload.records.reduce((s, r) => s + r.amount, 0);
      summaryLine = `Total Receipts Credited: ${formatPdfInr(sumTotal, true)} (${amountToIndianWords(sumTotal)})`;
      break;
    }
    case 'payroll': {
      title = 'MONTHLY PAYROLL SHEETS REGISTER';
      subtitle = `Approved Salary Sheets Summary (${payload.records.length} Sheet(s))`;
      head = [['Sheet Code', 'Month', 'Staff', 'Gross Earnings', 'PF+PT Ded.', 'Net Payout', 'Voucher', 'Status']];
      body = payload.records.map((p) => [
        p.sheetCode,
        p.monthYear,
        String(p.employeeCount),
        formatPdfInr(p.totalGrossEarnings, false),
        formatPdfInr(p.totalDeductions, false),
        formatPdfInr(p.totalNetPayout, false),
        p.disbursedVoucherNo || 'Pending',
        p.status,
      ]);
      const sumTotal = payload.records.reduce((s, r) => s + r.totalNetPayout, 0);
      summaryLine = `Total Net Payroll Payout: ${formatPdfInr(sumTotal, true)}`;
      break;
    }
    case 'tenders': {
      title = 'TENDER & RFP REGISTRY REPORT';
      subtitle = `Active Government & Enterprise Bids (${payload.records.length} Tender(s))`;
      head = [['Tender Ref No', 'Project Title', 'Authority', 'Est. Value', 'EMD', 'Deadline', 'Stage']];
      body = payload.records.map((t) => [
        t.tenderReferenceNo,
        t.projectTitle,
        t.issuingAuthority,
        formatPdfInr(t.estimatedTenderValue, false),
        formatPdfInr(t.emdAmount, false),
        t.submissionDeadline,
        t.tenderStatus,
      ]);
      const sumTotal = payload.records.reduce((s, r) => s + r.estimatedTenderValue, 0);
      summaryLine = `Total Active Bid Value: ${formatPdfInr(sumTotal, false)}`;
      break;
    }
    case 'crm_leads': {
      title = 'CRM SALES PIPELINE REPORT';
      subtitle = `B2B & PSU Commercial Opportunities (${payload.records.length} Lead(s))`;
      head = [['Company', 'Sector', 'Contact Person', 'Phone / Email', 'Est. Value', 'Stage']];
      body = payload.records.map((l) => [
        l.companyName,
        l.sector,
        l.contactPerson,
        l.contactPhone || l.contactEmail || '—',
        formatPdfInr(l.estimatedValue, false),
        l.stage,
      ]);
      const sumTotal = payload.records.reduce((s, r) => s + r.estimatedValue, 0);
      summaryLine = `Total Pipeline Value: ${formatPdfInr(sumTotal, false)}`;
      break;
    }
  }

  let cursorY = drawCorporateHeader(
    doc,
    logoDataUrl,
    title,
    subtitle,
    `REG-${today}`,
    `${payload.records.length} RECORD(S)`,
    profile
  );

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head,
    body: body.length > 0 ? body : [['No records available in this register.']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.3,
      textColor: SLATE_900,
      lineColor: SLATE_200,
    },
    headStyles: {
      fillColor: SLATE_900,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: SLATE_50 },
  });

  cursorY = getLastAutoTableY(doc, cursorY + 25) + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_900);
  doc.text(summaryLine, margin, cursorY);

  drawFooterOnAllPages(doc, `Register Exported ${today}`, profile);
  return doc;
}

export async function exportRegisterToPdf(
  payload: RegisterExportPayload,
  companyProfile?: CompanyProfile
): Promise<string> {
  const doc = await buildRegisterPdf(payload, { embedImages: true, companyProfile });
  const filename = buildRegisterPdfFilename(payload.kind);
  doc.save(filename);
  return filename;
}
