import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Lock,
  Mail,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES } from '../../shared/constants.js';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRedirectByRole = (loggedUser) => {
    if (loggedUser.role === ROLES.RSO_OFFICER) {
      navigate('/reservations/my');
    } else {
      navigate('/analytics');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !password) {
      setError('Please enter both your institutional email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login(email.trim(), password);
      handleRedirectByRole(loggedUser);
    } catch (err) {
      setError(err.message || 'Invalid login credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-adamson-700 text-white flex items-center justify-center shadow-md">
                <Building2 className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                    A-VENUE V2
                  </h1>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-adamson-100 text-adamson-800">
                    Adamson University
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Online Venue Reservation &amp; Descriptive Analytics Portal
                </p>
              </div>
            </div>

            <div className="mt-8">
              <h2 className="text-2xl font-bold text-slate-900">Sign in to your account</h2>
              <p className="text-sm text-slate-600 mt-1">
                Access RSO venue booking, OSA/PFGSO approval workflows, or campus utilization analytics.
              </p>
            </div>

            {error && (
              <div className="mt-5 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-red-700 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Adamson Institutional Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@adamson.edu.ph"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600 focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-adamson-600 focus:border-transparent"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-adamson-700 hover:bg-adamson-800 disabled:opacity-60 text-white font-semibold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
              >
                <span>{submitting ? 'Authenticating...' : 'Sign In to A-VENUE V2'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-adamson-700" />
              RA 10173 Data Privacy Compliant
            </span>
            <span>OSA &amp; PFGSO Integrated V2.0</span>
          </div>
        </div>

        <div className="lg:col-span-6 bg-adamson-900 text-white p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-amber-300">
              <ClipboardList className="w-3.5 h-3.5" />
              Institutional Role-Based Access Portal
            </div>
            <h3 className="text-xl font-bold mt-3">
              Adamson University Venue &amp; Analytics System
            </h3>
            <p className="text-xs text-adamson-100 mt-1.5 leading-relaxed">
              A-VENUE V2 streamlines campus venue reservations for Recognized Student Organizations (RSOs), approval workflows for OSA and PFGSO, and descriptive utilization reporting.
            </p>

            <div className="mt-6 space-y-3">
              <div className="p-4 rounded-xl bg-white/10 border border-white/15">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  First-Time System Admin Setup Order
                </p>
                <ul className="mt-2.5 space-y-2 text-xs text-adamson-100">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>1. Sign in as {ROLES.SYSTEM_ADMIN}:</strong> Use the administrator credentials configured in your backend environment file.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>2. Add Campus Venues &amp; Equipment:</strong> Open <em>Access Control</em> to register campus venues, capacities, and PFGSO equipment.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>3. Register RSOs &amp; Staff Accounts:</strong> Add Recognized Student Organizations, then create staff and officer accounts.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-adamson-950/60 border border-white/10 text-xs text-adamson-200 space-y-1">
                <p className="font-semibold text-white">Supported Institutional Roles</p>
                <p>• {ROLES.RSO_OFFICER} — Submit &amp; track organization reservation requests</p>
                <p>• {ROLES.OSA_STAFF} — Review requests, view full analytics &amp; generate reports</p>
                <p>• {ROLES.PFGSO_STAFF} — Review venues &amp; equipment, manage availability &amp; reports</p>
                <p>• {ROLES.UNIVERSITY_ADMIN} — Read-only aggregated analytics (RA 10173 protected)</p>
                <p>• {ROLES.SYSTEM_ADMIN} — Full user, RSO, venue, equipment, and RBAC management</p>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-adamson-300 mt-6">
            Persistent local storage with foreign-key integrity and WAL mode enabled.
          </p>
        </div>
      </div>
    </div>
  );
}
