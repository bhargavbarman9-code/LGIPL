import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLoginDirectoryDocs,
  findMatchingLocalUser,
  isCloudSyncedUserId,
  isEmailIdentifier,
  isValidLookupKeyFormat,
  mapFirebaseAuthErrorToMessage,
  normalizeLookupKey,
} from './authDirectory';
import { ErpUser } from '../types/erp';

test('normalizeLookupKey cleans Login IDs and Employee Codes for exact Firestore doc lookup', () => {
  assert.equal(normalizeLookupKey(' Nur2026 '), 'nur2026');
  assert.equal(normalizeLookupKey('Manoj@2026'), 'manoj2026');
  assert.equal(normalizeLookupKey('LUIT-EMP-004'), 'luit-emp-004');
  assert.equal(normalizeLookupKey('Amit 2026!'), 'amit2026');
  assert.equal(isValidLookupKeyFormat('nur2026'), true);
  assert.equal(isValidLookupKeyFormat('manoj2026'), true);
  assert.equal(isValidLookupKeyFormat('a'), false);
});

test('isEmailIdentifier distinguishes genuine emails from Login IDs including IDs containing @', () => {
  assert.equal(isEmailIdentifier('lgipl@outlook.com'), true);
  assert.equal(isEmailIdentifier('manoj@luitglobal.com'), true);
  assert.equal(isEmailIdentifier('Manoj@2026'), false);
  assert.equal(isEmailIdentifier('Nur@2026'), false);
  assert.equal(isEmailIdentifier('Raj@LGIPL'), false);
  assert.equal(isEmailIdentifier('bad email@a.com'), false);
  assert.equal(isEmailIdentifier('Nur2026'), false);
  assert.equal(isEmailIdentifier('LUIT-EMP-004'), false);
});

test('isCloudSyncedUserId identifies real Firebase UIDs vs legacy local placeholder IDs', () => {
  assert.equal(isCloudSyncedUserId('emp-1734000000000'), false);
  assert.equal(isCloudSyncedUserId('master-chairman-bhargav09'), false);
  assert.equal(isCloudSyncedUserId('9xKp2mN8qR4vW1zA7cB3dE5fG6hJ'), true);
});

test('buildLoginDirectoryDocs generates minimal non-sensitive lookup docs for loginId (including @) and employeeCode', () => {
  const docs = buildLoginDirectoryDocs(
    {
      id: 'uid-manoj-123',
      email: 'Manoj@LuitGlobal.com ',
      loginId: 'Manoj@2026',
      employeeCode: 'LUIT-EMP-005',
      status: 'ACTIVE',
    },
    '2026-12-13T07:00:00.000Z'
  );

  assert.equal(docs.length, 2);
  assert.deepEqual(
    docs.map((d) => d.lookupKey),
    ['manoj2026', 'luit-emp-005']
  );
  assert.equal(docs[0].email, 'manoj@luitglobal.com');
  assert.equal(docs[0].userId, 'uid-manoj-123');
  assert.equal(docs[0].loginId, 'Manoj@2026');
  assert.equal('assignedPassword' in docs[0], false);
});

test('findMatchingLocalUser resolves Login IDs with @, normalized keys, employee codes, and emails', () => {
  const users: ErpUser[] = [
    {
      id: 'uid-manoj-123',
      employeeCode: 'LUIT-EMP-005',
      loginId: 'Manoj@2026',
      email: 'manoj@luitglobal.com',
      fullName: 'Manoj Das',
      designation: 'Manager',
      roleTier: 'Operations Manager',
      department: 'Operations',
      status: 'ACTIVE',
      basicSalary: 50000,
      hra: 15000,
      allowances: 5000,
      pfDeduction: 1800,
      professionalTax: 208,
      createdByUid: 'uid-master',
      createdAt: '2026-12-13T00:00:00.000Z',
    },
  ];

  assert.equal(findMatchingLocalUser(users, 'Manoj@2026')?.id, 'uid-manoj-123');
  assert.equal(findMatchingLocalUser(users, ' manoj@2026 ')?.id, 'uid-manoj-123');
  assert.equal(findMatchingLocalUser(users, 'MANOJ2026')?.id, 'uid-manoj-123');
  assert.equal(findMatchingLocalUser(users, 'LUIT-EMP-005')?.id, 'uid-manoj-123');
  assert.equal(findMatchingLocalUser(users, 'manoj@luitglobal.com')?.id, 'uid-manoj-123');
  assert.equal(findMatchingLocalUser(users, 'unknown@2026'), undefined);
});

test('mapFirebaseAuthErrorToMessage returns clear human-readable messages', () => {
  assert.match(mapFirebaseAuthErrorToMessage('auth/invalid-credential'), /Invalid User ID/i);
  assert.match(mapFirebaseAuthErrorToMessage('auth/user-not-found'), /Unrecognized LGIPL/i);
  assert.match(mapFirebaseAuthErrorToMessage('auth/network-request-failed'), /internet connection/i);
});
