# userpages.hasthe.moe
The site and API behind "I make userpages", which creates userpages on Fandom wikis for the users it follows.

## Running it
Needs Node.js 22.12 or newer.

 1. `npm ci`
 2. Copy `config/config.json.sample` to `config/config.json` and fill it in. Use a long random string for `sessionSecret` and `apikey`, for example from `openssl rand -hex 32`.
 3. `node maintenance/createUser.js --user [name] --password [password]` to make an account for the site.
 4. `npm start`, or `npm run devstart` to restart on changes. `PORT` sets the port (default 3001).

In production, set `NODE_ENV=production` and run it behind an HTTPS proxy that sends `X-Forwarded-Proto`. Session cookies are only sent over HTTPS then.

Config options
 * `sessionSecret`: signs the session cookies
 * `apikey`: needed to use the API. Leave it empty to turn the API off.
 * `username` and `password`: the Fandom account that creates the pages

The userpage templates are in `config/users.json`, which the edit page writes to. See `config/users.json.sample` for the format.

## API
`POST /api/create` with `user`, `url` (any page on the wiki) and `apikey`. It creates the user's page on that wiki if it doesn't exist, and answers with `{"status": true or false, "reason": "..."}`.

Run the tests with `npm test`.
