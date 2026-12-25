import {
  ErpBackupDataBundle,
  ErpBackupRecordCounts,
  ErpBackupSnapshot,
} from '../types/erp';

export const FACTORY_RESET_PHRASE = 'FACTORY RESET';
export const MAX_VAULT_BACKUPS = 10;

export function summarizeBackupCounts(data: ErpBackupDataBundle): ErpBackupRecordCounts {
  const users = Array.isArray(data.users) ? data.users.length : 0;
  const quotations = Array.isArray(data.quotations) ? data.quotations.length : 0;
  const invoices = Array.isArray(data.invoices) ? data.invoices.length : 0;
  const vouchers = Array.isArray(data.vouchers) ? data.vouchers.length : 0;
  const receipts = Array.isArray(data.receipts) ? data.receipts.length : 0;
  const payroll = Array.isArray(data.payroll) ? data.payroll.length : 0;
  const crmLeads = Array.isArray(data.crmLeads) ? data.crmLeads.length : 0;
  const tenders = Array.isArray(data.tenders) ? data.tenders.length : 0;

  return {
    users,
    quotations,
    invoices,
    vouchers,
    receipts,
    payroll,
    crmLeads,
    tenders,
    totalOperational:
      quotations + invoices + vouchers + receipts + payroll + crmLeads + tenders,
  };
}

export function estimateUtf8Bytes(value: unknown): number {
  const serialized = typeof value === 'string' ? value : JSON.stringify(value);
  if (!serialized) return 0;
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(serialized).length;
  }
  return serialized.length;
}

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function createBackupSnapshot(params: {
  data: ErpBackupDataBundle;
  label?: string;
  trigger: ErpBackupSnapshot['trigger'];
  createdBy: string;
  nowIso?: string;
}): ErpBackupSnapshot {
  const nowIso = params.nowIso || new Date().toISOString();
  const clonedData: ErpBackupDataBundle = JSON.parse(JSON.stringify(params.data));
  const counts = summarizeBackupCounts(clonedData);
  const defaultLabel =
    params.trigger === 'PRE_FACTORY_RESET'
      ? `Pre-Factory Reset Backup (${nowIso.slice(0, 10)})`
      : `Manual ERP Backup (${nowIso.slice(0, 10)})`;

  const snapshotBase: ErpBackupSnapshot = {
    id: `bkp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    schemaVersion: '1.0',
    company: 'Luit Global Industries Private Limited',
    label: (params.label || '').trim() || defaultLabel,
    trigger: params.trigger,
    createdAt: nowIso,
    createdBy: params.createdBy,
    byteSize: 0,
    counts,
    data: clonedData,
  };

  snapshotBase.byteSize = estimateUtf8Bytes(snapshotBase);
  return snapshotBase;
}

export function validateBackupPayload(
  raw: unknown,
  fallbackCreatedBy: string
): { ok: true; snapshot: ErpBackupSnapshot } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Backup file is empty or invalid JSON.' };
  }

  const record = raw as Record<string, unknown>;
  const dataObj = (record.data && typeof record.data === 'object'
    ? record.data
    : record) as Record<string, unknown>;

  const requiredCollections = [
    'quotations',
    'invoices',
    'vouchers',
    'receipts',
    'payroll',
    'crmLeads',
    'tenders',
  ] as const;

  for (const key of requiredCollections) {
    if (!Array.isArray(dataObj[key])) {
      return {
        ok: false,
        error: `Invalid LGIPL backup archive: missing "${key}" collection array.`,
      };
    }
  }

  const usersArr = Array.isArray(dataObj.users) ? dataObj.users : [];

  const bundle: ErpBackupDataBundle = {
    users: usersArr as ErpBackupDataBundle['users'],
    quotations: dataObj.quotations as ErpBackupDataBundle['quotations'],
    invoices: dataObj.invoices as ErpBackupDataBundle['invoices'],
    vouchers: dataObj.vouchers as ErpBackupDataBundle['vouchers'],
    receipts: dataObj.receipts as ErpBackupDataBundle['receipts'],
    payroll: dataObj.payroll as ErpBackupDataBundle['payroll'],
    crmLeads: dataObj.crmLeads as ErpBackupDataBundle['crmLeads'],
    tenders: dataObj.tenders as ErpBackupDataBundle['tenders'],
  };

  const label =
    typeof record.label === 'string' && record.label.trim()
      ? record.label.trim()
      : `Imported Backup (${new Date().toISOString().slice(0, 10)})`;

  const createdAt =
    typeof record.createdAt === 'string' && record.createdAt.trim()
      ? record.createdAt
      : new Date().toISOString();

  const createdBy =
    typeof record.createdBy === 'string' && record.createdBy.trim()
      ? record.createdBy
      : fallbackCreatedBy;

  const snapshot = createBackupSnapshot({
    data: bundle,
    label,
    trigger: 'IMPORTED',
    createdBy,
    nowIso: createdAt,
  });

  return { ok: true, snapshot };
}

export function canExecuteFactoryReset(
  confirmationInput: string,
  reasonInput: string
): { allowed: boolean; error?: string } {
  if (confirmationInput.trim().toUpperCase() !== FACTORY_RESET_PHRASE) {
    return {
      allowed: false,
      error: `Type "${FACTORY_RESET_PHRASE}" exactly to confirm full data erasure.`,
    };
  }
  if (reasonInput.trim().length < 3) {
    return {
      allowed: false,
      error: 'Please enter a brief audit reason (minimum 3 characters) before executing Factory Reset.',
    };
  }
  return { allowed: true };
}

export function buildBackupFilename(nowIso?: string): string {
  const iso = (nowIso || new Date().toISOString()).replace(/[:.]/g, '-').slice(0, 19);
  return `LGIPL-ERP-Backup-${iso}.json`;
}
