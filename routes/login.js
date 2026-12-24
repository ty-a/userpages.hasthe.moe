import { Router } from 'express';

export default function loginRouter({ passport }) {
  const router = Router();

  router.get('/', (req, res) => {
    res.render('login', { title: 'Login' });
  });

  router.post('/', passport.authenticate('local-login', {
    successRedirect: '/',
    failureRedirect: '/login',
    failureFlash: true,
  }));

  return router;
}
