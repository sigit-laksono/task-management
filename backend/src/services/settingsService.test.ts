import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  createSessionToken,
  verifyMcpBearerToken,
  verifySessionToken,
} from "../lib/auth.js";
import {
  generateMcpToken,
  generateSessionSecret,
  getEffectiveAppBaseUrl,
  getEffectiveMcpToken,
  getEffectiveSessionSecret,
  getPublicSettingsView,
  hashPassword,
  needsAdminSetup,
  normalizeBaseUrl,
  setRuntimeSettingsCacheForTest,
  verifyEffectiveAdminPassword,
  verifyPasswordHash,
} from "./settingsService.js";

describe("settingsService", () => {
  beforeEach(() => {
    setRuntimeSettingsCacheForTest({});
  });

  it("hashes and verifies passwords with scrypt and random salt", async () => {
    const hashA = await hashPassword("rahasia-super-kuat");
    const hashB = await hashPassword("rahasia-super-kuat");
    assert.notEqual(hashA, hashB);
    assert.equal(await verifyPasswordHash("rahasia-super-kuat", hashA), true);
    assert.equal(await verifyPasswordHash("salah", hashA), false);
    assert.equal(await verifyPasswordHash("rahasia-super-kuat", "malformed"), false);
  });

  it("normalizes valid http/https URLs and rejects invalid protocols", () => {
    assert.equal(normalizeBaseUrl("https://radar.example.com/"), "https://radar.example.com");
    assert.equal(normalizeBaseUrl("  http://localhost:3002/// "), "http://localhost:3002");
    assert.throws(() => normalizeBaseUrl("ftp://radar.example.com"));
    assert.throws(() => normalizeBaseUrl("bukan-url"));
  });

  it("uses DB overrides over env values and exposes accurate source metadata", async () => {
    const pwHash = await hashPassword("password-dari-ui");
    const mcpToken = generateMcpToken();
    const sessionSecret = generateSessionSecret();

    setRuntimeSettingsCacheForTest({
      app_base_url: "https://tickets.kantor.id",
      admin_password_hash: pwHash,
      mcp_bearer_token: mcpToken,
      mcp_token_origin: "settings",
      session_secret: sessionSecret,
      session_secret_origin: "auto",
      updated_at: "2026-01-01T00:00:00.000Z",
    });

    assert.equal(getEffectiveAppBaseUrl(), "https://tickets.kantor.id");
    assert.equal(getEffectiveMcpToken(), mcpToken);
    assert.equal(getEffectiveSessionSecret(), sessionSecret);
    assert.equal(needsAdminSetup(), false);
    assert.equal(await verifyEffectiveAdminPassword("password-dari-ui"), true);
    assert.equal(await verifyEffectiveAdminPassword("salah"), false);

    const view = getPublicSettingsView();
    assert.equal(view.app_base_url, "https://tickets.kantor.id");
    assert.equal(view.app_base_url_source, "settings");
    assert.equal(view.admin_password_source, "settings");
    assert.equal(view.mcp_endpoint_url, "https://tickets.kantor.id/mcp");
    assert.equal(view.mcp_token_source, "settings");
    assert.equal(view.session_secret_source, "auto");
    assert.equal(view.runtime.database_target.includes("password"), false);
  });

  it("signs and verifies session tokens and MCP tokens against effective runtime settings", () => {
    const secretA = generateSessionSecret();
    const tokenA = generateMcpToken();
    setRuntimeSettingsCacheForTest({
      session_secret: secretA,
      session_secret_origin: "settings",
      mcp_bearer_token: tokenA,
      mcp_token_origin: "settings",
    });

    const sessionCookie = createSessionToken();
    assert.equal(verifySessionToken(sessionCookie), true);
    assert.equal(verifyMcpBearerToken(`Bearer ${tokenA}`), true);
    assert.equal(verifyMcpBearerToken("Bearer wrong-token"), false);

    // Rotating session secret invalidates old cookies; rotating MCP token invalidates old token.
    setRuntimeSettingsCacheForTest({
      session_secret: generateSessionSecret(),
      session_secret_origin: "settings",
      mcp_bearer_token: generateMcpToken(),
      mcp_token_origin: "settings",
    });

    assert.equal(verifySessionToken(sessionCookie), false);
    assert.equal(verifyMcpBearerToken(`Bearer ${tokenA}`), false);
  });
});
