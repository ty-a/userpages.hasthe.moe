import { readFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';

/**
 * The userpage templates, stored in a JSON file as
 * { username: { language: template } }.
 */
export default function openTemplates(file) {
  // A Map, so that names such as "constructor" are not special
  let users = new Map(Object.entries(read(file)));
  let lastWrite = Promise.resolve();

  async function save(username, templates) {
    const updated = new Map(users);
    if (Object.keys(templates).length > 0) {
      updated.set(username, templates);
    } else {
      updated.delete(username);
    }

    // Write to another file first, so a crash can't leave half a file behind
    const temporary = `${file}.tmp`;
    await writeFile(temporary, JSON.stringify(Object.fromEntries(updated), null, 5));
    await rename(temporary, file);
    users = updated;
  }

  return {
    all: () => [...users],
    get: (username) => users.get(username),

    /** Replaces a user's templates. No templates means the user is deleted. */
    set(username, templates) {
      const write = lastWrite.then(() => save(username, templates));
      lastWrite = write.catch(() => {}); // the caller handles the error
      return write;
    },
  };
}

function read(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') {
      return {};
    }
    throw err;
  }
}
