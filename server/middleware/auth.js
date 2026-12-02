import jwt from 'jsonwebtoken';
import config from '../config.js';
import { usersRepo, permissionsRepo } from '../db/repository.js';
import { ROLES } from '../../shared/constants.js';

/**
 * Middleware: Verify Bearer JWT token and attach active user (without password_hash) to req.user
 */
export function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = usersRepo.findByIdWithRso(payload.id);

    if (!user) {
      return res.status(401).json({ error: 'User account no longer exists.' });
    }

    if (!user.is_active) {
      return res
        .status(403)
        .json({ error: 'This user account has been deactivated by the System Admin.' });
    }

    const permissions = permissionsRepo.getMapByRole(user.role);

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      rso_id: user.rso_id,
      rso_name: user.rso_name,
      rso_type: user.rso_type,
      is_active: Boolean(user.is_active),
      must_change_password: Boolean(user.must_change_password),
      permissions,
    };
    next();
  } catch {
    return res.status(403).json({ error: 'Invalid or expired authentication token.' });
  }
}

/**
 * Middleware Factory: Enforce that req.user.role is in the allowedRoles array.
 */
export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Role '${req.user.role}' is not authorized for this resource.`,
      });
    }
    next();
  };
}

/**
 * Middleware Factory: Enforce that a specific permission_key is enabled for req.user.role
 * in the role_permissions table (or that the user is System Admin).
 */
export function requirePermission(permissionKey) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.user.role === ROLES.SYSTEM_ADMIN) {
      return next();
    }
    if (!permissionsRepo.isEnabled(req.user.role, permissionKey)) {
      return res.status(403).json({
        error: `Permission '${permissionKey}' is disabled for role '${req.user.role}'.`,
      });
    }
    next();
  };
}
