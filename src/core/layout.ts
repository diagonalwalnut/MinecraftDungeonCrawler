// Where a planned dungeon sits in the world: floor heights, bounds, and the spiral staircases.
import { centre, Plan } from "./plan";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Blocks between one floor's floor slab and the next floor's: 1 floor + 4 air + 1 ceiling. */
export const FLOOR_STRIDE = 6;
export const AIR_HEIGHT = 4;
/** How far below your feet the top floor's floor slab goes. */
export const DEPTH = 14;

export interface Placement {
  /** World x and z of the dungeon's north-west outer wall corner. */
  ox: number;
  oz: number;
  /** World y of the top floor's floor slab. */
  top: number;
  /** The block you stood on top of when you made the dungeon (the middle of the entrance). */
  entrance: Vec3;
}

export function floorY(p: { top: number }, floor: number): number {
  return p.top - FLOOR_STRIDE * floor;
}

/**
 * Centres the dungeon's first room under the player's feet. Returns an error message if the
 * dungeon would reach the bottom of the world.
 */
export function place(plan: Plan, feet: Vec3, minY: number): Placement | string {
  const fx = Math.floor(feet.x);
  const fy = Math.floor(feet.y);
  const fz = Math.floor(feet.z);
  const mid = centre(plan.floors[0].start);
  let top = fy - DEPTH;
  const bottom = top - FLOOR_STRIDE * (plan.floors.length - 1);
  if (bottom < minY + 2) top += minY + 2 - bottom;
  if (top + AIR_HEIGHT + 1 > fy - 5) return "You're too close to the bottom of the world. Go higher up and try again.";
  return { ox: fx - mid.x, oz: fz - mid.z, top, entrance: { x: fx, y: fy, z: fz } };
}

export interface Box {
  min: Vec3;
  max: Vec3;
}

/** The dungeon itself: every floor, wall to wall. */
export function bodyBox(plan: Plan, p: Placement): Box {
  return {
    min: { x: p.ox, y: floorY(p, plan.floors.length - 1), z: p.oz },
    max: { x: p.ox + plan.width - 1, y: p.top + AIR_HEIGHT + 1, z: p.oz + plan.width - 1 },
  };
}

/** Everything the dungeon changes, up to just above the entrance on the surface. Saved so it can be put back. */
export function fullBox(plan: Plan, p: Placement): Box {
  const b = bodyBox(plan, p);
  return { min: b.min, max: { ...b.max, y: p.entrance.y + 3 } };
}

export function inBox(b: Box, v: Vec3): boolean {
  return v.x >= b.min.x && v.x < b.max.x + 1 && v.y >= b.min.y && v.y < b.max.y + 1 && v.z >= b.min.z && v.z < b.max.z + 1;
}

/** Which floor a height belongs to (may be out of range: check against the floor count). */
export function floorAt(p: { top: number }, y: number): number {
  return Math.floor((p.top + AIR_HEIGHT + 1 - Math.floor(y)) / FLOOR_STRIDE);
}

/** The 8 blocks around a spiral staircase's centre post, in walking order. */
export const RING: readonly [number, number][] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

export interface Spiral {
  /** Solid step blocks, top first. */
  steps: Vec3[];
  /** Blocks to clear (the 3x3 shaft minus the post), from just above the bottom floor up. */
  clear: Box;
  /** The centre post. */
  post: Box;
}

/**
 * A spiral staircase around a centre post at (cx, cz). The top step is level with the floor at
 * topY and the stairs come out on the floor at bottomY.
 */
export function spiral(cx: number, cz: number, topY: number, bottomY: number): Spiral {
  const steps: Vec3[] = [];
  for (let j = 0; topY - j > bottomY; j++) {
    const [dx, dz] = RING[j % RING.length];
    steps.push({ x: cx + dx, y: topY - j, z: cz + dz });
  }
  return {
    steps,
    clear: { min: { x: cx - 1, y: bottomY + 1, z: cz - 1 }, max: { x: cx + 1, y: topY + 3, z: cz + 1 } },
    post: { min: { x: cx, y: bottomY + 1, z: cz }, max: { x: cx, y: topY, z: cz } },
  };
}

/** The 16 blocks of the 5x5 square around a staircase: where the locked cage's bars go. */
export function cageRing(cx: number, cz: number): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let dx = -2; dx <= 2; dx++)
    for (let dz = -2; dz <= 2; dz++) if (Math.abs(dx) === 2 || Math.abs(dz) === 2) out.push({ x: cx + dx, z: cz + dz });
  return out;
}

export function formatTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m % 60)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}
