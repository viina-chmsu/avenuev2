import React, { useState, useEffect, useCallback } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Download,
  CalendarClock,
  Trash2,
  X,
  FileText,
  CheckCircle2,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { apiFetch, downloadReportFile } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import {
  ROLES,
  REPORT_TYPES,
  REPORT_FORMATS,
  SCHEDULE_FREQUENCIES,
} from '../../shared/constants.js';

export default function ReportsPage() {
  const { user } = useAuth();
  const [reports, setReports] = useState([]);
  const [scheduledReports, setScheduledReports] = useState([]);
  const [venues, setVenues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);

  const [form, setForm] = useState({
    name: '',
    type: REPORT_TYPES[0],
    startDate: '',
    endDate: '',
    venueId: 'all',
    rsoType: 'all',
    status: 'all',
    format: REPORT_FORMATS.PDF,
    scheduleFrequency: SCHEDULE_FREQUENCIES.NONE,
  });

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [repData, metaData] = await Promise.all([
        apiFetch('/api/reports'),
        apiFetch('/api/reservations/metadata'),
      ]);
      setReports(repData.reports || []);
      setScheduledReports(repData.scheduledReports || []);
      setVenues(metaData.venues || []);
    } catch (err) {
      setError(err.message || 'Failed to load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleGenerateReport = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await apiFetch('/api/reports/generate', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      setToast('Report generated and recorded in audit log.');
      setTimeout(() => setToast(''), 4000);
      await loadReports();

      if (res.id) {
        const ext = form.format === REPORT_FORMATS.CSV ? 'csv' : 'pdf';
        const filename = `${(form.name || form.type).replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
        await downloadReportFile(res.id, filename);
      }
    } catch (err) {
      setError(err.message || 'Failed to generate report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownload = async (rep) => {
    setDownloadingId(rep.id);
    try {
      const ext = rep.format === REPORT_FORMATS.CSV ? 'csv' : 'pdf';
      const filename = `${rep.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
      await downloadReportFile(rep.id, filename);
      setToast(`Downloaded ${rep.format} report: ${rep.name}`);
      setTimeout(() => setToast(''), 3500);
    } catch (err) {
      setError(err.message || 'Download failed.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteSchedule = async (id) => {
    try {
      await apiFetch(`/api/reports/schedules/${id}`, { method: 'DELETE' });
      setToast('Recurring schedule removed.');
      setTimeout(() => setToast(''), 3000);
      loadReports();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Reports &amp; Scheduled Exports
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Generate official PDF or CSV descriptive analytics reports and configure recurring schedules
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-sm font-semibold shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Generate Report</span>
        </button>
      </div>

      {toast && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-3.5 text-sm flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-3.5 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-adamson-700" />
              Generated Reports Archive
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Every report generation and download is automatically recorded in the system audit log
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
            {reports.length} Report(s)
          </span>
        </div>

        {loading ? (
          <div className="p-8 space-y-3 animate-pulse">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-12 bg-slate-100 rounded-xl" />
            ))}
          </div>
        ) : reports.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No reports generated yet. Click &ldquo;Generate Report&rdquo; to create your first PDF or CSV export.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Report Name</th>
                  <th className="py-3.5 px-4">Date Generated</th>
                  <th className="py-3.5 px-4">Type</th>
                  <th className="py-3.5 px-4">Generated By</th>
                  <th className="py-3.5 px-4">Format</th>
                  <th className="py-3.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {reports.map((rep) => (
                  <tr key={rep.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-5 font-semibold text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-adamson-700 shrink-0" />
                        <span>{rep.name}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {new Date(rep.generatedAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-700">{rep.type}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {rep.generatedByDisplay}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          rep.format === REPORT_FORMATS.PDF
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {rep.format}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        disabled={downloadingId === rep.id}
                        onClick={() => handleDownload(rep)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-adamson-50 hover:bg-adamson-700 text-adamson-800 hover:text-white text-xs font-semibold transition-all"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {downloadingId === rep.id ? 'Exporting...' : `Download ${rep.format}`}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-adamson-700" />
              Active Recurring Report Schedules
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automated weekly and monthly descriptive reports executed by the background scheduler
            </p>
          </div>
        </div>

        {scheduledReports.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No recurring report schedules configured. You can add a weekly or monthly schedule inside the &ldquo;Generate Report&rdquo; modal.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {scheduledReports.map((sched) => (
              <div
                key={sched.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-adamson-50 text-adamson-700 flex items-center justify-center shrink-0 mt-0.5">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">{sched.reportType}</span>
                      <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-adamson-100 text-adamson-800">
                        {sched.frequency}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Next Scheduled Run: <strong>{sched.nextRun}</strong> • Created by{' '}
                      {sched.createdByDisplay}
                    </p>
                  </div>
                </div>

                {user?.role !== ROLES.UNIVERSITY_ADMIN && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSchedule(sched.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors self-end sm:self-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Cancel Schedule</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
            <div className="bg-adamson-700 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Generate Descriptive Analytics Report</h3>
                <p className="text-xs text-adamson-100">
                  Configure filters, export format (PDF/CSV), and optional recurring schedule
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-adamson-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGenerateReport} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                  Custom Report Title (Optional)
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Semester Campus Venue Utilization Report"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Report Type
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
                  >
                    {REPORT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Export Format
                  </label>
                  <select
                    value={form.format}
                    onChange={(e) => setForm({ ...form, format: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
                  >
                    <option value={REPORT_FORMATS.PDF}>PDF Document (.pdf)</option>
                    <option value={REPORT_FORMATS.CSV}>CSV Spreadsheet (.csv)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Venue Filter
                  </label>
                  <select
                    value={form.venueId}
                    onChange={(e) => setForm({ ...form, venueId: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
                  >
                    <option value="all">All Campus Venues</option>
                    {venues.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1">
                    Recurring Schedule Option
                  </label>
                  <select
                    value={form.scheduleFrequency}
                    onChange={(e) => setForm({ ...form, scheduleFrequency: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-adamson-600"
                  >
                    <option value={SCHEDULE_FREQUENCIES.NONE}>One-Time Export Only</option>
                    <option value={SCHEDULE_FREQUENCIES.WEEKLY}>Schedule Weekly Recurring</option>
                    <option value={SCHEDULE_FREQUENCIES.MONTHLY}>Schedule Monthly Recurring</option>
                  </select>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 text-xs text-slate-600">
                <ShieldCheck className="w-4 h-4 text-adamson-700 shrink-0" />
                <span>
                  Compliant with RA 10173: Report exports contain descriptive institutional aggregates and are logged in the system audit trail.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-adamson-700 hover:bg-adamson-800 text-white text-xs font-semibold shadow-sm"
                >
                  {submitting ? 'Generating...' : `Generate & Download ${form.format}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
