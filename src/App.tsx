/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  Receipt,
  Users,
  CreditCard,
  Target,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Camera,
  DatabaseBackup,
  Building2,
  QrCode,
} from 'lucide-react';
import { ErpProvider, useErp } from './context/ErpContext';
import { ErpModuleTab } from './types/erp';
import { calculateExecutiveMetrics } from './utils/erpEngine';
import { formatCompanyFooterLine } from './utils/companyProfile';
import { LoginGateway, OFFICIAL_LGIPL_LOGO_SRC } from './components/LoginGateway';
import { ExecutiveDashboard } from './components/ExecutiveDashboard';
import { QuotationsModule } from './components/QuotationsModule';
import { InvoicesModule } from './components/InvoicesModule';
import { PayrollModule } from './components/PayrollModule';
import { VouchersReceiptsModule } from './components/VouchersReceiptsModule';
import { CrmTendersModule } from './components/CrmTendersModule';
import { EmployeeQrScannerModule } from './components/EmployeeQrScannerModule';
import { UserManagementModule } from './components/UserManagementModule';
import { SystemBackupResetModule } from './components/SystemBackupResetModule';
import { CompanySettingsModule } from './components/CompanySettingsModule';
import { ProfilePhotoModal } from './components/ProfilePhotoModal';

const NAV_ITEMS: {
  id: ErpModuleTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}[] = [
  { id: 'dashboard', label: 'Executive Dashboard', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { id: 'quotations', label: 'Quotations Module', shortLabel: 'Quotations', icon: FileText },
  { id: 'invoices', label: 'GST Tax Invoices', shortLabel: 'GST Invoices', icon: Receipt },
  { id: 'vouchers_receipts', label: 'Vouchers & Receipts', shortLabel: 'Vouchers', icon: CreditCard },
  { id: 'payroll', label: 'Salary & Payroll', shortLabel: 'Payroll', icon: Users },
  { id: 'crm_tenders', label: 'CRM & Tender Tracker', shortLabel: 'Tenders & CRM', icon: Target },
  {
    id: 'employee_qr',
    label: 'ID & Visiting Cards',
    shortLabel: 'ID & Visiting',
    icon: QrCode,
  },
  {
    id: 'user_management',
    label: 'User Management',
    shortLabel: 'Users (Admin)',
    icon: ShieldCheck,
    adminOnly: true,
  },
  {
    id: 'company_settings',
    label: 'Company Settings',
    shortLabel: 'Company',
    icon: Building2,
    adminOnly: true,
  },
  {
    id: 'system_backup_reset',
    label: 'Backup & Factory Reset',
    shortLabel: 'Backup & Reset',
    icon: DatabaseBackup,
    adminOnly: true,
  },
];

const ErpWorkspaceShell: React.FC = () => {
  const {
    currentUser,
    theme,
    toggleTheme,
    activeTab,
    setActiveTab,
    signOut,
    quotations,
    invoices,
    vouchers,
    receipts,
    payroll,
    crmLeads,
    tenders,
    companyProfile,
  } = useErp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const metrics = useMemo(
    () =>
      calculateExecutiveMetrics({
        quotations,
        invoices,
        vouchers,
        receipts,
        payroll,
        crmLeads,
        tenders,
      }),
    [quotations, invoices, vouchers, receipts, payroll, crmLeads, tenders]
  );

  // If unauthenticated, strictly render the LGIPL Login Gateway at root URL
  if (!currentUser) {
    return <LoginGateway />;
  }

  const isChairman = currentUser.roleTier === 'Admin Chairman';
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || isChairman);
  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const userInitials = currentUser.fullName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row transition-colors">
      {/* LEFT SIDEBAR NAVIGATION (256px on Desktop) */}
      <aside className="no-print lg:w-64 bg-white dark:bg-[#0F172A] border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 shrink-0 flex flex-col justify-between">
        <div>
          {/* Sidebar Brand Identity */}
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-lg border border-amber-500/60 bg-white p-1 overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
                {!emblemFailed ? (
                  <img
                    src={OFFICIAL_LGIPL_LOGO_SRC}
                    alt="LGIPL Official Logo"
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemFailed(true)}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs font-display font-bold text-amber-600">LGI</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-display font-bold text-slate-900 dark:text-white truncate">
                  {companyProfile.shortName || 'LUIT GLOBAL ERP'}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {companyProfile.cityState || 'Guwahati, Assam'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-lg"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>

          {/* Navigation Links */}
          <nav
            aria-label="ERP Modules Navigation"
            className={`${
              mobileMenuOpen ? 'block' : 'hidden'
            } lg:block p-3 space-y-1`}
          >
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-amber-50 dark:bg-[#1E293B] text-amber-700 dark:text-amber-400 font-semibold border border-amber-300/80 dark:border-slate-700/80'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </div>
                  {item.id === 'dashboard' && metrics.pendingApprovalCount > 0 && (
                    <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300">
                      {metrics.pendingApprovalCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Corporate Identity Footer */}
        <div className="hidden lg:block p-4 m-3 rounded-lg bg-slate-50 dark:bg-[#1E293B]/60 border border-slate-200 dark:border-slate-800/80 text-[11px] text-slate-600 dark:text-slate-400 space-y-1 font-mono">
          <div className="text-slate-900 dark:text-slate-200 font-sans font-semibold break-words">
            {companyProfile.companyName}
          </div>
          <div className="break-all">CIN: {companyProfile.cin}</div>
          <div className="break-all">GSTIN: {companyProfile.gstin}</div>
          <div className="break-words">{companyProfile.registeredAddress}</div>
          <div className="text-emerald-700 dark:text-emerald-400 pt-1">
            5-Tier Line of Command Active
          </div>
        </div>
      </aside>

      {/* RIGHT MAIN WORKSPACE VIEWPORT */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* PART 6: PERSISTENT HEADER */}
        <header className="no-print px-6 py-3.5 bg-white dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          {/* Left Zone: Breadcrumb */}
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span className="font-mono text-slate-500">LGIPL ERP</span>
            <span aria-hidden="true">/</span>
            <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
              {currentNavMeta.label}
            </span>
          </div>

          {/* Center/Right Zone: Active User Identity, Individual Profile Photo Upload, Theme Toggle, and Sign Out */}
          <div className="flex flex-wrap items-center gap-4">
            {/* Pending Approvals Indicator */}
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="text-xs font-mono text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              Pending Approvals:{' '}
              <strong className="text-amber-600 dark:text-amber-400 tabular-nums">
                {metrics.pendingApprovalCount}
              </strong>
            </button>

            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">
              |
            </span>

            {/* Dark / Light Theme Switcher */}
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

            {/* Active Executive / Employee Profile */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                aria-label="Edit personal profile and photo"
                title="Click to edit your profile, photo, email, and phone number"
                className="relative w-9 h-9 rounded-full border border-amber-500/60 bg-slate-100 dark:bg-[#1E293B] hover:border-amber-500 overflow-hidden shrink-0 flex items-center justify-center cursor-pointer group"
              >
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400">
                    {userInitials}
                  </span>
                )}
                <span className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="w-3.5 h-3.5 text-white" />
                </span>
              </button>

              <div className="text-xs leading-tight">
                <div className="font-semibold text-slate-900 dark:text-white whitespace-nowrap flex items-center gap-1.5">
                  <span>{currentUser.fullName}</span>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                    ·
                  </span>
                  <span className="font-mono text-amber-600 dark:text-amber-400">
                    {currentUser.employeeCode}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap flex items-center gap-1.5">
                  <span>{currentUser.designation}</span>
                  <span aria-hidden="true" className="text-slate-400 dark:text-slate-600">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => setProfileModalOpen(true)}
                    className="text-amber-600 dark:text-amber-400 hover:underline font-medium cursor-pointer"
                  >
                    Edit Profile
                  </button>
                </div>
              </div>
            </div>

            {/* Secure Sign Out Button */}
            <button
              type="button"
              onClick={signOut}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-red-50 dark:bg-slate-800 dark:hover:bg-red-950/80 border border-slate-300 hover:border-red-300 dark:border-slate-700 dark:hover:border-red-800 text-xs font-medium text-slate-700 hover:text-red-700 dark:text-slate-200 dark:hover:text-red-200 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && <ExecutiveDashboard />}
          {activeTab === 'quotations' && <QuotationsModule />}
          {activeTab === 'invoices' && <InvoicesModule />}
          {activeTab === 'payroll' && <PayrollModule />}
          {activeTab === 'vouchers_receipts' && <VouchersReceiptsModule />}
          {activeTab === 'crm_tenders' && <CrmTendersModule />}
          {activeTab === 'employee_qr' && <EmployeeQrScannerModule />}
          {activeTab === 'user_management' && <UserManagementModule />}
          {activeTab === 'company_settings' && <CompanySettingsModule />}
          {activeTab === 'system_backup_reset' && <SystemBackupResetModule />}
        </main>

        {/* Workspace Footer */}
        <footer className="no-print py-3.5 px-6 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0F172A] text-center text-[11px] font-mono text-slate-500">
          {formatCompanyFooterLine(companyProfile)}
        </footer>
      </div>

      <ProfilePhotoModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErpProvider>
      <ErpWorkspaceShell />
    </ErpProvider>
  );
}
