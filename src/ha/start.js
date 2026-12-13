// Entry point when running as a Home Assistant app (add-on).
// Reads the app options, prepares the account, starts the HTTP server and
// announces it to Home Assistant.
import { hostname } from "os";
import { readOptions, loadSecrets, buildEnv, writeAllowedEmails } from "./options.js";
import { announce } from "./discovery.js";

const DATA_DIR = process.env.DATA_DIR || "/data";

const options = readOptions(DATA_DIR);
if (!options.anylist_email || !options.anylist_password) {
  console.error("[ha] Set anylist_email and anylist_password on the app's Configuration tab.");
  process.exit(1);
}

const secrets = loadSecrets(DATA_DIR);
Object.assign(process.env, buildEnv(options, secrets, DATA_DIR));
writeAllowedEmails(DATA_DIR, options.anylist_email);

// These read the environment when they load, so import them only now.
const { ensureAccount } = await import("./account.js");
const userId = await ensureAccount({
  email: options.anylist_email,
  anylistPassword: options.anylist_password,
  defaultList: options.default_list,
  webPassword: options.web_login_password,
});
if (process.env.STATIC_BEARER_TOKEN) process.env.STATIC_BEARER_USER_ID = userId;

console.log(`[ha] Account ready for ${options.anylist_email}. Web sign-in ${options.web_login_password ? "on" : "off"}.`);

await import("../http/index.js");

// Check the AnyList sign-in in the background, so a wrong password shows in the log.
(async () => {
  const { default: AnyListClient } = await import("../anylist-client.js");
  const { verifyCredentials } = await import("../http/onboarding.js");
  const client = new AnyListClient({
    username: options.anylist_email,
    password: options.anylist_password,
    defaultListName: options.default_list || null,
  });
  const error = await verifyCredentials(client, options.default_list);
  console.log(error ? `[ha] ${error}` : "[ha] Signed in to AnyList.");
  await client.disconnect().catch(() => {});
})();

if (process.env.STATIC_BEARER_TOKEN && process.env.SUPERVISOR_TOKEN) {
  const url = `http://${hostname()}:${process.env.PORT}/mcp`;
  const uuid = await announce({
    url,
    token: process.env.STATIC_BEARER_TOKEN,
    supervisorToken: process.env.SUPERVISOR_TOKEN,
  });
  console.log(uuid
    ? `[ha] Offered ${url} to Home Assistant. Look for it under Settings > Devices & services.`
    : "[ha] Could not reach Supervisor discovery. Add the MCP integration by hand (see Documentation).");
}
