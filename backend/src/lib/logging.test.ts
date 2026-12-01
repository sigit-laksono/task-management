import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { maskUrlForLog } from "./logging.js";

describe("maskUrlForLog", () => {
  it("masks public tracking tokens", () => {
    assert.equal(maskUrlForLog("/api/public/track/abcDEF123_-"), "/api/public/track/[token]");
    assert.equal(maskUrlForLog("/t/abcDEF123_-"), "/t/[token]");
  });

  it("masks query strings, which can hold private search terms", () => {
    assert.equal(maskUrlForLog("/api/tickets?q=harga%20klien&limit=5"), "/api/tickets?[query]");
  });

  it("leaves other paths alone", () => {
    assert.equal(maskUrlForLog("/api/tickets/REQ-012"), "/api/tickets/REQ-012");
    assert.equal(maskUrlForLog("/mcp"), "/mcp");
  });
});
