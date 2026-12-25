import {
  CardDisplayConfig,
  CardFieldVisibility,
  CardFieldVisibilityKey,
  CompanyCustomItem,
  CompanyProfile,
} from '../types/erp';

export const MAX_CUSTOM_COMPANY_ITEMS = 15;

export const CARD_DISPLAY_FIELD_DEFS: ReadonlyArray<{
  key: CardFieldVisibilityKey;
  label: string;
  shortLabel: string;
}> = [
  { key: 'showCompanyName', label: 'Company Legal Name', shortLabel: 'Company Name' },
  { key: 'showCityState', label: 'City & State', shortLabel: 'City & State' },
  {
    key: 'showRegisteredAddress',
    label: 'Registered Corporate Address',
    shortLabel: 'Registered Address',
  },
  { key: 'showCin', label: 'CIN Number', shortLabel: 'CIN' },
  { key: 'showGstin', label: 'GSTIN Number', shortLabel: 'GSTIN' },
  { key: 'showPan', label: 'PAN Number', shortLabel: 'PAN' },
  { key: 'showContactNumbers', label: 'Company Contact Numbers', shortLabel: 'Phone' },
  { key: 'showEmail', label: 'Company Email', shortLabel: 'Email' },
  { key: 'showWebsite', label: 'Company Website', shortLabel: 'Website' },
];

export const DEFAULT_CARD_FIELD_VISIBILITY: CardFieldVisibility = {
  showCompanyName: true,
  showCityState: true,
  showRegisteredAddress: true,
  showCin: true,
  showGstin: true,
  showPan: true,
  showContactNumbers: true,
  showEmail: true,
  showWebsite: true,
};

export const DEFAULT_CARD_DISPLAY_CONFIG: CardDisplayConfig = {
  icard: { ...DEFAULT_CARD_FIELD_VISIBILITY },
  visitingCard: { ...DEFAULT_CARD_FIELD_VISIBILITY },
};

export function normalizeCardFieldVisibility(
  raw?: Partial<CardFieldVisibility> | null
): CardFieldVisibility {
  return {
    showCompanyName: raw?.showCompanyName !== false,
    showCityState: raw?.showCityState !== false,
    showRegisteredAddress: raw?.showRegisteredAddress !== false,
    showCin: raw?.showCin !== false,
    showGstin: raw?.showGstin !== false,
    showPan: raw?.showPan !== false,
    showContactNumbers: raw?.showContactNumbers !== false,
    showEmail: raw?.showEmail !== false,
    showWebsite: raw?.showWebsite !== false,
  };
}

export function normalizeCardDisplayConfig(
  raw?: Partial<{
    icard?: Partial<CardFieldVisibility> | null;
    visitingCard?: Partial<CardFieldVisibility> | null;
  }> | null
): CardDisplayConfig {
  return {
    icard: normalizeCardFieldVisibility(raw?.icard),
    visitingCard: normalizeCardFieldVisibility(raw?.visitingCard),
  };
}

export interface EffectiveCardFields {
  visibility: CardFieldVisibility;
  companyName: string;
  cityState: string;
  registeredAddress: string;
  cin: string;
  gstin: string;
  pan: string;
  contactNumbers: string;
  email: string;
  website: string;
  statutoryParts: string[];
  statutoryLine: string;
  gstPanParts: string[];
  gstPanLine: string;
  addressParts: string[];
  addressLine: string;
  contactParts: string[];
  contactLine: string;
  hasAnyReturnInfo: boolean;
}

/**
 * Pure helper computing the visible company & statutory fields for either the
 * Employee I-Card or the Corporate Visiting Card, omitting removed fields cleanly
 * so previews and exported PDFs never render orphan separators or blank lines.
 */
export function getEffectiveCardFields(
  profile: CompanyProfile,
  cardType: 'icard' | 'visitingCard'
): EffectiveCardFields {
  const cfg = normalizeCardDisplayConfig(profile.cardDisplayConfig);
  const visibility = cfg[cardType];

  const companyName = visibility.showCompanyName ? (profile.companyName || '').trim() : '';
  const cityState = visibility.showCityState ? (profile.cityState || '').trim() : '';
  const registeredAddress = visibility.showRegisteredAddress
    ? (profile.registeredAddress || '').trim()
    : '';
  const cin = visibility.showCin ? (profile.cin || '').trim() : '';
  const gstin = visibility.showGstin ? (profile.gstin || '').trim() : '';
  const pan = visibility.showPan ? (profile.pan || '').trim() : '';
  const contactNumbers = visibility.showContactNumbers ? (profile.contactNumbers || '').trim() : '';
  const email = visibility.showEmail ? (profile.email || '').trim() : '';
  const website = visibility.showWebsite ? (profile.website || '').trim() : '';

  const statutoryParts: string[] = [];
  if (cin) statutoryParts.push(`CIN: ${cin}`);
  if (gstin) statutoryParts.push(`GSTIN: ${gstin}`);
  if (pan) statutoryParts.push(`PAN: ${pan}`);

  const gstPanParts: string[] = [];
  if (gstin) gstPanParts.push(`GSTIN: ${gstin}`);
  if (pan) gstPanParts.push(`PAN: ${pan}`);

  const addressParts: string[] = [];
  if (registeredAddress) addressParts.push(registeredAddress);
  if (cityState) addressParts.push(cityState);

  const contactParts: string[] = [];
  if (contactNumbers) contactParts.push(`Ph: ${contactNumbers}`);
  if (email) contactParts.push(email);
  if (website) contactParts.push(website);

  const hasAnyReturnInfo = Boolean(
    companyName ||
      addressParts.length > 0 ||
      contactParts.length > 0 ||
      gstPanParts.length > 0
  );

  return {
    visibility,
    companyName,
    cityState,
    registeredAddress,
    cin,
    gstin,
    pan,
    contactNumbers,
    email,
    website,
    statutoryParts,
    statutoryLine: statutoryParts.join(' · '),
    gstPanParts,
    gstPanLine: gstPanParts.join(' · '),
    addressParts,
    addressLine: addressParts.join(' · '),
    contactParts,
    contactLine: contactParts.join(' · '),
    hasAnyReturnInfo,
  };
}

export const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  id: 'profile',
  companyName: 'Luit Global Industries Private Limited',
  shortName: 'LUIT GLOBAL ERP',
  registeredAddress: 'GS Road, Guwahati, Assam - 781005',
  cityState: 'Guwahati, Assam',
  cin: 'U03221AS2026PTC030401',
  gstin: '18AABCL2026A1Z5',
  pan: 'AABCL2026A',
  tan: '',
  contactNumbers: '9531289572 / 8753982598',
  email: 'lgipl@outlook.com',
  website: '',
  bankName: 'State Bank of India, Guwahati Main Branch',
  bankAccountNo: '30984125789',
  ifscCode: 'SBIN0000078',
  customItems: [],
  cardDisplayConfig: {
    icard: { ...DEFAULT_CARD_FIELD_VISIBILITY },
    visitingCard: { ...DEFAULT_CARD_FIELD_VISIBILITY },
  },
  updatedAt: '2026-11-11T00:00:00.000Z',
};

export type CompanyProfileValidationResult =
  | { ok: true; sanitized: CompanyProfile }
  | { ok: false; error: string };

/**
 * Pure validation and sanitization for Admin Chairman Company Profile updates.
 * Enforces Firestore blueprint bounds and cleans custom statutory/contact items.
 */
export function validateCompanyProfile(
  raw: Partial<CompanyProfile>,
  updatedBy?: string
): CompanyProfileValidationResult {
  const companyName = (raw.companyName ?? '').trim();
  if (companyName.length < 2 || companyName.length > 160) {
    return { ok: false, error: 'Company Legal Name must be between 2 and 160 characters.' };
  }

  const shortName = ((raw.shortName ?? '').trim() || companyName.slice(0, 28)).slice(0, 60);

  const registeredAddress = (raw.registeredAddress ?? '').trim();
  if (registeredAddress.length < 4 || registeredAddress.length > 300) {
    return { ok: false, error: 'Registered Office Address must be between 4 and 300 characters.' };
  }

  const cityState = (raw.cityState ?? '').trim().slice(0, 80);

  const cin = (raw.cin ?? '').trim().toUpperCase();
  if (cin.length < 2 || cin.length > 40) {
    return { ok: false, error: 'CIN must be between 2 and 40 characters.' };
  }

  const gstin = (raw.gstin ?? '').trim().toUpperCase();
  if (gstin.length < 2 || gstin.length > 25) {
    return { ok: false, error: 'GSTIN must be between 2 and 25 characters.' };
  }

  const pan = (raw.pan ?? '').trim().toUpperCase();
  if (pan.length < 2 || pan.length > 20) {
    return { ok: false, error: 'PAN must be between 2 and 20 characters.' };
  }

  const tan = (raw.tan ?? '').trim().toUpperCase().slice(0, 20);

  const contactNumbers = (raw.contactNumbers ?? '').trim();
  if (contactNumbers.length < 3 || contactNumbers.length > 80) {
    return { ok: false, error: 'Contact Phone Number(s) must be between 3 and 80 characters.' };
  }

  const email = (raw.email ?? '').trim().toLowerCase();
  if (email.length < 5 || email.length > 120 || !email.includes('@')) {
    return { ok: false, error: 'Please enter a valid Official Company Email address.' };
  }

  const website = (raw.website ?? '').trim().slice(0, 120);

  const bankName = (raw.bankName ?? '').trim();
  if (bankName.length < 2 || bankName.length > 140) {
    return { ok: false, error: 'Bank Name & Branch must be between 2 and 140 characters.' };
  }

  const bankAccountNo = (raw.bankAccountNo ?? '').trim();
  if (bankAccountNo.length < 4 || bankAccountNo.length > 40) {
    return { ok: false, error: 'Bank Account Number must be between 4 and 40 characters.' };
  }

  const ifscCode = (raw.ifscCode ?? '').trim().toUpperCase();
  if (ifscCode.length < 4 || ifscCode.length > 20) {
    return { ok: false, error: 'IFSC Code must be between 4 and 20 characters.' };
  }

  const rawItems = Array.isArray(raw.customItems) ? raw.customItems : [];
  if (rawItems.length > MAX_CUSTOM_COMPANY_ITEMS) {
    return {
      ok: false,
      error: `You can store up to ${MAX_CUSTOM_COMPANY_ITEMS} custom company items.`,
    };
  }

  const sanitizedItems: CompanyCustomItem[] = [];
  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    const label = (item?.label ?? '').trim();
    const value = (item?.value ?? '').trim();
    if (!label && !value) continue;
    if (label.length < 1 || label.length > 50) {
      return {
        ok: false,
        error: `Custom item #${i + 1} label must be between 1 and 50 characters.`,
      };
    }
    if (value.length < 1 || value.length > 140) {
      return {
        ok: false,
        error: `Custom item "${label}" value must be between 1 and 140 characters.`,
      };
    }
    sanitizedItems.push({
      id: (item?.id || `item-${i + 1}`).trim().slice(0, 64),
      label,
      value,
      showInFooter: item?.showInFooter !== false,
      showInDocuments: item?.showInDocuments !== false,
    });
  }

  const cardDisplayConfig = normalizeCardDisplayConfig(raw.cardDisplayConfig);

  return {
    ok: true,
    sanitized: {
      id: 'profile',
      companyName,
      shortName,
      registeredAddress,
      cityState,
      cin,
      gstin,
      pan,
      tan,
      contactNumbers,
      email,
      website,
      bankName,
      bankAccountNo,
      ifscCode,
      customItems: sanitizedItems,
      cardDisplayConfig,
      updatedBy: updatedBy?.trim().slice(0, 120) || raw.updatedBy,
      updatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Formats the corporate statutory identifiers line (CIN, GSTIN, PAN, optional TAN & custom document items).
 */
export function formatCompanyStatutoryLine(
  profile: CompanyProfile,
  separator = ' · '
): string {
  const parts: string[] = [];
  if (profile.cin) parts.push(`CIN: ${profile.cin}`);
  if (profile.gstin) parts.push(`GSTIN: ${profile.gstin}`);
  if (profile.pan) parts.push(`PAN: ${profile.pan}`);
  if (profile.tan) parts.push(`TAN: ${profile.tan}`);
  (profile.customItems || [])
    .filter((i) => i.showInDocuments && i.label && i.value)
    .forEach((i) => parts.push(`${i.label}: ${i.value}`));
  return parts.join(separator);
}

/**
 * Formats the corporate contact line (Phone, Email, optional Website).
 */
export function formatCompanyContactLine(
  profile: CompanyProfile,
  separator = ' · '
): string {
  const parts: string[] = [];
  if (profile.contactNumbers) parts.push(`Contact: ${profile.contactNumbers}`);
  if (profile.email) parts.push(`Email: ${profile.email}`);
  if (profile.website) parts.push(`Web: ${profile.website}`);
  return parts.join(separator);
}

/**
 * Formats the persistent footer bar across Login Gateway and Workspace Shell.
 */
export function formatCompanyFooterLine(
  profile: CompanyProfile,
  separator = ' · '
): string {
  const parts: string[] = [
    profile.companyName,
    profile.registeredAddress,
  ];
  if (profile.cin) parts.push(`CIN: ${profile.cin}`);
  if (profile.gstin) parts.push(`GSTIN: ${profile.gstin}`);
  if (profile.pan) parts.push(`PAN: ${profile.pan}`);
  if (profile.tan) parts.push(`TAN: ${profile.tan}`);
  if (profile.contactNumbers) parts.push(`Contact: ${profile.contactNumbers}`);
  if (profile.email) parts.push(`Email: ${profile.email}`);
  if (profile.website) parts.push(`Web: ${profile.website}`);
  (profile.customItems || [])
    .filter((i) => i.showInFooter && i.label && i.value)
    .forEach((i) => parts.push(`${i.label}: ${i.value}`));
  return parts.filter(Boolean).join(separator);
}
