import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ShieldCheck,
  Users,
  Building2,
  UserPlus,
  Plus,
  CheckCircle2,
  History,
  Lock,
  GraduationCap,
  Package,
  Pencil,
  Trash2,
  KeyRound,
  Power,
  X,
  AlertTriangle,
} from 'lucide-react';
import { apiFetch } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  ROLES,
  ALL_ROLES,
  RSO_TYPES,
  ALL_RSO_TYPES,
  PERMISSION_LABELS,
  BUSINESS_RULES,
} from '../../shared/constants.js';

export default function AccessControlPage() {
  const { user: currentUser, refreshUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'users';

  const [users, setUsers] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [venues, setVenues] = useState([]);
  const [rsos, setRsos] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Create forms
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: '',
    role: ROLES.OSA_STAFF,
    rsoId: '',
  });
  const [newRso, setNewRso] = useState({ name: '', type: RSO_TYPES.ACADEMIC });
  const [newVenue, setNewVenue] = useState({ name: '', capacity: 250 });
  const [newEquipment, setNewEquipment] = useState({ name: '' });

  // Edit & Password Reset modals
  const [editUserModal, setEditUserModal] = useState(null);
  const [resetPwModal, setResetPwModal] = useState(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [editRsoModal, setEditRsoModal] = useState(null);
  const [editVenueModal, setEditVenueModal] = useState(null);
  const [editEqModal, setEditEqModal] = useState(null);

  const showToast = (msg) => {
    setToast(msg);
    setError('');
    setTimeout(() => setToast(''), 4000);
  };

  const loadAdminOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/overview');
      setUsers(res.users || []);
      setPermissions(res.permissions || []);
      setVenues(res.venues || []);
      setRsos(res.rsos || []);
      setEquipment(res.equipment || []);
      setAuditLogs(res.auditLogs || []);

      const activeRsos = (res.rsos || []).filter((r) => r.isActive);
      if (activeRsos.length > 0) {
        setNewUser((prev) => (prev.rsoId ? prev : { ...prev, rsoId: String(activeRsos[0].id) }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminOverview();
  }, [loadAdminOverview]);

  const setTab = (tabName) => {
    setSearchParams({ tab: tabName });
    setError('');
  };

  // ---------------------------------------------------------------------------
  // 1. USER HANDLERS
  // ---------------------------------------------------------------------------
  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNewUser({
        name: '',
        email: '',
        password: '',
        role: ROLES.OSA_STAFF,
        rsoId: String(rsos[0]?.id || ''),
      });
      showToast('User account created with bcrypt-hashed password.');
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editUserModal) return;
    setError('');
    try {
      await apiFetch(`/api/admin/users/${editUserModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editUserModal.name,
          email: editUserModal.email,
          role: editUserModal.role,
          rsoId: editUserModal.role === ROLES.RSO_OFFICER ? editUserModal.rsoId : null,
          isActive: editUserModal.isActive,
        }),
      });
      setEditUserModal(null);
      showToast('User account updated.');
      await loadAdminOverview();
      await refreshUser();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleUserActive = async (u) => {
    setError('');
    try {
      await apiFetch(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      showToast(`${u.isActive ? 'Deactivated' : 'Activated'} user "${u.name}".`);
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetPwModal) return;
    setError('');
    try {
      const res = await apiFetch(`/api/admin/users/${resetPwModal.id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ newPassword: resetPwValue }),
      });
      setResetPwModal(null);
      setResetPwValue('');
      showToast(res.message);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteUser = async (u) => {
    setError('');
    try {
      const res = await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' });
      showToast(res.message);
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  // ---------------------------------------------------------------------------
  // 2. RSO HANDLERS
  // ---------------------------------------------------------------------------
  const handleCreateRso = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/admin/rsos', {
        method: 'POST',
        body: JSON.stringify(newRso),
      });
      setNewRso({ name: '', type: RSO_TYPES.ACADEMIC });
      showToast('Recognized Student Organization (RSO) added.');
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveEditRso = async (e) => {
    e.preventDefault();
    if (!editRsoModal) return;
    setError('');
    try {
      await apiFetch(`/api/admin/rsos/${editRsoModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editRsoModal.name,
          type: editRsoModal.type,
          isActive: editRsoModal.isActive,
        }),
      });
      setEditRsoModal(null);
      showToast('RSO updated successfully.');
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleRsoActive = async (r) => {
    setError('');
    try {
      await apiFetch(`/api/admin/rsos/${r.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !r.isActive }),
      });
      showToast(`${r.isActive ? 'Deactivated' : 'Activated'} RSO "${r.name}".`);
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRso = async (r) => {
    setError('');
    try {
      const res = await apiFetch(`/api/admin/rsos/${r.id}`, { method: 'DELETE' });
      showToast(res.message);
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  // ---------------------------------------------------------------------------
  // 3. VENUE HANDLERS
  // ---------------------------------------------------------------------------
  const handleCreateVenue = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/admin/venues', {
        method: 'POST',
        body: JSON.stringify(newVenue),
      });
      setNewVenue({ name: '', capacity: 250 });
      showToast('Campus venue added.');
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveEditVenue = async (e) => {
    e.preventDefault();
    if (!editVenueModal) return;
    setError('');
    try {
      await apiFetch(`/api/admin/venues/${editVenueModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editVenueModal.name,
          capacity: Number(editVenueModal.capacity),
          isAvailable: editVenueModal.isAvailable,
        }),
      });
      setEditVenueModal(null);
      showToast('Venue updated.');
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleVenueAvail = async (v) => {
    setError('');
    try {
      await apiFetch(`/api/admin/venues/${v.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !v.isAvailable }),
      });
      showToast(`Marked "${v.name}" as ${!v.isAvailable ? 'Available' : 'Unavailable (Maintenance)'}.`);
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteVenue = async (v) => {
    setError('');
    try {
      const res = await apiFetch(`/api/admin/venues/${v.id}`, { method: 'DELETE' });
      showToast(res.message);
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  // ---------------------------------------------------------------------------
  // 4. EQUIPMENT HANDLERS
  // ---------------------------------------------------------------------------
  const handleCreateEquipment = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/admin/equipment', {
        method: 'POST',
        body: JSON.stringify(newEquipment),
      });
      setNewEquipment({ name: '' });
      showToast('PFGSO equipment item added.');
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSaveEditEquipment = async (e) => {
    e.preventDefault();
    if (!editEqModal) return;
    setError('');
    try {
      await apiFetch(`/api/admin/equipment/${editEqModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editEqModal.name,
          isActive: editEqModal.isActive,
        }),
      });
      setEditEqModal(null);
      showToast('Equipment item updated.');
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleEquipmentActive = async (eq) => {
    setError('');
    try {
      await apiFetch(`/api/admin/equipment/${eq.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !eq.isActive }),
      });
      showToast(`${eq.isActive ? 'Deactivated' : 'Activated'} "${eq.name}".`);
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteEquipment = async (eq) => {
    setError('');
    try {
      const res = await apiFetch(`/api/admin/equipment/${eq.id}`, { method: 'DELETE' });
      showToast(res.message);
      await loadAdminOverview();
    } catch (err) {
      setError(err.message);
    }
  };

  // ---------------------------------------------------------------------------
  // 5. RBAC PERMISSION MATRIX HANDLER
  // ---------------------------------------------------------------------------
  const handleTogglePermission = async (role, permissionKey, currentEnabled) => {
    setError('');
    try {
      await apiFetch('/api/admin/permissions', {
        method: 'PATCH',
        body: JSON.stringify({
          role,
          permissionKey,
          enabled: !currentEnabled,
        }),
      });
      showToast(`Updated ${permissionKey} permission for ${role}.`);
      await loadAdminOverview();
      await refreshUser();
    } catch (err) {
      setError(err.message);
    }
  };

  const permMap = {};
  for (const p of permissions) {
    permMap[`${p.role}_${p.permissionKey}`] = p.enabled;
  }

  const tabs = [
    { id: 'users', label: 'Users & Staff', icon: Users, count: users.length },
    { id: 'rsos', label: 'RSOs', icon: GraduationCap, count: rsos.length },
    { id: 'venues', label: 'Campus Venues', icon: Building2, count: venues.length },
    { id: 'equipment', label: 'PFGSO Equipment', icon: Package, count: equipment.length },
    { id: 'rbac', label: 'RBAC Permissions & Audit', icon: Lock },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-adamson-700" />
            Access Control &amp; Institutional Setup
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage users, RSOs, campus venues, equipment, RBAC permissions, and audit logs. Items with existing reservations are protected against deletion and can be deactivated instead.
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-xs flex flex-wrap gap-1.5">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isCurrent = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                isCurrent
                  ? 'bg-adamson-700 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] ${
                    isCurrent ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-3.5 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-3.5 text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: USERS MANAGEMENT */}
      {/* ===================================================================== */}
      {activeTab === 'users' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-adamson-700" />
                  Registered System Accounts
                </h2>
                <p className="text-xs text-slate-500">
                  Create OSA, PFGSO, University Admin, and RSO Officer accounts; reset passwords; or deactivate accounts with reservations
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {users.length} Account(s)
              </span>
            </div>

            {loading ? (
              <div className="p-6 space-y-2 animate-pulse">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-12 bg-slate-100 rounded-xl" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">User &amp; Email</th>
                      <th className="py-3 px-3">Role &amp; RSO</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{u.name}</p>
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </td>
                        <td className="py-3 px-3">
                          <span className="inline-block text-xs font-bold text-adamson-800 bg-adamson-50 border border-adamson-200 px-2.5 py-0.5 rounded-full">
                            {u.role}
                          </span>
                          {u.rsoName && (
                            <span className="block text-[11px] text-slate-500 mt-1 truncate max-w-[180px]">
                              RSO: {u.rsoName}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              u.isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {u.isActive ? 'Active' : 'Deactivated'}
                          </span>
                          {u.reservationCount > 0 && (
                            <span className="block text-[10px] text-slate-400 mt-0.5">
                              {u.reservationCount} linked req(s)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Edit User Role / RSO"
                              onClick={() =>
                                setEditUserModal({
                                  id: u.id,
                                  name: u.name,
                                  email: u.email,
                                  role: u.role,
                                  rsoId: u.rsoId ? String(u.rsoId) : String(rsos[0]?.id || ''),
                                  isActive: u.isActive,
                                })
                              }
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-adamson-700"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title="Reset Password"
                              onClick={() => {
                                setResetPwModal(u);
                                setResetPwValue('');
                              }}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-amber-700"
                            >
                              <KeyRound className="w-4 h-4" />
                            </button>
                            {u.id !== currentUser?.id && (
                              <>
                                <button
                                  type="button"
                                  title={u.isActive ? 'Deactivate User' : 'Activate User'}
                                  onClick={() => handleToggleUserActive(u)}
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-indigo-700"
                                >
                                  <Power className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title={
                                    u.reservationCount > 0
                                      ? 'Has reservations (click to see deactivation notice)'
                                      : 'Delete User'
                                  }
                                  onClick={() => handleDeleteUser(u)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Create User Card */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <UserPlus className="w-4 h-4 text-adamson-700" />
              Create Staff / Officer Account
            </h3>
            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  placeholder="Dr. Elena Santos"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Adamson Email
                </label>
                <input
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  placeholder="osa@adamson.edu.ph"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Initial Password (min {BUSINESS_RULES.MIN_PASSWORD_LENGTH} chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={BUSINESS_RULES.MIN_PASSWORD_LENGTH}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Role</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {newUser.role === ROLES.RSO_OFFICER && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Linked RSO
                  </label>
                  {rsos.length === 0 ? (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                      No RSOs registered yet. Please switch to the <strong>RSOs</strong> tab to add an RSO first.
                    </div>
                  ) : (
                    <select
                      required
                      value={newUser.rsoId}
                      onChange={(e) => setNewUser({ ...newUser, rsoId: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="">Select an RSO...</option>
                      {rsos.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} ({r.type})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={newUser.role === ROLES.RSO_OFFICER && rsos.length === 0}
                className="w-full py-2.5 px-4 rounded-xl bg-adamson-700 hover:bg-adamson-800 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                Create User Account
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: RSOS MANAGEMENT */}
      {/* ===================================================================== */}
      {activeTab === 'rsos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-adamson-700" />
                  Recognized Student Organizations (RSOs)
                </h2>
                <p className="text-xs text-slate-500">
                  Manage academic, socio-civic, and religious organizations. RSOs with reservations cannot be deleted (deactivate instead).
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {rsos.length} RSO(s)
              </span>
            </div>

            {rsos.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No RSOs registered yet. Use the form on the right to add your first Recognized Student Organization.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-5">Organization Name</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {rsos.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-bold text-slate-900">
                          {r.name}
                          {r.reservationCount > 0 && (
                            <span className="block text-[11px] font-normal text-slate-400">
                              {r.reservationCount} reservation(s)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-xs font-bold uppercase px-2.5 py-0.5 rounded-full bg-adamson-50 text-adamson-800 border border-adamson-200">
                            {r.type}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              r.isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {r.isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Edit RSO"
                              onClick={() => setEditRsoModal({ ...r })}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-adamson-700"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title={r.isActive ? 'Deactivate RSO' : 'Activate RSO'}
                              onClick={() => handleToggleRsoActive(r)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-indigo-700"
                            >
                              <Power className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title="Delete RSO"
                              onClick={() => handleDeleteRso(r)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Plus className="w-4 h-4 text-adamson-700" />
              Add New RSO
            </h3>
            <form onSubmit={handleCreateRso} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Organization Name
                </label>
                <input
                  type="text"
                  required
                  value={newRso.name}
                  onChange={(e) => setNewRso({ ...newRso, name: e.target.value })}
                  placeholder="e.g., Adamson Computer Science Society (ACSS)"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  RSO Category
                </label>
                <select
                  value={newRso.type}
                  onChange={(e) => setNewRso({ ...newRso, type: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                >
                  <option value={RSO_TYPES.ACADEMIC}>Academic</option>
                  <option value={RSO_TYPES.SOCIO_CIVIC}>Socio-Civic</option>
                  <option value={RSO_TYPES.RELIGIOUS}>Religious</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                Register RSO
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: CAMPUS VENUES MANAGEMENT */}
      {/* ===================================================================== */}
      {activeTab === 'venues' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-adamson-700" />
                  Campus Venues Inventory
                </h2>
                <p className="text-xs text-slate-500">
                  Manage campus venues, capacities, and availability. Venues with existing reservations are protected against deletion.
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {venues.length} Venue(s)
              </span>
            </div>

            {venues.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No campus venues added yet. Use the form on the right to add your first venue (e.g., Auditorium, Gymnasium, Covered Court).
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-5">Venue Name</th>
                      <th className="py-3 px-4">Capacity</th>
                      <th className="py-3 px-4">Availability</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {venues.map((v) => (
                      <tr key={v.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-bold text-slate-900">
                          {v.name}
                          {v.reservationCount > 0 && (
                            <span className="block text-[11px] font-normal text-slate-400">
                              {v.reservationCount} reservation(s)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                          {v.capacity} pax
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleVenueAvail(v)}
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-colors ${
                              v.isAvailable
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-red-100 text-red-800 hover:bg-red-200'
                            }`}
                          >
                            {v.isAvailable ? 'Available' : 'Unavailable (Maintenance)'}
                          </button>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Edit Venue"
                              onClick={() => setEditVenueModal({ ...v })}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-adamson-700"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title={v.isAvailable ? 'Deactivate / Maintenance' : 'Restore Availability'}
                              onClick={() => handleToggleVenueAvail(v)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-indigo-700"
                            >
                              <Power className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title="Delete Venue"
                              onClick={() => handleDeleteVenue(v)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Plus className="w-4 h-4 text-adamson-700" />
              Add Campus Venue
            </h3>
            <form onSubmit={handleCreateVenue} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Venue Name
                </label>
                <input
                  type="text"
                  required
                  value={newVenue.name}
                  onChange={(e) => setNewVenue({ ...newVenue, name: e.target.value })}
                  placeholder="e.g., St. Vincent Auditorium"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Seating Capacity (Pax)
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={newVenue.capacity}
                  onChange={(e) => setNewVenue({ ...newVenue, capacity: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                Add Venue
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: EQUIPMENT MANAGEMENT */}
      {/* ===================================================================== */}
      {activeTab === 'equipment' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Package className="w-4 h-4 text-adamson-700" />
                  PFGSO Equipment &amp; Materials
                </h2>
                <p className="text-xs text-slate-500">
                  Manage sound systems, projectors, chairs, and stage materials available for RSO reservations
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {equipment.length} Item(s)
              </span>
            </div>

            {equipment.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No PFGSO equipment added yet. Add equipment items on the right so RSOs can request them during venue booking.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-5">Equipment Name</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {equipment.map((eq) => (
                      <tr key={eq.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-bold text-slate-900">
                          {eq.name}
                          {eq.reservationCount > 0 && (
                            <span className="block text-[11px] font-normal text-slate-400">
                              Used in {eq.reservationCount} reservation(s)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              eq.isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {eq.isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Edit Equipment"
                              onClick={() => setEditEqModal({ ...eq })}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-adamson-700"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title={eq.isActive ? 'Deactivate' : 'Activate'}
                              onClick={() => handleToggleEquipmentActive(eq)}
                              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-indigo-700"
                            >
                              <Power className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title="Delete Equipment"
                              onClick={() => handleDeleteEquipment(eq)}
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Plus className="w-4 h-4 text-adamson-700" />
              Add Equipment Item
            </h3>
            <form onSubmit={handleCreateEquipment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Equipment / Material Name
                </label>
                <input
                  type="text"
                  required
                  value={newEquipment.name}
                  onChange={(e) => setNewEquipment({ name: e.target.value })}
                  placeholder="e.g., Wireless Microphone"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold shadow-xs transition-colors"
              >
                Add Equipment
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: RBAC PERMISSION MATRIX & AUDIT LOG */}
      {/* ===================================================================== */}
      {activeTab === 'rbac' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Lock className="w-4 h-4 text-adamson-700" />
                Role-Based Access Control (RBAC) Permission Toggles
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Toggling a permission updates the SQLite role_permissions table and is enforced immediately by backend API middleware
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-5">System Capability / Permission</th>
                    {ALL_ROLES.map((r) => (
                      <th key={r} className="py-3.5 px-4 text-center">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {PERMISSION_LABELS.map((row) => (
                    <tr key={row.key} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5 font-semibold text-slate-800">
                        {row.label}
                        <span className="block text-[11px] font-mono text-slate-400">{row.key}</span>
                      </td>
                      {ALL_ROLES.map((role) => {
                        const enabled = Boolean(permMap[`${role}_${row.key}`]);
                        return (
                          <td key={role} className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleTogglePermission(role, row.key, enabled)}
                              aria-label={`Toggle ${row.label} for ${role}`}
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                enabled ? 'bg-adamson-700' : 'bg-slate-300'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                  enabled ? 'translate-x-6' : 'translate-x-1'
                                }`}
                              />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <History className="w-4 h-4 text-adamson-700" />
              Security &amp; Activity Audit Log
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tracks logins, reservation decisions, user/venue/RSO changes, permission updates, and report generations/exports
            </p>

            <div className="mt-4 max-h-80 overflow-y-auto space-y-2 pr-1">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs flex items-start justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{log.action}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      By: <strong>{log.userName || 'System'}</strong> ({log.userRole || 'Auto'})
                    </p>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODALS: Edit User, Reset Password, Edit RSO, Edit Venue, Edit Equipment */}
      {/* ===================================================================== */}
      {editUserModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-adamson-700 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold">Edit User Account #{editUserModal.id}</h3>
              <button
                type="button"
                onClick={() => setEditUserModal(null)}
                className="p-1 rounded-lg hover:bg-adamson-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditUser} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editUserModal.name}
                  onChange={(e) => setEditUserModal({ ...editUserModal, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={editUserModal.email}
                  onChange={(e) => setEditUserModal({ ...editUserModal, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Role</label>
                <select
                  value={editUserModal.role}
                  onChange={(e) => setEditUserModal({ ...editUserModal, role: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              {editUserModal.role === ROLES.RSO_OFFICER && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Linked RSO
                  </label>
                  <select
                    value={editUserModal.rsoId}
                    onChange={(e) => setEditUserModal({ ...editUserModal, rsoId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">Select an RSO...</option>
                    {rsos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditUserModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resetPwModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-adamson-700 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold">Reset Password for {resetPwModal.name}</h3>
              <button
                type="button"
                onClick={() => setResetPwModal(null)}
                className="p-1 rounded-lg hover:bg-adamson-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  New Password (min {BUSINESS_RULES.MIN_PASSWORD_LENGTH} characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={BUSINESS_RULES.MIN_PASSWORD_LENGTH}
                  value={resetPwValue}
                  onChange={(e) => setResetPwValue(e.target.value)}
                  placeholder="Enter new password..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetPwModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editRsoModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-adamson-700 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold">Edit RSO #{editRsoModal.id}</h3>
              <button
                type="button"
                onClick={() => setEditRsoModal(null)}
                className="p-1 rounded-lg hover:bg-adamson-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditRso} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">RSO Name</label>
                <input
                  type="text"
                  required
                  value={editRsoModal.name}
                  onChange={(e) => setEditRsoModal({ ...editRsoModal, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                <select
                  value={editRsoModal.type}
                  onChange={(e) => setEditRsoModal({ ...editRsoModal, type: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                >
                  {ALL_RSO_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditRsoModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editVenueModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-adamson-700 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold">Edit Venue #{editVenueModal.id}</h3>
              <button
                type="button"
                onClick={() => setEditVenueModal(null)}
                className="p-1 rounded-lg hover:bg-adamson-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditVenue} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Venue Name</label>
                <input
                  type="text"
                  required
                  value={editVenueModal.name}
                  onChange={(e) => setEditVenueModal({ ...editVenueModal, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Seating Capacity
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editVenueModal.capacity}
                  onChange={(e) =>
                    setEditVenueModal({ ...editVenueModal, capacity: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditVenueModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editEqModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-adamson-700 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold">Edit Equipment #{editEqModal.id}</h3>
              <button
                type="button"
                onClick={() => setEditEqModal(null)}
                className="p-1 rounded-lg hover:bg-adamson-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditEquipment} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Equipment Name
                </label>
                <input
                  type="text"
                  required
                  value={editEqModal.name}
                  onChange={(e) => setEditEqModal({ ...editEqModal, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditEqModal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
