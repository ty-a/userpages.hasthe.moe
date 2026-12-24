import path from 'node:path';
import express from 'express';
import session from 'express-session';
import createError from 'http-errors';
import helmet from 'helmet';
import logger from 'morgan';
import { Passport } from 'passport';

import { openUserDb } from './includes/db.js';
import createPageCreator from './includes/fandom.js';
import flash from './includes/flash.js';
import configurePassport from './includes/passport.js';
import createSessionStore from './includes/sessionstore.js';
import openTemplates from './includes/templates.js';
import apiRouter from './routes/api.js';
import editRouter from './routes/edit.js';
import indexRouter from './routes/index.js';
import loginRouter from './routes/login.js';
import logoutRouter from './routes/logout.js';
import usersRouter from './routes/users.js';

const root = import.meta.dirname;
const ONE_WEEK = 1000 * 60 * 60 * 24 * 7;

export default function createApp({
  config,
  dbDir = path.join(root, 'db'),
  templatesFile = path.join(root, 'config/users.json'),
  createPage = createPageCreator(config),
}) {
  const app = express();
  const production = app.get('env') === 'production';

  const accounts = openUserDb(path.join(dbDir, 'db.sqlite3'));
  const templates = openTemplates(templatesFile);
  const SessionStore = createSessionStore(session);
  const passport = new Passport();
  configurePassport(passport, accounts);

  app.set('trust proxy', 1); // trust first proxy
  app.set('views', path.join(root, 'views'));
  app.set('view engine', 'pug');

  if (app.get('env') !== 'test') {
    app.use(logger('dev'));
  }
  app.use(helmet({
    contentSecurityPolicy: {
      // the dev environment is http
      directives: { upgradeInsecureRequests: production ? [] : null },
    },
    // HTTPS is handled by the proxy, so HSTS belongs there too
    strictTransportSecurity: false,
  }));

  app.use('/vendor/bootstrap', express.static(path.join(root, 'node_modules/bootstrap/dist')));
  app.use(express.static(path.join(root, 'public')));

  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  // The API is used by scripts, which have no session
  app.use('/api', apiRouter({ config, templates, createPage }));

  app.use(session({
    store: new SessionStore(path.join(dbDir, 'sessions.db')),
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: production, // dev env is http
      sameSite: 'lax',
      maxAge: ONE_WEEK,
    },
  }));
  app.use(passport.session());
  app.use(flash);

  app.use((req, res, next) => {
    res.locals.user = req.user;
    next();
  });

  app.use('/', indexRouter());
  app.use('/users', usersRouter({ templates }));
  app.use('/edit', editRouter({ templates }));
  app.use('/login', loginRouter({ passport }));
  app.use('/logout', logoutRouter());

  // catch 404 and forward to error handler
  app.use((req, res, next) => next(createError(404)));

  // error handler
  app.use((err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }

    const status = err.status || 500;
    const development = app.get('env') === 'development';
    if (status >= 500) {
      console.error(err);
    }

    // only provide error details in development
    const message = development || status < 500 ? err.message : 'Something went wrong';
    res.status(status);
    if (req.path.startsWith('/api/')) {
      return res.json({ status: false, reason: message });
    }
    res.render('error', { title: 'Error', message, stack: development ? err.stack : '' });
  });

  return app;
}
