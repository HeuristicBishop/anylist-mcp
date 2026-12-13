// Creates or updates the single server account the app runs with, from the
// app options. Import only after DATA_DIR and SERVER_SECRET_KEY are set.
import bcrypt from "bcrypt";
import { randomUUID } from "crypto";
import { getDb, getUserByEmail, createUser, upsertAnyListCredentials } from "../http/db.js";

/**
 * @param {object} p
 * @param {string} p.email           AnyList email, also the server account email
 * @param {string} p.anylistPassword AnyList password
 * @param {string} [p.defaultList]   Default shopping list name
 * @param {string} [p.webPassword]   Password for the server's own sign-in page.
 *                                   Empty means web sign-in is turned off.
 * @returns {Promise<string>} the account's user ID
 */
export async function ensureAccount({ email, anylistPassword, defaultList, webPassword }) {
  let user = getUserByEmail(email);
  if (!user) user = createUser({ id: randomUUID(), email });

  let pwHash = user.pw_hash;
  if (!webPassword) {
    pwHash = null;
  } else if (!pwHash || !(await bcrypt.compare(webPassword, pwHash))) {
    pwHash = await bcrypt.hash(webPassword, 12);
  }
  if (pwHash !== user.pw_hash) {
    getDb().prepare("UPDATE users SET pw_hash = ? WHERE id = ?").run(pwHash, user.id);
  }

  upsertAnyListCredentials(user.id, {
    username: email,
    password: anylistPassword,
    defaultListName: defaultList || null,
  });
  return user.id;
}
