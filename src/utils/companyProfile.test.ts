import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CARD_FIELD_VISIBILITY,
  DEFAULT_COMPANY_PROFILE,
  formatCompanyContactLine,
  formatCompanyFooterLine,
  formatCompanyStatutoryLine,
  getEffectiveCardFields,
  normalizeCardDisplayConfig,
  validateCompanyProfile,
} from './companyProfile';

test('validateCompanyProfile accepts updated address, GSTIN, CIN, PAN, and custom items', () => {
  const res = validateCompanyProfile(
    {
      ...DEFAULT_COMPANY_PROFILE,
      registeredAddress: 'Dispur Secretariat Road, Guwahati, Assam - 781006',
      gstin: '18aabcl9999z1z5',
      cin: 'u03221as2026ptc030401',
      pan: 'aabcl9999z',
      tan: 'shll01234a',
      contactNumbers: '9531289572 / 8753982598',
      email: 'ADMIN@LUITGLOBAL.COM',
      customItems: [
        {
          id: 'msme-1',
          label: 'MSME / Udyam',
          value: 'UDYAM-AS-03-0012345',
          showInFooter: true,
          showInDocuments: true,
        },
      ],
    },
    'Bhargav Barman'
  );

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.sanitized.gstin, '18AABCL9999Z1Z5');
    assert.equal(res.sanitized.pan, 'AABCL9999Z');
    assert.equal(res.sanitized.tan, 'SHLL01234A');
    assert.equal(res.sanitized.email, 'admin@luitglobal.com');
    assert.equal(res.sanitized.customItems.length, 1);
    assert.equal(res.sanitized.customItems[0].label, 'MSME / Udyam');
  }
});

test('validateCompanyProfile rejects invalid email, blank address, or >15 custom items', () => {
  const badEmail = validateCompanyProfile({ ...DEFAULT_COMPANY_PROFILE, email: 'invalid-email' });
  assert.equal(badEmail.ok, false);

  const badAddr = validateCompanyProfile({ ...DEFAULT_COMPANY_PROFILE, registeredAddress: 'AB' });
  assert.equal(badAddr.ok, false);

  const tooMany = validateCompanyProfile({
    ...DEFAULT_COMPANY_PROFILE,
    customItems: Array.from({ length: 16 }, (_, idx) => ({
      id: `i-${idx}`,
      label: `Item ${idx}`,
      value: `Val ${idx}`,
      showInFooter: true,
      showInDocuments: true,
    })),
  });
  assert.equal(tooMany.ok, false);
});

test('formatCompanyFooterLine and formatCompanyStatutoryLine include GSTIN, CIN, PAN, and custom items', () => {
  const profile = {
    ...DEFAULT_COMPANY_PROFILE,
    tan: 'SHLL01234A',
    website: 'www.luitglobal.com',
    customItems: [
      {
        id: 'c1',
        label: 'Udyam Reg',
        value: 'UDYAM-AS-03-004455',
        showInFooter: true,
        showInDocuments: true,
      },
      {
        id: 'c2',
        label: 'Internal Code',
        value: 'LGIPL-HQ',
        showInFooter: false,
        showInDocuments: true,
      },
    ],
  };

  const footer = formatCompanyFooterLine(profile);
  assert.ok(footer.includes('GS Road, Guwahati, Assam - 781005'));
  assert.ok(footer.includes('CIN: U03221AS2026PTC030401'));
  assert.ok(footer.includes('GSTIN: 18AABCL2026A1Z5'));
  assert.ok(footer.includes('PAN: AABCL2026A'));
  assert.ok(footer.includes('Udyam Reg: UDYAM-AS-03-004455'));
  assert.ok(!footer.includes('Internal Code: LGIPL-HQ'));

  const stat = formatCompanyStatutoryLine(profile, '  |  ');
  assert.ok(stat.includes('PAN: AABCL2026A'));
  assert.ok(stat.includes('TAN: SHLL01234A'));
  assert.ok(stat.includes('Internal Code: LGIPL-HQ'));

  const contact = formatCompanyContactLine(profile);
  assert.ok(contact.includes('Web: www.luitglobal.com'));
});

test('cardDisplayConfig independently controls all 9 company fields for I-Card and Visiting Card', () => {
  const normalized = normalizeCardDisplayConfig({
    icard: { showCin: false, showGstin: false, showPan: false },
    visitingCard: { showRegisteredAddress: false, showPan: false, showWebsite: true },
  });

  assert.equal(normalized.icard.showCin, false);
  assert.equal(normalized.icard.showGstin, false);
  assert.equal(normalized.icard.showPan, false);
  assert.equal(normalized.icard.showCompanyName, true);
  assert.equal(normalized.visitingCard.showCin, true);
  assert.equal(normalized.visitingCard.showGstin, true);
  assert.equal(normalized.visitingCard.showPan, false);
  assert.equal(normalized.visitingCard.showRegisteredAddress, false);

  const res = validateCompanyProfile({
    ...DEFAULT_COMPANY_PROFILE,
    website: 'www.luitglobal.com',
    cardDisplayConfig: normalized,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    const icard = getEffectiveCardFields(res.sanitized, 'icard');
    assert.equal(icard.cin, '');
    assert.equal(icard.gstin, '');
    assert.equal(icard.pan, '');
    assert.equal(icard.statutoryLine, '');
    assert.equal(icard.gstPanLine, '');
    assert.equal(icard.companyName, DEFAULT_COMPANY_PROFILE.companyName);
    assert.equal(icard.website, 'www.luitglobal.com');

    const visiting = getEffectiveCardFields(res.sanitized, 'visitingCard');
    assert.equal(visiting.cin, DEFAULT_COMPANY_PROFILE.cin);
    assert.equal(visiting.gstin, DEFAULT_COMPANY_PROFILE.gstin);
    assert.equal(visiting.pan, '');
    assert.equal(visiting.registeredAddress, '');
    assert.equal(visiting.addressLine, DEFAULT_COMPANY_PROFILE.cityState);
    assert.equal(visiting.website, 'www.luitglobal.com');
  }

  // All hidden yields clean empty strings and hasAnyReturnInfo = false
  const allHidden = Object.fromEntries(
    Object.keys(DEFAULT_CARD_FIELD_VISIBILITY).map((k) => [k, false])
  );
  const hiddenRes = validateCompanyProfile({
    ...DEFAULT_COMPANY_PROFILE,
    cardDisplayConfig: normalizeCardDisplayConfig({
      icard: allHidden,
      visitingCard: allHidden,
    }),
  });
  assert.equal(hiddenRes.ok, true);
  if (hiddenRes.ok) {
    const icardHidden = getEffectiveCardFields(hiddenRes.sanitized, 'icard');
    assert.equal(icardHidden.hasAnyReturnInfo, false);
    assert.equal(icardHidden.statutoryLine, '');
    assert.equal(icardHidden.addressLine, '');
    assert.equal(icardHidden.contactLine, '');
  }
});
