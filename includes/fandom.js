import { setTimeout as sleep } from 'node:timers/promises';
import tymw from 'tynodemw';

const JOB_TIMEOUT = 60_000;
const TOKEN_RETRIES = 3;

/**
 * Returns a function that creates a page on a wiki if it doesn't exist yet,
 * and resolves to { status, reason }.
 *
 * tynodemw keeps the current wiki in a global, so pages are created one at a
 * time. Otherwise a page could end up on the wiki of another request.
 */
export default function createPageCreator({ username, password }, { retryDelay = 2000 } = {}) {
  tymw.setUserInfo(username, password);
  let queue = Promise.resolve();

  return function createPage(page) {
    const job = queue.then(() => withTimeout(create(page, retryDelay)));
    queue = job.catch(() => {}); // a failure must not stop the jobs after it
    return job;
  };
}

async function create({ api, title, content, summary }, retryDelay) {
  try {
    await tymw.logIn();
  } catch (err) {
    return failure('login promise rejected; check credentials', err);
  }

  tymw.setApiLink(api);
  try {
    if (await tymw.getPageContent(title) !== '') {
      return { status: false, reason: 'userpage already exists' };
    }
  } catch (err) {
    return failure('get page contents promise rejected', err);
  }

  let response;
  try {
    response = await tymw.edit(title, content, summary);
  } catch (err) {
    if (err?.error?.code === 'badtoken' && await appears(title, retryDelay)) {
      return { status: true, reason: 'page created' };
    }
    return failure('edit promise rejected', err);
  }

  if (!response || response.edit?.result === 'Failure') {
    return failure('edit failed', response);
  }
  return { status: true, reason: 'page created' };
}

/**
 * The edit token is kept between wikis, so it can be out of date. tynodemw
 * then rejects, but still tries again with a new token in the background.
 * Wait for that here, before the next job changes the wiki.
 */
async function appears(title, retryDelay) {
  for (let i = 0; i < TOKEN_RETRIES; i++) {
    await sleep(retryDelay);
    const content = await tymw.getPageContent(title).catch(() => '');
    if (content !== '') {
      return true;
    }
  }
  return false;
}

function failure(reason, details) {
  console.error(`[create] ${reason}`, details);
  return { status: false, reason: `[create] ${reason}` };
}

/** tynodemw never settles on some unexpected responses. */
async function withTimeout(promise) {
  const timer = new AbortController();
  try {
    return await Promise.race([
      promise,
      sleep(JOB_TIMEOUT, null, { signal: timer.signal }).then(() => failure('timed out')),
    ]);
  } finally {
    timer.abort();
  }
}
