import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  ShieldAlert,
  X,
  Trash2,
  Send,
} from 'lucide-react';
import { ApprovalHistoryEntry, ApprovalStatus, RoleTierName } from '../types/erp';
import {
  canUserApproveRecord,
  canUserForwardToTopManagement,
  TIER_STAMP_DEFINITIONS,
} from '../utils/erpEngine';
import { ApprovalCollectionKey, useErp } from '../context/ErpContext';
import { TierStampSealGrid } from './TierStampVisuals';
import { ActionReasonModal } from './ActionReasonModal';

interface ApprovalWorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
  collectionKey: ApprovalCollectionKey;
  recordId: string;
  recordCode: string;
  recordTitle: string;
  currentStatus: ApprovalStatus;
  currentTier: number;
  history: ApprovalHistoryEntry[];
  createdByName?: string;
  isForwardedToTopManagement?: boolean;
  forwardedByRole?: RoleTierName;
  forwardedByName?: string;
}

export const ApprovalWorkflowModal: React.FC<ApprovalWorkflowModalProps> = ({
  isOpen,
  onClose,
  collectionKey,
  recordId,
  recordCode,
  recordTitle,
  currentStatus,
  currentTier,
  history,
  createdByName,
  isForwardedToTopManagement,
  forwardedByRole,
  forwardedByName,
}) => {
  const { currentUser, processApprovalAction, deleteRecord } = useErp();
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDeleteReasonModal, setShowDeleteReasonModal] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showDeleteReasonModal) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, showDeleteReasonModal]);

  if (!isOpen || !currentUser) return null;

  const canApprove = canUserApproveRecord(
    currentUser.roleTier,
    currentStatus,
    currentUser.roleTierNumber
  );
  const canForward = canUserForwardToTopManagement(
    currentUser.roleTier,
    currentStatus,
    isForwardedToTopManagement,
    currentUser.roleTierNumber
  );
  const isChairman = currentUser.roleTier === 'Admin Chairman';
  const isTerminal =
    currentStatus === 'FINAL APPROVED & ACTIVE' || currentStatus === 'REJECTED';

  const handleAction = async (
    action: 'APPROVED' | 'REJECTED' | 'OVERRIDE_APPROVED' | 'FORWARDED_TO_BOARD_CHAIRMAN'
  ) => {
    setError(null);
    if (action === 'REJECTED' && !remarks.trim()) {
      setError(
        'Rejection reason is mandatory. You cannot reject this entry without entering a reason below.'
      );
      return;
    }

    setBusy(true);
    try {
      await processApprovalAction(
        collectionKey,
        recordId,
        action,
        remarks.trim() ||
          (action === 'FORWARDED_TO_BOARD_CHAIRMAN'
            ? `Special case forwarded by ${currentUser.roleTier} (${currentUser.fullName}) seeking Board & Chairman approval`
            : action === 'OVERRIDE_APPROVED'
            ? 'Executive Chairman Master Override Approval'
            : `Approved by ${currentUser.fullName} (${currentUser.roleTier})`)
      );
      setRemarks('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        {/* Sticky Top Header */}
        <div className="shrink-0 px-5 py-3.5 bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-mono text-amber-600 dark:text-amber-400 font-semibold">
              APPROVAL &amp; AUDIT TRAIL · {recordCode}
            </div>
            <h2
              id="approval-modal-title"
              className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white truncate"
            >
              {recordTitle}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowDeleteReasonModal(true)}
              className="px-3 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/60 dark:hover:bg-red-900/80 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 text-xs font-medium rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Record</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close approval modal"
              className="px-3 py-1.5 bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Current Status & Routing Mode Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                Current Document Status
              </span>
              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                <span
                  className={`text-sm font-mono font-semibold ${
                    currentStatus === 'FINAL APPROVED & ACTIVE'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : currentStatus === 'REJECTED'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {currentStatus}
                </span>
                {isForwardedToTopManagement ||
                currentStatus === 'Pending Board Review' ||
                currentStatus === 'Pending Chairman Review' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[11px] font-mono font-semibold">
                    <Send className="w-3 h-3" />
                    <span>
                      Special Case Forwarded by {forwardedByRole || 'MD / Director'}
                      {forwardedByName ? ` (${forwardedByName})` : ''} for Board &amp; Chairman Approval
                    </span>
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Normal Operation (Direct Approval Active — Forward to Board/Chairman Optional)
                  </span>
                )}
              </div>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                Your Active Designation
              </span>
              <span className="text-xs font-mono text-slate-800 dark:text-slate-200">
                {currentUser.fullName} · {currentUser.roleTier}
              </span>
            </div>
          </div>

          {/* Signatory & Official Rubber Stamp Block (Only Stamp, Signed Name, and Designation) */}
          <div className="p-4 rounded-lg bg-white text-slate-900 border border-slate-200">
            <TierStampSealGrid
              status={currentStatus}
              currentTier={currentTier}
              history={history}
              createdByName={createdByName}
              variant="modal"
            />
          </div>

          {/* Audit Trail History */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Audit Trail ({history.length} {history.length === 1 ? 'entry' : 'entries'})
            </h3>
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {history.map((h, idx) => {
                const stampForEntry =
                  (h.action === 'APPROVED' ||
                    h.action === 'OVERRIDE_APPROVED' ||
                    h.action === 'FORWARDED_TO_BOARD_CHAIRMAN') &&
                  TIER_STAMP_DEFINITIONS.find((d) => d.tier === h.tier);

                return (
                  <div
                    key={`${h.timestamp}-${idx}`}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A]/90 border border-slate-200 dark:border-slate-800/90 text-xs flex items-start justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      {stampForEntry && (
                        <div className="relative w-12 h-10 shrink-0 flex items-center justify-center">
                          <img
                            src={stampForEntry.stampImageSrc}
                            alt={stampForEntry.stampLabel}
                            className="w-10 h-10 object-contain mix-blend-multiply dark:mix-blend-normal -rotate-6"
                          />
                        </div>
                      )}
                      <div>
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {h.userName} ({h.tierLabel})
                          <span aria-hidden="true" className="mx-1.5 text-slate-400 dark:text-slate-600">
                            ·
                          </span>
                          <span
                            className={
                              h.action === 'REJECTED'
                                ? 'text-red-600 dark:text-red-400 font-mono'
                                : h.action === 'FORWARDED_TO_BOARD_CHAIRMAN'
                                ? 'text-amber-600 dark:text-amber-400 font-mono'
                                : 'text-emerald-600 dark:text-emerald-400 font-mono'
                            }
                          >
                            {h.action === 'FORWARDED_TO_BOARD_CHAIRMAN'
                              ? 'FORWARDED TO BOARD & CHAIRMAN'
                              : h.action}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 mt-0.5">{h.remarks}</p>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
                      {new Date(h.timestamp).toLocaleString('en-IN', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-200"
            >
              {error}
            </div>
          )}

          {/* Action Controls if Not Terminal */}
          {!isTerminal && (canApprove || canForward || isChairman) && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div>
                <label
                  htmlFor="approval-remarks-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Official Sign-Off Remarks / Forwarding Note / Mandatory Rejection Reason *
                </label>
                <input
                  id="approval-remarks-input"
                  type="text"
                  value={remarks}
                  onChange={(e) => {
                    setRemarks(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter note (Mandatory if rejecting this entry)..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {canApprove && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction('REJECTED')}
                    className="px-3.5 py-2 bg-red-50 hover:bg-red-100 dark:bg-red-950/80 dark:hover:bg-red-900 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-200 text-xs font-medium rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Reject (Reason Required)</span>
                  </button>
                )}

                {canForward && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction('FORWARDED_TO_BOARD_CHAIRMAN')}
                    className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Forward to Board / Chairman (Special Case)</span>
                  </button>
                )}

                {canApprove && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction('APPROVED')}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {currentStatus === 'Pending Board Review' ||
                      currentStatus === 'Pending Chairman Review'
                        ? 'Grant Board / Chairman Final Approval'
                        : 'Approve & Finalize'}
                    </span>
                  </button>
                )}

                {isChairman && currentStatus !== 'Pending Chairman Review' && !canApprove && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleAction('OVERRIDE_APPROVED')}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-display font-bold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>Chairman Final Approve</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Close Bar */}
        <div className="shrink-0 px-5 py-2.5 bg-slate-50 dark:bg-[#0F172A] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-[11px] font-mono text-slate-500">
            Press ESC or click outside to close
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-lg cursor-pointer"
          >
            Close Window
          </button>
        </div>
      </div>

      <ActionReasonModal
        isOpen={showDeleteReasonModal}
        mode="DELETE"
        recordCode={recordCode}
        recordTitle={recordTitle}
        onClose={() => setShowDeleteReasonModal(false)}
        onConfirm={async (reason) => {
          await deleteRecord(collectionKey, recordId, reason);
          onClose();
        }}
      />
    </div>
  );
};
