import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';

const BCRYPT_ROUNDS = 12;

/** Opens the accounts that can log in to this site, creating the table if needed. */
export function openUserDb(file) {
  const db = new Database(file);
  db.exec(readFileSync(new URL('../sql/users.sql', import.meta.url), 'utf8'));

  const selectById = db.prepare('SELECT userId, userName FROM users WHERE userId = ?');
  const selectByName = db.prepare('SELECT userId, userName, userPassword FROM users WHERE userName = ?');
  const insert = db.prepare('INSERT INTO users(userName, userPassword) VALUES (?, ?)');

  return {
    getById(userId) {
      return selectById.get(userId);
    },

    /** Resolves to the user, or null if the username or password is wrong. */
    async login(username, password) {
      if (typeof username !== 'string' || typeof password !== 'string') {
        return null;
      }
      const row = selectByName.get(username);
      if (!row || !(await bcrypt.compare(password, row.userPassword))) {
        return null;
      }
      return { userId: row.userId, userName: row.userName };
    },

    /** Resolves to false if the username is already taken. */
    async create(username, password) {
      if (selectByName.get(username)) {
        return false;
      }
      insert.run(username, await bcrypt.hash(password, BCRYPT_ROUNDS));
      return true;
    },
  };
}
