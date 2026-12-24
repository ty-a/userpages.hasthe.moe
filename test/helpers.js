import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';

/**
 * Stands in for needle, the HTTP client of tynodemw, so nothing is sent to
 * Fandom. Must be called before tynodemw is imported.
 */
export function fakeFandom() {
  const require = createRequire(import.meta.url);
  const needle = createRequire(require.resolve('tynodemw')).resolve('needle');
  const fandom = { pages: new Map(), requests: [], token: () => 'token', loginWorks: true };

  const respond = (method, url, data) => {
    if (url.endsWith('/fandom-auth/login')) {
      return { cookies: fandom.loginWorks ? { fandom_session: 'session' } : {} };
    }
    if (data.meta === 'tokens') {
      return { body: { query: { tokens: { csrftoken: fandom.token(url) } } } };
    }
    if (data.action === 'query') {
      const content = fandom.pages.get(`${url} ${data.titles}`);
      const revisions = content && [{ slots: { main: { '*': content } } }];
      return { body: { query: { pages: { 1: { revisions } } } } };
    }
    if (data.token !== fandom.token(url)) {
      return { body: { error: { code: 'badtoken' } } };
    }
    fandom.pages.set(`${url} ${data.title}`, data.text);
    return { body: { edit: { result: 'Success' } } };
  };

  require.cache[needle] = {
    id: needle,
    loaded: true,
    exports: async (method, url, data) => {
      fandom.requests.push({ method, url, data });
      await new Promise((resolve) => setTimeout(resolve, 2));
      return respond(method, url, data);
    },
  };
  return fandom;
}

export function temporaryDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'userpages-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export async function startSite(t, { users = {}, ...options } = {}) {
  const { default: createApp } = await import('../app.js');
  const dir = temporaryDir(t);
  const templatesFile = path.join(dir, 'users.json');
  writeFileSync(templatesFile, JSON.stringify(users));
  const config = { sessionSecret: 'test', apikey: 'key', username: 'bot', password: 'secret' };

  const server = http.createServer(createApp({ config, dbDir: dir, templatesFile, ...options }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return { dir, templatesFile, url: `http://127.0.0.1:${server.address().port}` };
}

/** A minimal browser that remembers its cookie. */
export function client({ url }) {
  let cookie = '';
  return async (target, { form, headers, ...init } = {}) => {
    const response = await fetch(url + target, {
      redirect: 'manual',
      method: form ? 'POST' : 'GET',
      body: form && new URLSearchParams(form),
      ...init,
      headers: { cookie, ...headers },
    });
    cookie = response.headers.getSetCookie()[0]?.split(';')[0] ?? cookie;
    return response;
  };
}
