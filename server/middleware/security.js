import config from '../config.js';

/**
 * Helmet-equivalent HTTP security headers middleware and Login Rate Limiter
 */
export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.removeHeader('X-Powered-By');
  next();
}

const loginAttemptsByIp = new Map();

/**
 * Rate limiter for POST /api/auth/login driven by config.rateLimitWindowMs and
 * config.rateLimitMaxAttempts (from environment variables / shared constants).
 */
export function loginRateLimiter(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = loginAttemptsByIp.get(ip);

  if (!entry || now - entry.windowStart > config.rateLimitWindowMs) {
    loginAttemptsByIp.set(ip, { count: 1, windowStart: now });
    return next();
  }

  entry.count += 1;
  if (entry.count > config.rateLimitMaxAttempts) {
    const retryAfterSec = Math.ceil((config.rateLimitWindowMs - (now - entry.windowStart)) / 1000);
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: `Too many login attempts from this IP. Please try again in ${Math.ceil(retryAfterSec / 60)} minute(s).`,
    });
  }

  next();
}
