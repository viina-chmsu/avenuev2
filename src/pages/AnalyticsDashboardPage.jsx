import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  Filter,
  RotateCcw,
  Calendar,
  CheckCircle2,
  XCircle,
  Building2,
  Clock,
  TrendingUp,
  Grid,
  PieChart as PieChartIcon,
  Inbox,
  ShieldAlert,
  ClipboardCheck,
  ArrowRight,
  Circle,
} from 'lucide-react';
import { apiFetch } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES, RSO_TYPES, RESERVATION_STATUS } from '../../shared/constants.js';

const DAYS_OF_WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS_SLOTS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

function formatHour(hr) {
  if (hr === 12) return '12 PM';
  return hr > 12 ? `${hr - 12} PM` : `${hr} AM`;
}

export default function AnalyticsDashboardPage() {
  const { user } = useAuth();
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);

  // Filters at the top: date range, venue, RSO type, status
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    venueId: 'all',
    rsoType: 'all',
    status: 'all',
  });

  useEffect(() => {
    apiFetch('/api/reservations/metadata')
      .then((res) => setVenues(res.venues || []))
      .catch(() => {});
  }, []);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filters.startDate) params.set('startDate', filters.startDate);
      if (filters.endDate) params.set('endDate', filters.endDate);
      if (filters.venueId !== 'all') params.set('venueId', filters.venueId);
      if (filters.rsoType !== 'all') params.set('rsoType', filters.rsoType);
      if (filters.status !== 'all') params.set('status', filters.status);

      const res = await apiFetch(`/api/analytics/dashboard?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message || 'Unable to load analytics dashboard.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleResetFilters = () => {
    setFilters({
      startDate: '',
      endDate: '',
      venueId: 'all',
      rsoType: 'all',
      status: 'all',
    });
  };

  // Build heatmap matrix lookup: key = `${dayIdx}_${hour}` -> count
  const heatmapLookup = {};
  let maxHeatmapCell = 1;
  if (data?.heatmapCells) {
    for (const c of data.heatmapCells) {
      const k = `${c.dayOfWeek}_${c.hour}`;
      heatmapLookup[k] = c.count;
      if (c.count > maxHeatmapCell) maxHeatmapCell = c.count;
    }
  }

  const getHeatmapColorClass = (count) => {
    if (!count) return 'bg-slate-100 text-slate-400 border-slate-200/70';
    const ratio = count / maxHeatmapCell;
    if (ratio >= 0.75) return 'bg-adamson-800 text-white font-bold border-adamson-900 shadow-sm';
    if (ratio >= 0.5) return 'bg-adamson-600 text-white font-semibold border-adamson-700';
    if (ratio >= 0.25) return 'bg-adamson-300 text-adamson-950 font-medium border-adamson-400';
    return 'bg-adamson-100 text-adamson-800 border-adamson-200';
  };

  const kpis = data?.kpis || {
    totalReservations: 0,
    approvedCount: 0,
    deniedCount: 0,
    pendingCount: 0,
    approvalRate: null,
    denialRate: null,
    mostRequestedVenue: { name: 'N/A', count: 0 },
    avgProcessingHours: null,
  };

  const hasActiveFilters =
    Boolean(filters.startDate) ||
    Boolean(filters.endDate) ||
    filters.venueId !== 'all' ||
    filters.rsoType !== 'all' ||
    filters.status !== 'all';

  const hasData = kpis.totalReservations > 0;
  const checklist = data?.setupChecklist;

  return (
    <div className="space-y-6">
      {/* Page Title & Turnaround Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Descriptive Analytics Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Real-time campus venue reservation trends, approval rates, and peak utilization patterns
          </p>
        </div>

        <div className="inline-flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-sm text-xs text-slate-700">
          <Clock className="w-4 h-4 text-adamson-700" />
          <span>
            Avg. OSA/PFGSO Turnaround:{' '}
            <strong className="text-adamson-800">
              {kpis.avgProcessingHours !== null ? `${kpis.avgProcessingHours} hrs` : 'N/A'}
            </strong>
          </span>
        </div>
      </div>

      {/* First-Login Checklist for System Admin */}
      {user?.role === ROLES.SYSTEM_ADMIN && checklist && (
        <div className="bg-white rounded-2xl border border-adamson-200 shadow-sm p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-adamson-50 text-adamson-700 flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-slate-900">
                    System Admin First-Login Setup Checklist
                  </h2>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      checklist.isComplete
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {checklist.isComplete ? 'Setup Complete' : 'Setup Needed'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Complete these three steps in Access Control so RSO Officers and Staff can start submitting and reviewing reservations.
                </p>
              </div>
            </div>

            <Link
              to="/access-control"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold shadow-xs transition-colors shrink-0"
            >
              <span>Open Access Control &amp; Setup</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
            <Link
              to="/access-control?tab=venues"
              className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                checklist.venuesCount > 0
                  ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                  : 'bg-slate-50 hover:bg-adamson-50/50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {checklist.venuesCount > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                )}
                <div>
                  <p className="text-xs font-bold">1. Add venues</p>
                  <p className="text-[11px] text-slate-500">
                    {checklist.venuesCount} venue(s) configured
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400" />
            </Link>

            <Link
              to="/access-control?tab=rsos"
              className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                checklist.rsosCount > 0
                  ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                  : 'bg-slate-50 hover:bg-adamson-50/50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {checklist.rsosCount > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                )}
                <div>
                  <p className="text-xs font-bold">2. Add RSOs</p>
                  <p className="text-[11px] text-slate-500">
                    {checklist.rsosCount} active RSO(s) registered
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400" />
            </Link>

            <Link
              to="/access-control?tab=users"
              className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                checklist.staffCount > 0
                  ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                  : 'bg-slate-50 hover:bg-adamson-50/50 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {checklist.staffCount > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                )}
                <div>
                  <p className="text-xs font-bold">3. Create staff accounts</p>
                  <p className="text-[11px] text-slate-500">
                    {checklist.staffCount} staff / officer account(s)
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400" />
            </Link>
          </div>
        </div>
      )}

      {user?.role === ROLES.UNIVERSITY_ADMIN && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center gap-3 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            <strong>Data Privacy Act (RA 10173) Protection Active:</strong> As University Admin, you are viewing aggregated institutional analytics only. Individual student officer names and contact details are strictly excluded.
          </span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Filter className="w-3.5 h-3.5 text-adamson-700" />
            <span>Filter Analytics Dataset</span>
          </div>
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-xs font-semibold text-adamson-700 hover:text-adamson-900 flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Start Date
            </label>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              End Date
            </label>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Campus Venue
            </label>
            <select
              value={filters.venueId}
              onChange={(e) => setFilters({ ...filters, venueId: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
            >
              <option value="all">All Campus Venues</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} (Cap: {v.capacity})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              RSO Category
            </label>
            <select
              value={filters.rsoType}
              onChange={(e) => setFilters({ ...filters, rsoType: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
            >
              <option value="all">All RSO Categories</option>
              <option value={RSO_TYPES.ACADEMIC}>Academic</option>
              <option value={RSO_TYPES.SOCIO_CIVIC}>Socio-Civic</option>
              <option value={RSO_TYPES.RELIGIOUS}>Religious</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Reservation Status
            </label>
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
            >
              <option value="all">All Statuses</option>
              <option value={RESERVATION_STATUS.APPROVED}>{RESERVATION_STATUS.APPROVED}</option>
              <option value={RESERVATION_STATUS.DENIED}>{RESERVATION_STATUS.DENIED}</option>
              <option value={RESERVATION_STATUS.PENDING}>{RESERVATION_STATUS.PENDING}</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 text-sm">
          {error}
        </div>
      )}

      {/* Loading Skeletons */}
      {loading ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-28 bg-white rounded-2xl border border-slate-200 p-5">
                <div className="h-3 w-24 bg-slate-200 rounded mb-4" />
                <div className="h-7 w-16 bg-slate-200 rounded" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-80 bg-white rounded-2xl border border-slate-200" />
            <div className="h-80 bg-white rounded-2xl border border-slate-200" />
          </div>
        </div>
      ) : (
        <>
          {/* 4 KPI Cards (Always visible and zero-data safe: shows "N/A" when there are no decisions) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: Total Reservations */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow p-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Reservations
                </p>
                <p className="text-3xl font-extrabold text-slate-900 mt-2">
                  {kpis.totalReservations}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {kpis.pendingCount} pending review
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-adamson-50 text-adamson-700 flex items-center justify-center">
                <Calendar className="w-5 h-5" />
              </div>
            </div>

            {/* KPI 2: Approval Rate */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow p-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Approval Rate
                </p>
                <p className="text-3xl font-extrabold text-emerald-600 mt-2">
                  {kpis.approvalRate !== null ? `${kpis.approvalRate}%` : 'N/A'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {kpis.approvedCount} approved bookings
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>

            {/* KPI 3: Denial Rate */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow p-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Denial Rate
                </p>
                <p className="text-3xl font-extrabold text-red-600 mt-2">
                  {kpis.denialRate !== null ? `${kpis.denialRate}%` : 'N/A'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {kpis.deniedCount} denied requests
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                <XCircle className="w-5 h-5" />
              </div>
            </div>

            {/* KPI 4: Most Requested Venue */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow p-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Most Requested Venue
                </p>
                <p className="text-xl font-extrabold text-adamson-800 mt-2 truncate max-w-[180px]">
                  {kpis.mostRequestedVenue.name}
                </p>
                <p className="text-xs text-slate-500 mt-1.5">
                  {kpis.mostRequestedVenue.count} total reservations
                </p>
              </div>
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
            </div>
          </div>

          {!hasData ? (
            /* Friendly Zero-Data Empty State */
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-adamson-50 text-adamson-700 flex items-center justify-center mx-auto mb-3">
                <Inbox className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                {hasActiveFilters
                  ? 'No data for the selected filters'
                  : 'No reservations yet. Data will appear here once RSOs submit requests.'}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                {hasActiveFilters
                  ? 'Try expanding your date range or resetting the venue, RSO category, and reservation status filters.'
                  : 'Once venues, RSOs, and officer accounts are set up and reservation requests are submitted, charts and heatmaps will populate automatically.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 px-4 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold transition-colors"
                >
                  Reset All Filters
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Row 1 Charts: Bar Chart (Reservations per Venue) & Line Chart (Bookings per Month) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Bar Chart: Reservations per Venue */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-adamson-700" />
                        Reservations per Campus Venue
                      </h2>
                      <p className="text-xs text-slate-500">
                        Distribution of reservation requests across registered Adamson venues
                      </p>
                    </div>
                  </div>
                  {data.reservationsPerVenue.length === 0 ? (
                    <div className="h-72 flex items-center justify-center text-xs text-slate-400">
                      No venue bookings to chart yet.
                    </div>
                  ) : (
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={data.reservationsPerVenue}
                          margin={{ top: 10, right: 16, left: -10, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="venueName" tick={{ fontSize: 11, fill: '#475569' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                          <Tooltip
                            contentStyle={{
                              borderRadius: '12px',
                              border: '1px solid #E2E8F0',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '12px' }} />
                          <Bar
                            dataKey="count"
                            name="Total Reservations"
                            fill="#0038A8"
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                {/* Line Chart: Bookings per Month */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-adamson-700" />
                        Monthly Bookings Trend
                      </h2>
                      <p className="text-xs text-slate-500">
                        Chronological reservation volume by month
                      </p>
                    </div>
                  </div>
                  {data.monthlyTrend.length === 0 ? (
                    <div className="h-72 flex items-center justify-center text-xs text-slate-400">
                      No monthly booking trend data available yet.
                    </div>
                  ) : (
                    <div className="h-72">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={data.monthlyTrend}
                          margin={{ top: 10, right: 16, left: -10, bottom: 5 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="yearMonth" tick={{ fontSize: 11, fill: '#475569' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                          <Tooltip
                            contentStyle={{
                              borderRadius: '12px',
                              border: '1px solid #E2E8F0',
                              fontSize: '12px',
                            }}
                          />
                          <Legend wrapperStyle={{ fontSize: '12px' }} />
                          <Line
                            type="monotone"
                            dataKey="count"
                            name="Total Bookings"
                            stroke="#0038A8"
                            strokeWidth={3}
                            dot={{ r: 4, fill: '#0038A8' }}
                            activeDot={{ r: 6 }}
                          />
                          <Line
                            type="monotone"
                            dataKey="approved"
                            name="Approved"
                            stroke="#10B981"
                            strokeWidth={2}
                            dot={{ r: 3 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              {/* Row 2: Styled Heatmap Grid (Day of Week by Hour) & Donut Chart (Approved vs Denied vs Pending) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Heatmap: Peak Booking Times (7 days x hourly slots) */}
                <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Grid className="w-4 h-4 text-adamson-700" />
                        Peak Booking Times Heatmap (Day of Week × Start Hour)
                      </h2>
                      <p className="text-xs text-slate-500">
                        Booking density per day and start hour slot across the filtered reservations
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span>Low</span>
                      <span className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-200 inline-block" />
                      <span className="w-3.5 h-3.5 rounded bg-adamson-100 border border-adamson-200 inline-block" />
                      <span className="w-3.5 h-3.5 rounded bg-adamson-300 border border-adamson-400 inline-block" />
                      <span className="w-3.5 h-3.5 rounded bg-adamson-600 inline-block" />
                      <span className="w-3.5 h-3.5 rounded bg-adamson-800 inline-block" />
                      <span>Peak</span>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <div className="min-w-[600px]">
                      <div className="grid grid-cols-11 gap-1.5 mb-1.5">
                        <div className="text-[11px] font-bold text-slate-400 uppercase px-2 py-1">
                          Day \ Hr
                        </div>
                        {HOURS_SLOTS.map((hr) => (
                          <div
                            key={hr}
                            className="text-[11px] font-semibold text-center text-slate-600 py-1"
                          >
                            {formatHour(hr)}
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        {DAYS_OF_WEEK.map((dayName, dayIdx) => (
                          <div key={dayName} className="grid grid-cols-11 gap-1.5 items-center">
                            <div className="text-xs font-bold text-slate-700 px-2 py-2 bg-slate-50 rounded-lg border border-slate-200/70">
                              {dayName}
                            </div>
                            {HOURS_SLOTS.map((hr) => {
                              const count = heatmapLookup[`${dayIdx}_${hr}`] || 0;
                              return (
                                <div
                                  key={hr}
                                  title={`${dayName} at ${formatHour(hr)}: ${count} reservation(s)`}
                                  className={`h-9 rounded-lg border text-xs flex items-center justify-center transition-transform hover:scale-105 cursor-default ${getHeatmapColorClass(
                                    count
                                  )}`}
                                >
                                  {count > 0 ? count : '·'}
                                </div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Donut Chart: Approved vs Denied vs Pending */}
                <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <PieChartIcon className="w-4 h-4 text-adamson-700" />
                      Status Breakdown
                    </h2>
                    <p className="text-xs text-slate-500">
                      Proportion of Approved, Denied, and Pending requests
                    </p>
                  </div>

                  <div className="h-56 my-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.statusBreakdown}
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={82}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {data.statusBreakdown.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #E2E8F0',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
                    {data.statusBreakdown.map((s) => {
                      const pct =
                        kpis.totalReservations > 0
                          ? ((s.value / kpis.totalReservations) * 100).toFixed(1)
                          : '0.0';
                      return (
                        <div key={s.name} className="p-2 rounded-xl bg-slate-50">
                          <p className="text-[11px] font-semibold text-slate-500">{s.name}</p>
                          <p className="text-sm font-extrabold text-slate-900 mt-0.5">{s.value}</p>
                          <p className="text-[10px] text-slate-500">{pct}%</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
