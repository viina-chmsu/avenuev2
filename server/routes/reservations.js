import express from 'express';
import {
  venuesRepo,
  rsosRepo,
  equipmentRepo,
  reservationsRepo,
  auditRepo,
} from '../db/repository.js';
import { authenticateToken, requireRoles, requirePermission } from '../middleware/auth.js';
import {
  ROLES,
  RESERVATION_CREATOR_ROLES,
  REVIEWER_ROLES,
  RESERVATION_STATUS,
  PERMISSIONS,
} from '../../shared/constants.js';

const router = express.Router();

/**
 * GET /api/reservations/metadata
 * Return venues, active RSOs, and active equipment options for filters and forms.
 */
router.get('/metadata', authenticateToken, (req, res) => {
  const venues = venuesRepo.listAll();
  const rsos = rsosRepo.listActive();
  const equipment = equipmentRepo.listActive();
  return res.json({ venues, rsos, equipment });
});

/**
 * GET /api/reservations
 * List reservations based on role.
 */
router.get('/', authenticateToken, (req, res) => {
  if (req.user.role === ROLES.UNIVERSITY_ADMIN) {
    return res.status(403).json({
      error:
        'Under Data Privacy Act (RA 10173) compliance, University Admin accounts have access to aggregated analytics and summary reports only.',
    });
  }

  if (req.user.role === ROLES.RSO_OFFICER && !req.user.rso_id) {
    return res.json({ reservations: [] });
  }

  const reservations = reservationsRepo.list({
    rsoId: req.user.role === ROLES.RSO_OFFICER ? req.user.rso_id : null,
    status: req.query.status,
    venueId: req.query.venueId,
    rsoType: req.query.rsoType,
  });

  return res.json({ reservations });
});

/**
 * POST /api/reservations
 * Create a new venue reservation request (RSO Officer or System Admin).
 */
router.post(
  '/',
  authenticateToken,
  requireRoles(...RESERVATION_CREATOR_ROLES),
  requirePermission(PERMISSIONS.CREATE_RESERVATION),
  (req, res) => {
    const {
      venueId,
      rsoId,
      eventTitle,
      eventDescription,
      eventDate,
      startTime,
      endTime,
      equipmentItems = [],
    } = req.body;

    const targetRsoId =
      req.user.role === ROLES.RSO_OFFICER ? Number(req.user.rso_id) : Number(rsoId);

    if (!targetRsoId) {
      return res.status(400).json({
        error:
          'Your account is not linked to an active RSO. Please ask the System Admin to assign an RSO.',
      });
    }

    if (!venueId || !eventTitle || !eventDescription || !eventDate || !startTime || !endTime) {
      return res.status(400).json({ error: 'All event and schedule fields are required.' });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(eventDate))) {
      return res.status(400).json({ error: 'Invalid event date format (expected YYYY-MM-DD).' });
    }

    const now = new Date();
    const todayLocal = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (String(eventDate) < todayLocal) {
      return res.status(400).json({
        error: 'New reservation requests cannot be scheduled for past dates.',
      });
    }

    if (String(startTime) >= String(endTime)) {
      return res.status(400).json({ error: 'End time must be after start time.' });
    }

    const rso = rsosRepo.findById(targetRsoId);
    if (!rso || !rso.is_active) {
      return res
        .status(400)
        .json({ error: 'Selected RSO does not exist or is currently inactive.' });
    }

    const venue = venuesRepo.findById(Number(venueId));
    if (!venue) {
      return res.status(404).json({ error: 'Selected venue does not exist.' });
    }
    if (!venue.is_available) {
      return res.status(400).json({
        error: `${venue.name} is currently marked unavailable for maintenance.`,
      });
    }

    const overlappingWarnings = reservationsRepo.findOverlappingActive(
      Number(venueId),
      String(eventDate),
      String(startTime),
      String(endTime)
    );

    const newReservationId = reservationsRepo.createWithEquipment({
      rsoId: targetRsoId,
      venueId: Number(venueId),
      createdBy: req.user.id,
      eventTitle: String(eventTitle).trim(),
      eventDescription: String(eventDescription).trim(),
      eventDate: String(eventDate),
      startTime: String(startTime),
      endTime: String(endTime),
      equipmentItems,
      venueName: venue.name,
    });

    return res.status(201).json({
      id: newReservationId,
      message: 'Reservation request submitted and queued for OSA/PFGSO review.',
      overlappingWarnings,
    });
  }
);

/**
 * PATCH /api/reservations/:id/decide
 * Approve or Deny a pending reservation request (OSA Staff, PFGSO Staff, System Admin).
 * Blocks approvals that overlap an existing approved booking for the same venue and date.
 */
router.patch(
  '/:id/decide',
  authenticateToken,
  requireRoles(...REVIEWER_ROLES),
  requirePermission(PERMISSIONS.REVIEW_RESERVATIONS),
  (req, res) => {
    const reservationId = Number(req.params.id);
    const { status, denialReason } = req.body;

    if (![RESERVATION_STATUS.APPROVED, RESERVATION_STATUS.DENIED].includes(status)) {
      return res.status(400).json({
        error: `Decision status must be '${RESERVATION_STATUS.APPROVED}' or '${RESERVATION_STATUS.DENIED}'.`,
      });
    }

    const reservation = reservationsRepo.findByIdWithVenue(reservationId);
    if (!reservation) {
      return res.status(404).json({ error: 'Reservation request not found.' });
    }

    if (status === RESERVATION_STATUS.DENIED && (!denialReason || !String(denialReason).trim())) {
      return res.status(400).json({ error: 'A denial reason is required when denying a request.' });
    }

    if (status === RESERVATION_STATUS.APPROVED) {
      if (!reservation.venueAvailable) {
        return res.status(409).json({
          error: `Cannot approve: ${reservation.venueName} is currently marked unavailable.`,
        });
      }

      const conflictingApproved = reservationsRepo.findConflictingApproved(
        reservation.id,
        reservation.venue_id,
        reservation.event_date,
        reservation.start_time,
        reservation.end_time
      );

      if (conflictingApproved) {
        return res.status(409).json({
          error: `Schedule Conflict Blocked: ${reservation.venueName} is already booked on ${reservation.event_date} from ${conflictingApproved.start_time} to ${conflictingApproved.end_time} for "${conflictingApproved.event_title}" (${conflictingApproved.rsoName}).`,
          conflict: conflictingApproved,
        });
      }
    }

    reservationsRepo.updateDecision(reservationId, {
      status,
      decidedBy: req.user.id,
      denialReason: status === RESERVATION_STATUS.DENIED ? String(denialReason).trim() : null,
    });

    auditRepo.log(
      req.user.id,
      `${status} reservation #${reservationId} ("${reservation.event_title}") at ${reservation.venueName}`
    );

    return res.json({
      message: `Reservation #${reservationId} has been ${status.toLowerCase()}.`,
    });
  }
);

export default router;
