import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  InvalidDateError,
  normalizeDueDate,
  normalizeMorningDate,
  wibMorningInDays,
} from "./dates.js";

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

  it("morning dates mean 08:30 WIB", () => {
    assert.equal(normalizeMorningDate("2025-02-10"), "2025-02-10T01:30:00.000Z");
  });

  it("wibMorningInDays counts WIB calendar days, also late at night", () => {
    // Thu 6 Feb 23:30 WIB (16:30 UTC) + 3 days = Sun 9 Feb 08:30 WIB
    assert.equal(
      wibMorningInDays(new Date("2025-02-06T16:30:00Z"), 3).toISOString(),
      "2025-02-09T01:30:00.000Z"
    );
    // Fri 7 Feb 00:30 WIB (Thu 17:30 UTC) + 3 days = Mon 10 Feb 08:30 WIB
    assert.equal(
      wibMorningInDays(new Date("2025-02-06T17:30:00Z"), 3).toISOString(),
      "2025-02-10T01:30:00.000Z"
    );
  });

  it("rejects garbage", () => {
    assert.throws(() => normalizeDueDate("besok jumat"), InvalidDateError);
  });
});
