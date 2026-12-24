import { Router } from 'express';
import { requireLogin } from '../includes/auth.js';

export default function usersRouter({ templates }) {
  const router = Router();

  router.get('/', requireLogin('Please login.'), (req, res) => {
    res.render('users', { title: 'Userpages', users: templates.all() });
  });

  return router;
}
