import React from 'react';
import { ApprovalHistoryEntry, ApprovalStatus } from '../types/erp';
import { getTierStampStatuses, TierStampState } from '../utils/erpEngine';

interface TierStampBadgeStripProps {
  status?: ApprovalStatus;
  currentTier?: number;
  history?: ApprovalHistoryEntry[];
  createdByName?: string;
  customStamps?: TierStampState[];
  onClick?: () => void;
}

/**
 * Compact horizontal signatory & official stamp strip for ledger table rows and workflow queue items.
 * Shows ONLY the official rubber stamp, signed name, and designation for approved tiers (no boxes or tier tags).
 */
export const TierStampBadgeStrip: React.FC<TierStampBadgeStripProps> = ({
  status = 'Pending Manager Review',
  currentTier = 2,
  history = [],
  createdByName,
  customStamps,
  onClick,
}) => {
  const stamps =
    customStamps || getTierStampStatuses(status, currentTier, history, createdByName);
  const approvedStamps = stamps.filter((s) => s.isApproved);

  const Wrapper = onClick ? 'button' : 'div';

  if (approvedStamps.length === 0) {
    return (
      <Wrapper
        {...(onClick
          ? {
              type: 'button' as const,
              onClick,
              title: 'Click to inspect approval workflow',
            }
          : {})}
        className={`mt-1 inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 ${
          onClick ? 'cursor-pointer hover:underline' : ''
        }`}
      >
        <span>Unstamped (Pending Approval)</span>
      </Wrapper>
    );
  }

  return (
    <Wrapper
      {...(onClick
        ? {
            type: 'button' as const,
            onClick,
            title: 'Click to inspect signatory stamp & workflow',
          }
        : {})}
      className={`mt-1.5 flex flex-wrap items-center gap-4 text-left ${
        onClick ? 'cursor-pointer group' : ''
      }`}
    >
      {approvedStamps.map((stamp) => {
        const sigName = stamp.approvedBy || stamp.signatoryName || stamp.roleTier;
        return (
          <div
            key={stamp.tier}
            title={`${sigName} (${stamp.roleTier})`}
            className="relative inline-flex flex-col items-center px-2 pt-3 pb-0.5 select-none"
          >
            {/* Official transparent rubber stamp over the signed name */}
            <img
              src={stamp.stampImageSrc}
              alt={`${stamp.stampLabel} Stamp`}
              className="pointer-events-none select-none absolute -top-0.5 left-1/2 -translate-x-1/2 w-11 h-11 object-contain mix-blend-multiply dark:mix-blend-normal opacity-90 -rotate-6 z-10"
            />
            <div className="relative z-0 text-[11px] font-serif italic font-bold text-slate-900 dark:text-slate-100 leading-tight border-b border-slate-500 dark:border-slate-400 px-1">
              {sigName}
            </div>
            <div className="relative z-0 text-[9px] font-semibold text-slate-600 dark:text-slate-400 leading-tight mt-0.5">
              {stamp.roleTier}
            </div>
          </div>
        );
      })}
    </Wrapper>
  );
};

interface TierStampSealGridProps {
  status: ApprovalStatus;
  currentTier: number;
  history?: ApprovalHistoryEntry[];
  createdByName?: string;
  customStamps?: TierStampState[];
  variant?: 'modal' | 'print';
}

/**
 * Clean Signatory & Official Stamp Block for Printable Documents and Workflow Modal.
 * Renders ONLY the official rubber stamp, signed name, and designation for approved tiers —
 * without any surrounding boxes, tier tags, or header counters.
 */
export const TierStampSealGrid: React.FC<TierStampSealGridProps> = ({
  status,
  currentTier,
  history = [],
  createdByName,
  customStamps,
  variant = 'modal',
}) => {
  const stamps =
    customStamps || getTierStampStatuses(status, currentTier, history, createdByName);
  const approvedStamps = stamps.filter((s) => s.isApproved);
  const isPrint = variant === 'print';

  const stampRotations: Record<number, string> = {
    1: '-rotate-6',
    2: '-rotate-3',
    3: 'rotate-3',
    4: '-rotate-6',
    5: '-rotate-3',
  };

  if (approvedStamps.length === 0) {
    return (
      <div
        className={`py-3 text-right text-xs font-serif italic ${
          isPrint ? 'text-slate-500' : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        Awaiting Authorized Signatory &amp; Official Stamp
      </div>
    );
  }

  return (
    <div className="pt-2">
      <div className="flex flex-wrap items-end justify-end gap-8 sm:gap-12">
        {approvedStamps.map((stamp) => {
          const displayName =
            stamp.approvedBy ||
            stamp.signatoryName ||
            (stamp.tier === 1 && createdByName ? createdByName : stamp.roleTier);
          const rotationClass = stampRotations[stamp.tier] || '-rotate-6';

          return (
            <div
              key={stamp.tier}
              className="relative flex flex-col items-center text-center pt-14 pb-1 px-3 min-w-[140px] select-none"
            >
              {/* Official Rubber Ink Stamp Pressed Directly Over the Signed Name */}
              <img
                src={stamp.stampImageSrc}
                alt={`${stamp.stampLabel} Stamp`}
                className={`pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-24 h-24 object-contain mix-blend-multiply opacity-90 ${rotationClass} z-10`}
              />

              {/* Signed Name */}
              <div
                className={`relative z-0 font-serif italic font-bold text-sm tracking-wide leading-tight ${
                  isPrint ? 'text-slate-900' : 'text-slate-900 dark:text-white'
                }`}
              >
                {displayName}
              </div>

              {/* Signature Underline */}
              <div
                className={`mt-1 border-b w-full ${
                  isPrint ? 'border-slate-800/80' : 'border-slate-700 dark:border-slate-400'
                }`}
              />

              {/* Official Designation */}
              <div
                className={`mt-1 text-xs font-bold leading-tight ${
                  isPrint ? 'text-slate-950' : 'text-slate-800 dark:text-slate-200'
                }`}
              >
                {stamp.roleTier}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
