import { Router } from 'express';

export default function logoutRouter() {
  const router = Router();

  // POST, so that other sites can't log people out with a link
  router.post('/', (req, res, next) => {
    req.logout((err) => {
      if (err) {
        return next(err);
      }
      req.flash('success', 'Logged out successfully');
      res.redirect('/');
    });
  });

  return router;
}
