import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getDatabasePasswordProblem } from "./env.js";

const url = (password: string) => `postgresql://radar:${password}@db:5432/ticket_radar`;

describe("getDatabasePasswordProblem", () => {
  it("rejects old defaults and example values", () => {
    assert.ok(getDatabasePasswordProblem(url("radar_dev_password")));
    assert.ok(getDatabasePasswordProblem(url("change_me_db_password")));
  });

  it("rejects short or missing passwords", () => {
    assert.ok(getDatabasePasswordProblem(url("short123")));
    assert.ok(getDatabasePasswordProblem("postgresql://radar@db:5432/ticket_radar"));
  });

  it("rejects an unreadable URL", () => {
    assert.ok(getDatabasePasswordProblem("not a url"));
  });

  it("accepts a long random password, including URL-encoded characters", () => {
    assert.equal(getDatabasePasswordProblem(url("9f2c7a1e4b8d6f03a5c9e7b1")), null);
    assert.equal(getDatabasePasswordProblem(url("Abc%40123456789xyz")), null);
  });
});
