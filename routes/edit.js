import { Router } from 'express';
import { requireLogin } from '../includes/auth.js';

const LANGUAGE = /^[\w-]{1,20}$/;

export default function editRouter({ templates }) {
  const router = Router();
  router.use(requireLogin('Please login before editing userpages.'));

  router.get('/', (req, res) => {
    const { user } = req.query;
    if (typeof user === 'string' && user !== '') {
      return res.redirect(`/edit/${encodeURIComponent(user)}`);
    }
    res.render('edit_blank', { title: 'Edit userpages' });
  });

  router.get('/:user', (req, res) => {
    const username = req.params.user;
    const pages = templates.get(username);
    if (!pages) {
      req.flash('primary', 'Creating new user');
    }
    renderForm(res, username, pages);
  });

  router.post('/:user', async (req, res) => {
    // The form can be saved under another name
    const { user: username = req.params.user, ...fields } = req.body ?? {};
    const { pages, error } = readPages(username, fields);
    if (error) {
      req.flash('danger', error);
      return renderForm(res.status(400), String(username), pages);
    }

    try {
      await templates.set(username, pages);
    } catch (err) {
      console.error(err);
      req.flash('danger', 'Unable to write new config file. Please contact @tya.');
      return renderForm(res.status(500), username, pages);
    }

    const action = Object.keys(pages).length === 0 ? 'Deleted' : 'Updated';
    req.flash('success', `${action} userpage templates for ${username}`);
    res.redirect('/');
  });

  return router;
}

function renderForm(res, username, pages = {}) {
  res.render('edit', { title: 'Edit userpages', username, pages });
}

function readPages(username, fields) {
  const pages = Object.fromEntries(Object.entries(fields).map(([language, template]) => [
    // ensure we have consistent casing
    language.toLowerCase() === 'gamepedia' ? 'Gamepedia' : language,
    template,
  ]));

  let error;
  if (typeof username !== 'string' || username.trim() === '') {
    error = 'Please enter a username.';
  } else if (Object.keys(pages).some((language) => !LANGUAGE.test(language))) {
    error = 'Language codes can only have letters, numbers and dashes.';
  } else if (Object.values(pages).some((page) => typeof page !== 'string' || page.trim() === '')) {
    error = 'Please fill in every userpage, or delete the ones you do not need.';
  }
  return { pages, error };
}
