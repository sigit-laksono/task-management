import assert from "node:assert/strict";
import crypto from "node:crypto";
import { beforeEach, describe, it } from "node:test";
import { pruneRevoked, setRevokedSessionsForTest } from "../services/sessionRevocation.js";
import { setRuntimeSettingsCacheForTest } from "../services/settingsService.js";
import { createSessionToken, readSessionToken, verifySessionToken } from "./auth.js";

const SECRET = "test-session-secret-0123456789abcdef";

function signRaw(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

describe("session tokens", () => {
  beforeEach(() => {
    setRuntimeSettingsCacheForTest({ session_secret: SECRET });
    setRevokedSessionsForTest([]);
  });

  it("accepts a fresh token and gives every session its own id", () => {
    const a = createSessionToken();
    const b = createSessionToken();
    assert.equal(verifySessionToken(a), true);
    assert.notEqual(readSessionToken(a)?.jti, readSessionToken(b)?.jti);
  });

  it("rejects a revoked session but keeps other sessions valid", () => {
    const a = createSessionToken();
    const b = createSessionToken();
    const payload = readSessionToken(a)!;
    setRevokedSessionsForTest([{ jti: payload.jti, exp: payload.exp }]);
    assert.equal(verifySessionToken(a), false);
    assert.equal(verifySessionToken(b), true);
  });

  it("rejects old tokens without a session id, expired tokens, and bad signatures", () => {
    assert.equal(verifySessionToken(signRaw({ role: "owner", exp: Date.now() + 60_000 })), false);
    assert.equal(
      verifySessionToken(signRaw({ role: "owner", exp: Date.now() - 1, jti: "x" })),
      false
    );
    const [encoded] = createSessionToken().split(".");
    assert.equal(verifySessionToken(`${encoded}.forged`), false);
  });
});

describe("pruneRevoked", () => {
  it("drops entries whose token already expired", () => {
    const now = 1_000;
    assert.deepEqual(
      pruneRevoked(
        [
          { jti: "old", exp: 999 },
          { jti: "live", exp: 1_001 },
        ],
        now
      ),
      [{ jti: "live", exp: 1_001 }]
    );
  });
});
