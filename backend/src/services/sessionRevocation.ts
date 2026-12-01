import { getAppState, setAppState } from "./ticketService.js";

export const REVOKED_SESSIONS_KEY = "revoked_sessions";

export interface RevokedSession {
  /** Session id from the cookie token. */
  jti: string;
  /** Token expiry (ms). After this the token is invalid anyway, so the entry can be dropped. */
  exp: number;
}

let revoked = new Map<string, number>();

/** Drops entries whose token has expired on its own. */
export function pruneRevoked(items: RevokedSession[], now = Date.now()): RevokedSession[] {
  return items.filter((item) => item.exp > now);
}

/** Loads the revoked list from PostgreSQL into memory; call once at startup. */
export async function initRevokedSessions(): Promise<void> {
  const row = await getAppState<{ items?: RevokedSession[] }>(REVOKED_SESSIONS_KEY);
  const items = pruneRevoked(Array.isArray(row?.value?.items) ? row.value.items : []);
  revoked = new Map(items.map((item) => [item.jti, item.exp]));
}

export function isSessionRevoked(jti: string): boolean {
  return revoked.has(jti);
}

/** Revokes one session (logout). Persisted so a restart does not bring it back. */
export async function revokeSession(jti: string, exp: number): Promise<void> {
  revoked.set(jti, exp);
  const items = pruneRevoked([...revoked].map(([id, e]) => ({ jti: id, exp: e })));
  revoked = new Map(items.map((item) => [item.jti, item.exp]));
  await setAppState(REVOKED_SESSIONS_KEY, { items });
}

/** Test-only: replace the in-memory list without touching the database. */
export function setRevokedSessionsForTest(items: RevokedSession[]): void {
  revoked = new Map(items.map((item) => [item.jti, item.exp]));
}
