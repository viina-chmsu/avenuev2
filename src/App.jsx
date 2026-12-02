import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import AnalyticsDashboardPage from './pages/AnalyticsDashboardPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import VenueUsagePage from './pages/VenueUsagePage.jsx';
import ReservationsPage from './pages/ReservationsPage.jsx';
import AccessControlPage from './pages/AccessControlPage.jsx';
import {
  ROLES,
  ALL_ROLES,
  ANALYTICS_ROLES,
  REVIEWER_ROLES,
  RESERVATION_CREATOR_ROLES,
} from '../shared/constants.js';

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-sm font-semibold text-adamson-700 animate-pulse">
          Loading A-VENUE V2...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback = user.role === ROLES.RSO_OFFICER ? '/reservations/my' : '/analytics';
    return <Navigate to={fallback} replace />;
  }

  return <Layout>{children}</Layout>;
}

export default function App() {
  const { user } = useAuth();

  const defaultRoute = !user
    ? '/login'
    : user.role === ROLES.RSO_OFFICER
    ? '/reservations/my'
    : '/analytics';

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/analytics"
        element={
          <ProtectedRoute allowedRoles={ANALYTICS_ROLES}>
            <AnalyticsDashboardPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/reports"
        element={
          <ProtectedRoute allowedRoles={ANALYTICS_ROLES}>
            <ReportsPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/venue-usage"
        element={
          <ProtectedRoute allowedRoles={ALL_ROLES}>
            <VenueUsagePage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/reservations/new"
        element={
          <ProtectedRoute allowedRoles={RESERVATION_CREATOR_ROLES}>
            <ReservationsPage mode="new" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/reservations/my"
        element={
          <ProtectedRoute allowedRoles={RESERVATION_CREATOR_ROLES}>
            <ReservationsPage mode="my" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/reservations/queue"
        element={
          <ProtectedRoute allowedRoles={REVIEWER_ROLES}>
            <ReservationsPage mode="queue" />
          </ProtectedRoute>
        }
      />

      <Route
        path="/access-control"
        element={
          <ProtectedRoute allowedRoles={[ROLES.SYSTEM_ADMIN]}>
            <AccessControlPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to={defaultRoute} replace />} />
    </Routes>
  );
}
