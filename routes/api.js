import { Router } from 'express';
import { isApiKey } from '../includes/auth.js';
import { parseWikiUrl } from '../includes/wiki.js';

export default function apiRouter({ config, templates, createPage }) {
  const router = Router();

  router.get('/', (req, res) => {
    res.json({ status: false, reason: "must be POST'd" });
  });

  router.post('/create', async (req, res) => {
    const fail = (status, reason) => res.status(status).json({ status: false, reason });
    const { user, url, apikey } = req.body ?? {};

    if ([user, url, apikey].some((value) => typeof value !== 'string')) {
      return fail(400, 'missing parameter(s)');
    }
    if (!isApiKey(apikey, config)) {
      return fail(403, 'invalid api key');
    }

    const userTemplates = templates.get(user);
    if (!userTemplates) {
      return fail(200, 'not a followed user');
    }

    const wiki = parseWikiUrl(url);
    if (!wiki) {
      return fail(400, 'invalid URL');
    }

    const { content, reason } = pickTemplate(userTemplates, wiki.language);
    if (reason) {
      return fail(200, reason);
    }

    res.json(await createPage({
      api: wiki.api,
      title: `User:${user}`,
      content,
      summary: `Creating userpage for ${user}`,
    }));
  });

  return router;
}

function pickTemplate(userTemplates, language) {
  if (Object.hasOwn(userTemplates, language)) {
    return { content: userTemplates[language] };
  }
  // Fandom templates don't work on Gamepedia
  if (language === 'Gamepedia') {
    return { reason: 'Gamepedia Wiki, but no Gamepedia template.' };
  }
  if (Object.hasOwn(userTemplates, 'en')) {
    return { content: userTemplates.en };
  }
  return { reason: 'no English template fallback' };
}
