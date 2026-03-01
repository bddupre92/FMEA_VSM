/**
 * SyncCoordinator — Mutex + state machine for Excel sync operations.
 *
 * Prevents race conditions by:
 *   - Refusing overlapping Push/Pull operations (state machine)
 *   - Tracking a version counter so callers can detect edits during async sync
 *   - Providing a single runExclusive() entry point for all sync work
 */

export type SyncState = "idle" | "pushing" | "pulling";

export class SyncCoordinator {
  private _state: SyncState = "idle";
  private _stateVersion = 0;

  /** Current sync state */
  get state(): SyncState {
    return this._state;
  }

  /** Monotonically increasing counter, bumped on every task pane edit */
  get stateVersion(): number {
    return this._stateVersion;
  }

  /** True if a sync operation is currently running */
  get isBusy(): boolean {
    return this._state !== "idle";
  }

  /** Call this on every task pane data change (add/update/delete center, etc.) */
  bumpVersion(): void {
    this._stateVersion++;
  }

  /**
   * Run an exclusive sync operation. Throws if already busy.
   * Returns the version before the operation started so callers
   * can check whether edits happened during the async work.
   */
  async runExclusive<T>(
    newState: "pushing" | "pulling",
    fn: () => Promise<T>,
  ): Promise<{ result: T; versionBefore: number }> {
    if (this.isBusy) {
      throw new Error(`Sync already in progress (${this._state})`);
    }
    const versionBefore = this._stateVersion;
    this._state = newState;
    try {
      const result = await fn();
      return { result, versionBefore };
    } finally {
      this._state = "idle";
    }
  }
}
