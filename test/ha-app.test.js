import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync, rmSync } from "fs";
import { tmpdir } from "os";
import path from "path";
import { loadSecrets, buildEnv, writeAllowedEmails } from "../src/ha/options.js";
import { announce } from "../src/ha/discovery.js";

describe("Home Assistant app options", () => {
  let dir;
  before(() => { dir = mkdtempSync(path.join(tmpdir(), "ha-opts-")); });
  after(() => rmSync(dir, { recursive: true, force: true }));

  it("generates secrets once, private to the owner", () => {
    const first = loadSecrets(dir);
    assert.match(first.serverSecretKey, /^[0-9a-f]{64}$/);
    assert.match(first.discoveryToken, /^[0-9a-f]{64}$/);
    assert.equal(statSync(path.join(dir, "secrets.json")).mode & 0o777, 0o600);
    assert.deepEqual(loadSecrets(dir), first);
  });

  it("maps options to the server environment", () => {
    const secrets = { serverSecretKey: "k", sessionSecret: "s", discoveryToken: "t" };
    const env = buildEnv({
      anylist_email: "a@b.c",
      session_idle_minutes: 10,
      allowed_redirect_hosts: "my.home-assistant.io",
      base_url: "https://x.example/",
      home_assistant_discovery: true,
    }, secrets, dir);
    assert.equal(env.SERVER_SECRET_KEY, "k");
    assert.equal(env.SESSION_SECRET, "s");
    assert.equal(env.STATIC_BEARER_TOKEN, "t");
    assert.equal(env.ANYLIST_SESSION_IDLE_MINUTES, "10");
    assert.equal(env.ALLOWED_REDIRECT_HOSTS, "my.home-assistant.io");
    assert.equal(env.BASE_URL, "https://x.example");
    assert.equal(env.DATA_DIR, dir);
  });

  it("leaves out the static token when discovery is off, and BASE_URL when unset", () => {
    const env = buildEnv({ home_assistant_discovery: false }, { discoveryToken: "t" }, dir);
    assert.equal(env.STATIC_BEARER_TOKEN, undefined);
    assert.equal(env.BASE_URL, undefined);
    assert.equal(env.ANYLIST_SESSION_IDLE_MINUTES, "30");
  });

  it("allows only the configured email", () => {
    writeAllowedEmails(dir, " Me@Example.com ");
    assert.equal(readFileSync(path.join(dir, "allowed-emails.txt"), "utf8"), "me@example.com\n");
  });
});

describe("Home Assistant app account", () => {
  let dir, ensureAccount, db;
  before(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "ha-acct-"));
    process.env.DATA_DIR = dir;
    process.env.SERVER_SECRET_KEY = "0".repeat(64);
    ({ ensureAccount } = await import("../src/ha/account.js"));
    db = await import("../src/http/db.js");
  });
  after(() => {
    delete process.env.DATA_DIR;
    delete process.env.SERVER_SECRET_KEY;
    rmSync(dir, { recursive: true, force: true });
  });

  it("creates the account and stores AnyList credentials encrypted", async () => {
    const id = await ensureAccount({ email: "Me@Example.com", anylistPassword: "pw1", defaultList: "Groceries" });
    const user = db.getUserById(id);
    assert.equal(user.email, "me@example.com");
    assert.equal(user.pw_hash, null);
    assert.deepEqual(db.getAnyListCredentials(id), { username: "Me@Example.com", password: "pw1", defaultListName: "Groceries" });
    const row = db.getDb().prepare("SELECT encrypted_pass FROM anylist_credentials WHERE user_id = ?").get(id);
    assert.ok(!row.encrypted_pass.includes("pw1"));
  });

  it("keeps the same account and updates credentials and web password on restart", async () => {
    const id1 = await ensureAccount({ email: "me@example.com", anylistPassword: "pw1" });
    const id2 = await ensureAccount({ email: "me@example.com", anylistPassword: "pw2", webPassword: "web" });
    assert.equal(id1, id2);
    assert.equal(db.getAnyListCredentials(id2).password, "pw2");
    const hash = db.getUserById(id2).pw_hash;
    assert.ok(hash);
    await ensureAccount({ email: "me@example.com", anylistPassword: "pw2", webPassword: "web" });
    assert.equal(db.getUserById(id2).pw_hash, hash, "unchanged password is not rehashed");
    await ensureAccount({ email: "me@example.com", anylistPassword: "pw2" });
    assert.equal(db.getUserById(id2).pw_hash, null, "clearing the option turns web sign-in off");
  });
});

describe("Home Assistant discovery", () => {
  it("posts the MCP service and returns its UUID", async () => {
    let call;
    const fetchImpl = async (url, init) => {
      call = { url, init };
      return { ok: true, status: 200, json: async () => ({ result: "ok", data: { uuid: "u-1" } }) };
    };
    const uuid = await announce({ url: "http://h:3000/mcp", token: "tok", supervisorToken: "sup", fetchImpl });
    assert.equal(uuid, "u-1");
    assert.equal(call.url, "http://supervisor/discovery");
    assert.equal(call.init.headers.Authorization, "Bearer sup");
    assert.deepEqual(JSON.parse(call.init.body), { service: "mcp", config: { url: "http://h:3000/mcp", token: "tok" } });
  });

  it("retries, then gives up with null", async () => {
    let n = 0;
    const fetchImpl = async () => { n++; throw new Error("down"); };
    const uuid = await announce({ url: "u", token: "t", supervisorToken: "s", fetchImpl, attempts: 3, delayMs: 1 });
    assert.equal(uuid, null);
    assert.equal(n, 3);
  });
});
