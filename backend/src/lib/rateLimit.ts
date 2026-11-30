interface BucketEntry {
  count: number;
  resetAt: number;
}

/**
 * Simple in-memory fixed-window rate limiter for public endpoints.
 */
export class RateLimiter {
  private readonly store = new Map<string, BucketEntry>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number
  ) {}

  consume(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    // Occasional cleanup to keep memory bounded
    if (this.store.size > 1000) {
      for (const [k, v] of this.store.entries()) {
        if (v.resetAt <= now) this.store.delete(k);
      }
    }

    const existing = this.store.get(key);
    if (!existing || existing.resetAt <= now) {
      this.store.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }

    if (existing.count >= this.maxRequests) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }

  reset(key: string): void {
    this.store.delete(key);
  }
}
