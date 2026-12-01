/** Idle MCP sessions are closed after this long without a request. */
export const MCP_SESSION_IDLE_MS = 30 * 60 * 1000;
/** Upper bound on open sessions; the least recently used one is closed to make room. */
export const MCP_MAX_SESSIONS = 50;
export const MCP_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

interface StoredSession<T> {
  value: T;
  lastSeenAt: number;
}

/**
 * In-memory MCP session registry with an idle timeout and a size cap, so clients that never send
 * DELETE /mcp (phones, flaky networks) cannot grow server memory without limit.
 * `onEvict` closes the session's transport/server; it is called for every removal except `delete`.
 */
export class McpSessionStore<T> {
  private readonly sessions = new Map<string, StoredSession<T>>();

  constructor(
    private readonly onEvict: (id: string, value: T) => void,
    private readonly idleMs = MCP_SESSION_IDLE_MS,
    private readonly maxSessions = MCP_MAX_SESSIONS
  ) {}

  get size(): number {
    return this.sessions.size;
  }

  has(id: string): boolean {
    return this.sessions.has(id);
  }

  /** Returns the session and marks it as used now. */
  touch(id: string, now = Date.now()): T | undefined {
    const entry = this.sessions.get(id);
    if (!entry) return undefined;
    entry.lastSeenAt = now;
    return entry.value;
  }

  /** Adds a session, first closing the least recently used ones if the store is full. */
  add(id: string, value: T, now = Date.now()): void {
    while (this.sessions.size >= this.maxSessions) {
      const oldest = this.oldestId();
      if (!oldest) break;
      this.evict(oldest);
    }
    this.sessions.set(id, { value, lastSeenAt: now });
  }

  /** Removes without calling onEvict (the session already closed itself). */
  delete(id: string): void {
    this.sessions.delete(id);
  }

  /** Closes every session idle for longer than the timeout. Returns the closed ids. */
  sweep(now = Date.now()): string[] {
    const expired: string[] = [];
    for (const [id, entry] of this.sessions) {
      if (now - entry.lastSeenAt > this.idleMs) expired.push(id);
    }
    for (const id of expired) this.evict(id);
    return expired;
  }

  /** Closes everything, used on server shutdown. */
  clear(): void {
    for (const id of [...this.sessions.keys()]) this.evict(id);
  }

  private oldestId(): string | undefined {
    let oldestId: string | undefined;
    let oldestAt = Infinity;
    for (const [id, entry] of this.sessions) {
      if (entry.lastSeenAt < oldestAt) {
        oldestAt = entry.lastSeenAt;
        oldestId = id;
      }
    }
    return oldestId;
  }

  private evict(id: string): void {
    const entry = this.sessions.get(id);
    if (!entry) return;
    this.sessions.delete(id);
    try {
      this.onEvict(id, entry.value);
    } catch {
      // Closing a broken transport must not stop the sweep.
    }
  }
}
