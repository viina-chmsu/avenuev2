import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import config from '../config.js';
import { usersRepo, permissionsRepo, auditRepo } from '../db/repository.js';
import { authenticateToken } from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/security.js';
import { BUSINESS_RULES } from '../../shared/constants.js';

const router = express.Router();

// POST /api/auth/login (Rate-limited)
router.post('/login', loginRateLimiter, (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const userRecord = usersRepo.findByEmailForAuth(String(email).trim());
  if (!userRecord) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  if (!userRecord.is_active) {
    return res.status(403).json({
      error: 'Your account has been deactivated. Please contact the System Admin.',
    });
  }

  const validPassword = bcrypt.compareSync(String(password), userRecord.password_hash);
  if (!validPassword) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const permissions = permissionsRepo.getMapByRole(userRecord.role);

  // Never include password_hash in the response or token payload
  const safeUser = {
    id: userRecord.id,
    name: userRecord.name,
    email: userRecord.email,
    role: userRecord.role,
    rso_id: userRecord.rso_id,
    rso_name: userRecord.rso_name,
    rso_type: userRecord.rso_type,
    is_active: Boolean(userRecord.is_active),
    must_change_password: Boolean(userRecord.must_change_password),
    permissions,
  };

  const token = jwt.sign(
    { id: safeUser.id, role: safeUser.role, email: safeUser.email },
    config.jwtSecret,
    { expiresIn: config.jwtExpiry }
  );

  auditRepo.log(safeUser.id, `User logged in (${safeUser.role})`);

  return res.json({ token, user: safeUser });
});

// GET /api/auth/me
router.get('/me', authenticateToken, (req, res) => {
  return res.json({ user: req.user });
});

// POST /api/auth/change-password (allows users with must_change_password=true to update credentials)
router.post('/change-password', authenticateToken, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }

  if (String(newPassword).length < BUSINESS_RULES.MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      error: `New password must be at least ${BUSINESS_RULES.MIN_PASSWORD_LENGTH} characters long.`,
    });
  }

  if (String(currentPassword) === String(newPassword)) {
    return res.status(400).json({
      error: 'New password must be different from your current password.',
    });
  }

  const rawUser = usersRepo.findByIdRaw(req.user.id);
  if (!rawUser || !bcrypt.compareSync(String(currentPassword), rawUser.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  const newHash = bcrypt.hashSync(String(newPassword), BUSINESS_RULES.BCRYPT_SALT_ROUNDS);
  usersRepo.updatePassword(req.user.id, newHash, false);
  auditRepo.log(req.user.id, 'User updated their account password');

  return res.json({ message: 'Password updated successfully.' });
});

export default router;
