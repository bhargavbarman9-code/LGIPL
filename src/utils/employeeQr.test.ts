import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmployeeIdCardPdf,
  buildEmployeeQrPayload,
  buildEmployeeVisitingCardPdf,
  generateEmployeeQrDataUrl,
  normalizeBloodGroup,
  parseEmployeeQrPayload,
  resolveScannedEmployee,
} from './employeeQr';
import { DEFAULT_COMPANY_PROFILE } from './companyProfile';
import { ErpUser } from '../types/erp';

const SAMPLE_USER: ErpUser = {
  id: 'u-chairman',
  employeeCode: 'LUIT-EMP-001',
  loginId: 'Bhargav09',
  email: 'bhargav09@luitglobal.com',
  phone: '9531289572',
  bloodGroup: 'O+',
  residentialAddress: 'House 14, Zoo Road, Guwahati, Assam - 781024',
  fullName: 'Bhargav Barman',
  designation: 'Admin Chairman',
  roleTier: 'Admin Chairman',
  department: 'Executive Chairman Office',
  status: 'ACTIVE',
  basicSalary: 150000,
  hra: 60000,
  allowances: 40000,
  pfDeduction: 1800,
  professionalTax: 208,
  createdByUid: 'u-chairman',
  createdAt: '2026-11-11T00:00:00.000Z',
};

test('normalizeBloodGroup validates standard ABO/Rh groups and rejects invalid entries', () => {
  assert.equal(normalizeBloodGroup(' o+ '), 'O+');
  assert.equal(normalizeBloodGroup('ab-'), 'AB-');
  assert.equal(normalizeBloodGroup('B+'), 'B+');
  assert.equal(normalizeBloodGroup('XYZ'), '');
  assert.equal(normalizeBloodGroup(''), '');
});

test('buildEmployeeQrPayload and parseEmployeeQrPayload round-trip Employee ID, Blood Group, Phone, and Address', () => {
  const qrText = buildEmployeeQrPayload(SAMPLE_USER, DEFAULT_COMPANY_PROFILE);
  assert.ok(qrText.includes('Employee ID: LUIT-EMP-001'));
  assert.ok(qrText.includes('Blood Group: O+'));
  assert.ok(qrText.includes('Phone: 9531289572'));
  assert.ok(qrText.includes('Address: House 14, Zoo Road, Guwahati, Assam - 781024'));

  const parsed = parseEmployeeQrPayload(qrText);
  assert.equal(parsed.valid, true);
  if (parsed.valid) {
    assert.equal(parsed.data.employeeCode, 'LUIT-EMP-001');
    assert.equal(parsed.data.fullName, 'Bhargav Barman');
    assert.equal(parsed.data.designation, 'Admin Chairman');
    assert.equal(parsed.data.bloodGroup, 'O+');
    assert.equal(parsed.data.phone, '9531289572');
    assert.equal(parsed.data.email, 'bhargav09@luitglobal.com');
    assert.equal(
      parsed.data.residentialAddress,
      'House 14, Zoo Road, Guwahati, Assam - 781024'
    );
    assert.equal(parsed.data.status, 'ACTIVE');
  }
});

test('resolveScannedEmployee verifies active and suspended employees against live directory and supports QR-only decoding', () => {
  const qrText = buildEmployeeQrPayload(SAMPLE_USER, DEFAULT_COMPANY_PROFILE);
  const verified = resolveScannedEmployee(qrText, [SAMPLE_USER], DEFAULT_COMPANY_PROFILE);
  assert.equal(verified.verificationStatus, 'VERIFIED_ACTIVE');
  assert.equal(verified.data?.employeeCode, 'LUIT-EMP-001');
  assert.equal(verified.data?.bloodGroup, 'O+');

  const suspendedUser: ErpUser = { ...SAMPLE_USER, status: 'SUSPENDED' };
  const suspendedCheck = resolveScannedEmployee(qrText, [suspendedUser], DEFAULT_COMPANY_PROFILE);
  assert.equal(suspendedCheck.verificationStatus, 'SUSPENDED_ACCOUNT');

  const decodedOffline = resolveScannedEmployee(qrText, [], DEFAULT_COMPANY_PROFILE);
  assert.equal(decodedOffline.verificationStatus, 'QR_CARD_DECODED');
  assert.equal(decodedOffline.data?.phone, '9531289572');

  const junk = resolveScannedEmployee('https://example.com/not-an-employee', [SAMPLE_USER]);
  assert.equal(junk.verificationStatus, 'UNRECOGNIZED');
});

test('generateEmployeeQrDataUrl, buildEmployeeIdCardPdf, and buildEmployeeVisitingCardPdf produce valid outputs', async () => {
  const dataUrl = await generateEmployeeQrDataUrl(SAMPLE_USER, DEFAULT_COMPANY_PROFILE, 256);
  assert.ok(dataUrl.startsWith('data:image/png;base64,'));
  assert.ok(dataUrl.length > 500);

  const idCardDoc = await buildEmployeeIdCardPdf(SAMPLE_USER, DEFAULT_COMPANY_PROFILE, {
    embedImages: false,
  });
  const idCardText = idCardDoc.output();
  assert.ok(idCardText.startsWith('%PDF-'));
  assert.ok(idCardText.length > 2000);

  const visitingDoc = await buildEmployeeVisitingCardPdf(SAMPLE_USER, DEFAULT_COMPANY_PROFILE, {
    embedImages: false,
  });
  const visitingText = visitingDoc.output();
  assert.ok(visitingText.startsWith('%PDF-'));
  assert.ok(visitingText.length > 2000);
});

test('buildEmployeeIdCardPdf and buildEmployeeVisitingCardPdf succeed cleanly when all company fields are hidden', async () => {
  const hiddenVisibility = {
    showCompanyName: false,
    showCityState: false,
    showRegisteredAddress: false,
    showCin: false,
    showGstin: false,
    showPan: false,
    showContactNumbers: false,
    showEmail: false,
    showWebsite: false,
  };
  const hiddenCompany = {
    ...DEFAULT_COMPANY_PROFILE,
    website: 'www.luitglobal.com',
    cardDisplayConfig: {
      icard: hiddenVisibility,
      visitingCard: hiddenVisibility,
    },
  };

  const idCardDoc = await buildEmployeeIdCardPdf(SAMPLE_USER, hiddenCompany, {
    embedImages: false,
  });
  assert.ok(idCardDoc.output().startsWith('%PDF-'));

  const visitingDoc = await buildEmployeeVisitingCardPdf(SAMPLE_USER, hiddenCompany, {
    embedImages: false,
  });
  assert.ok(visitingDoc.output().startsWith('%PDF-'));
});
