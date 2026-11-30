import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveCreateStatus, resolveStatusPatch } from "./ticketRules.js";

const now = new Date("2025-01-10T10:00:00Z");
const future = new Date("2025-01-11T01:30:00Z");
const past = new Date("2025-01-09T01:30:00Z");

describe("resolveStatusPatch", () => {
  it("keeps is_focused equal to status === in_progress for every status", () => {
    for (const status of [
      "inbox",
      "queued",
      "in_progress",
      "waiting_on_them",
      "done",
      "archived",
    ] as const) {
      const r = resolveStatusPatch({ status: "queued", snoozed_until: null }, { status }, now);
      assert.equal(r.is_focused, status === "in_progress", status);
    }
  });

  it("unfocusing an in_progress ticket returns it to Antre instead of hiding it", () => {
    const r = resolveStatusPatch(
      { status: "in_progress", snoozed_until: null },
      { is_focused: false },
      now
    );
    assert.equal(r.status, "queued");
    assert.equal(r.is_focused, false);
  });

  it("focusing moves the ticket to in_progress and requests a slot", () => {
    const r = resolveStatusPatch({ status: "inbox", snoozed_until: null }, { is_focused: true }, now);
    assert.equal(r.status, "in_progress");
    assert.equal(r.needsFocusSlot, true);
  });

  it("does not request a new slot for a ticket already in progress", () => {
    const r = resolveStatusPatch(
      { status: "in_progress", snoozed_until: null },
      { status: "in_progress" },
      now
    );
    assert.equal(r.needsFocusSlot, false);
  });

  it("explicit status wins over is_focused", () => {
    const r = resolveStatusPatch(
      { status: "in_progress", snoozed_until: null },
      { status: "done", is_focused: true },
      now
    );
    assert.equal(r.status, "done");
    assert.equal(r.is_focused, false);
  });

  it("is_focused=false on a non in_progress ticket changes nothing", () => {
    const r = resolveStatusPatch(
      { status: "waiting_on_them", snoozed_until: null },
      { is_focused: false },
      now
    );
    assert.equal(r.status, "waiting_on_them");
  });

  it("snoozing a ticket in progress parks it in Antre", () => {
    const r = resolveStatusPatch(
      { status: "in_progress", snoozed_until: null },
      { snoozed_until: future },
      now
    );
    assert.equal(r.status, "queued");
    assert.equal(r.is_focused, false);
    assert.equal(r.snoozed_until, future);
  });

  it("focusing a snoozed ticket wakes it up", () => {
    const r = resolveStatusPatch(
      { status: "queued", snoozed_until: future },
      { status: "in_progress" },
      now
    );
    assert.equal(r.status, "in_progress");
    assert.equal(r.snoozed_until, null);
  });

  it("an expired snooze is left alone", () => {
    const r = resolveStatusPatch(
      { status: "queued", snoozed_until: past },
      { status: "in_progress" },
      now
    );
    assert.equal(r.snoozed_until, undefined);
  });
});

describe("resolveCreateStatus", () => {
  it("defaults to inbox", () => {
    assert.deepEqual(resolveCreateStatus({}), { status: "inbox", is_focused: false });
  });

  it("is_focused creates the ticket directly in progress", () => {
    assert.deepEqual(resolveCreateStatus({ is_focused: true }), {
      status: "in_progress",
      is_focused: true,
    });
  });
});
