import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  PlusCircle,
  ListChecks,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Calendar,
  Clock,
  Building2,
  Package,
  X,
  Inbox,
} from 'lucide-react';
import { apiFetch } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  ROLES,
  RESERVATION_STATUS,
  ALL_RESERVATION_STATUSES,
  TIME_SLOTS,
  BUSINESS_RULES,
} from '../../shared/constants.js';

function getTodayLocalIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export default function ReservationsPage({ mode = 'my' }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [venues, setVenues] = useState([]);
  const [rsos, setRsos] = useState([]);
  const [equipmentList, setEquipmentList] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [statusFilter, setStatusFilter] = useState(
    mode === 'queue' ? RESERVATION_STATUS.PENDING : 'all'
  );

  const todayIso = getTodayLocalIso();
  const defaultFutureDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    venueId: '',
    rsoId: '',
    eventTitle: '',
    eventDescription: '',
    eventDate: defaultFutureDate,
    startTime: '09:00',
    endTime: '12:00',
    selectedEquipment: {},
  });
  const [submitting, setSubmitting] = useState(false);

  const [denyTarget, setDenyTarget] = useState(null);
  const [denialReason, setDenialReason] = useState('');
  const [decidingId, setDecidingId] = useState(null);

  useEffect(() => {
    setStatusFilter(mode === 'queue' ? RESERVATION_STATUS.PENDING : 'all');
  }, [mode]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const meta = await apiFetch('/api/reservations/metadata');
      const loadedVenues = meta.venues || [];
      const loadedRsos = meta.rsos || [];
      setVenues(loadedVenues);
      setRsos(loadedRsos);
      setEquipmentList(meta.equipment || []);

      const firstAvailVenue = loadedVenues.find((v) => v.is_available) || loadedVenues[0];
      setForm((prev) => ({
        ...prev,
        venueId: prev.venueId || (firstAvailVenue ? String(firstAvailVenue.id) : ''),
        rsoId:
          prev.rsoId ||
          (user?.rso_id
            ? String(user.rso_id)
            : loadedRsos[0]
            ? String(loadedRsos[0].id)
            : ''),
      }));

      if (mode !== 'new') {
        const query =
          statusFilter && statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
        const resData = await apiFetch(`/api/reservations${query}`);
        setReservations(resData.reservations || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [mode, statusFilter, user?.rso_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleEquipment = (eqId) => {
    setForm((prev) => {
      const nextEq = { ...prev.selectedEquipment };
      if (nextEq[eqId]) {
        delete nextEq[eqId];
      } else {
        nextEq[eqId] = 2;
      }
      return { ...prev, selectedEquipment: nextEq };
    });
  };

  const handleEquipmentQtyChange = (eqId, qty) => {
    setForm((prev) => ({
      ...prev,
      selectedEquipment: {
        ...prev.selectedEquipment,
        [eqId]: Math.max(1, Number(qty) || 1),
      },
    }));
  };

  const handleCreateReservation = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    // Client-side validation matching server rules
    if (!form.venueId) {
      setError('Please select a campus venue.');
      return;
    }
    if (!form.eventTitle.trim() || !form.eventDescription.trim()) {
      setError('Event title and event description are required.');
      return;
    }
    if (form.eventDate < todayIso) {
      setError('New reservation requests cannot be scheduled for past dates.');
      return;
    }
    if (form.startTime >= form.endTime) {
      setError('End time must be after start time.');
      return;
    }

    setSubmitting(true);
    try {
      const equipmentItems = Object.entries(form.selectedEquipment).map(
        ([equipmentId, quantity]) => ({
          equipmentId: Number(equipmentId),
          quantity: Number(quantity),
        })
      );

      const res = await apiFetch('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({
          venueId: Number(form.venueId),
          rsoId: Number(form.rsoId || user?.rso_id),
          eventTitle: form.eventTitle.trim(),
          eventDescription: form.eventDescription.trim(),
          eventDate: form.eventDate,
          startTime: form.startTime,
          endTime: form.endTime,
          equipmentItems,
        }),
      });

      setSuccessMsg(res.message || 'Reservation request submitted!');
      setForm((prev) => ({
        ...prev,
        eventTitle: '',
        eventDescription: '',
        selectedEquipment: {},
      }));
      setTimeout(() => {
        navigate('/reservations/my');
      }, 900);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (reservation) => {
    setDecidingId(reservation.id);
    setError('');
    setSuccessMsg('');
    try {
      const res = await apiFetch(`/api/reservations/${reservation.id}/decide`, {
        method: 'PATCH',
        body: JSON.stringify({ status: RESERVATION_STATUS.APPROVED }),
      });
      setSuccessMsg(res.message);
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setDecidingId(null);
    }
  };

  const handleConfirmDeny = async (e) => {
    e.preventDefault();
    if (!denyTarget) return;
    if (!denialReason.trim()) {
      setError('A denial reason is required.');
      return;
    }
    setDecidingId(denyTarget.id);
    setError('');
    try {
      const res = await apiFetch(`/api/reservations/${denyTarget.id}/decide`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: RESERVATION_STATUS.DENIED,
          denialReason: denialReason.trim(),
        }),
      });
      setSuccessMsg(res.message);
      setDenyTarget(null);
      setDenialReason('');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setDecidingId(null);
    }
  };

  // RENDER MODE 1: "New Reservation" Form (RSO Officer or System Admin)
  if (mode === 'new') {
    const availableVenues = venues.filter((v) => v.is_available);
    const missingSetup =
      !loading &&
      (availableVenues.length === 0 ||
        (user?.role === ROLES.SYSTEM_ADMIN && rsos.length === 0));

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <PlusCircle className="w-6 h-6 text-adamson-700" />
            New Venue Reservation Request
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Submit an official campus venue and equipment booking request for OSA &amp; PFGSO review
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {missingSetup ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto mb-3">
              <Inbox className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-800">
              System Setup Required Before Booking
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {availableVenues.length === 0
                ? 'No available campus venues have been added yet.'
                : 'No active Recognized Student Organizations (RSOs) have been registered yet.'}
            </p>
            {user?.role === ROLES.SYSTEM_ADMIN && (
              <Link
                to="/access-control"
                className="inline-block mt-4 px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold"
              >
                Open Access Control Setup
              </Link>
            )}
          </div>
        ) : (
          <form
            onSubmit={handleCreateReservation}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5"
          >
            {/* Organization & Venue Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Requesting Organization (RSO)
                </label>
                {user?.role === ROLES.RSO_OFFICER ? (
                  <input
                    type="text"
                    disabled
                    value={user.rso_name || 'Unassigned RSO'}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-100 text-slate-700 font-medium"
                  />
                ) : (
                  <select
                    required
                    value={form.rsoId}
                    onChange={(e) => setForm({ ...form, rsoId: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
                  >
                    {rsos.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.type})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Campus Venue
                </label>
                <select
                  required
                  value={form.venueId}
                  onChange={(e) => setForm({ ...form, venueId: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
                >
                  {venues.map((v) => (
                    <option key={v.id} value={v.id} disabled={!v.is_available}>
                      {v.name} (Capacity: {v.capacity}) {!v.is_available ? '— Unavailable' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Event Title & Description */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Event Title
              </label>
              <input
                type="text"
                required
                value={form.eventTitle}
                onChange={(e) => setForm({ ...form, eventTitle: e.target.value })}
                placeholder="e.g., Annual General Assembly & Leadership Symposium"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Event Description &amp; Expected Participants
              </label>
              <textarea
                rows={3}
                required
                value={form.eventDescription}
                onChange={(e) => setForm({ ...form, eventDescription: e.target.value })}
                placeholder="Describe the activity objectives, program flow, and expected student attendance..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600"
              />
            </div>

            {/* Date, Start Time, End Time */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Event Date
                </label>
                <input
                  type="date"
                  required
                  min={todayIso}
                  value={form.eventDate}
                  onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Start Time
                </label>
                <select
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
                >
                  {TIME_SLOTS.slice(0, -1).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  End Time
                </label>
                <select
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
                >
                  {TIME_SLOTS.slice(1).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* PFGSO Equipment & Materials Checklist */}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-2">
                PFGSO Equipment &amp; Materials Needed (Optional)
              </label>
              {equipmentList.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  No equipment items configured yet. You can still submit your venue reservation request.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {equipmentList.map((eq) => {
                    const isSelected = Boolean(form.selectedEquipment[eq.id]);
                    return (
                      <div
                        key={eq.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                          isSelected
                            ? 'bg-adamson-50/70 border-adamson-300'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleEquipment(eq.id)}
                            className="rounded text-adamson-700 focus:ring-adamson-600"
                          />
                          <span>{eq.name}</span>
                        </label>
                        {isSelected && (
                          <input
                            type="number"
                            min={1}
                            max={BUSINESS_RULES.MAX_EQUIPMENT_QUANTITY}
                            value={form.selectedEquipment[eq.id]}
                            onChange={(e) => handleEquipmentQtyChange(eq.id, e.target.value)}
                            className="w-16 px-2 py-1 text-xs rounded-lg border border-slate-300 bg-white text-center font-bold"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => navigate('/reservations/my')}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                View My Requests
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold shadow-md transition-all"
              >
                {submitting ? 'Submitting Request...' : 'Submit Reservation Request'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  }

  // RENDER MODE 2 & 3: "My Requests" (RSO) or "Approval Queue" (OSA/PFGSO)
  const isQueueMode = mode === 'queue';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            {isQueueMode ? (
              <>
                <ClipboardCheck className="w-6 h-6 text-adamson-700" />
                <span>OSA &amp; PFGSO Reservation Approval Queue</span>
              </>
            ) : (
              <>
                <ListChecks className="w-6 h-6 text-adamson-700" />
                <span>
                  {user?.role === ROLES.RSO_OFFICER
                    ? `My Organization Requests (${user.rso_name || 'RSO'})`
                    : 'All RSO Reservation Requests'}
                </span>
              </>
            )}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {isQueueMode
              ? 'Review pending RSO requests. Overlapping approvals for the same venue and time slot are automatically blocked.'
              : 'Track the live approval status, assigned venue, and OSA/PFGSO feedback for your events.'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs">
          {[...ALL_RESERVATION_STATUSES, 'all'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-adamson-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {st === 'all' ? 'All' : st}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      ) : reservations.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Inbox className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-800">
            No reservations yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {statusFilter === 'all'
              ? 'Data will appear here once RSOs submit reservation requests.'
              : `No ${statusFilter.toLowerCase()} reservation requests found.`}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {reservations.map((r) => (
            <div
              key={r.id}
              className={`bg-white rounded-2xl border shadow-sm p-5 transition-shadow hover:shadow-md ${
                r.conflictsWithApproved && r.status === RESERVATION_STATUS.PENDING
                  ? 'border-red-300 bg-red-50/20'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-400">#{r.id}</span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        r.status === RESERVATION_STATUS.APPROVED
                          ? 'bg-emerald-100 text-emerald-800'
                          : r.status === RESERVATION_STATUS.DENIED
                          ? 'bg-red-100 text-red-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {r.status}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-adamson-50 text-adamson-800 border border-adamson-200">
                      {r.rsoName}
                    </span>
                    <span className="text-[11px] uppercase font-bold text-slate-400">
                      {r.rsoType}
                    </span>
                    {r.conflictsWithApproved && r.status === RESERVATION_STATUS.PENDING && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-red-600 text-white">
                        <AlertTriangle className="w-3 h-3" />
                        Conflicts with Approved Booking
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-slate-900">{r.eventTitle}</h3>
                  <p className="text-xs text-slate-600 max-w-3xl">{r.eventDescription}</p>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Building2 className="w-3.5 h-3.5 text-adamson-700" />
                      {r.venueName}
                    </span>
                    <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Calendar className="w-3.5 h-3.5 text-adamson-700" />
                      {r.eventDate}
                    </span>
                    <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <Clock className="w-3.5 h-3.5 text-adamson-700" />
                      {r.startTime} – {r.endTime}
                    </span>
                    {r.equipment && r.equipment.length > 0 && (
                      <span className="flex items-center gap-1.5 text-slate-500">
                        <Package className="w-3.5 h-3.5 text-slate-400" />
                        {r.equipment.map((e) => `${e.name} (×${e.quantity})`).join(', ')}
                      </span>
                    )}
                  </div>

                  {r.status === RESERVATION_STATUS.DENIED && r.denialReason && (
                    <div className="mt-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                      <strong>Denial Reason:</strong> {r.denialReason}
                    </div>
                  )}
                </div>

                {isQueueMode && r.status === RESERVATION_STATUS.PENDING && (
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={decidingId === r.id}
                      onClick={() => handleApprove(r)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve</span>
                    </button>

                    <button
                      type="button"
                      disabled={decidingId === r.id}
                      onClick={() => {
                        setDenyTarget(r);
                        setDenialReason('');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Deny</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Deny with Reason Modal */}
      {denyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
            <div className="bg-red-600 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-bold">Deny Reservation Request #{denyTarget.id}</h3>
              <button
                type="button"
                onClick={() => setDenyTarget(null)}
                className="p-1 rounded-lg hover:bg-red-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmDeny} className="p-5 space-y-4">
              <div className="text-xs text-slate-600">
                You are denying <strong>{denyTarget.eventTitle}</strong> requested by{' '}
                <strong>{denyTarget.rsoName}</strong> at <strong>{denyTarget.venueName}</strong> on{' '}
                {denyTarget.eventDate}.
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Official Reason for Denial
                </label>
                <textarea
                  rows={3}
                  required
                  value={denialReason}
                  onChange={(e) => setDenialReason(e.target.value)}
                  placeholder="Provide a clear reason for the RSO officer (e.g., overlapping schedule conflict, venue maintenance, or missing endorsement form)..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDenyTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={decidingId === denyTarget.id}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                >
                  Confirm Denial
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
