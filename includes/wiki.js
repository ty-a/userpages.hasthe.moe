const WIKI_HOST = /^[\w-]+\.(?:fandom\.com|wikia\.org|gamepedia\.com)$/;
// The path starts with a language on wikis that aren't in English, such as
// /fr/wiki/Page, /pt-br/index.php or /zh-hk/f/p/123
const WIKI_PATH = /^\/(?:([a-z]{2,3}(?:-[a-z]+)*)\/)?(?:f|index|wiki)/;

/**
 * Finds the wiki that a link to a page or discussion belongs to.
 * Returns its api.php address and language, or null if it isn't a wiki link.
 */
export function parseWikiUrl(link) {
  const url = URL.parse(link);
  if (!url || !['http:', 'https:'].includes(url.protocol) || !WIKI_HOST.test(url.hostname)) {
    return null;
  }
  const match = WIKI_PATH.exec(url.pathname);
  if (!match) {
    return null;
  }

  const [, language] = match;
  return {
    api: `https://${url.hostname}/${language ? `${language}/` : ''}api.php`,
    // Gamepedia is considered a language, its other languages aren't supported
    language: url.hostname.endsWith('.gamepedia.com') ? 'Gamepedia' : language ?? 'en',
  };
}
