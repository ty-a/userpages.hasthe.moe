import Database from 'better-sqlite3';

const ONE_DAY = 1000 * 60 * 60 * 24;

/**
 * SQLite session store. It uses the same table as connect-sqlite3, which this
 * site used before, so existing sessions keep working.
 */
export default function createSessionStore({ Store }) {
  return class SQLiteStore extends Store {
    #select;
    #upsert;
    #touch;
    #delete;

    constructor(file) {
      super();
      const db = new Database(file);
      db.exec('CREATE TABLE IF NOT EXISTS sessions (sid PRIMARY KEY, expired, sess)');

      this.#select = db.prepare('SELECT sess FROM sessions WHERE sid = ? AND expired >= ?');
      this.#upsert = db.prepare('INSERT OR REPLACE INTO sessions(sid, expired, sess) VALUES (?, ?, ?)');
      this.#touch = db.prepare('UPDATE sessions SET expired = ? WHERE sid = ?');
      this.#delete = db.prepare('DELETE FROM sessions WHERE sid = ?');

      const deleteExpired = db.prepare('DELETE FROM sessions WHERE expired < ?');
      deleteExpired.run(Date.now());
      setInterval(() => deleteExpired.run(Date.now()), ONE_DAY).unref();
    }

    get(sid, callback) {
      this.#run(callback, () => {
        const row = this.#select.get(sid, Date.now());
        return row ? JSON.parse(row.sess) : null;
      });
    }

    set(sid, session, callback) {
      this.#run(callback, () => {
        this.#upsert.run(sid, expiryOf(session), JSON.stringify(session));
      });
    }

    touch(sid, session, callback) {
      this.#run(callback, () => {
        this.#touch.run(expiryOf(session), sid);
      });
    }

    destroy(sid, callback) {
      this.#run(callback, () => {
        this.#delete.run(sid);
      });
    }

    #run(callback = () => {}, query) {
      let result;
      try {
        result = query();
      } catch (err) {
        return callback(err);
      }
      callback(null, result);
    }
  };
}

function expiryOf(session) {
  const expires = session.cookie?.expires;
  return expires ? new Date(expires).getTime() : Date.now() + ONE_DAY;
}
