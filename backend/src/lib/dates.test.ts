import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { InvalidDateError, normalizeDueDate } from "./dates.js";

describe("normalizeDueDate", () => {
  it("maps a date-only value to 23:59 WIB of the same day", () => {
    // 23:59 WIB on 7 Feb = 16:59 UTC on 7 Feb, so the WIB calendar day stays Friday 7 Feb.
    assert.equal(normalizeDueDate("2025-02-07"), "2025-02-07T16:59:00.000Z");
  });

  it("keeps full timestamps as the same instant", () => {
    assert.equal(normalizeDueDate("2025-02-07T10:00:00+07:00"), "2025-02-07T03:00:00.000Z");
  });

  it("distinguishes untouched, cleared and empty", () => {
    assert.equal(normalizeDueDate(undefined), undefined);
    assert.equal(normalizeDueDate(null), null);
    assert.equal(normalizeDueDate("  "), null);
  });

  it("rejects garbage", () => {
    assert.throws(() => normalizeDueDate("besok jumat"), InvalidDateError);
  });
});
