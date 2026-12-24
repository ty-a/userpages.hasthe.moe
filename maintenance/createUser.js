#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { openUserDb } from '../includes/db.js';

const { values: { user, password } } = parseArgs({
  options: { user: { type: 'string' }, password: { type: 'string' } },
});

if (!user || !password) {
  console.error('Usage: node maintenance/createUser.js --user [name] --password [password]');
  process.exit(1);
}

const accounts = openUserDb(fileURLToPath(new URL('../db/db.sqlite3', import.meta.url)));
if (await accounts.create(user, password)) {
  console.log('User created successfully!');
} else {
  console.error('Unable to create user. User account already exists');
  process.exitCode = 1;
}
