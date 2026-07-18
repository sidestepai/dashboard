/**
 * Static custom-header CSRF defense. A cross-site page cannot set a custom
 * request header without a CORS preflight (which our BFF never grants), so
 * requiring this header on state-changing routes blocks forged requests even
 * beyond SameSite=Strict. Cheap and effective (IETF browser-based-apps draft).
 */
import type { RequestHandler } from 'express';

export const CSRF_HEADER = 'x-sidestep';

export const requireCsrfHeader: RequestHandler = (req, res, next) => {
  if (req.get(CSRF_HEADER) !== '1') {
    res.status(403).json({ error: 'missing_csrf_header' });
    return;
  }
  next();
};
