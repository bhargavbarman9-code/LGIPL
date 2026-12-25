import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { CompanyProfile, ErpUser } from '../types/erp';
import { DEFAULT_COMPANY_PROFILE, getEffectiveCardFields } from './companyProfile';

export const BLOOD_GROUP_OPTIONS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
] as const;

const VALID_BLOOD_GROUP_SET = new Set<string>(BLOOD_GROUP_OPTIONS);

export function normalizeBloodGroup(value?: string): string {
  const cleaned = (value ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return '';
  return VALID_BLOOD_GROUP_SET.has(cleaned) ? cleaned : '';
}

export interface ParsedEmployeeQrData {
  companyName: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  department: string;
  roleTier: string;
  bloodGroup: string;
  phone: string;
  email: string;
  residentialAddress: string;
  status: string;
  rawText: string;
}

export type ParseEmployeeQrResult =
  | { valid: true; data: ParsedEmployeeQrData }
  | { valid: false; error: string; rawText: string };

export type VerificationStatus =
  | 'VERIFIED_ACTIVE'
  | 'SUSPENDED_ACCOUNT'
  | 'QR_CARD_DECODED'
  | 'UNRECOGNIZED';

export interface ScannedEmployeeVerification {
  verificationStatus: VerificationStatus;
  scannedAt: string;
  rawText: string;
  matchedUser?: ErpUser;
  data?: ParsedEmployeeQrData;
  error?: string;
}

const EMPLOYEE_CODE_EXTRACT = /\b(LUIT-EMP-\d{3,6})\b/i;

/**
 * Generates a clean, human-readable structured QR payload.
 * Scanning with ANY smartphone camera OR the built-in LGIPL QR Scanner immediately
 * displays Employee ID, Name, Designation, Blood Group, Phone Number, Email, and Address.
 */
export function buildEmployeeQrPayload(
  user: ErpUser,
  company: CompanyProfile = DEFAULT_COMPANY_PROFILE
): string {
  const cleanLine = (val?: string, fallback = 'Not Provided'): string => {
    const cleaned = (val ?? '').replace(/[\r\n]+/g, ', ').trim();
    return cleaned || fallback;
  };

  const lines = [
    'LGIPL EMPLOYEE ID CARD',
    `Company: ${cleanLine(company.companyName, DEFAULT_COMPANY_PROFILE.companyName)}`,
    `Employee ID: ${cleanLine(user.employeeCode, 'LUIT-EMP-000')}`,
    `Name: ${cleanLine(user.fullName, 'Employee')}`,
    `Designation: ${cleanLine(user.designation, 'Not Assigned')}`,
    `Role Tier: ${cleanLine(user.roleTier, 'Not Assigned')}`,
    `Blood Group: ${cleanLine(user.bloodGroup, 'Not Specified')}`,
    `Phone: ${cleanLine(user.phone, 'Not Provided')}`,
    `Email: ${cleanLine(user.email, 'Not Provided')}`,
    `Address: ${cleanLine(user.residentialAddress, 'Not Provided')}`,
    `Status: ${cleanLine(user.status, 'ACTIVE')}`,
  ];

  return lines.join('\n');
}

/**
 * Pure parser for scanned LGIPL Employee QR text, JSON fallback, or plain LUIT-EMP-XXX codes.
 */
export function parseEmployeeQrPayload(rawText: string): ParseEmployeeQrResult {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Scanned QR code is empty.', rawText: trimmed };
  }

  // 1. JSON payload fallback
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const empCode = String(obj.employeeCode || obj.employeeId || '').trim().toUpperCase();
      if (empCode && EMPLOYEE_CODE_EXTRACT.test(empCode)) {
        return {
          valid: true,
          data: {
            companyName: String(obj.companyName || obj.company || DEFAULT_COMPANY_PROFILE.companyName),
            employeeCode: empCode,
            fullName: String(obj.fullName || obj.name || ''),
            designation: String(obj.designation || ''),
            department: String(obj.department || ''),
            roleTier: String(obj.roleTier || ''),
            bloodGroup: normalizeBloodGroup(String(obj.bloodGroup || '')),
            phone: String(obj.phone || ''),
            email: String(obj.email || ''),
            residentialAddress: String(obj.residentialAddress || obj.address || ''),
            status: String(obj.status || 'ACTIVE'),
            rawText: trimmed,
          },
        };
      }
    } catch {
      // Fall through to line-based parser
    }
  }

  // 2. Structured human-readable LGIPL EMPLOYEE ID CARD format
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const fields = new Map<string, string>();
  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0) {
      const key = line.slice(0, colonIdx).trim().toLowerCase();
      const val = line.slice(colonIdx + 1).trim();
      fields.set(key, val);
    }
  }

  const parsedCode = (fields.get('employee id') || fields.get('employee code') || '')
    .trim()
    .toUpperCase();

  if (parsedCode && EMPLOYEE_CODE_EXTRACT.test(parsedCode)) {
    const cleanOptional = (val?: string): string => {
      const v = (val ?? '').trim();
      const low = v.toLowerCase();
      if (!v || low === 'not provided' || low === 'not specified' || low === 'not assigned') {
        return '';
      }
      return v;
    };

    return {
      valid: true,
      data: {
        companyName:
          cleanOptional(fields.get('company')) || DEFAULT_COMPANY_PROFILE.companyName,
        employeeCode: parsedCode,
        fullName: cleanOptional(fields.get('name')) || cleanOptional(fields.get('full name')),
        designation: cleanOptional(fields.get('designation')),
        department: cleanOptional(fields.get('department')),
        roleTier: cleanOptional(fields.get('role tier')) || cleanOptional(fields.get('role')),
        bloodGroup: normalizeBloodGroup(cleanOptional(fields.get('blood group'))),
        phone: cleanOptional(fields.get('phone')) || cleanOptional(fields.get('mobile')),
        email: cleanOptional(fields.get('email')),
        residentialAddress:
          cleanOptional(fields.get('address')) ||
          cleanOptional(fields.get('residential address')),
        status: (cleanOptional(fields.get('status')) || 'ACTIVE').toUpperCase(),
        rawText: trimmed,
      },
    };
  }

  // 3. Plain Employee ID code match (e.g., "LUIT-EMP-001")
  const codeMatch = trimmed.match(EMPLOYEE_CODE_EXTRACT);
  if (codeMatch) {
    return {
      valid: true,
      data: {
        companyName: DEFAULT_COMPANY_PROFILE.companyName,
        employeeCode: codeMatch[1].toUpperCase(),
        fullName: '',
        designation: '',
        department: '',
        roleTier: '',
        bloodGroup: '',
        phone: '',
        email: '',
        residentialAddress: '',
        status: 'ACTIVE',
        rawText: trimmed,
      },
    };
  }

  return {
    valid: false,
    error: 'This QR code does not contain a valid LGIPL Employee ID (LUIT-EMP-XXX).',
    rawText: trimmed,
  };
}

/**
 * Verifies a scanned QR code against the live LGIPL ERP employee directory.
 * Merges live profile updates when the employee is found locally, and falls back
 * gracefully to embedded QR card details so any staff member can verify colleagues.
 */
export function resolveScannedEmployee(
  rawText: string,
  directoryUsers: ErpUser[],
  company: CompanyProfile = DEFAULT_COMPANY_PROFILE
): ScannedEmployeeVerification {
  const scannedAt = new Date().toISOString();
  const parsed = parseEmployeeQrPayload(rawText);

  if (!parsed.valid) {
    return {
      verificationStatus: 'UNRECOGNIZED',
      scannedAt,
      rawText: parsed.rawText,
      error: parsed.error,
    };
  }

  const targetCode = parsed.data.employeeCode.toLowerCase();
  const targetEmail = parsed.data.email.toLowerCase();

  const matchedUser = directoryUsers.find(
    (u) =>
      u.employeeCode.toLowerCase() === targetCode ||
      (targetEmail && u.email.toLowerCase() === targetEmail)
  );

  if (matchedUser) {
    const mergedData: ParsedEmployeeQrData = {
      companyName: company.companyName || parsed.data.companyName,
      employeeCode: matchedUser.employeeCode,
      fullName: matchedUser.fullName,
      designation: matchedUser.designation,
      department: matchedUser.department || parsed.data.department || '',
      roleTier: matchedUser.roleTier,
      bloodGroup: matchedUser.bloodGroup || parsed.data.bloodGroup || '',
      phone: matchedUser.phone || parsed.data.phone || '',
      email: matchedUser.email || parsed.data.email || '',
      residentialAddress:
        matchedUser.residentialAddress || parsed.data.residentialAddress || '',
      status: matchedUser.status,
      rawText: parsed.data.rawText,
    };

    return {
      verificationStatus:
        matchedUser.status === 'ACTIVE' ? 'VERIFIED_ACTIVE' : 'SUSPENDED_ACCOUNT',
      scannedAt,
      rawText: parsed.data.rawText,
      matchedUser,
      data: mergedData,
    };
  }

  return {
    verificationStatus:
      parsed.data.status === 'SUSPENDED' ? 'SUSPENDED_ACCOUNT' : 'QR_CARD_DECODED',
    scannedAt,
    rawText: parsed.data.rawText,
    data: parsed.data,
  };
}

export const ICARD_NAVY_DARK_HEX = '#0B1F4B';
export const ICARD_NAVY_DARK_RGB: readonly [number, number, number] = [11, 31, 75];
export const ICARD_NAVY_BORDER_RGB: readonly [number, number, number] = [16, 42, 99];

/**
 * Renders a crisp high-contrast PNG Data URL for the employee's QR code.
 * Works identically in browser and Node unit tests.
 */
export async function generateEmployeeQrDataUrl(
  user: ErpUser,
  company: CompanyProfile = DEFAULT_COMPANY_PROFILE,
  width = 400
): Promise<string> {
  const payload = buildEmployeeQrPayload(user, company);
  return QRCode.toDataURL(payload, {
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: ICARD_NAVY_DARK_HEX,
      light: '#FFFFFF',
    },
  });
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Composites the LGIPL logo cleanly inside a crisp white rounded badge with exact aspect-ratio
 * preservation (object-contain) and subtle gold border so it never stretches or clips in PDFs.
 */
async function renderOptimizedLogoBadgeDataUrl(
  src: string,
  sizePx = 320
): Promise<string | null> {
  const img = await loadHtmlImage(src);
  if (!img) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = sizePx;
    canvas.height = sizePx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const borderW = Math.round(sizePx * 0.025);
    const radius = Math.round(sizePx * 0.16);
    const pad = Math.round(sizePx * 0.11);

    // Crisp white rounded badge background
    ctx.save();
    traceRoundedRect(ctx, borderW, borderW, sizePx - borderW * 2, sizePx - borderW * 2, radius);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();

    // Aspect-ratio-preserving object-contain fit
    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const availW = sizePx - pad * 2;
    const availH = sizePx - pad * 2;
    const scale = Math.min(availW / natW, availH / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const dx = (sizePx - drawW) / 2;
    const dy = (sizePx - drawH) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();

    // Subtle amber/gold precision border
    ctx.save();
    traceRoundedRect(ctx, borderW, borderW, sizePx - borderW * 2, sizePx - borderW * 2, radius);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = borderW;
    ctx.stroke();
    ctx.restore();

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Renders the employee photo pre-cropped (object-cover, portrait-centered so faces never clip),
 * seamlessly clipped to rounded corners, and framed with a crisp double white+gold border.
 */
async function renderOptimizedPhotoBadgeDataUrl(
  src: string,
  widthPx = 360,
  heightPx = 400
): Promise<string | null> {
  const img = await loadHtmlImage(src);
  if (!img) return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const outerStroke = 8;
    const innerRing = 6;
    const radius = 34;

    // White inner matte + clipped rounded photo
    ctx.save();
    traceRoundedRect(
      ctx,
      outerStroke,
      outerStroke,
      widthPx - outerStroke * 2,
      heightPx - outerStroke * 2,
      radius
    );
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    const inset = outerStroke + innerRing;
    const innerW = widthPx - inset * 2;
    const innerH = heightPx - inset * 2;
    const innerRadius = Math.max(8, radius - innerRing);

    ctx.save();
    traceRoundedRect(ctx, inset, inset, innerW, innerH, innerRadius);
    ctx.clip();

    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const targetAspect = innerW / innerH;
    const srcAspect = natW / natH;

    let sx = 0;
    let sy = 0;
    let sw = natW;
    let sh = natH;
    if (srcAspect > targetAspect) {
      sw = natH * targetAspect;
      sx = (natW - sw) / 2;
    } else {
      sh = natW / targetAspect;
      // Bias slightly upward (22%) to preserve head/face framing on portraits
      sy = Math.max(0, (natH - sh) * 0.22);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sw, sh, inset, inset, innerW, innerH);
    ctx.restore();

    // Precision outer gold frame matching exact corner radius
    ctx.save();
    traceRoundedRect(
      ctx,
      outerStroke / 2,
      outerStroke / 2,
      widthPx - outerStroke,
      heightPx - outerStroke,
      radius + 2
    );
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = outerStroke;
    ctx.stroke();
    ctx.restore();

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function drawCropMarks(doc: jsPDF, x: number, y: number, w: number, h: number) {
  const len = 3.2;
  const gap = 1.4;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.2);

  // Top-left
  doc.line(x - gap - len, y, x - gap, y);
  doc.line(x, y - gap - len, x, y - gap);
  // Top-right
  doc.line(x + w + gap, y, x + w + gap + len, y);
  doc.line(x + w, y - gap - len, x + w, y - gap);
  // Bottom-left
  doc.line(x - gap - len, y + h, x - gap, y + h);
  doc.line(x, y + h + gap, x, y + h + gap + len);
  // Bottom-right
  doc.line(x + w + gap, y + h, x + w + gap + len, y + h);
  doc.line(x + w, y + h + gap, x + w, y + h + gap + len);
}

function getInitials(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

/**
 * Generates an official print-ready Corporate Employee ID Card (I-Card) PDF
 * with aspect-ratio-optimized logo, seamless rounded portrait photo frame,
 * precision outer borders, crop marks, and scannable QR verification back.
 */
export async function buildEmployeeIdCardPdf(
  user: ErpUser,
  company: CompanyProfile = DEFAULT_COMPANY_PROFILE,
  options?: { embedImages?: boolean }
): Promise<jsPDF> {
  const shouldEmbedImages = options?.embedImages ?? typeof window !== 'undefined';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const qrDataUrl = await generateEmployeeQrDataUrl(user, company, 440);
  const logoBadgeDataUrl = shouldEmbedImages
    ? await renderOptimizedLogoBadgeDataUrl('/assets/aistudio/lgipl_logo_cropped.png', 320)
    : null;
  const photoBadgeDataUrl =
    shouldEmbedImages && user.avatarUrl
      ? await renderOptimizedPhotoBadgeDataUrl(user.avatarUrl, 360, 400)
      : null;

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 16;

  // Sheet Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text('OFFICIAL CORPORATE EMPLOYEE IDENTITY CARD (I-CARD)', pageWidth / 2, 16, {
    align: 'center',
  });
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${company.companyName} · Issued for ${user.employeeCode} (${user.fullName})`,
    pageWidth / 2,
    21.5,
    { align: 'center' }
  );

  // Two-card print layout: FRONT (Left) and BACK with QR (Right)
  const cardW = 86;
  const cardH = 136;
  const gap = 10;
  const startX = (pageWidth - (cardW * 2 + gap)) / 2;
  const startY = 33;
  const cornerR = 3.5;

  // Labels above cards
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('FRONT SIDE', startX + cardW / 2, startY - 3.5, { align: 'center' });
  doc.text('BACK SIDE (QR VERIFICATION)', startX + cardW + gap + cardW / 2, startY - 3.5, {
    align: 'center',
  });

  drawCropMarks(doc, startX, startY, cardW, cardH);
  drawCropMarks(doc, startX + cardW + gap, startY, cardW, cardH);

  // ==================== FRONT I-CARD ====================
  // Card white base
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(startX, startY, cardW, cardH, cornerR, cornerR, 'F');

  // Front top Dark Navy Blue header banner (#0B1F4B)
  const [navR, navG, navB] = ICARD_NAVY_DARK_RGB;
  const [navBorderR, navBorderG, navBorderB] = ICARD_NAVY_BORDER_RGB;
  doc.setFillColor(navR, navG, navB);
  doc.roundedRect(startX, startY, cardW, 29, cornerR, cornerR, 'F');
  doc.rect(startX, startY + 22, cardW, 7, 'F');
  // Gold accent strip
  doc.setFillColor(245, 158, 11);
  doc.rect(startX, startY + 29, cardW, 1.4, 'F');

  // Optimized Logo Badge (exact 1:1 pre-composited with aspect-ratio-safe contain)
  const logoSize = 15.5;
  const logoX = startX + 5.5;
  const logoY = startY + 6.5;
  if (logoBadgeDataUrl) {
    try {
      doc.addImage(logoBadgeDataUrl, 'PNG', logoX, logoY, logoSize, logoSize, undefined, 'FAST');
    } catch {
      // Ignore logo embed error
    }
  } else {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(logoX, logoY, logoSize, logoSize, 2.2, 2.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(navR, navG, navB);
    doc.text('LGI', logoX + logoSize / 2, logoY + 9.2, { align: 'center' });
  }

  // Company Header Text aligned nicely to logo center (respects I-Card visibility toggles)
  const icard = getEffectiveCardFields(company, 'icard');
  const headerTextX = logoX + logoSize + 3.2;
  const headerMaxW = cardW - (headerTextX - startX) - 4;
  let headerY = startY + 9.8;

  if (icard.companyName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    const compLines = doc.splitTextToSize(icard.companyName.toUpperCase(), headerMaxW).slice(0, 2);
    doc.text(compLines, headerTextX, headerY);
    headerY += compLines.length * 4.2 + 1.4;
  } else {
    headerY = startY + 12.2;
  }

  if (icard.cin) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(5.9);
    doc.setTextColor(251, 191, 36);
    doc.text(`CIN: ${icard.cin}`, headerTextX, headerY, { maxWidth: headerMaxW });
    headerY += 4.5;
  }

  const frontGstPan = [
    icard.gstin ? `GST: ${icard.gstin}` : '',
    icard.pan ? `PAN: ${icard.pan}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  if (frontGstPan) {
    doc.setFont('courier', 'normal');
    doc.setFontSize(5.5);
    doc.setTextColor(191, 219, 254);
    doc.text(frontGstPan, headerTextX, headerY, { maxWidth: headerMaxW });
  } else if (icard.website) {
    doc.setFont('courier', 'normal');
    doc.setFontSize(5.6);
    doc.setTextColor(191, 219, 254);
    doc.text(icard.website, headerTextX, headerY, { maxWidth: headerMaxW });
  }

  // Employee Photo (Portrait 26.5mm x 29mm seamlessly rounded with gold frame)
  const photoCenterX = startX + cardW / 2;
  const photoW = 26.5;
  const photoH = 29;
  const photoX = photoCenterX - photoW / 2;
  const photoY = startY + 34.2;

  if (photoBadgeDataUrl) {
    try {
      doc.addImage(photoBadgeDataUrl, 'PNG', photoX, photoY, photoW, photoH, undefined, 'FAST');
    } catch {
      // Fallback initials box
    }
  } else {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(217, 119, 6);
    doc.setLineWidth(0.75);
    doc.roundedRect(photoX, photoY, photoW, photoH, 3, 3, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text(getInitials(user.fullName) || 'ID', photoCenterX, photoY + 17.5, { align: 'center' });
  }

  // Employee Name & Designation/Department
  const nameY = photoY + photoH + 6.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(user.fullName, photoCenterX, nameY, { align: 'center', maxWidth: cardW - 10 });

  const roleSubtitle = user.designation;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(roleSubtitle, photoCenterX, nameY + 4.8, {
    align: 'center',
    maxWidth: cardW - 10,
  });

  // Employee ID & Blood Group Precision Strip
  const stripY = nameY + 8.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(startX + 5.5, stripY, cardW - 11, 11.5, 2, 2, 'FD');

  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`ID: ${user.employeeCode}`, startX + 9, stripY + 7.2);

  doc.setFillColor(254, 226, 226);
  doc.setDrawColor(252, 165, 165);
  doc.setLineWidth(0.25);
  doc.roundedRect(startX + cardW - 31.5, stripY + 2, 22.5, 7.5, 1.5, 1.5, 'FD');
  doc.setTextColor(185, 28, 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.text(`BG: ${user.bloodGroup || 'N/A'}`, startX + cardW - 20.25, stripY + 6.9, {
    align: 'center',
  });

  // Contact & Residential Address Block
  let infoY = stripY + 17.5;
  const maxInfoY = startY + cardH - 14;
  const drawDetail = (label: string, val: string, maxLines = 2) => {
    if (infoY > maxInfoY) return;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(100, 116, 139);
    doc.text(label, startX + 6.5, infoY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(val || 'Not Provided', cardW - 27).slice(0, maxLines);
    doc.text(wrapped, startX + 22.5, infoY);
    infoY += Math.max(5.4, wrapped.length * 3.6 + 1.8);
  };

  drawDetail('Phone:', user.phone || 'Not Provided', 1);
  drawDetail('Email:', user.email || 'Not Provided', 1);
  drawDetail('Address:', user.residentialAddress || 'Not Provided', 3);

  // Front Footer Band (Dark Navy Blue)
  doc.setFillColor(navR, navG, navB);
  doc.roundedRect(startX, startY + cardH - 10, cardW, 10, cornerR, cornerR, 'F');
  doc.rect(startX, startY + cardH - 10, cardW, 4, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(startX, startY + cardH - 10.6, cardW, 0.7, 'F');
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(251, 191, 36);
  doc.text(`AUTHORIZED LGIPL IDENTITY · ${user.status}`, photoCenterX, startY + cardH - 3.9, {
    align: 'center',
  });

  // Crisp unified Dark Navy Blue outer border on top of Front Card
  doc.setDrawColor(navBorderR, navBorderG, navBorderB);
  doc.setLineWidth(0.55);
  doc.roundedRect(startX, startY, cardW, cardH, cornerR, cornerR, 'S');

  // ==================== BACK I-CARD (QR VERIFICATION) ====================
  const backX = startX + cardW + gap;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(backX, startY, cardW, cardH, cornerR, cornerR, 'F');

  doc.setFillColor(navR, navG, navB);
  doc.roundedRect(backX, startY, cardW, 18, cornerR, cornerR, 'F');
  doc.rect(backX, startY + 12, cardW, 6, 'F');
  doc.setFillColor(245, 158, 11);
  doc.rect(backX, startY + 18, cardW, 1.4, 'F');

  const backCenterX = backX + cardW / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(255, 255, 255);
  doc.text('SCAN QR TO VERIFY EMPLOYEE', backCenterX, startY + 11.2, { align: 'center' });

  // Crisp QR code frame
  doc.setDrawColor(191, 219, 254);
  doc.setLineWidth(0.4);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(backCenterX - 27, startY + 24, 54, 54, 3, 3, 'FD');
  doc.addImage(qrDataUrl, 'PNG', backCenterX - 25, startY + 26, 50, 50, undefined, 'FAST');

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(navR, navG, navB);
  doc.text(user.employeeCode, backCenterX, startY + 84, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Scan this QR code with the LGIPL ERP QR Scanner or any mobile camera to view verified Employee ID, Blood Group, Phone Number, and Residential Address.',
    backCenterX,
    startY + 89.5,
    { align: 'center', maxWidth: cardW - 14 }
  );

  // Return Address & Statutory Box on Back (respects I-Card visibility toggles)
  if (icard.hasAnyReturnInfo) {
    const retBoxY = startY + 103.5;
    const retBoxH = 26.5;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(191, 219, 254);
    doc.setLineWidth(0.35);
    doc.roundedRect(backX + 5.5, retBoxY, cardW - 11, retBoxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(navR, navG, navB);
    doc.text('If found, please return to:', backCenterX, retBoxY + 4.8, { align: 'center' });

    let retY = retBoxY + 9.2;
    const retHeaderParts = [icard.companyName, icard.registeredAddress, icard.cityState].filter(
      Boolean
    );
    if (retHeaderParts.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.3);
      doc.setTextColor(51, 65, 85);
      const retAddrLines = doc
        .splitTextToSize(retHeaderParts.join(', '), cardW - 17)
        .slice(0, 2);
      doc.text(retAddrLines, backCenterX, retY, { align: 'center' });
      retY += retAddrLines.length * 3.4 + 1.8;
    }

    const retContactLine = [
      icard.contactNumbers ? `Ph: ${icard.contactNumbers}` : '',
      icard.email,
      icard.website,
    ]
      .filter(Boolean)
      .join(' | ');
    if (retContactLine && retY <= retBoxY + retBoxH - 4.5) {
      doc.setFont('courier', 'normal');
      doc.setFontSize(5.9);
      doc.setTextColor(navR, navG, navB);
      doc.text(retContactLine, backCenterX, retY, {
        align: 'center',
        maxWidth: cardW - 15,
      });
      retY += 4.3;
    }

    if (icard.gstPanLine && retY <= retBoxY + retBoxH - 1.5) {
      doc.setFont('courier', 'normal');
      doc.setFontSize(5.7);
      doc.setTextColor(71, 85, 105);
      doc.text(icard.gstPanLine, backCenterX, retY, {
        align: 'center',
        maxWidth: cardW - 15,
      });
    }
  }

  // Crisp unified Dark Navy Blue outer border on Back Card
  doc.setDrawColor(navBorderR, navBorderG, navBorderB);
  doc.setLineWidth(0.55);
  doc.roundedRect(backX, startY, cardW, cardH, cornerR, cornerR, 'S');

  // Footer print note
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generated by ${company.companyName} Internal ERP · Print at 100% scale along crop marks · ${new Date().toISOString().slice(0, 10)}`,
    margin,
    startY + cardH + 14
  );

  return doc;
}

/**
 * Generates an official Corporate Visiting Card (Business Card) PDF (90mm x 54mm Front + Back)
 * with aspect-ratio-optimized logo, executive styling, contact details, and scannable QR code on Back.
 */
export async function buildEmployeeVisitingCardPdf(
  user: ErpUser,
  company: CompanyProfile = DEFAULT_COMPANY_PROFILE,
  options?: { embedImages?: boolean }
): Promise<jsPDF> {
  const shouldEmbedImages = options?.embedImages ?? typeof window !== 'undefined';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const qrDataUrl = await generateEmployeeQrDataUrl(user, company, 400);
  const logoBadgeDataUrl = shouldEmbedImages
    ? await renderOptimizedLogoBadgeDataUrl('/assets/aistudio/lgipl_logo_cropped.png', 320)
    : null;

  const pageWidth = doc.internal.pageSize.getWidth();
  const cardW = 92;
  const cardH = 54;
  const cardX = (pageWidth - cardW) / 2;
  const frontY = 38;
  const backY = 112;
  const cornerR = 3;

  // Sheet Heading
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text('OFFICIAL CORPORATE VISITING CARD (FRONT & BACK)', pageWidth / 2, 16, {
    align: 'center',
  });
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${company.companyName} · ${user.fullName} (${user.employeeCode}) · Standard 92mm × 54mm`,
    pageWidth / 2,
    21.5,
    { align: 'center' }
  );

  // ==================== VISITING CARD FRONT ====================
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('FRONT SIDE', pageWidth / 2, frontY - 3.5, { align: 'center' });
  drawCropMarks(doc, cardX, frontY, cardW, cardH);

  // Crisp Pure White Base
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(cardX, frontY, cardW, cardH, cornerR, cornerR, 'F');

  // Executive Gold left accent rail
  doc.setFillColor(217, 119, 6);
  doc.rect(cardX + 3.5, frontY + 5, 1.4, cardH - 10, 'F');

  // Top Header Row: Logo Badge + Company Name
  const fLogoSize = 11.5;
  const fLogoX = cardX + 8;
  const fLogoY = frontY + 5.5;
  if (logoBadgeDataUrl) {
    try {
      doc.addImage(logoBadgeDataUrl, 'PNG', fLogoX, fLogoY, fLogoSize, fLogoSize, undefined, 'FAST');
    } catch {
      // Ignore logo error
    }
  } else {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(fLogoX, fLogoY, fLogoSize, fLogoSize, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text('LGI', fLogoX + fLogoSize / 2, fLogoY + 7.2, { align: 'center' });
  }

  const visiting = getEffectiveCardFields(company, 'visitingCard');

  if (visiting.companyName) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(visiting.companyName.toUpperCase(), fLogoX + fLogoSize + 3.2, frontY + 10.2, {
      maxWidth: cardW - 27,
    });
  }
  if (visiting.cin) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(180, 83, 9);
    doc.text(
      `CIN: ${visiting.cin}`,
      fLogoX + fLogoSize + 3.2,
      visiting.companyName ? frontY + 15.2 : frontY + 12.2,
      {
        maxWidth: cardW - 27,
      }
    );
  }

  // Subtle horizontal divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(cardX + 8, frontY + 19.8, cardX + cardW - 6, frontY + 19.8);

  // Employee Name & Designation
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(user.fullName, cardX + 8, frontY + 26.4, { maxWidth: cardW - 14 });

  const roleLine = user.designation;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(180, 83, 9);
  doc.text(roleLine, cardX + 8, frontY + 31, { maxWidth: cardW - 14 });

  // Contact Details Grid on Front
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(30, 41, 59);
  const phoneDisplay = user.phone || visiting.contactNumbers;
  if (phoneDisplay) {
    doc.text(`Ph: ${phoneDisplay}`, cardX + 8, frontY + 36.8, { maxWidth: 42 });
  }
  doc.setTextColor(180, 83, 9);
  doc.setFont('courier', 'bold');
  doc.text(`ID: ${user.employeeCode}`, cardX + cardW - 6, frontY + 36.8, { align: 'right' });
  doc.setFont('courier', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text(`Email: ${user.email}`, cardX + 8, frontY + 40.8, { maxWidth: cardW - 14 });

  let frontBottomY = frontY + 44.8;
  if (visiting.addressLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    const officeLines = doc
      .splitTextToSize(visiting.addressLine, cardW - 14)
      .slice(0, visiting.website ? 1 : 2);
    doc.text(officeLines, cardX + 8, frontBottomY);
    frontBottomY += officeLines.length * 3.1 + 0.8;
  }
  if (visiting.website && frontBottomY <= frontY + cardH - 2) {
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(180, 83, 9);
    doc.text(visiting.website, cardX + 8, frontBottomY, { maxWidth: cardW - 14 });
  }

  // Crisp outer slate-and-gold border on Visiting Card Front
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.45);
  doc.roundedRect(cardX, frontY, cardW, cardH, cornerR, cornerR, 'S');

  // ==================== VISITING CARD BACK ====================
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('BACK SIDE (SCANNABLE DIGITAL CONTACT & ID QR)', pageWidth / 2, backY - 3.5, {
    align: 'center',
  });
  drawCropMarks(doc, cardX, backY, cardW, cardH);

  // Clean Pure White Base
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(cardX, backY, cardW, cardH, cornerR, cornerR, 'F');

  // Top White Header Strip + Gold Rule Accent
  doc.setFillColor(245, 158, 11);
  doc.rect(cardX + 5.5, backY + 7.8, cardW - 11, 0.85, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    (visiting.companyName || 'Official Corporate Visiting Card').toUpperCase(),
    cardX + 5.5,
    backY + 5.4,
    {
      maxWidth: cardW - 11,
    }
  );

  // Left Side: Logo + Company Details (respects Visiting Card visibility toggles)
  const bLogoSize = 12.5;
  const bLogoX = cardX + 6;
  const bLogoY = backY + 11.8;
  if (logoBadgeDataUrl) {
    try {
      doc.addImage(logoBadgeDataUrl, 'PNG', bLogoX, bLogoY, bLogoSize, bLogoSize, undefined, 'FAST');
    } catch {
      // Ignore
    }
  } else {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bLogoX, bLogoY, bLogoSize, bLogoSize, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text('LGI', bLogoX + bLogoSize / 2, bLogoY + 7.8, { align: 'center' });
  }

  let backCursorY = backY + 28.4;
  const backMaxY = backY + cardH - 2.2;

  if (visiting.addressLine) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(15, 23, 42);
    doc.text('Registered Corporate Office', cardX + 6, backCursorY);
    backCursorY += 3.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(71, 85, 105);
    const backAddr = doc.splitTextToSize(visiting.addressLine, 48).slice(0, 2);
    doc.text(backAddr, cardX + 6, backCursorY);
    backCursorY += backAddr.length * 3.1 + 1.4;
  }

  doc.setFont('courier', 'normal');
  doc.setFontSize(5.9);
  if (visiting.contactNumbers && backCursorY <= backMaxY) {
    doc.setTextColor(30, 41, 59);
    doc.text(`Ph: ${visiting.contactNumbers}`, cardX + 6, backCursorY, { maxWidth: 48 });
    backCursorY += 3.1;
  }
  if (visiting.email && backCursorY <= backMaxY) {
    doc.setTextColor(30, 41, 59);
    doc.text(`Email: ${visiting.email}`, cardX + 6, backCursorY, { maxWidth: 48 });
    backCursorY += 3.1;
  }
  if (visiting.website && backCursorY <= backMaxY) {
    doc.setTextColor(180, 83, 9);
    doc.text(`Web: ${visiting.website}`, cardX + 6, backCursorY, { maxWidth: 48 });
    backCursorY += 3.1;
  }
  if (visiting.gstin && backCursorY <= backMaxY) {
    doc.setTextColor(100, 116, 139);
    doc.text(`GSTIN: ${visiting.gstin}`, cardX + 6, backCursorY, { maxWidth: 48 });
    backCursorY += 3.1;
  }
  if (visiting.pan && backCursorY <= backMaxY) {
    doc.setTextColor(100, 116, 139);
    doc.text(`PAN: ${visiting.pan}`, cardX + 6, backCursorY, { maxWidth: 48 });
  }

  // Right Side: Crisp QR Code Box
  const qrBoxSize = 29.5;
  const qrBoxX = cardX + cardW - qrBoxSize - 5.5;
  const qrBoxY = backY + 12;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 2.2, 2.2, 'FD');
  doc.addImage(
    qrDataUrl,
    'PNG',
    qrBoxX + 1.5,
    qrBoxY + 1.5,
    qrBoxSize - 3,
    qrBoxSize - 3,
    undefined,
    'FAST'
  );

  doc.setFont('courier', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(15, 23, 42);
  doc.text(user.employeeCode, qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 4, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.7);
  doc.setTextColor(100, 116, 139);
  doc.text('Scan to verify & save contact', qrBoxX + qrBoxSize / 2, qrBoxY + qrBoxSize + 7.2, {
    align: 'center',
  });

  // Crisp outer slate border on Visiting Card Back
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.45);
  doc.roundedRect(cardX, backY, cardW, cardH, cornerR, cornerR, 'S');

  // Sheet Footer Note
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generated by ${company.companyName} Internal ERP · Print at 100% scale along crop marks · ${new Date().toISOString().slice(0, 10)}`,
    pageWidth / 2,
    backY + cardH + 16,
    { align: 'center' }
  );

  return doc;
}

export async function exportEmployeeIdCardPdf(
  user: ErpUser,
  company: CompanyProfile = DEFAULT_COMPANY_PROFILE
): Promise<string> {
  const doc = await buildEmployeeIdCardPdf(user, company, { embedImages: true });
  const filename = `LGIPL_ICARD_${user.employeeCode.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  doc.save(filename);
  return filename;
}

export async function exportEmployeeVisitingCardPdf(
  user: ErpUser,
  company: CompanyProfile = DEFAULT_COMPANY_PROFILE
): Promise<string> {
  const doc = await buildEmployeeVisitingCardPdf(user, company, { embedImages: true });
  const filename = `LGIPL_VISITING_CARD_${user.employeeCode.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  doc.save(filename);
  return filename;
}
