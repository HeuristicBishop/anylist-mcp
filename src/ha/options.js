// Turns the Home Assistant app's options (/data/options.json, written by the
// Supervisor from the app's Configuration tab) into the environment the HTTP
// server expects. Secrets the user never needs to see are generated once and
// kept in the app's private /data folder.
import { randomBytes } from "crypto";
import { existsSync, readFileSync, writeFileSync, chmodSync } from "fs";
import path from "path";

export function readOptions(dataDir) {
  return JSON.parse(readFileSync(path.join(dataDir, "options.json"), "utf8"));
}

/**
 * Load the generated secrets, creating any that are missing.
 * Never regenerate serverSecretKey once written: it decrypts the stored
 * AnyList password.
 */
export function loadSecrets(dataDir) {
  const file = path.join(dataDir, "secrets.json");
  const secrets = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  let changed = false;
  for (const key of ["serverSecretKey", "sessionSecret", "discoveryToken"]) {
    if (!secrets[key]) {
      secrets[key] = randomBytes(32).toString("hex");
      changed = true;
    }
  }
  if (changed) {
    writeFileSync(file, JSON.stringify(secrets, null, 2), { mode: 0o600 });
    chmodSync(file, 0o600);
  }
  return secrets;
}

/** Build the server environment from options and secrets. */
export function buildEnv(options, secrets, dataDir) {
  const env = {
    DATA_DIR: dataDir,
    PORT: "3000",
    NODE_ENV: "production",
    SERVER_SECRET_KEY: secrets.serverSecretKey,
    SESSION_SECRET: secrets.sessionSecret,
    ALLOWED_EMAILS_FILE: path.join(dataDir, "allowed-emails.txt"),
    ANYLIST_SESSION_IDLE_MINUTES: String(options.session_idle_minutes || 30),
    ALLOWED_REDIRECT_HOSTS: options.allowed_redirect_hosts || "",
  };
  if (options.base_url) env.BASE_URL = options.base_url.replace(/\/+$/, "");
  if (options.home_assistant_discovery !== false) {
    env.STATIC_BEARER_TOKEN = secrets.discoveryToken;
  }
  return env;
}

/** Only the configured AnyList email may have an account on this server. */
export function writeAllowedEmails(dataDir, email) {
  const file = path.join(dataDir, "allowed-emails.txt");
  writeFileSync(file, `${email.trim().toLowerCase()}\n`, { mode: 0o600 });
}
