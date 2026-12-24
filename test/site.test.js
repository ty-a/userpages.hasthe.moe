import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import { client, startSite } from './helpers.js';

// Written by bcryptjs 2, which this site used before
const PASSWORD = 'pässwörd€';
const HASH = '$2a$04$OCbZ60GDtpBr3SoslXe2vu10E0wyXfAWgeYBrTBRDaak/Ccxd0//m';

const users = { 'A/b?': { en: '<b>hi</b>', Gamepedia: 'gp' } };

async function loggedIn(site) {
  const db = new Database(path.join(site.dir, 'db.sqlite3'));
  db.prepare('INSERT INTO users(userName, userPassword) VALUES (?, ?)').run('Ty', HASH);
  db.close();
  const request = client(site);
  const response = await request('/login', { form: { username: 'Ty', password: PASSWORD } });
  assert.equal(response.headers.get('location'), '/');
  return request;
}

const saved = (site) => JSON.parse(readFileSync(site.templatesFile, 'utf8'));

test('public pages render', async (t) => {
  const request = client(await startSite(t));
  for (const page of ['/', '/login', '/vendor/bootstrap/css/bootstrap.min.css', '/vendor/bootstrap/js/bootstrap.min.js']) {
    assert.equal((await request(page)).status, 200, page);
  }
  assert.equal((await request('/nope')).status, 404);
});

test('userpages need a login', async (t) => {
  const site = await startSite(t, { users });
  for (const [page, init] of [['/users'], ['/edit'], ['/edit/x'], ['/edit/x', { form: { user: 'x', en: 'x' } }]]) {
    const response = await client(site)(page, init);
    assert.equal(response.headers.get('location'), '/', page);
  }
  assert.deepEqual(saved(site), users);
});

test('sessions created by the old version still work', async (t) => {
  const site = await startSite(t);
  await loggedIn(site);
  const { sign } = (await import('cookie-signature')).default;
  const db = new Database(path.join(site.dir, 'sessions.db'));
  const session = {
    cookie: { originalMaxAge: 604800000, expires: new Date(Date.now() + 1e6), httpOnly: true, path: '/' },
    passport: { user: 1 },
    flash: [{ type: 'success', message: 'old message' }],
  };
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run('oldsid', Date.now() + 1e6, JSON.stringify(session));
  db.close();
  const headers = { cookie: `connect.sid=${encodeURIComponent(`s:${sign('oldsid', 'test')}`)}` };
  const response = await fetch(`${site.url}/users`, { headers, redirect: 'manual' });
  assert.equal(response.status, 200);
  assert.match(await response.text(), /old message/);
});

test('a failed login shows an error once', async (t) => {
  const request = client(await startSite(t));
  const response = await request('/login', { form: { username: 'Ty', password: 'wrong' } });
  assert.equal(response.headers.get('location'), '/login');
  assert.match(await (await request('/login')).text(), /alert-danger.*Invalid username or password/);
  assert.doesNotMatch(await (await request('/login')).text(), /Invalid username or password/);
});

test('logging out ends the session', async (t) => {
  const request = await loggedIn(await startSite(t));
  assert.match(await (await request('/')).text(), /Logged in as: Ty/);
  await request('/logout', { form: {} });
  assert.match(await (await request('/')).text(), /Logged out successfully/);
  assert.equal((await request('/users')).status, 302);
});

test('usernames and templates are escaped', async (t) => {
  const request = await loggedIn(await startSite(t, { users }));
  const table = await (await request('/users')).text();
  assert.match(table, /&lt;b&gt;hi/);
  assert.match(table, /href="\/edit\/A%2Fb%3F"/);
  assert.equal((await request('/edit?user=A/b?')).headers.get('location'), '/edit/A%2Fb%3F');
  assert.match(await (await request('/edit/A%2Fb%3F')).text(), /name="en"[^>]*value="&lt;b&gt;hi/);
});

test('templates can be added, renamed and deleted', async (t) => {
  const site = await startSite(t, { users });
  const request = await loggedIn(site);

  await request('/edit/New', { form: { user: 'New', en: 'one', gamepedia: 'two' } });
  assert.match(await (await request('/')).text(), /Updated userpage templates for New/);
  assert.deepEqual(saved(site), { ...users, New: { en: 'one', Gamepedia: 'two' } });

  await request('/edit/New', { form: { user: 'Copy', en: 'one' } });
  assert.deepEqual(saved(site).Copy, { en: 'one' });

  await request('/edit/New', { form: { user: 'New' } });
  assert.match(await (await request('/')).text(), /Deleted userpage templates for New/);
  assert.deepEqual(Object.keys(saved(site)), ['A/b?', 'Copy']);
});

test('invalid templates are not saved', async (t) => {
  const site = await startSite(t, { users });
  const request = await loggedIn(site);
  for (const form of [{ user: ' ', en: 'x' }, { user: 'x', 'e<n': 'x' }, { user: 'x', en: '' }]) {
    const response = await request('/edit/x', { form });
    assert.equal(response.status, 400);
    assert.match(await response.text(), /alert-danger/);
  }
  assert.deepEqual(saved(site), users);
});

test('saving at the same time keeps every change', async (t) => {
  const site = await startSite(t);
  const request = await loggedIn(site);
  const names = Array.from({ length: 10 }, (_, i) => `User ${i}`).concat('__proto__');
  await Promise.all(names.map((user) => request('/edit/x', { form: { user, en: user } })));
  assert.deepEqual(Object.keys(saved(site)).sort(), names.sort());
});
