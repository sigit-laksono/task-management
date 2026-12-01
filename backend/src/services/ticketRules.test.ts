import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TICKET_STATUSES } from "../db/types.js";
import {
  LAST_STOP_MAX,
  lastStopNoteContent,
  normalizeLastStop,
  normalizeSubtasks,
  publicDescription,
  resolveCreateStatus,
  resolveStatusPatch,
  resolveWaitingPatch,
} from "./ticketRules.js";

const now = new Date("2025-01-10T10:00:00Z");
const future = new Date("2025-01-11T01:30:00Z");
const past = new Date("2025-01-09T01:30:00Z");

describe("resolveStatusPatch", () => {
  it("keeps is_focused equal to status === in_progress for every status", () => {
    for (const status of TICKET_STATUSES) {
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

describe("resolveWaitingPatch", () => {
  const defaultFollowUp = new Date("2025-01-13T01:30:00Z");

  it("entering Nunggu Orang starts the clock with a default follow-up", () => {
    const r = resolveWaitingPatch("queued", "waiting_on_them", {}, defaultFollowUp, now);
    assert.equal(r.waiting_since, now);
    assert.equal(r.follow_up_at, defaultFollowUp);
    assert.equal(r.waiting_for, "");
  });

  it("entering with explicit values keeps them (including no follow-up)", () => {
    const r = resolveWaitingPatch(
      "in_progress",
      "waiting_on_them",
      { waiting_for: "  akses console dari Budi ", follow_up_at: null },
      defaultFollowUp,
      now
    );
    assert.equal(r.waiting_for, "akses console dari Budi");
    assert.equal(r.follow_up_at, null);
  });

  it("leaving Nunggu Orang clears the waiting fields", () => {
    const r = resolveWaitingPatch("waiting_on_them", "in_progress", {}, defaultFollowUp, now);
    assert.deepEqual(r, { waiting_for: "", waiting_since: null, follow_up_at: null });
  });

  it("editing while waiting does not restart the clock", () => {
    const r = resolveWaitingPatch(
      "waiting_on_them",
      "waiting_on_them",
      { follow_up_at: future },
      defaultFollowUp,
      now
    );
    assert.equal(r.waiting_since, undefined);
    assert.equal(r.follow_up_at, future);
    assert.equal(r.waiting_for, undefined);
  });

  it("waiting fields are ignored on tickets that are not waiting", () => {
    const r = resolveWaitingPatch("queued", "queued", { waiting_for: "x" }, defaultFollowUp, now);
    assert.deepEqual(r, { waiting_for: undefined, waiting_since: undefined, follow_up_at: undefined });
  });

  it("entering on_hold starts the waiting clock and default follow-up", () => {
    const r = resolveWaitingPatch(
      "in_progress",
      "on_hold",
      { waiting_for: "tunggu team network" },
      defaultFollowUp,
      now
    );
    assert.equal(r.waiting_for, "tunggu team network");
    assert.equal(r.waiting_since, now);
    assert.equal(r.follow_up_at, defaultFollowUp);
  });

  it("switching between waiting_on_them and on_hold preserves waiting_since", () => {
    const r = resolveWaitingPatch(
      "waiting_on_them",
      "on_hold",
      { waiting_for: "tunggu team network" },
      defaultFollowUp,
      now
    );
    assert.equal(r.waiting_for, "tunggu team network");
    assert.equal(r.waiting_since, undefined);
    assert.equal(r.follow_up_at, undefined);
  });

  it("leaving on_hold clears waiting fields", () => {
    const r = resolveWaitingPatch("on_hold", "in_progress", {}, defaultFollowUp, now);
    assert.deepEqual(r, { waiting_for: "", waiting_since: null, follow_up_at: null });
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

describe("normalizeSubtasks", () => {
  it("trims titles, drops blanks, preserves existing ids, and generates missing ids", () => {
    const out = normalizeSubtasks([
      { id: "st-1", title: "  Cek log firewall ", done: true },
      { title: "   " },
      { title: "Hubungi tim network" },
    ]);
    assert.equal(out.length, 2);
    assert.deepEqual(out[0], { id: "st-1", title: "Cek log firewall", done: true });
    assert.equal(out[1]?.title, "Hubungi tim network");
    assert.equal(out[1]?.done, false);
    assert.ok(out[1]?.id && out[1].id.length > 0);
  });
});

describe("normalizeLastStop", () => {
  it("leaves the field untouched when the patch does not include it", () => {
    assert.equal(normalizeLastStop(undefined), undefined);
  });

  it("returns an empty string to clear, including whitespace-only input", () => {
    assert.equal(normalizeLastStop(""), "");
    assert.equal(normalizeLastStop("   \n "), "");
  });

  it("keeps it to one trimmed line", () => {
    assert.equal(
      normalizeLastStop("  CPU sudah,\n  RAM tinggal 2 node pool  "),
      "CPU sudah, RAM tinggal 2 node pool"
    );
  });

  it("caps the length", () => {
    assert.equal(normalizeLastStop("a".repeat(LAST_STOP_MAX + 50))?.length, LAST_STOP_MAX);
  });

  it("labels the history note", () => {
    assert.equal(lastStopNoteContent("Lanjut sheet baris 14"), "Terakhir sampai mana: Lanjut sheet baris 14");
  });
});

describe("publicDescription", () => {
  it("shows the requester's own text for /submit tickets", () => {
    assert.equal(publicDescription({ source: "web_form", description: "Mohon cek VPN" }), "Mohon cek VPN");
  });

  it("hides pasted chats and private context for MCP and manual tickets", () => {
    assert.equal(publicDescription({ source: "mcp", description: "chat WA mentah" }), "");
    assert.equal(publicDescription({ source: "manual", description: "catatan pribadi" }), "");
  });
});