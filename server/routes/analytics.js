import express from 'express';
import { analyticsRepo } from '../db/repository.js';
import { authenticateToken, requireRoles, requirePermission } from '../middleware/auth.js';
import { ANALYTICS_ROLES, PERMISSIONS } from '../../shared/constants.js';

const router = express.Router();

/**
 * GET /api/analytics/dashboard
 * Read-only descriptive analytics endpoint for the Analytics Dashboard.
 * All SQL queries live in server/db/repository.js.
 */
router.get(
  '/dashboard',
  authenticateToken,
  requireRoles(...ANALYTICS_ROLES),
  requirePermission(PERMISSIONS.VIEW_ANALYTICS),
  (req, res) => {
    const payload = analyticsRepo.getDashboardAnalytics(req.query);
    return res.json(payload);
  }
);

/**
 * GET /api/analytics/venue-usage
 * Read-only endpoint for the Venue Usage Calendar & Venue Stats Side Panel.
 * Includes SQL conflict detection in server/db/repository.js.
 */
router.get('/venue-usage', authenticateToken, (req, res) => {
  const payload = analyticsRepo.getVenueUsageCalendar({
    month: req.query.month,
    venueId: req.query.venueId,
  });
  return res.json(payload);
});

export default router;
