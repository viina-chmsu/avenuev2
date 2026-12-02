import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Building2,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Award,
  Wrench,
  Inbox,
} from 'lucide-react';
import { apiFetch } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES, VENUE_MANAGER_ROLES, RESERVATION_STATUS } from '../../shared/constants.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function VenueUsagePage() {
  const { user } = useAuth();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [venueId, setVenueId] = useState('all');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState(null);
  const [togglingVenue, setTogglingVenue] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch(
        `/api/analytics/venue-usage?month=${encodeURIComponent(month)}&venueId=${encodeURIComponent(venueId)}`
      );
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load venue usage calendar.');
    } finally {
      setLoading(false);
    }
  }, [month, venueId]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const handleChangeMonth = (offset) => {
    const [yr, mo] = month.split('-').map(Number);
    const nextDate = new Date(yr, mo - 1 + offset, 1);
    const nextStr = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
    setMonth(nextStr);
    setSelectedDay(null);
  };

  // PFGSO Staff & System Admin can toggle venue availability directly from the Venue Usage side panel
  const handleToggleVenueAvailability = async (venue) => {
    setTogglingVenue(true);
    setError('');
    try {
      await apiFetch(`/api/admin/venues/${venue.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !Boolean(venue.is_available) }),
      });
      setToast(`Updated availability for ${venue.name}.`);
      setTimeout(() => setToast(''), 3500);
      await loadCalendar();
    } catch (err) {
      setError(err.message);
    } finally {
      setTogglingVenue(false);
    }
  };

  const [yr, mo] = month.split('-').map(Number);
  const firstDayOfWeek = new Date(yr, mo - 1, 1).getDay();
  const daysInMonth = data?.daysInMonth || new Date(yr, mo, 0).getDate();
  const monthLabel = new Date(yr, mo - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  // Group bookings by date string YYYY-MM-DD
  const bookingsByDate = {};
  if (data?.bookings) {
    for (const b of data.bookings) {
      if (!bookingsByDate[b.eventDate]) {
        bookingsByDate[b.eventDate] = [];
      }
      bookingsByDate[b.eventDate].push(b);
    }
  }

  const selectedVenueObj =
    venueId !== 'all' && data?.venues
      ? data.venues.find((v) => String(v.id) === String(venueId))
      : null;

  const canManageVenues = VENUE_MANAGER_ROLES.includes(user?.role);
  const noVenuesConfigured = !loading && (!data?.venues || data.venues.length === 0);

  return (
    <div className="space-y-6">
      {/* Header & Venue Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Venue Usage &amp; Conflict Calendar
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Color-coded schedule showing available days, approved bookings, and overlapping schedule conflicts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={venueId}
            onChange={(e) => setVenueId(e.target.value)}
            className="px-3.5 py-2 text-sm font-medium rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
          >
            <option value="all">All Campus Venues</option>
            {(data?.venues || []).map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} (Cap: {v.capacity}) {!v.is_available ? '— [MAINTENANCE]' : ''}
              </option>
            ))}
          </select>

          <div className="flex items-center bg-white border border-slate-300 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => handleChangeMonth(-1)}
              className="p-2 hover:bg-slate-100 text-slate-700"
              aria-label="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3.5 text-sm font-bold text-slate-800 min-w-[140px] text-center">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => handleChangeMonth(1)}
              className="p-2 hover:bg-slate-100 text-slate-700"
              aria-label="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-3.5 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-3.5 text-sm">
          {error}
        </div>
      )}

      {noVenuesConfigured && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-center gap-2.5">
            <Inbox className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>No campus venues configured yet.</strong> Once venues are added, their availability and bookings will appear on this calendar.
            </span>
          </div>
          {user?.role === ROLES.SYSTEM_ADMIN && (
            <Link
              to="/access-control?tab=venues"
              className="px-3.5 py-1.5 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white font-semibold shrink-0"
            >
              Add Venues Now
            </Link>
          )}
        </div>
      )}

      {/* Color Coding Legend */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm px-5 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <span className="font-bold uppercase tracking-wider text-slate-400">
            Calendar Color Coding:
          </span>
          <span className="flex items-center gap-2 font-medium text-slate-700">
            <span className="w-3.5 h-3.5 rounded-md bg-emerald-100 border border-emerald-300 inline-block" />
            Available (No Conflicts)
          </span>
          <span className="flex items-center gap-2 font-medium text-slate-700">
            <span className="w-3.5 h-3.5 rounded-md bg-adamson-600 inline-block" />
            Booked (Approved / Pending)
          </span>
          <span className="flex items-center gap-2 font-medium text-red-700">
            <span className="w-3.5 h-3.5 rounded-md bg-red-600 inline-block" />
            Schedule Conflict Flagged (start_a &lt; end_b AND end_a &gt; start_b)
          </span>
        </div>

        {data?.sidePanelStats?.conflictCount > 0 && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{data.sidePanelStats.conflictCount} Overlapping Slot(s) Detected</span>
          </div>
        )}
      </div>

      {/* Main Grid: Calendar (8 cols) + Venue Stats Side Panel (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Calendar View */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          {loading ? (
            <div className="h-96 animate-pulse bg-slate-100 rounded-xl" />
          ) : (
            <>
              <div className="grid grid-cols-7 gap-2 mb-2">
                {WEEKDAYS.map((d) => (
                  <div
                    key={d}
                    className="text-center text-xs font-bold uppercase tracking-wider text-slate-400 py-1"
                  >
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                  <div
                    key={`empty-${idx}`}
                    className="h-28 rounded-xl bg-slate-50/50 border border-slate-100"
                  />
                ))}

                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const dayNum = idx + 1;
                  const dateStr = `${month}-${String(dayNum).padStart(2, '0')}`;
                  const dayBookings = bookingsByDate[dateStr] || [];
                  const hasConflict = dayBookings.some((b) => b.hasConflict);
                  const isBooked = dayBookings.length > 0;
                  const isSelected = selectedDay === dateStr;

                  let cellStyle =
                    'bg-emerald-50/35 hover:bg-emerald-50 border-emerald-200/70 text-slate-800';
                  if (hasConflict) {
                    cellStyle = 'bg-red-50 hover:bg-red-100/70 border-red-300 text-red-950';
                  } else if (isBooked) {
                    cellStyle =
                      'bg-adamson-50/70 hover:bg-adamson-100/60 border-adamson-200 text-slate-900';
                  }

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setSelectedDay(dateStr)}
                      className={`h-28 p-2 rounded-xl border text-left flex flex-col justify-between transition-all ${cellStyle} ${
                        isSelected ? 'ring-2 ring-adamson-700 shadow-md' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="text-xs font-extrabold">{dayNum}</span>
                        {hasConflict ? (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-red-600 text-white">
                            Conflict
                          </span>
                        ) : isBooked ? (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-adamson-700 text-white">
                            {dayBookings.length} Booked
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-emerald-700 hidden sm:inline">
                            Avail
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 overflow-hidden w-full">
                        {dayBookings.slice(0, 2).map((b) => (
                          <div
                            key={b.id}
                            className={`text-[10px] px-1.5 py-0.5 rounded truncate font-medium ${
                              b.hasConflict
                                ? 'bg-red-600 text-white'
                                : b.status === RESERVATION_STATUS.APPROVED
                                ? 'bg-adamson-700 text-white'
                                : b.status === RESERVATION_STATUS.PENDING
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-200 text-slate-600 line-through'
                            }`}
                          >
                            {b.startTime} {b.venueName}
                          </div>
                        ))}
                        {dayBookings.length > 2 && (
                          <p className="text-[10px] font-bold text-slate-500 pl-1">
                            +{dayBookings.length - 2} more
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Selected Day Drilldown Drawer below calendar */}
              {selectedDay && (
                <div className="mt-6 pt-5 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-adamson-700" />
                      Schedule Details for {selectedDay}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSelectedDay(null)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Close
                    </button>
                  </div>

                  {(bookingsByDate[selectedDay] || []).length === 0 ? (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>All requested campus venues are available on {selectedDay}.</span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {(bookingsByDate[selectedDay] || []).map((b) => (
                        <div
                          key={b.id}
                          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                            b.hasConflict
                              ? 'bg-red-50 border-red-300'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-extrabold text-adamson-800">
                                {b.startTime} – {b.endTime}
                              </span>
                              <span className="text-xs font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-800">
                                {b.venueName}
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                  b.status === RESERVATION_STATUS.APPROVED
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : b.status === RESERVATION_STATUS.PENDING
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {b.status}
                              </span>
                              {b.hasConflict && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                                  <AlertTriangle className="w-3 h-3" />
                                  Time Overlap Conflict
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-bold text-slate-900 mt-1">{b.eventTitle}</p>
                            <p className="text-xs text-slate-600">
                              {b.rsoName} ({b.rsoType.toUpperCase()})
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Side Panel with Stats for the Selected Venue (Utilization, Top RSOs, Total Bookings) */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-adamson-700">
                  Venue Intelligence Panel
                </p>
                <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
                  {selectedVenueObj ? selectedVenueObj.name : 'All Campus Venues'}
                </h2>
              </div>
              <div className="w-10 h-10 rounded-xl bg-adamson-50 text-adamson-700 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
            </div>

            {selectedVenueObj && (
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Seating Capacity: <strong>{selectedVenueObj.capacity} pax</strong>
                </span>
                <span
                  className={`font-bold px-2 py-0.5 rounded-full ${
                    selectedVenueObj.is_available
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  {selectedVenueObj.is_available ? 'Available' : 'Under Maintenance'}
                </span>
              </div>
            )}

            {/* PFGSO / System Admin Quick Availability Toggle */}
            {canManageVenues && selectedVenueObj && (
              <div className="mt-3">
                <button
                  type="button"
                  disabled={togglingVenue}
                  onClick={() => handleToggleVenueAvailability(selectedVenueObj)}
                  className="w-full py-2 px-3 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2 transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5 text-adamson-700" />
                  <span>
                    {selectedVenueObj.is_available
                      ? 'Mark Venue Unavailable (Maintenance)'
                      : 'Restore Venue to Active Service'}
                  </span>
                </button>
              </div>
            )}

            {/* Utilization Rate Progress Bar */}
            {data?.sidePanelStats && (
              <div className="mt-5 space-y-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5">
                    <span>Monthly Venue Utilization</span>
                    <span className="text-sm font-extrabold text-adamson-800">
                      {data.sidePanelStats.totalAvailableHours > 0
                        ? `${data.sidePanelStats.utilizationRate}%`
                        : '0%'}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-adamson-700 rounded-full transition-all"
                      style={{
                        width: `${
                          data.sidePanelStats.utilizationRate > 0
                            ? Math.max(4, data.sidePanelStats.utilizationRate)
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>
                      {data.sidePanelStats.bookedHours} approved hrs /{' '}
                      {data.sidePanelStats.totalAvailableHours} available hrs
                    </span>
                  </p>
                </div>

                {/* Summary Stat Pills */}
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                    <p className="text-[11px] font-semibold text-slate-500">Total Bookings</p>
                    <p className="text-xl font-extrabold text-slate-900 mt-0.5">
                      {data.sidePanelStats.totalBookings}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                    <p className="text-[11px] font-semibold text-emerald-700">Approved</p>
                    <p className="text-xl font-extrabold text-emerald-800 mt-0.5">
                      {data.sidePanelStats.approvedBookings}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-red-50/70 border border-red-200/70">
                    <p className="text-[11px] font-semibold text-red-700">Conflicts</p>
                    <p className="text-xl font-extrabold text-red-800 mt-0.5">
                      {data.sidePanelStats.conflictCount}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Top RSOs for Selected Venue */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Award className="w-4 h-4 text-adamson-700" />
              Top Booking RSOs ({monthLabel})
            </h3>

            {!data?.sidePanelStats?.topRsos || data.sidePanelStats.topRsos.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                No RSO bookings recorded for this selection yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {data.sidePanelStats.topRsos.map((r, index) => (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-adamson-700 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                          {index + 1}
                        </span>
                        <p className="text-xs font-bold text-slate-900 truncate">{r.name}</p>
                      </div>
                      <p className="text-[10px] uppercase font-semibold text-slate-500 mt-0.5 pl-6">
                        {r.type}
                      </p>
                    </div>
                    <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-adamson-800 shrink-0">
                      {r.bookingCount} req
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
