import React, { useState } from 'react';
import { AlertTriangle, Trash2, XCircle, X } from 'lucide-react';

export interface ActionReasonModalProps {
  isOpen: boolean;
  mode: 'DELETE' | 'REJECT';
  recordCode: string;
  recordTitle: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

/**
 * Mandatory Reason Modal for Rejecting or Deleting any ERP record.
 * Strictly blocks submission unless a non-empty reason is entered.
 */
export const ActionReasonModal: React.FC<ActionReasonModalProps> = ({
  isOpen,
  mode,
  recordCode,
  recordTitle,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const isDelete = mode === 'DELETE';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = reason.trim();
    if (!trimmed) {
      setError(
        isDelete
          ? 'Deletion reason is mandatory. Without a valid reason, this record cannot be deleted.'
          : 'Rejection reason is mandatory. Without a valid reason, this record cannot be rejected.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm(trimmed);
      setReason('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-reason-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900/60 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <div>
              <div className="text-[11px] font-mono font-bold uppercase text-red-700 dark:text-red-300">
                {isDelete ? 'MANDATORY DELETION AUDIT REASON' : 'MANDATORY REJECTION AUDIT REASON'}
              </div>
              <h2
                id="action-reason-modal-title"
                className="text-sm font-display font-bold text-slate-900 dark:text-white"
              >
                {isDelete ? `Delete Record ${recordCode}` : `Reject Record ${recordCode}`}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs">
            <div className="font-mono font-semibold text-amber-600 dark:text-amber-400">
              {recordCode}
            </div>
            <div className="text-slate-800 dark:text-slate-200 font-medium mt-0.5">
              {recordTitle}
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

          <div>
            <label
              htmlFor="mandatory-action-reason-input"
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
            >
              {isDelete
                ? 'Reason for Deleting Record (Required — Cannot Delete Without Reason) *'
                : 'Reason for Rejecting Entry (Required — Cannot Reject Without Reason) *'}
            </label>
            <textarea
              id="mandatory-action-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                isDelete
                  ? 'Enter mandatory audit reason for deleting this record (e.g., Duplicate entry, revised client scope)...'
                  : 'Enter mandatory audit reason for rejecting this entry (e.g., Incorrect HSN rate, quantity discrepancy)...'
              }
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-red-500"
            />
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1">
              Strict LGIPL Governance: Without a reason, {isDelete ? 'deletion' : 'rejection'} is blocked.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              {isDelete ? (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Deleting...' : 'Confirm Delete with Reason'}</span>
                </>
              ) : (
                <>
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Rejecting...' : 'Confirm Reject with Reason'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
