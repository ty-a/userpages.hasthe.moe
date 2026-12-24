import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakeFandom, startSite } from './helpers.js';

const fandom = fakeFandom();
const { default: createPageCreator } = await import('../includes/fandom.js');
const { parseWikiUrl } = await import('../includes/wiki.js');

const users = {
  Ty: { en: 'english', fr: 'french', Gamepedia: 'gamepedia' },
  Fandom: { en: 'english' },
  German: { de: 'german' },
};

async function api(t, options = {}) {
  const createPage = createPageCreator({ username: 'bot', password: 'secret' }, { retryDelay: 30 });
  const site = await startSite(t, { users, createPage, ...options });
  return async (fields) => {
    // the same request that userpage-irc sends
    const form = { user: 'Ty', url: 'https://a.fandom.com/wiki/Page', apikey: 'key', ...fields };
    const response = await fetch(`${site.url}/api/create/`, { method: 'POST', body: new URLSearchParams(form) });
    return { code: response.status, ...await response.json() };
  };
}

test('wiki links are parsed', () => {
  const cases = {
    'https://a.fandom.com/f/p/1': ['https://a.fandom.com/api.php', 'en'],
    'http://a.fandom.com/index.php?title=X/f': ['https://a.fandom.com/api.php', 'en'],
    'https://a.fandom.com/wiki/Foo/index': ['https://a.fandom.com/api.php', 'en'],
    'https://a.fandom.com/fr/f': ['https://a.fandom.com/fr/api.php', 'fr'],
    'https://a.wikia.org/pt-br/wiki/Foo': ['https://a.wikia.org/pt-br/api.php', 'pt-br'],
    'https://a-b.gamepedia.com/index.php?diff=1': ['https://a-b.gamepedia.com/api.php', 'Gamepedia'],
  };
  for (const [url, [wiki, language]] of Object.entries(cases)) {
    assert.deepEqual(parseWikiUrl(url), { api: wiki, language }, url);
  }
  for (const url of [
    '', 'x', 'https://a.fandom.com', 'https://evil.test/?https://a.fandom.com/f', 'https://a.fandom.com.evil.test/f',
    'https://a.fandom.com@evil.test/f', 'ftp://a.fandom.com/f',
  ]) {
    assert.equal(parseWikiUrl(url), null, url);
  }
});

test('bad requests are refused', async (t) => {
  const create = await api(t);
  const before = fandom.requests.length;
  assert.deepEqual(await create({ apikey: 'no' }), { code: 403, status: false, reason: 'invalid api key' });
  assert.deepEqual(await create({ user: 'constructor' }), { code: 200, status: false, reason: 'not a followed user' });
  assert.deepEqual(await create({ url: 'https://a.fandom.com/' }), { code: 400, status: false, reason: 'invalid URL' });
  assert.equal((await create({ user: 'Fandom', url: 'https://a.gamepedia.com/f' })).reason, 'Gamepedia Wiki, but no Gamepedia template.');
  assert.equal((await create({ user: 'German' })).reason, 'no English template fallback');
  assert.equal(fandom.requests.length, before);
});

test('requests without a usable body are refused', async (t) => {
  const { url } = await startSite(t, { users });
  assert.equal((await fetch(`${url}/api/create`, { method: 'POST' })).status, 400);
  const response = await fetch(`${url}/api/create`, {
    method: 'POST', body: '{', headers: { 'content-type': 'application/json' },
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).status, false);
});

test('an empty api key turns the API off', async (t) => {
  const create = await api(t, { config: { sessionSecret: 'test', apikey: '' } });
  assert.equal((await create({ apikey: '' })).code, 403);
});

test('failed logins are reported, and do not block later requests', async (t) => {
  const create = await api(t);
  fandom.loginWorks = false;
  assert.equal((await create()).reason, '[create] login promise rejected; check credentials');
  fandom.loginWorks = true;
  assert.deepEqual(await create({ url: 'https://later.fandom.com/f' }), { code: 200, status: true, reason: 'page created' });
});

test('pages are created once, in the language of the wiki', async (t) => {
  const create = await api(t);
  assert.equal((await create({ url: 'https://b.fandom.com/fr/f' })).status, true);
  assert.equal((await create({ url: 'https://b.fandom.com/es/f' })).status, true);
  assert.equal(fandom.pages.get('https://b.fandom.com/fr/api.php User:Ty'), 'french');
  assert.equal(fandom.pages.get('https://b.fandom.com/es/api.php User:Ty'), 'english');
  assert.equal((await create({ url: 'https://b.fandom.com/fr/f' })).reason, 'userpage already exists');
});

test('requests at the same time end up on the right wikis', async (t) => {
  const create = await api(t);
  // every wiki has its own edit token, so the kept one is always out of date
  fandom.token = (url) => url;
  const wikis = ['c', 'd', 'e', 'f', 'g'];
  const results = await Promise.all(wikis.map((wiki) => create({ url: `https://${wiki}.fandom.com/f` })));
  assert.ok(results.every(({ status }) => status));
  for (const wiki of wikis) {
    assert.ok(fandom.pages.has(`https://${wiki}.fandom.com/api.php User:Ty`), wiki);
  }
});
