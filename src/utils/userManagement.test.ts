import test from 'node:test';
import assert from 'node:assert/strict';
import { ErpUser } from '../types/erp';
import { computeNetMonthlySalary, validateAdminUserEdit } from './userManagement';

const masterAdmin: ErpUser = {
  id: 'uid-master',
  employeeCode: 'LUIT-EMP-001',
  loginId: 'Bhargav09',
  email: 'bhargav09@luitglobal.com',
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
  createdByUid: 'uid-master',
  createdAt: '2026-11-11T00:00:00.000Z',
};

const ctoUser: ErpUser = {
  id: 'uid-cto',
  employeeCode: 'LUIT-EMP-002',
  loginId: 'DhurbaCTO',
  email: 'dhurbajyoti@luitglobal.com',
  fullName: 'Dhurbajyoti Khaklary',
  designation: 'CTO',
  roleTier: 'Board Director',
  department: 'CTO&Co-Founder',
  status: 'ACTIVE',
  basicSalary: 120000,
  hra: 45000,
  allowances: 35000,
  pfDeduction: 1800,
  professionalTax: 208,
  assignedPassword: 'Lgipl@CTO2026',
  createdByUid: 'uid-master',
  createdAt: '2026-11-12T00:00:00.000Z',
};

test('validateAdminUserEdit allows Admin to edit full name, designation, department, role tier, email, loginId, salary, and bank info', () => {
  const res = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser], {
    employeeCode: 'LUIT-EMP-002',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'DhurbaKhaklary',
    email: 'cto@luitglobal.com',
    phone: '9864012345',
    designation: 'Chief Technology Officer & Co-Founder',
    department: 'Technology & Executive Board',
    roleTier: 'Managing Director (MD)',
    status: 'ACTIVE',
    assignedPassword: 'NewPass@2026',
    basicSalary: 140000,
    hra: 50000,
    allowances: 40000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: 'HDFC Bank',
    bankAccountNo: '501000229911',
    ifscCode: 'hdfc0001234',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.sanitized.designation, 'Chief Technology Officer & Co-Founder');
    assert.equal(res.sanitized.department, 'Technology & Executive Board');
    assert.equal(res.sanitized.roleTier, 'Managing Director (MD)');
    assert.equal(res.sanitized.ifscCode, 'HDFC0001234');
    assert.equal(res.sanitized.basicSalary, 140000);
  }
});

test('validateAdminUserEdit blocks duplicate loginId, email, or employeeCode across users', () => {
  const dupLogin = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser], {
    employeeCode: 'LUIT-EMP-002',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'bhargav09',
    email: 'dhurbajyoti@luitglobal.com',
    phone: '',
    designation: 'CTO',
    department: 'CTO&Co-Founder',
    roleTier: 'Board Director',
    status: 'ACTIVE',
    assignedPassword: '',
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: '',
    bankAccountNo: '',
    ifscCode: '',
  });
  assert.equal(dupLogin.ok, false);

  const badCode = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser], {
    employeeCode: 'INVALID-1',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'DhurbaCTO',
    email: 'dhurbajyoti@luitglobal.com',
    phone: '',
    designation: 'CTO',
    department: 'CTO&Co-Founder',
    roleTier: 'Board Director',
    status: 'ACTIVE',
    assignedPassword: '',
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: '',
    bankAccountNo: '',
    ifscCode: '',
  });
  assert.equal(badCode.ok, false);
});

test('validateAdminUserEdit protects Master Admin LUIT-EMP-001 roleTier and ACTIVE status while allowing profile edits', () => {
  const res = validateAdminUserEdit(masterAdmin, [masterAdmin, ctoUser], {
    employeeCode: 'LUIT-EMP-999',
    fullName: 'Bhargav Barman',
    loginId: 'Bhargav09',
    email: 'bhargav09@luitglobal.com',
    phone: '9531289572',
    designation: 'Chairman & Founder',
    department: 'Board of Directors',
    roleTier: 'Data Entry Staff',
    status: 'SUSPENDED',
    assignedPassword: '',
    basicSalary: 160000,
    hra: 60000,
    allowances: 40000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: 'SBI',
    bankAccountNo: '30984125789',
    ifscCode: 'SBIN0000078',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.sanitized.employeeCode, 'LUIT-EMP-001');
    assert.equal(res.sanitized.roleTier, 'Admin Chairman');
    assert.equal(res.sanitized.status, 'ACTIVE');
    assert.equal(res.sanitized.designation, 'Chairman & Founder');
  }
});

test('computeNetMonthlySalary computes gross, deductions, and non-negative net payout', () => {
  const summary = computeNetMonthlySalary({
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
  });
  assert.equal(summary.gross, 200000);
  assert.equal(summary.deductions, 2008);
  assert.equal(summary.net, 197992);
});

test('validateAdminUserEdit accepts custom Admin-typed portal role and manual tier number (1-5) and rejects out-of-range tiers', () => {
  const okRes = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser], {
    employeeCode: 'LUIT-EMP-002',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'DhurbaCTO',
    email: 'dhurbajyoti@luitglobal.com',
    phone: '9864012345',
    designation: 'CTO',
    department: 'CTO&Co-Founder',
    roleTier: 'CTO & Co-Founder',
    roleTierNumber: 4,
    status: 'ACTIVE',
    assignedPassword: '',
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: '',
    bankAccountNo: '',
    ifscCode: '',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.sanitized.roleTier, 'CTO & Co-Founder');
    assert.equal(okRes.sanitized.roleTierNumber, 4);
  }

  const badTier = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser], {
    employeeCode: 'LUIT-EMP-002',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'DhurbaCTO',
    email: 'dhurbajyoti@luitglobal.com',
    phone: '',
    designation: 'CTO',
    department: 'CTO&Co-Founder',
    roleTier: 'CTO & Co-Founder',
    roleTierNumber: 7,
    status: 'ACTIVE',
    assignedPassword: '',
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: '',
    bankAccountNo: '',
    ifscCode: '',
  });
  assert.equal(badTier.ok, false);

  const emptyRole = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser], {
    employeeCode: 'LUIT-EMP-002',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'DhurbaCTO',
    email: 'dhurbajyoti@luitglobal.com',
    phone: '',
    designation: 'CTO',
    department: 'CTO&Co-Founder',
    roleTier: ' ',
    roleTierNumber: 3,
    status: 'ACTIVE',
    assignedPassword: '',
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: '',
    bankAccountNo: '',
    ifscCode: '',
  });
  assert.equal(emptyRole.ok, false);
});

test('validateAdminUserEdit blocks normalized lookup key collisions and non-domain email strings', () => {
  const manojUser: ErpUser = {
    ...ctoUser,
    id: 'uid-manoj',
    employeeCode: 'LUIT-EMP-005',
    loginId: 'Manoj@2026',
    email: 'manoj@luitglobal.com',
    fullName: 'Manoj Das',
  };

  // Editing ctoUser to "Manoj2026" collides with "Manoj@2026" on /login_directory/manoj2026
  const collision = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser, manojUser], {
    employeeCode: 'LUIT-EMP-002',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'Manoj2026',
    email: 'dhurbajyoti@luitglobal.com',
    phone: '',
    designation: 'CTO',
    department: '',
    roleTier: 'Board Director',
    roleTierNumber: 4,
    status: 'ACTIVE',
    assignedPassword: '',
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: '',
    bankAccountNo: '',
    ifscCode: '',
  });
  assert.equal(collision.ok, false);

  // Rejects Login ID-like value (no domain TLD) inside the Email field
  const badEmail = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser, manojUser], {
    employeeCode: 'LUIT-EMP-002',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'Dhurba@2026',
    email: 'Manoj@2026',
    phone: '',
    designation: 'CTO',
    department: '',
    roleTier: 'Board Director',
    roleTierNumber: 4,
    status: 'ACTIVE',
    assignedPassword: '',
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: '',
    bankAccountNo: '',
    ifscCode: '',
  });
  assert.equal(badEmail.ok, false);

  // Accepts Login ID containing "@" when paired with a genuine official email
  const validAtLoginId = validateAdminUserEdit(ctoUser, [masterAdmin, ctoUser, manojUser], {
    employeeCode: 'LUIT-EMP-002',
    fullName: 'Dhurbajyoti Khaklary',
    loginId: 'Dhurba@2026',
    email: 'dhurbajyoti@luitglobal.com',
    phone: '',
    designation: 'CTO',
    department: '',
    roleTier: 'Board Director',
    roleTierNumber: 4,
    status: 'ACTIVE',
    assignedPassword: '',
    basicSalary: 120000,
    hra: 45000,
    allowances: 35000,
    pfDeduction: 1800,
    professionalTax: 208,
    bankName: '',
    bankAccountNo: '',
    ifscCode: '',
  });
  assert.equal(validAtLoginId.ok, true);
});


