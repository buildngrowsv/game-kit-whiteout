// @genflick-pure
"use client";

import type { Vector3 } from "three";
import type { GroundProbe } from "./terrain";

type Position = [number, number, number];
type Anchor = { point: Position; surface: string; phase: number; imprint: number };
export type TyreTrack = {
  wheel: number; from: Position; to: Position; surface: string; slip: number;
  /** Metres along this wheel's continuous trail at from. Add segment length for to. */
  phase: number;
  /** Strength of the compressed groove, 0..1. */
  imprint: number;
};

const coordinate = (x: unknown) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1e7;
const position = (p: unknown): p is Position => Array.isArray(p) && p.length === 3 &&
  coordinate(p[0]) && coordinate(p[1]) && coordinate(p[2]);
const material = (s: unknown): s is string => typeof s === "string" && s.length <= 80;
const gap = (a: Position, b: Position) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const copy = (t: TyreTrack): TyreTrack => ({
  wheel: t.wheel, from: [...t.from], to: [...t.to], surface: t.surface, slip: t.slip,
  phase: t.phase, imprint: t.imprint,
});
const validPrint = (a: Partial<Anchor>) =>
  (a.phase === undefined || (Number.isFinite(a.phase) && a.phase >= 0 && a.phase <= 1e11)) &&
  (a.imprint === undefined || (Number.isFinite(a.imprint) && a.imprint >= 0 && a.imprint <= 1));

/** A trail starts at contact, breaks on lift or recovery, and never joins across a
 * missing patch. Stamps stay on static terrain. Moving decks need local decals. */
export class TreadMarks {
  readonly tracks: TyreTrack[] = [];
  readonly stamps: TyreTrack[] = [];
  private readonly history: TyreTrack[] = [];
  private anchors: (Anchor | null)[] = [null, null, null, null];

  constructor(private readonly ground: GroundProbe, private readonly limit: number) {}

  breakTrail() {
    this.anchors.fill(null);
    this.stamps.length = 0;
  }

  private under(p: Position) {
    const g = this.ground(p[0], p[2], p[1] + 0.15);
    return g && !g.frame && Math.abs(g.point.y - p[1]) < 0.09 ? g.surface : null;
  }

  /** Fill the short interval from the last saved stamp to the actual patch.
   * This also reconstructs the live ends on reload. Neither saving nor drawing
   * should emit one new permanent tread mark per tick at parking speed. */
  present(wheels: readonly {
    index: number; point: Vector3; surface: string; load: number; movingFloor: boolean; slip: number; displacement: number;
  }[]) {
    this.tracks.length = 0;
    if (!this.limit) return;
    this.tracks.push(...this.history);
    for (const w of wheels) {
      const anchor = this.anchors[w.index];
      if (!anchor || w.movingFloor || !w.load || anchor.surface !== w.surface) continue;
      const from = anchor.point;
      const to: Position = [w.point.x, w.point.y, w.point.z];
      const span = gap(from, to);
      if (span < 0.001 || span >= 0.32) continue;
      if (this.under([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]) !== w.surface) continue;
      this.tracks.push({ wheel: w.index, from, to, surface: w.surface, slip: w.slip,
        phase: anchor.phase, imprint: (anchor.imprint + w.displacement) * 0.5 });
    }
    if (this.tracks.length > this.limit) this.tracks.splice(0, this.tracks.length - this.limit);
  }

  touch(wheel: number, point: Vector3, surface: string | null, slip: number, imprint: number) {
    if (!this.limit) return;
    const start = this.anchors[wheel];
    if (surface === null) {
      this.anchors[wheel] = null;
      return;
    }
    const end: Position = [point.x, point.y, point.z];
    const span = start ? gap(start.point, end) : 0;
    if (start && surface === start.surface && span < 0.32) return;
    const next = this.anchors[wheel] = { point: end, surface, phase: 0, imprint };
    if (!start || span < 0.001 || span > 1.75) return;
    const from = start.point;
    // Probe in the interior too. Keep bridge gaps, cliffs and unsupported cuts clean.
    const along = (t: number): Position => [
      from[0] + (end[0] - from[0]) * t, from[1] + (end[1] - from[1]) * t, from[2] + (end[2] - from[2]) * t
    ];
    const pieces = Math.ceil(span / 0.22);
    for (let i = 1; i < pieces; i++) {
      const s = this.under(along(i / pieces));
      if (s !== surface && s !== start.surface) return;
    }
    let phase = start.phase;
    const add = (a: Position, b: Position, s: string, weight: number) => {
      const stamp = { wheel, from: a, to: b, surface: s, slip, phase, imprint: Math.round(weight * 1000) / 1000 };
      phase += gap(a, b);
      next.phase = phase;
      this.stamps.push(stamp);
      this.history.push(stamp);
      if (this.history.length > this.limit) this.history.shift();
    };
    if (surface === start.surface) {
      add(from, end, surface, (start.imprint + imprint) * 0.5);
    } else {
      // Split at the material boundary instead of colouring the whole segment
      // with whichever tyre happened to be over ice at the end of this tick.
      let lo = 0, hi = 1;
      for (let i = 0; i < 7; i++) {
        const mid = (lo + hi) / 2;
        const s = this.under(along(mid));
        if (s === start.surface) lo = mid;
        else if (s === surface) hi = mid;
        else return;
      }
      const edge = along((lo + hi) / 2);
      add(from, edge, start.surface, start.imprint);
      add(edge, end, surface, imprint);
    }
  }

  snapshot() {
    return {
      anchors: this.anchors.map(a => a && { surface: a.surface, point: [...a.point], phase: a.phase, imprint: a.imprint }),
      tracks: this.history.map(copy),
    };
  }

  restore(raw: unknown): boolean {
    if (!raw || typeof raw !== "object") return false;
    const { anchors, tracks } = raw as Record<string, unknown>;
    if (!Array.isArray(anchors) || anchors.length !== 4 || !Array.isArray(tracks) || tracks.length > 2048) return false;
    for (const a of anchors) if (a !== null && (!a || !position(a.point) || !material(a.surface) || !validPrint(a))) return false;
    for (const t of tracks) {
      if (!t || !position(t.from) || !position(t.to) || gap(t.from, t.to) > 1.75 ||
          !Number.isInteger(t.wheel) || t.wheel < 0 || t.wheel > 3 || !material(t.surface) ||
          !Number.isFinite(t.slip) || t.slip < 0 || t.slip > 1 || !validPrint(t)) return false;
    }
    // Older saves predate phase. Walk the retained run once per restore to
    // align each wheel's first live interval without joining a recovery cut.
    const last: TyreTrack[] = [];
    const continuation = (i: number, p: Position) => {
      const t = last[i];
      return t && gap(t.to, p) < 0.001 ? t.phase + gap(t.from, t.to) : 0;
    };
    this.history.length = 0;
    if (this.limit) for (const t of tracks.slice(-this.limit)) {
      const segment = copy(t);
      segment.phase ??= continuation(t.wheel, t.from);
      segment.imprint ??= 0.5;
      last[t.wheel] = segment;
      this.history.push(segment);
    }
    this.anchors = anchors.map((a, i) => a && {
      point: [...a.point] as Position, surface: a.surface,
      phase: a.phase ?? continuation(i, a.point), imprint: a.imprint ?? 0.5,
    });
    this.stamps.length = 0;
    return true;
  }
}
