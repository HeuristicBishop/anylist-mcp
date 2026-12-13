import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { isRedirectUriAllowed, matchStaticBearerToken } from "../src/http/security.js";

describe("isRedirectUriAllowed", () => {
  afterEach(() => { delete process.env.ALLOWED_REDIRECT_HOSTS; });

  it("allows Claude callbacks by default", () => {
    assert.ok(isRedirectUriAllowed("https://claude.ai/api/mcp/auth_callback"));
    assert.ok(isRedirectUriAllowed("https://claude.com/api/mcp/auth_callback"));
  });

  it("allows http only on loopback", () => {
    assert.ok(isRedirectUriAllowed("http://localhost:6274/callback"));
    assert.ok(isRedirectUriAllowed("http://127.0.0.1:8080/cb"));
    assert.ok(!isRedirectUriAllowed("http://claude.ai/api/mcp/auth_callback"));
  });

  it("rejects other hosts, lookalikes, and garbage", () => {
    assert.ok(!isRedirectUriAllowed("https://evil.example/cb"));
    assert.ok(!isRedirectUriAllowed("https://claude.ai.evil.example/cb"));
    assert.ok(!isRedirectUriAllowed("https://evil.example/?x=https://claude.ai"));
    assert.ok(!isRedirectUriAllowed("javascript:alert(1)"));
    assert.ok(!isRedirectUriAllowed(undefined));
  });

  it("adds ALLOWED_REDIRECT_HOSTS on top of the defaults", () => {
    process.env.ALLOWED_REDIRECT_HOSTS = " My.Home-Assistant.io , ";
    assert.ok(isRedirectUriAllowed("https://my.home-assistant.io/redirect/oauth"));
    assert.ok(isRedirectUriAllowed("https://claude.ai/api/mcp/auth_callback"));
    assert.ok(!isRedirectUriAllowed("https://evil.example/cb"));
  });

  it("treats an empty ALLOWED_REDIRECT_HOSTS as just the defaults", () => {
    process.env.ALLOWED_REDIRECT_HOSTS = "";
    assert.ok(isRedirectUriAllowed("https://claude.ai/api/mcp/auth_callback"));
    assert.ok(!isRedirectUriAllowed("https://evil.example/cb"));
  });
});

describe("matchStaticBearerToken", () => {
  const TOKEN = "a".repeat(64);
  afterEach(() => {
    delete process.env.STATIC_BEARER_TOKEN;
    delete process.env.STATIC_BEARER_USER_ID;
  });

  it("returns the configured user for the configured token", () => {
    process.env.STATIC_BEARER_TOKEN = TOKEN;
    process.env.STATIC_BEARER_USER_ID = "user-1";
    assert.equal(matchStaticBearerToken(TOKEN), "user-1");
  });

  it("rejects any other token", () => {
    process.env.STATIC_BEARER_TOKEN = TOKEN;
    process.env.STATIC_BEARER_USER_ID = "user-1";
    assert.equal(matchStaticBearerToken("b".repeat(64)), null);
    assert.equal(matchStaticBearerToken(TOKEN.slice(1)), null);
    assert.equal(matchStaticBearerToken(""), null);
    assert.equal(matchStaticBearerToken(undefined), null);
  });

  it("accepts nothing when not configured", () => {
    assert.equal(matchStaticBearerToken(TOKEN), null);
    process.env.STATIC_BEARER_TOKEN = TOKEN;
    assert.equal(matchStaticBearerToken(TOKEN), null); // no user
  });

  it("refuses a short configured token", () => {
    process.env.STATIC_BEARER_TOKEN = "short";
    process.env.STATIC_BEARER_USER_ID = "user-1";
    assert.equal(matchStaticBearerToken("short"), null);
  });
});
