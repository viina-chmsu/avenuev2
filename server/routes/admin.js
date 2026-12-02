import express from 'express';
import bcrypt from 'bcryptjs';
import {
  usersRepo,
  permissionsRepo,
  venuesRepo,
  rsosRepo,
  equipmentRepo,
  auditRepo,
} from '../db/repository.js';
import { authenticateToken, requireRoles, requirePermission } from '../middleware/auth.js';
import {
  ROLES,
  ALL_ROLES,
  ALL_RSO_TYPES,
  VENUE_MANAGER_ROLES,
  PERMISSIONS,
  BUSINESS_RULES,
} from '../../shared/constants.js';

const router = express.Router();

function handleDbWriteError(res, err, duplicateMessage, contextLabel) {
  if (err && err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return res.status(409).json({ error: duplicateMessage });
  }
  if (err && String(err.code || '').startsWith('SQLITE_CONSTRAINT')) {
    console.error(`[A-VENUE V2 DB Constraint] ${contextLabel}: ${err.message}`);
    return res.status(400).json({ error: `Validation or constraint error while ${contextLabel}.` });
  }
  console.error(`[A-VENUE V2 DB Error] ${contextLabel}: ${err?.message || 'Unknown error'}`);
  return res.status(500).json({ error: `Database error while ${contextLabel}.` });
}

/**
 * GET /api/admin/overview
 * System Admin only: list users, RBAC permissions, venues, RSOs, equipment, and recent audit logs.
 */
router.get(
  '/overview',
  authenticateToken,
  requireRoles(ROLES.SYSTEM_ADMIN),
  requirePermission(PERMISSIONS.MANAGE_USERS),
  (req, res) => {
    return res.json({
      users: usersRepo.listAllWithStats(),
      permissions: permissionsRepo.listAll(),
      venues: venuesRepo.listAllWithStats(),
      rsos: rsosRepo.listAllWithStats(),
      equipment: equipmentRepo.listAllWithStats(),
      auditLogs: auditRepo.listRecent(),
    });
  }
);

// ============================================================================
// 1. USERS MANAGEMENT
// ============================================================================

router.post('/users', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const { name, email, password, role, rsoId } = req.body;
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'Name, email, password, and role are required.' });
  }

  if (!ALL_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Invalid role selected.' });
  }

  if (String(password).length < BUSINESS_RULES.MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      error: `Password must be at least ${BUSINESS_RULES.MIN_PASSWORD_LENGTH} characters long.`,
    });
  }

  if (role === ROLES.RSO_OFFICER && !rsoId) {
    return res.status(400).json({
      error: 'An RSO Officer must be linked to an RSO. Please create an RSO first.',
    });
  }

  if (usersRepo.findIdByEmail(String(email).trim())) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const passwordHash = bcrypt.hashSync(String(password), BUSINESS_RULES.BCRYPT_SALT_ROUNDS);
  const assignedRso = role === ROLES.RSO_OFFICER && rsoId ? Number(rsoId) : null;

  const id = usersRepo.create({
    name: String(name).trim(),
    email: String(email).trim().toLowerCase(),
    passwordHash,
    role,
    rsoId: assignedRso,
    mustChangePassword: false,
  });

  auditRepo.log(req.user.id, `Created user account #${id} (${role})`);
  return res.status(201).json({
    id,
    message: 'User account created successfully.',
  });
});

router.patch('/users/:id', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const userId = Number(req.params.id);
  const target = usersRepo.findByIdRaw(userId);
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const { name, email, role, rsoId, isActive } = req.body;
  const updatedRole = role || target.role;

  if (!ALL_ROLES.includes(updatedRole)) {
    return res.status(400).json({ error: 'Invalid role selected.' });
  }

  if (
    target.role === ROLES.SYSTEM_ADMIN &&
    (updatedRole !== ROLES.SYSTEM_ADMIN || isActive === false)
  ) {
    if (usersRepo.countActiveSystemAdmins() <= 1) {
      return res.status(400).json({
        error: 'Cannot deactivate or demote the only active System Admin account.',
      });
    }
  }

  const updatedName = name && String(name).trim() ? String(name).trim() : target.name;
  const updatedEmail =
    email && String(email).trim() ? String(email).trim().toLowerCase() : target.email;

  if (updatedEmail !== target.email && usersRepo.findIdByEmail(updatedEmail, userId)) {
    return res.status(409).json({ error: 'Another user with that email already exists.' });
  }

  const assignedRso =
    updatedRole === ROLES.RSO_OFFICER
      ? rsoId !== undefined
        ? rsoId
          ? Number(rsoId)
          : null
        : target.rso_id
      : null;

  const updatedActive = typeof isActive === 'boolean' ? isActive : Boolean(target.is_active);

  usersRepo.update(userId, {
    name: updatedName,
    email: updatedEmail,
    role: updatedRole,
    rsoId: assignedRso,
    isActive: updatedActive,
  });

  auditRepo.log(
    req.user.id,
    `Updated user #${userId} — Role: ${updatedRole}, Active: ${updatedActive ? 'Yes' : 'No'}`
  );
  return res.json({ message: 'User account updated successfully.' });
});

router.patch('/users/:id/role', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const userId = Number(req.params.id);
  const { role, rsoId } = req.body;
  if (!ALL_ROLES.includes(role)) {
    return res.status(400).json({ error: 'Invalid role selected.' });
  }
  const assignedRso = role === ROLES.RSO_OFFICER && rsoId ? Number(rsoId) : null;
  usersRepo.updateRole(userId, role, assignedRso);
  auditRepo.log(req.user.id, `Updated user #${userId} role to "${role}"`);
  return res.json({ message: 'User role updated successfully.' });
});

router.patch(
  '/users/:id/password',
  authenticateToken,
  requireRoles(ROLES.SYSTEM_ADMIN),
  (req, res) => {
    const userId = Number(req.params.id);
    const { newPassword } = req.body;

    if (!newPassword || String(newPassword).length < BUSINESS_RULES.MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        error: `New password must be at least ${BUSINESS_RULES.MIN_PASSWORD_LENGTH} characters long.`,
      });
    }

    const target = usersRepo.findByIdRaw(userId);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const hash = bcrypt.hashSync(String(newPassword), BUSINESS_RULES.BCRYPT_SALT_ROUNDS);
    usersRepo.updatePassword(userId, hash, false);

    auditRepo.log(req.user.id, `Reset password for user #${userId} (${target.role})`);
    return res.json({ message: `Password reset for ${target.name}.` });
  }
);

router.delete('/users/:id', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const userId = Number(req.params.id);
  if (userId === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your currently logged-in account.' });
  }

  const target = usersRepo.findByIdRaw(userId);
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const linkedCount = usersRepo.countLinkedReservations(userId, target.rso_id);
  if (linkedCount > 0) {
    return res.status(409).json({
      error: `Cannot delete "${target.name}" because they are associated with ${linkedCount} reservation record(s). Please deactivate the account instead.`,
      canDeactivate: true,
    });
  }

  usersRepo.deleteById(userId);
  auditRepo.log(req.user.id, `Deleted user account #${userId} (${target.role})`);
  return res.json({ message: `Deleted user "${target.name}".` });
});

// ============================================================================
// 2. RSOS MANAGEMENT
// ============================================================================

router.post('/rsos', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const { name, type } = req.body;
  if (!name || !String(name).trim() || !ALL_RSO_TYPES.includes(type)) {
    return res.status(400).json({
      error: `RSO name and a valid type (${ALL_RSO_TYPES.join(', ')}) are required.`,
    });
  }

  try {
    const id = rsosRepo.create({ name: String(name).trim(), type });
    auditRepo.log(req.user.id, `Added RSO "${String(name).trim()}" (${type})`);
    return res.status(201).json({ id, message: 'RSO created successfully.' });
  } catch (err) {
    return handleDbWriteError(res, err, 'An RSO with that name already exists.', 'creating RSO');
  }
});

router.patch('/rsos/:id', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const rsoId = Number(req.params.id);
  const rso = rsosRepo.findById(rsoId);
  if (!rso) {
    return res.status(404).json({ error: 'RSO not found.' });
  }

  const { name, type, isActive } = req.body;
  const updatedName = name && String(name).trim() ? String(name).trim() : rso.name;
  const updatedType = type && ALL_RSO_TYPES.includes(type) ? type : rso.type;
  const updatedActive = typeof isActive === 'boolean' ? isActive : Boolean(rso.is_active);

  try {
    rsosRepo.update(rsoId, { name: updatedName, type: updatedType, isActive: updatedActive });
    auditRepo.log(
      req.user.id,
      `Updated RSO "${updatedName}" (Type: ${updatedType}, Active: ${updatedActive ? 'Yes' : 'No'})`
    );
    return res.json({ message: 'RSO updated successfully.' });
  } catch (err) {
    return handleDbWriteError(res, err, 'Another RSO already uses that name.', 'updating RSO');
  }
});

router.delete('/rsos/:id', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const rsoId = Number(req.params.id);
  const rso = rsosRepo.findById(rsoId);
  if (!rso) {
    return res.status(404).json({ error: 'RSO not found.' });
  }

  const resCount = rsosRepo.countReservations(rsoId);
  if (resCount > 0) {
    return res.status(409).json({
      error: `Cannot delete "${rso.name}" because it has ${resCount} reservation record(s). Please deactivate the RSO instead.`,
      canDeactivate: true,
    });
  }

  rsosRepo.deleteById(rsoId);
  auditRepo.log(req.user.id, `Deleted RSO "${rso.name}"`);
  return res.json({ message: `Deleted RSO "${rso.name}".` });
});

// ============================================================================
// 3. VENUES MANAGEMENT
// ============================================================================

router.post('/venues', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const { name, capacity } = req.body;
  const numCap = Number(capacity);
  if (!name || !String(name).trim() || !Number.isInteger(numCap) || numCap <= 0) {
    return res
      .status(400)
      .json({ error: 'Venue name and a positive integer capacity are required.' });
  }

  try {
    const id = venuesRepo.create({ name: String(name).trim(), capacity: numCap });
    auditRepo.log(req.user.id, `Added venue "${String(name).trim()}" (Capacity: ${numCap})`);
    return res.status(201).json({ id, message: 'Venue added successfully.' });
  } catch (err) {
    return handleDbWriteError(res, err, 'A venue with that name already exists.', 'creating venue');
  }
});

router.patch(
  '/venues/:id',
  authenticateToken,
  requireRoles(...VENUE_MANAGER_ROLES),
  requirePermission(PERMISSIONS.MANAGE_VENUES),
  (req, res) => {
    const venueId = Number(req.params.id);
    const { isAvailable, capacity, name } = req.body;

    const venue = venuesRepo.findById(venueId);
    if (!venue) {
      return res.status(404).json({ error: 'Venue not found.' });
    }

    const updatedAvail = typeof isAvailable === 'boolean' ? isAvailable : Boolean(venue.is_available);
    const updatedCap = capacity !== undefined ? Number(capacity) : venue.capacity;
    if (!Number.isInteger(updatedCap) || updatedCap <= 0) {
      return res.status(400).json({ error: 'Capacity must be a positive integer.' });
    }
    const updatedName = name && String(name).trim() ? String(name).trim() : venue.name;

    try {
      venuesRepo.update(venueId, {
        name: updatedName,
        capacity: updatedCap,
        isAvailable: updatedAvail,
      });

      auditRepo.log(
        req.user.id,
        `Updated venue "${updatedName}" (Available: ${updatedAvail ? 'Yes' : 'No'}, Capacity: ${updatedCap})`
      );
      return res.json({ message: 'Venue updated successfully.' });
    } catch (err) {
      return handleDbWriteError(res, err, 'Another venue already uses that name.', 'updating venue');
    }
  }
);

router.delete('/venues/:id', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const venueId = Number(req.params.id);
  const venue = venuesRepo.findById(venueId);
  if (!venue) {
    return res.status(404).json({ error: 'Venue not found.' });
  }

  const resCount = venuesRepo.countReservations(venueId);
  if (resCount > 0) {
    return res.status(409).json({
      error: `Cannot delete "${venue.name}" because it has ${resCount} reservation record(s). Please mark the venue unavailable (deactivated) instead.`,
      canDeactivate: true,
    });
  }

  venuesRepo.deleteById(venueId);
  auditRepo.log(req.user.id, `Deleted venue "${venue.name}"`);
  return res.json({ message: `Deleted venue "${venue.name}".` });
});

// ============================================================================
// 4. EQUIPMENT MANAGEMENT
// ============================================================================

router.post('/equipment', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const { name } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Equipment name is required.' });
  }

  try {
    const id = equipmentRepo.create({ name: String(name).trim() });
    auditRepo.log(req.user.id, `Added equipment item "${String(name).trim()}"`);
    return res.status(201).json({ id, message: 'Equipment added successfully.' });
  } catch (err) {
    return handleDbWriteError(
      res,
      err,
      'An equipment item with that name already exists.',
      'creating equipment'
    );
  }
});

router.patch('/equipment/:id', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const eqId = Number(req.params.id);
  const eq = equipmentRepo.findById(eqId);
  if (!eq) {
    return res.status(404).json({ error: 'Equipment item not found.' });
  }

  const { name, isActive } = req.body;
  const updatedName = name && String(name).trim() ? String(name).trim() : eq.name;
  const updatedActive = typeof isActive === 'boolean' ? isActive : Boolean(eq.is_active);

  try {
    equipmentRepo.update(eqId, { name: updatedName, isActive: updatedActive });
    auditRepo.log(
      req.user.id,
      `Updated equipment "${updatedName}" (Active: ${updatedActive ? 'Yes' : 'No'})`
    );
    return res.json({ message: 'Equipment updated successfully.' });
  } catch (err) {
    return handleDbWriteError(
      res,
      err,
      'Another equipment item already uses that name.',
      'updating equipment'
    );
  }
});

router.delete('/equipment/:id', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const eqId = Number(req.params.id);
  const eq = equipmentRepo.findById(eqId);
  if (!eq) {
    return res.status(404).json({ error: 'Equipment item not found.' });
  }

  const usageCount = equipmentRepo.countUsage(eqId);
  if (usageCount > 0) {
    return res.status(409).json({
      error: `Cannot delete "${eq.name}" because it is linked to ${usageCount} reservation(s). Please deactivate it instead.`,
      canDeactivate: true,
    });
  }

  equipmentRepo.deleteById(eqId);
  auditRepo.log(req.user.id, `Deleted equipment item "${eq.name}"`);
  return res.json({ message: `Deleted equipment "${eq.name}".` });
});

// ============================================================================
// 5. RBAC PERMISSION TOGGLES
// ============================================================================

router.patch('/permissions', authenticateToken, requireRoles(ROLES.SYSTEM_ADMIN), (req, res) => {
  const { role, permissionKey, enabled } = req.body;
  if (!role || !permissionKey || typeof enabled !== 'boolean') {
    return res
      .status(400)
      .json({ error: 'role, permissionKey, and boolean enabled are required.' });
  }

  permissionsRepo.upsert(role, permissionKey, enabled);
  auditRepo.log(
    req.user.id,
    `Toggled permission "${permissionKey}" for role "${role}" to ${enabled ? 'ENABLED' : 'DISABLED'}`
  );

  return res.json({ message: 'Role permission updated.' });
});

export default router;
