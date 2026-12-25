import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Sun,
  Moon,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { formatCompanyFooterLine } from '../utils/companyProfile';

export const OFFICIAL_LGIPL_LOGO_SRC =
  '/assets/aistudio/lgipl_logo_cropped.png';

export const LoginGateway: React.FC = () => {
  const { signInWithCredentials, theme, toggleTheme, companyProfile } = useErp();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await signInWithCredentials(identifier, password);
      if (!res.ok) {
        setErrorMsg(res.error || 'Authentication failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 flex flex-col justify-between relative overflow-hidden transition-colors">
      {/* Subtle architectural background grid */}
      <div
        className="pointer-events-none fixed inset-0 opacity-25 dark:opacity-20"
        style={{
          backgroundImage:
            theme === 'dark'
              ? 'radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.16), transparent 55%), linear-gradient(to right, rgba(30, 41, 59, 0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(30, 41, 59, 0.5) 1px, transparent 1px)'
              : 'radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.12), transparent 55%), linear-gradient(to right, rgba(203, 213, 225, 0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(203, 213, 225, 0.45) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
        }}
      />

      {/* PART 1: TOP-CENTER OFFICIAL LGIPL BRANDING HEADER (EMBLEM & METALLIC LOGOTYPE) */}
      <header className="relative z-10 pt-5 pb-4 px-6 border-b-2 border-amber-500/40 dark:border-amber-500/30 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="hidden sm:block w-32" />

          <div className="flex flex-col sm:flex-row items-center justify-center gap-5 text-center sm:text-left">
            {/* Official LGIPL Emblem Asset — Crystal Clear & Centered */}
            <div className="w-20 h-20 rounded-xl border border-amber-500/60 bg-white p-1.5 shadow-md shrink-0 flex items-center justify-center overflow-hidden">
              {!emblemFailed ? (
                <img
                  src={OFFICIAL_LGIPL_LOGO_SRC}
                  alt="Luit Global Industries Private Limited Official Emblem"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemFailed(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-900 text-amber-400 font-display font-bold text-xl">
                  LGIPL
                </div>
              )}
            </div>

            {/* Official Metallic Logotype SVG Lockup */}
            <div className="text-center sm:text-left">
              <svg
                viewBox="0 0 540 54"
                className="h-11 sm:h-12 w-auto mx-auto sm:mx-0"
                role="img"
                aria-label="Luit Global Industries Metallic Logotype"
              >
                <defs>
                  <linearGradient id="lgiplMetallicDark" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#F8FAFC" />
                    <stop offset="35%" stopColor="#CBD5E1" />
                    <stop offset="50%" stopColor="#94A3B8" />
                    <stop offset="70%" stopColor="#F1F5F9" />
                    <stop offset="100%" stopColor="#64748B" />
                  </linearGradient>
                  <linearGradient id="lgiplMetallicLight" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#0F172A" />
                    <stop offset="40%" stopColor="#1E3A8A" />
                    <stop offset="70%" stopColor="#0F172A" />
                    <stop offset="100%" stopColor="#334155" />
                  </linearGradient>
                  <linearGradient id="lgiplGold" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#D97706" />
                    <stop offset="50%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#B45309" />
                  </linearGradient>
                </defs>
                <text
                  x="0"
                  y="30"
                  fill={theme === 'dark' ? 'url(#lgiplMetallicDark)' : 'url(#lgiplMetallicLight)'}
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight="700"
                  fontSize="27"
                  letterSpacing="2.5"
                >
                  LUIT GLOBAL INDUSTRIES
                </text>
                <text
                  x="2"
                  y="49"
                  fill="url(#lgiplGold)"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fontSize="11.5"
                  letterSpacing="4.5"
                >
                  PRIVATE LIMITED · {(companyProfile.cityState || 'Guwahati, Assam').toUpperCase()}
                </text>
              </svg>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 font-mono tabular-nums">
                Corporate Identity Number (CIN): {companyProfile.cin} · Internal ERP &amp; Tally Operations Network
              </p>
            </div>
          </div>

          {/* Theme Switcher Button */}
          <div className="flex justify-end w-auto sm:w-32">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-[#1E293B] dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-700" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* PART 1: CENTERPIECE LOGIN CARD (DEAD-CENTER) */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/80 rounded-xl p-7 shadow-xl dark:shadow-2xl">
          <div className="mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs text-amber-600 dark:text-amber-400 font-mono mb-1.5">
              <span>5-TIER COMMAND HIERARCHY</span>
              <span>ENCRYPTED GATEWAY</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
              LGIPL Internal Enterprise Portal
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Sign in with your assigned LGIPL Employee ID or Executive Email.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/80 text-xs text-red-700 dark:text-red-200 leading-relaxed"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="lgipl-login-identifier"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                User ID / Email
              </label>
              <div className="relative">
                <input
                  id="lgipl-login-identifier"
                  type="text"
                  required
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter your assigned User ID or Email"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lgipl-login-password"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="lgipl-login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your LGIPL password"
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-slate-50 dark:bg-[#0F172A] border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-display font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{submitting ? 'Authenticating Workspace...' : 'Sign In to ERP Workspace'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Strict Governance Notice */}
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A]/80 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-300 font-medium mb-0.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Strict Internal Access Governance</span>
              </div>
              Public self-registration is strictly disabled. All employee login IDs (
              <span className="font-mono text-slate-800 dark:text-slate-300">LUIT-EMP-XXX</span>) and role tiers are
              provisioned exclusively by the Admin Chairman.
            </div>
          </div>
        </div>
      </main>

      {/* PART 1: CORPORATE FOOTER */}
      <footer className="relative z-10 py-4 px-6 border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0F172A] text-center">
        <p className="text-xs text-slate-600 dark:text-slate-400 font-mono leading-relaxed max-w-5xl mx-auto">
          Registered Address: {formatCompanyFooterLine(companyProfile, ' | ')}
        </p>
      </footer>
    </div>
  );
};
