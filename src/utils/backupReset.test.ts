import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBackupFilename,
  canExecuteFactoryReset,
  createBackupSnapshot,
  FACTORY_RESET_PHRASE,
  formatBytes,
  summarizeBackupCounts,
  validateBackupPayload,
} from './backupReset';
import { ErpBackupDataBundle } from '../types/erp';

const SAMPLE_BUNDLE: ErpBackupDataBundle = {
  users: [
    {
      id: 'master-chairman-bhargav09',
      employeeCode: 'LUIT-EMP-001',
      loginId: 'Bhargav09',
      email: 'bhargav09@luitglobal.com',
      fullName: 'Bhargav Barman',
      designation: 'Admin Chairman',
      roleTier: 'Admin Chairman',
      status: 'ACTIVE',
      basicSalary: 150000,
      hra: 60000,
      allowances: 40000,
      pfDeduction: 1800,
      professionalTax: 208,
      createdByUid: 'master-chairman-bhargav09',
      createdAt: '2026-11-11T00:00:00.000Z',
    },
  ],
  quotations: [
    {
      id: 'q-1',
      quotationNo: 'LUIT-QTN-001',
      clientName: 'Assam Power Grid',
      subject: 'Substation Transformers',
      taxType: 'INTRA_STATE_CGST_SGST',
      subtotal: 100000,
      grandTotal: 118000,
      status: 'FINAL APPROVED & ACTIVE',
      currentTier: 5,
      approval_history: [],
      createdByUid: 'master-chairman-bhargav09',
      createdByName: 'Bhargav Barman',
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ],
  invoices: [],
  vouchers: [
    {
      id: 'v-1',
      voucherNo: 'LUIT-PV-001',
      voucherDate: '2026-12-02',
      paidTo: 'Guwahati Steel Works',
      ledgerHead: 'Raw Material & Steel Procurement A/c',
      amount: 45000,
      paymentMode: 'NEFT / RTGS',
      narration: 'Steel plates settlement',
      status: 'FINAL APPROVED & ACTIVE',
      currentTier: 5,
      approval_history: [],
      createdByUid: 'master-chairman-bhargav09',
      createdByName: 'Bhargav Barman',
      createdAt: '2026-12-02T10:00:00.000Z',
    },
  ],
  receipts: [],
  payroll: [],
  crmLeads: [],
  tenders: [],
};

test('createBackupSnapshot computes accurate record counts and non-zero byteSize', () => {
  const snap = createBackupSnapshot({
    data: SAMPLE_BUNDLE,
    label: 'Year-End Audit Snapshot',
    trigger: 'MANUAL',
    createdBy: 'Bhargav Barman',
    nowIso: '2026-12-10T12:00:00.000Z',
  });

  assert.equal(snap.label, 'Year-End Audit Snapshot');
  assert.equal(snap.trigger, 'MANUAL');
  assert.equal(snap.counts.users, 1);
  assert.equal(snap.counts.quotations, 1);
  assert.equal(snap.counts.vouchers, 1);
  assert.equal(snap.counts.invoices, 0);
  assert.equal(snap.counts.totalOperational, 2);
  assert.ok(snap.byteSize > 100);
});

test('validateBackupPayload accepts valid snapshots and rejects malformed archives', () => {
  const snap = createBackupSnapshot({
    data: SAMPLE_BUNDLE,
    trigger: 'PRE_FACTORY_RESET',
    createdBy: 'Bhargav Barman',
  });

  const valid = validateBackupPayload(snap, 'Fallback Admin');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.snapshot.counts.totalOperational, 2);
    assert.equal(valid.snapshot.data.vouchers[0].voucherNo, 'LUIT-PV-001');
  }

  const badMissing = validateBackupPayload({ data: { vouchers: [] } }, 'Fallback Admin');
  assert.equal(badMissing.ok, false);

  const badNull = validateBackupPayload(null, 'Fallback Admin');
  assert.equal(badNull.ok, false);
});

test('canExecuteFactoryReset enforces exact FACTORY RESET phrase and mandatory audit reason', () => {
  assert.equal(canExecuteFactoryReset('', 'Clearing data').allowed, false);
  assert.equal(canExecuteFactoryReset('RESET', 'Clearing data').allowed, false);
  assert.equal(canExecuteFactoryReset(FACTORY_RESET_PHRASE, '  ').allowed, false);
  assert.equal(canExecuteFactoryReset(FACTORY_RESET_PHRASE, 'ab').allowed, false);

  const ok = canExecuteFactoryReset('factory reset', 'Annual financial year reset');
  assert.equal(ok.allowed, true);
});

test('summarizeBackupCounts, formatBytes, and buildBackupFilename produce clean outputs', () => {
  const counts = summarizeBackupCounts(SAMPLE_BUNDLE);
  assert.equal(counts.totalOperational, 2);
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(
    buildBackupFilename('2026-12-10T23:10:13.000Z'),
    'LGIPL-ERP-Backup-2026-12-10T23-10-13.json'
  );
});
