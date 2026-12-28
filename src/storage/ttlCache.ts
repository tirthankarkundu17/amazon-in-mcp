export class TtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAtMs: number }>();

  get(_key: string): T | undefined {
    // TODO(PR): Return cached value if not expired; delete expired entry.
    void this.store;
    return undefined;
  }

  set(_key: string, _value: T, _ttlMs: number): void {
    // TODO(PR): Store value with expiry timestamp.
  }

  invalidate(_key: string): void {
    this.store.delete(_key);
  }

  clear(): void {
    this.store.clear();
  }
}
