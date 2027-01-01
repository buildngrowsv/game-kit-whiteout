"use client";

import { validProgressValue } from "../../kits/saves.ts";
import type { WorldLaunch, WorldState } from "../contract.ts";

const FORMAT = "genflick.world.progress.v1";

/** The standalone player has no account or project. Keep one explicit save
 * with this navigation entry only. Never read/write the embedded player's
 * history, migrate a kit slot or persist a launch URL or credentials. */
export function detached(): boolean {
  return window === window.parent && window.origin !== "null";
}

function validState(value: unknown): value is WorldState {
  return value !== null && typeof value === "object" && !Array.isArray(value) && validProgressValue(value);
}

export function snapshotCopy(value: unknown): WorldState | null {
  return validState(value) ? structuredClone(value) : null;
}

function compatible(saved: unknown, scope: string): saved is { state: WorldState } {
  if (!saved || typeof saved !== "object" || !validProgressValue(saved)) return false;
  const entry = saved as WorldState;
  return Object.keys(entry).length === 3 && entry.format === FORMAT && entry.scope === scope && validState(entry.state);
}

export async function attachCheckpoint(launch: WorldLaunch): Promise<void> {
  const { manifest, config, seed, root } = launch;
  const status = root.dataset;
  status.worldResumed = "false";
  status.worldCheckpoint = "unavailable";
  try {
    // Include provenance and declared revisions. Deliberately omit locale:
    // changing the language does not change which world was played.
    const input = new TextEncoder().encode(JSON.stringify([manifest, seed, config]));
    const digest = await crypto.subtle.digest("SHA-256", input);
    const scope = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    if (launch.signal?.aborted) return;
    function restore(value: unknown) {
      if (value === null) {
        status.worldCheckpoint = "empty";
        return true;
      }
      if (!compatible(value, scope)) return false;
      launch.resume = structuredClone(value.state);
      status.worldResumed = "true";
      status.worldCheckpoint = "saved";
      return true;
    }
    function encode(state: WorldState) {
      const value = { format: FORMAT, scope, state };
      return validState(state) && validProgressValue(value) ? structuredClone(value) : null;
    }
    if (!detached() || !restore(history.state)) return;
    launch.onCheckpoint = state => {
      try {
        const saved = history.state;
        const value = encode(state);
        if (!value || (saved !== null && !compatible(saved, scope))) {
          status.worldCheckpoint = "unavailable";
          return;
        }
        history.replaceState(value, "");
        status.worldCheckpoint = "saved";
      } catch {
        status.worldCheckpoint = "unavailable";
      }
    };
  } catch {
    status.worldCheckpoint = "unavailable";
  }
}
