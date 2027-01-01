/** One tick is a whole integer. Keep a fractional tick across suspension,
 * discard only the excess whole ticks of an exceptionally long visible frame. */
export const STEP_SECONDS = 1 / 60;
const STEPS_PER_FRAME = 8;
export class WorldClock {
  private last: number | undefined;
  private remainder = 0;
  tick = 0;
  droppedTicks = 0;
  intervalMs = 0;

  /** The next frame has no elapsed time. Never charge a title for a hidden tab. */
  suspend() {
    this.last = undefined;
    this.intervalMs = 0;
  }

  /** No simulation time elapses before the first drawable pose exists. */
  beginPlay(now: number) {
    this.last = now;
  }

  advance(now: number, step: (seconds: number, tick: number) => void) {
    this.intervalMs = this.last === undefined ? 0 : Math.max(0, now - this.last);
    this.last = Math.max(this.last ?? now, now);
    const elapsed = this.remainder + this.intervalMs * 0.06;
    // RAF times sometimes put us less than a picosecond short of a full tick.
    const whole = Math.floor(elapsed + 1e-10);
    this.remainder = Math.max(0, elapsed - whole);
    const count = Math.min(whole, STEPS_PER_FRAME);
    this.droppedTicks += whole - count;
    for (let i = 0; i < count && this.last !== undefined; i++) {
      step(STEP_SECONDS, this.tick++);
    }
    return this.remainder;
  }

  /** The display interpolates the two most recently completed poses. */
  get displaySeconds() {
    return Math.max(0, this.tick - 1 + this.remainder) * STEP_SECONDS;
  }
}
