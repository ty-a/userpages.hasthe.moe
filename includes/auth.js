import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (value) => createHash('sha256').update(value).digest();

/** Middleware that sends visitors to the front page with a message. */
export function requireLogin(message) {
  return (req, res, next) => {
    if (req.isAuthenticated()) {
      return next();
    }
    req.flash('danger', message);
    res.redirect('/');
  };
}

/** Never matches if no key is configured. */
export function isApiKey(given, config) {
  const expected = String(config.apikey ?? '');
  if (expected === '' || typeof given !== 'string') {
    return false;
  }
  return timingSafeEqual(digest(given), digest(expected));
}
