import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { McpSessionStore } from "./sessionStore.js";

function makeStore(idleMs = 1000, max = 3) {
  const evicted: string[] = [];
  const store = new McpSessionStore<string>((id) => evicted.push(id), idleMs, max);
  return { store, evicted };
}

describe("McpSessionStore", () => {
  it("closes sessions idle longer than the timeout and keeps active ones", () => {
    const { store, evicted } = makeStore(1000);
    store.add("a", "A", 0);
    store.add("b", "B", 0);
    store.touch("b", 900);
    assert.deepEqual(store.sweep(1500), ["a"]);
    assert.deepEqual(evicted, ["a"]);
    assert.equal(store.has("b"), true);
  });

  it("closes the least recently used session when full", () => {
    const { store, evicted } = makeStore(10_000, 2);
    store.add("a", "A", 0);
    store.add("b", "B", 10);
    store.touch("a", 20);
    store.add("c", "C", 30);
    assert.deepEqual(evicted, ["b"]);
    assert.equal(store.size, 2);
    assert.equal(store.has("a"), true);
    assert.equal(store.has("c"), true);
  });

  it("touch returns undefined for unknown sessions", () => {
    const { store } = makeStore();
    assert.equal(store.touch("missing"), undefined);
  });

  it("delete does not call onEvict, clear closes everything", () => {
    const { store, evicted } = makeStore();
    store.add("a", "A", 0);
    store.add("b", "B", 0);
    store.delete("a");
    assert.deepEqual(evicted, []);
    store.clear();
    assert.deepEqual(evicted, ["b"]);
    assert.equal(store.size, 0);
  });

  it("keeps sweeping when closing one session throws", () => {
    const store = new McpSessionStore<string>(
      (id) => {
        if (id === "a") throw new Error("broken transport");
      },
      1000,
      5
    );
    store.add("a", "A", 0);
    store.add("b", "B", 0);
    assert.deepEqual(store.sweep(5000), ["a", "b"]);
    assert.equal(store.size, 0);
  });
});
