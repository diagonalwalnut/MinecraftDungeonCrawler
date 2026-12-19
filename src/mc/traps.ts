// What each hidden floor trap does when a player steps on it.
import { Dimension, EntityDamageCause, Player, system, world } from "@minecraft/server";
import { floorY, Vec3 } from "../core/layout";
import { CELL, centre, Floor, isOpen, scatterCells, Trap, TrapKind } from "../core/plan";
import { THEMES } from "../core/themes";
import { tagOf } from "./builder";
import { Dungeon, planOf, saveDungeons, worldPos } from "./registry";
import { blockAt, isValid, later, notice, particle, setBlock, sound } from "./util";

export const TRAP_NAMES: Record<TrapKind, string> = {
  spikes: "Spike trap",
  arrows: "Arrow trap",
  flames: "Flame trap",
  gas: "Poison gas",
  cage: "Cage trap",
  return: "Return rune",
  scatter: "Scatter rune",
};

const ARROW_TAG = "dc_trap_arrow";
/** Ticks before a trap can go off again. */
const REARM: Partial<Record<TrapKind, number>> = { cage: 900 };
const armedAt = new Map<string, number>();

const scale = (d: Dungeon, easy: number, normal: number, hard: number) =>
  d.difficulty === "easy" ? easy : d.difficulty === "hard" ? hard : normal;

function hurt(p: Player, amount: number, cause: EntityDamageCause): void {
  try {
    p.applyDamage(amount, { cause });
  } catch {
    // gone
  }
}

function cellTiles(d: Dungeon, k: number, t: { c: number; r: number }): Vec3[] {
  const out: Vec3[] = [];
  for (let dz = 1; dz <= 3; dz++) for (let dx = 1; dx <= 3; dx++) out.push(worldPos(d, k, CELL * t.c + dx, CELL * t.r + dz));
  return out;
}

/** Where you land when a rune sends you to the start of a floor: beside the stairs. */
export function floorStart(d: Dungeon, k: number): Vec3 {
  const f = planOf(d).floors[k];
  const c = centre(f.start);
  const p = worldPos(d, k, c.x - 3, c.z);
  return { x: p.x + 0.5, y: p.y, z: p.z + 0.5 };
}

function spikes(dim: Dimension, d: Dungeon, k: number, t: Trap, p: Player): void {
  const tiles = cellTiles(d, k, t);
  const placed: Vec3[] = [];
  for (const v of tiles) {
    if (blockAt(dim, v)?.isAir && setBlock(dim, v, "minecraft:pointed_dripstone", { dripstone_thickness: "tip", hanging: false }))
      placed.push(v);
  }
  sound(dim, p.location, "random.anvil_land", 1.8, 0.6);
  hurt(p, scale(d, 3, 5, 7), EntityDamageCause.contact);
  try {
    p.addEffect("slowness", 40, { amplifier: 1 });
  } catch {
    // gone
  }
  later(30, () => {
    for (const v of placed) if (blockAt(dim, v)?.typeId === "minecraft:pointed_dripstone") setBlock(dim, v, "minecraft:air");
  });
}

function arrows(dim: Dimension, d: Dungeon, p: Player): void {
  const volleys = scale(d, 2, 3, 4);
  const top = p.location.y + 2.6;
  sound(dim, p.location, "random.click", 0.6);
  for (let v = 0; v < volleys; v++) {
    later(4 + v * 7, () => {
      if (!isValid(p)) return;
      for (let i = 0; i < 3; i++) {
        const a = (Math.PI * 2 * (i + Math.random() * 0.5)) / 3;
        const from = { x: p.location.x + Math.cos(a) * 1.1, y: top, z: p.location.z + Math.sin(a) * 1.1 };
        const to = { x: p.location.x, y: p.location.y + 1, z: p.location.z };
        try {
          const arrow = dim.spawnEntity("minecraft:arrow", from);
          arrow.addTag(ARROW_TAG);
          const len = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) || 1;
          arrow.getComponent("minecraft:projectile")?.shoot({
            x: ((to.x - from.x) / len) * 1.4,
            y: ((to.y - from.y) / len) * 1.4,
            z: ((to.z - from.z) / len) * 1.4,
          });
        } catch {
          // unloaded
        }
      }
      sound(dim, p.location, "random.bow", 1.2);
    });
  }
}

function flames(dim: Dimension, d: Dungeon, k: number, t: Trap, p: Player): void {
  for (const v of cellTiles(d, k, t)) {
    for (let i = 0; i < 3; i++) particle(dim, "minecraft:basic_flame_particle", { x: v.x + Math.random(), y: v.y + i * 0.5, z: v.z + Math.random() });
  }
  sound(dim, p.location, "mob.blaze.shoot");
  try {
    p.setOnFire(scale(d, 3, 5, 7), true);
  } catch {
    // gone
  }
  hurt(p, 2, EntityDamageCause.fire);
}

function gas(dim: Dimension, d: Dungeon, k: number, t: Trap, p: Player): void {
  for (const v of cellTiles(d, k, t))
    for (let i = 0; i < 2; i++) particle(dim, "minecraft:villager_happy", { x: v.x + Math.random(), y: v.y + 0.5 + i, z: v.z + Math.random() });
  sound(dim, p.location, "random.fizz", 0.6);
  try {
    p.addEffect("poison", scale(d, 80, 120, 160), { amplifier: d.difficulty === "hard" ? 1 : 0 });
    p.addEffect("nausea", 160);
    if (d.difficulty !== "easy") p.addEffect("blindness", 60);
  } catch {
    // gone
  }
}

/** Iron bars close the cell's openings and mobs appear inside with you. */
function cage(dim: Dimension, d: Dungeon, k: number, t: Trap, idx: number, p: Player): void {
  const f = planOf(d).floors[k];
  const key = `${k}:${idx}`;
  if (d.cages.includes(key)) return;
  setCageBars(dim, d, f, t, true);
  d.cages.push(key);
  saveDungeons();
  sound(dim, p.location, "random.door_close", 0.5);
  sound(dim, p.location, "mob.zombie.metal", 0.8);
  const tag = `dc_cage_${d.id}_${key.replace(":", "_")}`;
  const n = scale(d, 2, 2, 3);
  const corners = cellTiles(d, k, t).filter((_, i) => i !== 4 && i % 2 === 0);
  for (let i = 0; i < n; i++) {
    try {
      const pool = THEMES[f.theme].mobs[f.tier];
      const mob = dim.spawnEntity(pool[Math.floor(Math.random() * pool.length)], {
        x: corners[i % corners.length].x + 0.5,
        y: corners[i % corners.length].y,
        z: corners[i % corners.length].z + 0.5,
      });
      mob.addTag(tagOf(d));
      mob.addTag(tag);
    } catch {
      // peaceful, or unloaded
    }
  }
  const started = system.currentTick;
  const check = system.runInterval(() => {
    let alive = 0;
    try {
      alive = dim.getEntities({ tags: [tag] }).length;
    } catch {
      // unloaded
    }
    if (alive === 0 || system.currentTick - started > 600) {
      system.clearRun(check);
      openCage(d, key);
    }
  }, 20);
}

function setCageBars(dim: Dimension, d: Dungeon, f: Floor, t: Trap, closed: boolean): void {
  const block = closed ? "minecraft:iron_bars" : "minecraft:air";
  const x = CELL * t.c;
  const z = CELL * t.r;
  const k = f.index;
  const line = (ax: number, az: number, bx: number, bz: number) => {
    for (let y = 1; y <= 3; y++)
      for (let xx = ax; xx <= bx; xx++)
        for (let zz = az; zz <= bz; zz++) {
          const v = worldPos(d, k, xx, zz, y);
          const b = blockAt(dim, v);
          if (!b) continue;
          if (closed ? b.isAir : b.typeId === "minecraft:iron_bars") setBlock(dim, v, block);
        }
  };
  if (isOpen(f, t.c, t.r, "n")) line(x + 1, z, x + 3, z);
  if (isOpen(f, t.c, t.r, "s")) line(x + 1, z + 4, x + 3, z + 4);
  if (isOpen(f, t.c, t.r, "w")) line(x, z + 1, x, z + 3);
  if (isOpen(f, t.c, t.r, "e")) line(x + 4, z + 1, x + 4, z + 3);
}

/** Takes down a Cage trap's bars. */
export function openCage(d: Dungeon, key: string): void {
  const [k, i] = key.split(":").map(Number);
  const f = planOf(d).floors[k];
  const t = f?.traps[i];
  if (t) {
    const dim = world.getDimension(d.dim);
    setCageBars(dim, d, f, t, false);
    sound(dim, worldPos(d, k, CELL * t.c + 2, CELL * t.r + 2), "random.door_open", 0.6);
  }
  d.cages = d.cages.filter((c) => c !== key);
  saveDungeons();
}

function teleport(dim: Dimension, p: Player, to: Vec3, message: string): void {
  particle(dim, "minecraft:endrod", p.location);
  sound(dim, p.location, "mob.endermen.portal");
  later(4, () => {
    if (!isValid(p)) return;
    p.teleport(to, { dimension: dim, keepVelocity: false });
    sound(dim, to, "mob.endermen.portal", 0.8);
    notice(p, message, 80);
  });
}

function scatter(dim: Dimension, d: Dungeon, k: number, p: Player): void {
  const f = planOf(d).floors[k];
  const cells = scatterCells(f);
  const cell = cells[Math.floor(Math.random() * cells.length)];
  const v = worldPos(d, k, CELL * cell.c + 2, CELL * cell.r + 2);
  teleport(dim, p, { x: v.x + 0.5, y: v.y, z: v.z + 0.5 }, "§dScatter rune!§r You're somewhere else on this floor.");
}

function back(dim: Dimension, d: Dungeon, k: number, p: Player): void {
  // Hard sends you all the way back to the start of the dungeon.
  const to = d.difficulty === "hard" ? 0 : k;
  teleport(
    dim,
    p,
    floorStart(d, to),
    to === 0 ? "§dReturn rune!§r Back to the start of the dungeon." : `§dReturn rune!§r Back to the start of floor ${to + 1}.`,
  );
}

/** Checks whether a player is standing on an armed trap, and sets it off. */
export function checkTraps(p: Player, d: Dungeon, f: Floor, k: number, x: number, z: number, feetY: number): void {
  if (feetY - (floorY(d, k) + 1) > 0.5) return; // jumping or on something
  if (x % CELL === 0 || z % CELL === 0) return;
  const c = Math.floor(x / CELL);
  const r = Math.floor(z / CELL);
  const idx = f.traps.findIndex((t) => t.c === c && t.r === r);
  if (idx < 0) return;
  const t = f.traps[idx];
  const key = `${d.id}:${k}:${idx}`;
  if ((armedAt.get(key) ?? 0) > system.currentTick) return;
  armedAt.set(key, system.currentTick + (REARM[t.kind] ?? 300));
  const dim = p.dimension;
  notice(p, `§c${TRAP_NAMES[t.kind]}!`);
  switch (t.kind) {
    case "spikes":
      return spikes(dim, d, k, t, p);
    case "arrows":
      return arrows(dim, d, p);
    case "flames":
      return flames(dim, d, k, t, p);
    case "gas":
      return gas(dim, d, k, t, p);
    case "cage":
      return cage(dim, d, k, t, idx, p);
    case "return":
      return back(dim, d, k, p);
    case "scatter":
      return scatter(dim, d, k, p);
  }
}

export function resetTrapTimers(d: Dungeon): void {
  for (const key of [...armedAt.keys()]) if (key.startsWith(`${d.id}:`)) armedAt.delete(key);
}

export function startTraps(): void {
  // Trap arrows vanish when they land, so they can't be farmed.
  world.afterEvents.projectileHitBlock.subscribe((ev) => {
    try {
      if (ev.projectile.hasTag(ARROW_TAG)) later(1, () => isValid(ev.projectile) && ev.projectile.remove());
    } catch {
      // gone
    }
  });
}
