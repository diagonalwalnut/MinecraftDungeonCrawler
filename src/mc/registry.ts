// Saved dungeons. Only the seed, options, position, and progress are stored: the layout is
// regenerated from the seed whenever it's needed.
import { Dimension, world } from "@minecraft/server";
import { bodyBox, Box, floorAt, floorY, fullBox, inBox, Placement, Vec3 } from "../core/layout";
import { Difficulty, Floor, generate, Plan, Size } from "../core/plan";
import { ThemeChoice } from "../core/themes";
import { loadJson, saveJson } from "./storage";

export interface Dungeon extends Placement {
  id: string;
  dim: string;
  owner: string;
  ownerName: string;
  size: Size;
  difficulty: Difficulty;
  seed: number;
  /** Floor themes (0.2+). Missing on 0.1 dungeons, which are Classic. */
  theme?: ThemeChoice;
  /** Which generator features the dungeon was made with: 1 = 0.1, 2 = 0.2 (secret walls). */
  features?: number;
  /** Secret walls already opened ("floor:index"). */
  secretsOpen?: string[];
  /** Shrines already used ("floor:index"). */
  shrinesUsed?: string[];
  /** Structure holding the land as it was before the dungeon, or undefined if it couldn't be saved. */
  backup?: string;
  built: boolean;
  /** Floors whose stairs cage has been unlocked. */
  opened: number[];
  /** Enemy groups already spawned ("floor:index"). */
  spawned: string[];
  /** Mimic chests already sprung ("floor:index"). */
  sprung: string[];
  /** Cages from Cage traps that are still up ("floor:trapIndex"), taken down on world load. */
  cages: string[];
  boss: "none" | "alive" | "dead";
  startedAt?: number;
  clearedMs?: number;
}

const KEY = "dc:dungeons";
let dungeons: Dungeon[] = [];
const plans = new Map<string, Plan>();

export function loadDungeons(): void {
  dungeons = loadJson<Dungeon[]>(KEY) ?? [];
}
export const saveDungeons = () => saveJson(KEY, dungeons);
export const allDungeons = () => dungeons;

export function addDungeon(d: Dungeon): void {
  dungeons.push(d);
  saveDungeons();
}

export function removeDungeon(d: Dungeon): void {
  dungeons = dungeons.filter((x) => x.id !== d.id);
  plans.delete(d.id);
  saveDungeons();
}

export function planOf(d: Dungeon): Plan {
  let p = plans.get(d.id);
  if (!p) {
    p = generate(d.size, d.difficulty, d.seed, { theme: d.theme ?? "classic", secrets: (d.features ?? 1) >= 2 });
    plans.set(d.id, p);
  }
  return p;
}

export const body = (d: Dungeon): Box => bodyBox(planOf(d), d);
export const whole = (d: Dungeon): Box => fullBox(planOf(d), d);
export const dimensionOf = (d: Dungeon): Dimension => world.getDimension(d.dim);

/** The built dungeon whose floors contain this spot. */
export function dungeonAt(dim: string, v: Vec3): Dungeon | undefined {
  return dungeons.find((d) => d.built && d.dim === dim && inBox(body(d), v));
}

/** Any dungeon (built or not) whose footprint is under or over this spot, at any height. */
export function dungeonAbove(dim: string, v: Vec3): Dungeon | undefined {
  return dungeons.find((d) => {
    const b = whole(d);
    return d.dim === dim && v.x >= b.min.x && v.x < b.max.x + 1 && v.z >= b.min.z && v.z < b.max.z + 1;
  });
}

/** Any dungeon whose saved area (stairs and all) holds this spot. */
export function dungeonTouching(dim: string, v: Vec3): Dungeon | undefined {
  return dungeons.find((d) => d.dim === dim && inBox(whole(d), v));
}

export function overlapsAny(dim: string, b: Box, margin = 4): Dungeon | undefined {
  return dungeons.find((d) => {
    if (d.dim !== dim) return false;
    const o = whole(d);
    return (
      b.min.x - margin <= o.max.x && o.min.x <= b.max.x + margin && b.min.z - margin <= o.max.z && o.min.z <= b.max.z + margin
    );
  });
}

export interface Where {
  d: Dungeon;
  plan: Plan;
  floor: Floor;
  k: number;
  /** Floor-local block coordinates. */
  x: number;
  z: number;
  /** World y of this floor's floor slab. */
  y: number;
}

/** Locates a position inside a dungeon: which floor, and where on it. */
export function locate(dim: string, v: Vec3): Where | undefined {
  const d = dungeonAt(dim, v);
  if (!d) return undefined;
  const plan = planOf(d);
  const k = floorAt(d, v.y);
  const floor = plan.floors[k];
  if (!floor) return undefined;
  return { d, plan, floor, k, x: Math.floor(v.x) - d.ox, z: Math.floor(v.z) - d.oz, y: floorY(d, k) };
}

/** World position of a floor-local block (standing on the floor). */
export function worldPos(d: Dungeon, k: number, x: number, z: number, dy = 1): Vec3 {
  return { x: d.ox + x, y: floorY(d, k) + dy, z: d.oz + z };
}
