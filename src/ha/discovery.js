// Announces this server to Home Assistant through Supervisor discovery, so the
// Model Context Protocol integration offers to add it with no URL or sign-in to
// type. Needs "discovery: [mcp]" in the app's config.yaml.

/**
 * @param {object} p
 * @param {string} p.url             MCP URL Home Assistant should use
 * @param {string} p.token           Bearer token Home Assistant should send
 * @param {string} p.supervisorToken SUPERVISOR_TOKEN from the app environment
 * @param {Function} [p.fetchImpl]
 * @param {number} [p.attempts]
 * @param {number} [p.delayMs]
 * @returns {Promise<string|null>} discovery UUID, or null if it failed
 */
export async function announce({ url, token, supervisorToken, fetchImpl = fetch, attempts = 5, delayMs = 5000 }) {
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetchImpl("http://supervisor/discovery", {
        method: "POST",
        headers: { Authorization: `Bearer ${supervisorToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ service: "mcp", config: { url, token } }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.result === "ok") return body.data?.uuid ?? null;
      console.warn(`[ha] Discovery attempt ${i} failed: HTTP ${res.status} ${body.message || ""}`);
    } catch (err) {
      console.warn(`[ha] Discovery attempt ${i} failed: ${err.message}`);
    }
    if (i < attempts) await new Promise(r => setTimeout(r, delayMs));
  }
  return null;
}
