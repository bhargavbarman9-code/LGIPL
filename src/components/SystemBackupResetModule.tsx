import React, { useMemo, useRef, useState } from 'react';
import {
  DatabaseBackup,
  Download,
  Upload,
  RotateCcw,
  Trash2,
  AlertTriangle,
  ShieldCheck,
  CheckCircle2,
  Lock,
  HardDrive,
  Archive,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { ErpBackupSnapshot } from '../types/erp';
import {
  canExecuteFactoryReset,
  estimateUtf8Bytes,
  FACTORY_RESET_PHRASE,
  formatBytes,
} from '../utils/backupReset';

export const SystemBackupResetModule: React.FC = () => {
  const {
    currentUser,
    users,
    quotations,
    invoices,
    vouchers,
    receipts,
    payroll,
    crmLeads,
    tenders,
    deletionHistory,
    backupVault,
    firebaseAuthConnected,
    createBackupInStorage,
    downloadBackupSnapshot,
    deleteBackupSnapshot,
    restoreFromBackupSnapshot,
    importBackupJsonText,
    executeFactoryReset,
  } = useErp();

  const [backupLabel, setBackupLabel] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Restore inline confirmation state
  const [pendingRestoreId, setPendingRestoreId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  // Factory Reset form state
  const [saveBackupBeforeReset, setSaveBackupBeforeReset] = useState(true);
  const [downloadBackupBeforeReset, setDownloadBackupBeforeReset] = useState(true);
  const [eraseNonMasterUsers, setEraseNonMasterUsers] = useState(true);
  const [resetReason, setResetReason] = useState('');
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [resetting, setResetting] = useState(false);

  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  const liveStats = useMemo(() => {
    const totalOperational =
      quotations.length +
      invoices.length +
      vouchers.length +
      receipts.length +
      payroll.length +
      crmLeads.length +
      tenders.length;

    const liveBytes = estimateUtf8Bytes({
      users,
      quotations,
      invoices,
      vouchers,
      receipts,
      payroll,
      crmLeads,
      tenders,
      deletionHistory,
    });

    const vaultBytes = estimateUtf8Bytes(backupVault);

    return {
      totalOperational,
      liveBytes,
      vaultBytes,
    };
  }, [
    users,
    quotations,
    invoices,
    vouchers,
    receipts,
    payroll,
    crmLeads,
    tenders,
    deletionHistory,
    backupVault,
  ]);

  if (!currentUser || currentUser.roleTier !== 'Admin Chairman') {
    return (
      <div className="p-12 rounded-xl bg-white dark:bg-[#1E293B] border border-red-300 dark:border-red-800/60 text-center">
        <Lock className="w-8 h-8 text-red-500 dark:text-red-400 mx-auto mb-2" />
        <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
          Restricted Master Governance — Admin Chairman Only
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">
          Only Admin Chairman holds authority to manage Backup Storage snapshots, restore archived records, or perform a full ERP Factory Reset.
        </p>
      </div>
    );
  }

  const resetGuard = canExecuteFactoryReset(confirmPhrase, resetReason);

  const handleCreateManualBackup = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    const snap = createBackupInStorage(backupLabel || undefined, 'MANUAL');
    setBackupLabel('');
    setStatusMessage(
      `Saved backup snapshot "${snap.label}" to Backup Storage Vault (${snap.counts.totalOperational} operational records, ${formatBytes(snap.byteSize)}).`
    );
  };

  const handleDownloadLiveBackup = () => {
    setErrorMessage(null);
    setStatusMessage(null);
    downloadBackupSnapshot();
    setStatusMessage('Downloaded complete LGIPL ERP backup archive (.JSON) to your device.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const text = await file.text();
      const res = await importBackupJsonText(text, {
        saveToVault: true,
        restoreImmediately: false,
      });
      if (!res.ok || !res.snapshot) {
        setErrorMessage(res.error || 'Could not import backup file.');
      } else {
        setStatusMessage(
          `Imported "${res.snapshot.label}" into Backup Storage Vault (${res.snapshot.counts.totalOperational} operational records). Click "Restore" below to apply it.`
        );
      }
    } catch {
      setErrorMessage('Failed to read the selected backup file.');
    } finally {
      if (importFileInputRef.current) {
        importFileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmRestore = async (snapshot: ErpBackupSnapshot) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setRestoring(true);
    try {
      const result = await restoreFromBackupSnapshot(snapshot, { restoreUsers: true });
      setPendingRestoreId(null);
      setStatusMessage(
        `Restored ${result.restoredCount} operational record(s) from "${snapshot.label}". All modules are now synchronized.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to restore backup snapshot.');
    } finally {
      setRestoring(false);
    }
  };

  const handleFactoryResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!resetGuard.allowed) {
      setErrorMessage(resetGuard.error || 'Please complete confirmation fields.');
      return;
    }

    setResetting(true);
    try {
      const result = await executeFactoryReset({
        reason: resetReason,
        saveBackupBeforeReset,
        downloadBackupBeforeReset,
        eraseNonMasterUsers,
      });

      const totalErased =
        result.erasedCounts.quotations +
        result.erasedCounts.invoices +
        result.erasedCounts.vouchers +
        result.erasedCounts.receipts +
        result.erasedCounts.payroll +
        result.erasedCounts.crmLeads +
        result.erasedCounts.tenders;

      setResetReason('');
      setConfirmPhrase('');
      setStatusMessage(
        `Factory Reset complete. Erased ${totalErased} operational record(s) (${result.erasedCounts.vouchers} vouchers, ${result.erasedCounts.invoices} invoices, ${result.erasedCounts.quotations} quotations, ${result.erasedCounts.receipts} receipts, ${result.erasedCounts.payroll} payroll, ${result.erasedCounts.crmLeads} CRM leads, ${result.erasedCounts.tenders} tenders)` +
          (result.erasedCounts.employees > 0
            ? ` and ${result.erasedCounts.employees} non-master employee account(s)`
            : '') +
          '.' +
          (result.savedBackup
            ? ` Pre-reset backup "${result.savedBackup.label}" was safely stored in Backup Storage Vault.`
            : '')
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Factory Reset failed.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <DatabaseBackup className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <span>Backup Storage Vault &amp; ERP Factory Reset</span>
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Archive complete ERP snapshots before wiping operational data. Backup Storage persists independently across Factory Resets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleDownloadLiveBackup}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Download Full Backup (.JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => importFileInputRef.current?.click()}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Import Backup File</span>
          </button>
          <input
            ref={importFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700/70 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Live Storage & Operational Data Inventory */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              Current Active ERP Data Inventory
            </h2>
          </div>
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-3">
            <span>Active Data: {formatBytes(liveStats.liveBytes)}</span>
            <span>·</span>
            <span>
              Backup Vault: {backupVault.length} snapshot(s) ({formatBytes(liveStats.vaultBytes)})
            </span>
            <span>·</span>
            <span className={firebaseAuthConnected ? 'text-emerald-600 dark:text-emerald-400' : ''}>
              {firebaseAuthConnected ? 'Cloud Firestore + Local Synced' : 'Local Storage Active'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            { label: 'Vouchers', value: vouchers.length },
            { label: 'GST Invoices', value: invoices.length },
            { label: 'Quotations', value: quotations.length },
            { label: 'Money Receipts', value: receipts.length },
            { label: 'Payroll Sheets', value: payroll.length },
            { label: 'CRM Leads', value: crmLeads.length },
            { label: 'Tenders', value: tenders.length },
            { label: 'Users', value: users.length },
          ].map((item) => (
            <div
              key={item.label}
              className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800"
            >
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
              <div className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {item.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 1: BACKUP STORAGE VAULT */}
      <div className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Backup Storage Vault (Preserved During Factory Reset)</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Save up to 10 full point-in-time snapshots in Backup Storage before performing a Factory Reset, or restore any saved archive anytime.
            </p>
          </div>
        </div>

        {/* Create Snapshot Form */}
        <form onSubmit={handleCreateManualBackup} className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="backup-snapshot-label" className="sr-only">
              Backup Snapshot Label
            </label>
            <input
              id="backup-snapshot-label"
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Optional backup label (e.g. FY 2026-27 Pre-Reset Archive)"
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-semibold text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <DatabaseBackup className="w-4 h-4" />
            <span>Create Backup Snapshot</span>
          </button>
        </form>

        {/* Saved Snapshots Table */}
        {backupVault.length === 0 ? (
          <div className="p-8 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-dashed border-slate-300 dark:border-slate-700 text-center">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              No backup snapshots stored yet. Click <strong>Create Backup Snapshot</strong> above or enable automatic backup before running a Factory Reset.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-[#0F172A] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <th className="py-2.5 px-4 text-left">Backup Snapshot</th>
                  <th className="py-2.5 px-4 text-left">Origin</th>
                  <th className="py-2.5 px-4 text-left">Records Archived</th>
                  <th className="py-2.5 px-4 text-right">Size</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {backupVault.map((snap) => (
                  <tr key={snap.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {snap.label}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {new Date(snap.createdAt).toLocaleString()} · {snap.createdBy}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <span
                        className={
                          snap.trigger === 'PRE_FACTORY_RESET'
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : snap.trigger === 'IMPORTED'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-600 dark:text-slate-300'
                        }
                      >
                        {snap.trigger === 'PRE_FACTORY_RESET'
                          ? 'PRE-RESET BACKUP'
                          : snap.trigger === 'IMPORTED'
                            ? 'IMPORTED JSON'
                            : 'MANUAL BACKUP'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      <div>
                        <strong className="text-slate-900 dark:text-white">
                          {snap.counts.totalOperational} total
                        </strong>{' '}
                        ({snap.counts.vouchers} Vch · {snap.counts.invoices} Inv ·{' '}
                        {snap.counts.quotations} Qtn · {snap.counts.receipts} Rcpt ·{' '}
                        {snap.counts.payroll} Pay · {snap.counts.crmLeads} CRM ·{' '}
                        {snap.counts.tenders} Tnd)
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {formatBytes(snap.byteSize)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {pendingRestoreId === snap.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium mr-1">
                            Overwrite current data?
                          </span>
                          <button
                            type="button"
                            disabled={restoring}
                            onClick={() => handleConfirmRestore(snap)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold cursor-pointer"
                          >
                            {restoring ? 'Restoring...' : 'Confirm Restore'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingRestoreId(null)}
                            className="px-2 py-1 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded text-xs cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPendingRestoreId(snap.id)}
                            aria-label={`Restore backup ${snap.label}`}
                            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restore</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadBackupSnapshot(snap)}
                            aria-label={`Download backup ${snap.label}`}
                            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>JSON</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteBackupSnapshot(snap.id)}
                            aria-label={`Delete backup ${snap.label}`}
                            className="px-2 py-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/50 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 rounded text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SECTION 2: FACTORY RESET (DANGER ZONE) */}
      <form
        onSubmit={handleFactoryResetSubmit}
        className="p-6 rounded-xl bg-white dark:bg-[#1E293B] border-2 border-red-300 dark:border-red-900/80 shadow-xs space-y-5"
      >
        <div className="flex items-start gap-3 pb-4 border-b border-red-200 dark:border-red-900/60">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-display font-bold text-red-700 dark:text-red-400">
              Full ERP Factory Reset — Erase All Vouchers, Invoices &amp; Operational Records
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              This master operation permanently erases <strong>all Payment Vouchers, GST Tax Invoices, Quotations, Money Receipts, Salary &amp; Payroll Sheets, CRM Leads, Tenders, and Deletion Audit Logs</strong> across local storage and connected Firestore collections. Your Master Admin Chairman account (
              <span className="font-mono text-slate-800 dark:text-slate-200">LUIT-EMP-001</span>) and any backups saved in the <strong>Backup Storage Vault</strong> remain safely intact.
            </p>
          </div>
        </div>

        {/* Pre-Reset Backup & Scope Checkboxes */}
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Pre-Reset Safety Backup &amp; Erasure Scope</span>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={saveBackupBeforeReset}
              onChange={(e) => setSaveBackupBeforeReset(e.target.checked)}
              className="mt-0.5 accent-amber-500"
            />
            <span>
              <strong>Auto-save Backup to Backup Storage Vault before Factory Reset</strong> (Recommended — keeps a 1-click restorable archive safely inside the vault)
            </span>
          </label>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={downloadBackupBeforeReset}
              onChange={(e) => setDownloadBackupBeforeReset(e.target.checked)}
              className="mt-0.5 accent-amber-500"
            />
            <span>
              <strong>Download offline .JSON backup file to this computer before erasing</strong>
            </span>
          </label>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={eraseNonMasterUsers}
              onChange={(e) => setEraseNonMasterUsers(e.target.checked)}
              className="mt-0.5 accent-red-600"
            />
            <span>
              <strong>Also erase all non-master employee accounts</strong> (resets User Directory back to Day-1 with only Admin Chairman Bhargav Barman)
            </span>
          </label>
        </div>

        {/* Mandatory Audit Reason & Confirmation Phrase */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="factory-reset-reason"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Mandatory Audit Reason for Factory Reset *
            </label>
            <input
              id="factory-reset-reason"
              type="text"
              required
              value={resetReason}
              onChange={(e) => setResetReason(e.target.value)}
              placeholder="e.g. Clearing pre-launch entries for fresh FY operations"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="factory-reset-confirm"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Type <span className="font-mono font-bold text-red-600 dark:text-red-400">{FACTORY_RESET_PHRASE}</span> to Unlock *
            </label>
            <input
              id="factory-reset-confirm"
              type="text"
              required
              value={confirmPhrase}
              onChange={(e) => setConfirmPhrase(e.target.value)}
              placeholder={FACTORY_RESET_PHRASE}
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0F172A] border border-red-300 dark:border-red-900/70 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {liveStats.totalOperational} operational record(s) queued for erasure
            {saveBackupBeforeReset ? ' · Auto-backup ENABLED' : ' · Auto-backup DISABLED'}
          </div>
          <button
            type="submit"
            disabled={!resetGuard.allowed || resetting}
            className="px-5 py-2.5 bg-red-600 hover:bg-red-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-display font-bold text-xs rounded-lg flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span>
              {resetting
                ? 'Backing Up & Executing Factory Reset...'
                : saveBackupBeforeReset
                  ? 'Backup & Execute Factory Reset'
                  : 'Execute Factory Reset (Erase Everything)'}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
};
