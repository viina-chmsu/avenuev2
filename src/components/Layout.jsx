import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  FileSpreadsheet,
  CalendarDays,
  ClipboardCheck,
  PlusCircle,
  ListChecks,
  ShieldCheck,
  LogOut,
  Building2,
  ChevronDown,
  Menu,
  X,
  Lock,
  KeyRound,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiFetch } from '../api.js';
import {
  ROLES,
  ANALYTICS_ROLES,
  REVIEWER_ROLES,
  RESERVATION_CREATOR_ROLES,
  BUSINESS_RULES,
} from '../../shared/constants.js';

export default function Layout({ children }) {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Change password modal (especially for initial System Admin with must_change_password = true)
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  if (!user) return null;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    setPwSaving(true);
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwSuccess(res.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      await refreshUser();
      setTimeout(() => {
        setChangePwOpen(false);
        setPwSuccess('');
      }, 1000);
    } catch (err) {
      setPwError(err.message);
    } finally {
      setPwSaving(false);
    }
  };

  const navItems = [];

  if (ANALYTICS_ROLES.includes(user.role)) {
    navItems.push({
      to: '/analytics',
      label: 'Analytics Dashboard',
      icon: BarChart3,
      badge: 'V2',
    });
    navItems.push({
      to: '/reports',
      label: 'Reports & Export',
      icon: FileSpreadsheet,
    });
  }

  navItems.push({
    to: '/venue-usage',
    label: 'Venue Usage Calendar',
    icon: CalendarDays,
  });

  if (RESERVATION_CREATOR_ROLES.includes(user.role)) {
    navItems.push({
      to: '/reservations/new',
      label: 'New Reservation',
      icon: PlusCircle,
    });
    navItems.push({
      to: '/reservations/my',
      label: user.role === ROLES.RSO_OFFICER ? 'My Requests' : 'RSO Requests List',
      icon: ListChecks,
    });
  }

  if (REVIEWER_ROLES.includes(user.role)) {
    navItems.push({
      to: '/reservations/queue',
      label: 'Approval Queue',
      icon: ClipboardCheck,
    });
  }

  if (user.role === ROLES.SYSTEM_ADMIN) {
    navItems.push({
      to: '/access-control',
      label: 'Access Control',
      icon: ShieldCheck,
    });
  }

  const roleBadgeColor =
    {
      [ROLES.RSO_OFFICER]: 'bg-sky-100 text-sky-800 border-sky-200',
      [ROLES.OSA_STAFF]: 'bg-adamson-100 text-adamson-800 border-adamson-200',
      [ROLES.PFGSO_STAFF]: 'bg-indigo-100 text-indigo-800 border-indigo-200',
      [ROLES.UNIVERSITY_ADMIN]: 'bg-amber-100 text-amber-800 border-amber-200',
      [ROLES.SYSTEM_ADMIN]: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    }[user.role] || 'bg-slate-100 text-slate-800';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 h-16 bg-adamson-700 text-white shadow-md flex items-center justify-between px-4 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
            className="lg:hidden p-2 rounded-lg hover:bg-adamson-800 transition-colors"
            aria-label="Toggle Menu"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shadow-inner">
              <Building2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold tracking-tight text-lg leading-none">
                  A-VENUE V2
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-adamson-950">
                  Adamson University
                </span>
              </div>
              <p className="text-xs text-adamson-100 hidden sm:block mt-0.5">
                Online Venue Reservation, Descriptive Analytics &amp; Reporting System
              </p>
            </div>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileMenuOpen(!profileMenuOpen)}
            className="flex items-center gap-3 bg-adamson-800/80 hover:bg-adamson-800 border border-adamson-600 rounded-xl px-3.5 py-2 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-white text-adamson-700 font-bold text-sm flex items-center justify-center">
              {(user.name || 'U')
                .trim()
                .split(/\s+/)
                .map((n) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="text-left hidden sm:block">
              <p className="text-sm font-semibold leading-tight text-white">{user.name}</p>
              <p className="text-xs text-adamson-200 leading-tight">{user.role}</p>
            </div>
            <ChevronDown className="w-4 h-4 text-adamson-200" />
          </button>

          {profileMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setProfileMenuOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 mt-2 w-64 bg-white text-slate-800 rounded-xl shadow-xl border border-slate-200 py-2 z-50">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-sm font-bold text-slate-900">{user.name}</p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${roleBadgeColor}`}
                  >
                    {user.role}
                  </span>
                  {user.rso_name && (
                    <span className="text-[11px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md truncate max-w-full">
                      {user.rso_name}
                    </span>
                  )}
                </div>
              </div>
              {user.role === ROLES.UNIVERSITY_ADMIN && (
                <div className="px-4 py-2 bg-amber-50/70 border-b border-amber-100 flex items-center gap-2 text-[11px] text-amber-800">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>RA 10173 Privacy Mode: Aggregated View Only</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setChangePwOpen(true);
                }}
                className="w-full px-4 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
              >
                <KeyRound className="w-4 h-4 text-adamson-700" />
                Change Password
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-4 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out of A-VENUE V2
              </button>
              </div>
            </>
          )}
        </div>
      </header>

      <div className="flex-1 flex">
        {mobileNavOpen && (
          <div
            className="fixed inset-0 top-16 z-30 bg-slate-900/40 lg:hidden"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          className={`${
            mobileNavOpen ? 'fixed inset-y-0 left-0 top-16 z-40 flex' : 'hidden'
          } lg:flex w-64 bg-white border-r border-slate-200 shrink-0 flex-col justify-between`}
        >
          <div className="p-4">
            <div className="px-3 py-2 mb-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Navigation ({user.role})
              </p>
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileNavOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-adamson-700 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`
                    }
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-adamson-950">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-slate-100 bg-slate-50/70">
            <div className="rounded-xl bg-adamson-50 border border-adamson-100 p-3">
              <p className="text-xs font-bold text-adamson-900">Adamson University</p>
              <p className="text-[11px] text-adamson-700 mt-0.5">
                OSA &amp; PFGSO Integrated Venue Management
              </p>
              <p className="text-[10px] text-slate-500 mt-1.5">
                Compliant with RA 10173 (Data Privacy Act of 2012)
              </p>
            </div>
          </div>
        </aside>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto overflow-x-hidden">
          {user.must_change_password && (
            <div className="mb-5 bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-sm">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Action Recommended: Update Initial Password</p>
                  <p className="text-amber-800 mt-0.5">
                    This account was bootstrapped with an initial environment password. Please change your password for security.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChangePwOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0"
              >
                Change Password Now
              </button>
            </div>
          )}

          {children}
        </main>
      </div>

      {changePwOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-adamson-700 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <KeyRound className="w-4 h-4" />
                Change Account Password
              </h3>
              <button
                type="button"
                onClick={() => setChangePwOpen(false)}
                className="p-1 rounded-lg hover:bg-adamson-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-5 space-y-4">
              {pwError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {pwError}
                </div>
              )}
              {pwSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  {pwSuccess}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  New Password (min {BUSINESS_RULES.MIN_PASSWORD_LENGTH} characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={BUSINESS_RULES.MIN_PASSWORD_LENGTH}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setChangePwOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold"
                >
                  {pwSaving ? 'Saving...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
