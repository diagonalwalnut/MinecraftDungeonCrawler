// Builds a dungeon into the world (spread over many ticks), and takes it away again.
import { BlockVolume, Dimension, StructureSaveMode, system, world } from "@minecraft/server";
import { cageRing, floorY, spiral, Vec3 } from "../core/layout";
import { CELL, centre, Floor, interior, Plan, secretCell, secretWall } from "../core/plan";
import { paletteFor, THEMES } from "../core/themes";
import { fill, lootFor, makeKey } from "./loot";
import { Dungeon, planOf, whole, worldPos } from "./registry";
import { blockAt, setBlock } from "./util";


export const tagOf = (d: Dungeon) => `dc_${d.id}`;

type Op = () => void;

function fillBox(dim: Dimension, a: Vec3, b: Vec3, block: string): void {
  try {
    dim.fillBlocks(new BlockVolume(a, b), block, { ignoreChunkBoundErrors: true });
  } catch (e) {
    console.warn(`[dc] fill failed ${JSON.stringify(a)}..${JSON.stringify(b)}: ${e}`);
  }
}

function placeChest(dim: Dimension, at: Vec3, items: ReturnType<typeof lootFor>): void {
  if (!setBlock(dim, at, "minecraft:chest")) return;
  const container = blockAt(dim, at)?.getComponent("minecraft:inventory")?.container;
  if (container) {
    container.clearAll();
    fill(container, items);
  }
}

/** Where a stairs room's spiral goes down (world x, z). */
export function stairsCentre(d: Dungeon, f: Floor): { x: number; z: number } {
  const c = centre(f.exit);
  return { x: d.ox + c.x, z: d.oz + c.z };
}

function floorOps(dim: Dimension, d: Dungeon, plan: Plan, f: Floor, ops: Op[]): void {
  const pal = paletteFor(f.theme, f.tier);
  const Y = floorY(d, f.index);
  const W = plan.width;
  const at = (x: number, z: number, dy = 1) => worldPos(d, f.index, x, z, dy);
  const air = (x0: number, z0: number, x1: number, z1: number) =>
    ops.push(() => fillBox(dim, { x: d.ox + x0, y: Y + 1, z: d.oz + z0 }, { x: d.ox + x1, y: Y + 4, z: d.oz + z1 }, "minecraft:air"));

  // Solid block of wall, then the floor slab, then carve out cells, openings, and rooms.
  ops.push(() => fillBox(dim, { x: d.ox, y: Y, z: d.oz }, { x: d.ox + W - 1, y: Y + 5, z: d.oz + W - 1 }, pal.wall));
  ops.push(() => fillBox(dim, { x: d.ox, y: Y, z: d.oz }, { x: d.ox + W - 1, y: Y, z: d.oz + W - 1 }, pal.floor));
  for (let r = 0; r < f.cols; r++)
    for (let c = 0; c < f.cols; c++) {
      const x = CELL * c;
      const z = CELL * r;
      // One fill for the cell plus its open east side, one for its open south side.
      const east = f.east[r * f.cols + c];
      air(x + 1, z + 1, x + (east ? 4 : 3), z + 3);
      if (f.south[r * f.cols + c]) air(x + 1, z + 4, x + 3, z + 4);
    }
  for (const room of f.rooms) {
    const i = interior(room);
    air(i.x0, i.z0, i.x1, i.z1);
  }

  ops.push(() => {
    for (const t of f.cracks) setBlock(dim, at(t.x, t.z, 0), pal.crack);
    for (const t of f.mossy) setBlock(dim, at(t.x, t.z, 0), pal.moss);
  });
  ops.push(() => {
    if (pal.ceilingDeco) for (const t of f.webs) setBlock(dim, at(t.x, t.z, 4), pal.ceilingDeco);
    for (const l of f.lights) setBlock(dim, at(l.x, l.z), l.soul ? pal.corridorLight : pal.light);
  });
  // Secret walls: solid like the rest, with one tell-tale block at eye height. Shrines get an altar.
  ops.push(() => {
    for (const s of f.secrets) {
      const w = secretWall(s, f.cols);
      setBlock(dim, at(w.hint.x, w.hint.z, 2), pal.post);
      if (s.kind === "shrine") {
        const i = secretCell(s);
        setBlock(dim, at(CELL * (i % f.cols) + 2, CELL * Math.floor(i / f.cols) + 2), "minecraft:enchanting_table");
        setBlock(dim, at(CELL * (i % f.cols) + 2, CELL * Math.floor(i / f.cols) + 2, 0), pal.post);
      }
    }
  });
  f.chests.forEach((ch) => {
    ops.push(() => {
      const kind = ch.tier as 0;
      const th = (d.features ?? 1) >= 2 ? f.theme : undefined;
      const items = ch.mimic
        ? []
        : ch.starter
          ? lootFor("starter", th)
          : ch.key
            ? [makeKey(f.index), ...lootFor(kind, th)]
            : lootFor(kind, th, ch.bonus ? 3 : 0);
      placeChest(dim, at(ch.x, ch.z), items);
    });
  });

  if (f.exit.kind === "arena") {
    // Four pillars to hide behind when the Minotaur charges.
    const c = centre(f.exit);
    for (const [dx, dz] of [
      [-3, -3],
      [3, -3],
      [-3, 3],
      [3, 3],
    ])
      ops.push(() => fillBox(dim, at(c.x + dx, c.z + dz), at(c.x + dx, c.z + dz, 4), pal.post));
  }
}

function stairsOps(dim: Dimension, d: Dungeon, f: Floor, ops: Op[]): void {
  if (f.exit.kind !== "stairs") return;
  const pal = paletteFor(f.theme, f.tier);
  const { x, z } = stairsCentre(d, f);
  const top = floorY(d, f.index);
  const s = spiral(x, z, top, floorY(d, f.index + 1));
  ops.push(() => {
    fillBox(dim, s.clear.min, s.clear.max, "minecraft:air");
    fillBox(dim, s.post.min, s.post.max, pal.post);
    for (const st of s.steps) setBlock(dim, st, pal.step);
    for (const b of cageRing(x, z)) fillBox(dim, { x: b.x, y: top + 1, z: b.z }, { x: b.x, y: top + 3, z: b.z }, "minecraft:iron_bars");
  });
}

function entranceOps(dim: Dimension, d: Dungeon, plan: Plan, ops: Op[]): void {
  const pal = paletteFor(plan.floors[0].theme, 0);
  const e = d.entrance;
  const s = spiral(e.x, e.z, e.y - 1, d.top);
  ops.push(() => {
    // Line the shaft so caves, water, and lava stay out.
    const y0 = d.top + 5;
    const y1 = e.y - 2;
    if (y1 >= y0) {
      fillBox(dim, { x: e.x - 2, y: y0, z: e.z - 2 }, { x: e.x + 2, y: y1, z: e.z - 2 }, pal.wall);
      fillBox(dim, { x: e.x - 2, y: y0, z: e.z + 2 }, { x: e.x + 2, y: y1, z: e.z + 2 }, pal.wall);
      fillBox(dim, { x: e.x - 2, y: y0, z: e.z - 2 }, { x: e.x - 2, y: y1, z: e.z + 2 }, pal.wall);
      fillBox(dim, { x: e.x + 2, y: y0, z: e.z - 2 }, { x: e.x + 2, y: y1, z: e.z + 2 }, pal.wall);
    }
    // A stone collar on the surface with a lantern on each corner post.
    fillBox(dim, { x: e.x - 2, y: e.y, z: e.z - 2 }, { x: e.x + 2, y: e.y + 2, z: e.z + 2 }, "minecraft:air");
    fillBox(dim, { x: e.x - 2, y: e.y - 1, z: e.z - 2 }, { x: e.x + 2, y: e.y - 1, z: e.z + 2 }, pal.post);
    fillBox(dim, s.clear.min, s.clear.max, "minecraft:air");
    fillBox(dim, s.post.min, s.post.max, pal.post);
    for (const st of s.steps) setBlock(dim, st, pal.step);
    for (const [dx, dz] of [
      [-2, -2],
      [2, -2],
      [-2, 2],
      [2, 2],
    ]) {
      setBlock(dim, { x: e.x + dx, y: e.y, z: e.z + dz }, "minecraft:stone_brick_wall");
      setBlock(dim, { x: e.x + dx, y: e.y + 1, z: e.z + dz }, "minecraft:lantern");
    }
  });
}

/** Removes every enemy this dungeon spawned (and its boss and mimics). */
export function clearMobs(d: Dungeon): void {
  try {
    for (const e of world.getDimension(d.dim).getEntities({ tags: [tagOf(d)] })) e.remove();
  } catch {
    // dimension not loaded
  }
}

/** True if every chunk the dungeon covers is loaded (needed to build or restore it). */
export function areaLoaded(dim: Dimension, d: Dungeon): boolean {
  const b = whole(d);
  for (let x = b.min.x; x <= b.max.x + 15; x += 16)
    for (let z = b.min.z; z <= b.max.z + 15; z += 16) {
      const p = { x: Math.min(x, b.max.x), y: b.min.y, z: Math.min(z, b.max.z) };
      try {
        if (!dim.isChunkLoaded(p)) return false;
      } catch {
        return false;
      }
    }
  return true;
}

/** Saves the land the dungeon will replace, so Remove can put it back. */
export function saveBackup(dim: Dimension, d: Dungeon): string | undefined {
  const id = `dc:backup_${d.id}`;
  const b = whole(d);
  try {
    world.structureManager.delete(id);
  } catch {
    // none yet
  }
  try {
    world.structureManager.createFromWorld(id, dim, b.min, b.max, { saveMode: StructureSaveMode.World, includeEntities: false });
    return id;
  } catch (e) {
    console.warn(`[dc] couldn't save the land before building: ${e}`);
    return undefined;
  }
}

/** Puts the land back the way it was. Returns false if there's no saved copy. */
export function restoreBackup(dim: Dimension, d: Dungeon): boolean {
  if (!d.backup) return false;
  try {
    world.structureManager.place(d.backup, dim, whole(d).min, { includeEntities: false });
    world.structureManager.delete(d.backup);
    return true;
  } catch (e) {
    console.warn(`[dc] restore failed: ${e}`);
    return false;
  }
}

/** Builds (or rebuilds) the whole dungeon over many ticks. `progress` gets 0-100. */
export function build(d: Dungeon, progress: (pct: number) => void): Promise<void> {
  const dim = world.getDimension(d.dim);
  const plan = planOf(d);
  const ops: Op[] = [];
  for (const f of plan.floors) floorOps(dim, d, plan, f, ops);
  for (const f of plan.floors) stairsOps(dim, d, f, ops);
  entranceOps(dim, d, plan, ops);
  return new Promise((resolve) => {
    function* job(): Generator<void, void, void> {
      let last = -1;
      for (let i = 0; i < ops.length; i++) {
        try {
          ops[i]();
        } catch (e) {
          console.warn(`[dc] build step failed: ${e}`);
        }
        const pct = Math.floor((i / ops.length) * 100);
        if (pct !== last && pct % 5 === 0) {
          last = pct;
          progress(pct);
        }
        yield;
      }
      resolve();
    }
    system.runJob(job());
  });
}

export const MERCHANT = "dc:merchant";

/** A merchant waits at the start of every floor after the first: you meet them coming off the stairs. */
export function spawnMerchants(d: Dungeon): void {
  if ((d.features ?? 1) < 2) return;
  const dim = world.getDimension(d.dim);
  for (const f of planOf(d).floors) {
    if (f.index === 0) continue;
    const c = centre(f.start);
    const at = worldPos(d, f.index, c.x + 3, c.z);
    try {
      const m = dim.spawnEntity(MERCHANT, { x: at.x + 0.5, y: at.y, z: at.z + 0.5 });
      m.addTag(tagOf(d));
      m.nameTag = `§e${f.theme === "classic" ? "Dungeon" : THEMES[f.theme].label} Merchant`;
    } catch (e) {
      console.warn(`[dc] merchant: ${e}`);
    }
  }
}

/** Clears and re-places the cage around a floor's stairs (used when a Reset closes it again). */
export function setCage(d: Dungeon, f: Floor, closed: boolean): void {
  const dim = world.getDimension(d.dim);
  const { x, z } = stairsCentre(d, f);
  const top = floorY(d, f.index);
  for (const b of cageRing(x, z))
    for (let y = top + 1; y <= top + 3; y++) setBlock(dim, { x: b.x, y, z: b.z }, closed ? "minecraft:iron_bars" : "minecraft:air");
}

