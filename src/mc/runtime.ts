// The dungeon while you play it: traps, enemies appearing, the boss, checkpoints, the floor
// display, locked cages, mimics, and walls that can't be dug through.
import { Block, DimensionLocation, Player, system, world } from "@minecraft/server";
import { cageRing, formatTime } from "../core/layout";
import { inInterior, Spawn } from "../core/plan";
import { minotaurPresent, returnPad, spawnMinotaur, springMimic } from "./boss";
import { setCage, stairsCentre, tagOf } from "./builder";
import { KEY_ITEM } from "./loot";
import { allDungeons, Dungeon, dungeonTouching, locate, planOf, saveDungeons, Where, worldPos } from "./registry";
import { checkTraps, floorStart, openCage } from "./traps";
import { consumeHeld, hudFree, isCreative, isPlaying, mainhand, notice, sound, tell } from "./util";

const CP = "dc:checkpoint";
const PREV_SPAWN = "dc:prev_spawn";

function spawnGroup(d: Dungeon, k: number, s: Spawn): void {
  const dim = world.getDimension(d.dim);
  const at = worldPos(d, k, s.x, s.z);
  s.mobs.forEach((id, i) => {
    const a = (Math.PI * 2 * i) / Math.max(1, s.mobs.length);
    const spread = s.mobs.length > 1 ? 1.5 : 0;
    try {
      const mob = dim.spawnEntity(id, { x: at.x + 0.5 + Math.cos(a) * spread, y: at.y, z: at.z + 0.5 + Math.sin(a) * spread });
      mob.addTag(tagOf(d));
      if (s.keeper && i === 0) {
        mob.nameTag = "§6Key Keeper";
        mob.addEffect("resistance", 20000000, { showParticles: false });
        mob.addEffect("strength", 20000000, { showParticles: false });
      }
    } catch {
      // peaceful difficulty, or unloaded
    }
  });
}

function checkSpawns(w: Where, p: Player): void {
  w.floor.spawns.forEach((s, i) => {
    const key = `${w.k}:${i}`;
    if (w.d.spawned.includes(key)) return;
    if (Math.hypot(w.x + 0.5 - s.x, w.z + 0.5 - s.z) > s.radius) return;
    w.d.spawned.push(key);
    saveDungeons();
    spawnGroup(w.d, w.k, s);
    if (s.keeper) notice(p, "§6The Key Keeper guards this room.");
  });
}

function checkBoss(w: Where, p: Player): void {
  if (w.floor.exit.kind !== "arena" || !inInterior(w.floor.exit, w.x, w.z)) return;
  if (w.d.boss === "none") spawnMinotaur(w.d);
  else if (w.d.boss === "alive" && system.currentTick % 100 === 0 && !minotaurPresent(w.d)) {
    // Lost somehow (despawned by a command): bring it back.
    spawnMinotaur(w.d);
  }
  const pad = returnPad(w.d);
  if (pad && Math.floor(p.location.x) === pad.x && Math.floor(p.location.z) === pad.z && Math.floor(p.location.y) === pad.y + 1) {
    const e = w.d.entrance;
    sound(p.dimension, p.location, "mob.endermen.portal");
    p.teleport({ x: e.x + 0.5, y: e.y, z: e.z + 3.5 }, { dimension: world.getDimension(w.d.dim), keepVelocity: false });
    clearCheckpoint(p);
    tell(p, "You're back on the surface. Use the Dungeon Map here to reset the dungeon for another run, or remove it.");
  }
}

// ---- checkpoints: dying inside sends you back to the start of the floor you reached

function setCheckpoint(p: Player, w: Where): void {
  const key = `${w.d.id}:${w.k}`;
  if (p.getDynamicProperty(CP) === key) return;
  if (!inInterior(w.floor.start, w.x, w.z)) return;
  if (p.getDynamicProperty(CP) === undefined) {
    const prev = p.getSpawnPoint();
    p.setDynamicProperty(PREV_SPAWN, prev ? JSON.stringify({ ...prev, dimension: prev.dimension.id }) : "none");
  }
  const s = floorStart(w.d, w.k);
  try {
    p.setSpawnPoint({ dimension: world.getDimension(w.d.dim), x: s.x, y: s.y, z: s.z });
    p.setDynamicProperty(CP, key);
    notice(p, `§aCheckpoint:§r you'll come back here (floor ${w.k + 1}) if you fall.`);
  } catch {
    // invalid spot
  }
}

function clearCheckpoint(p: Player): void {
  if (p.getDynamicProperty(CP) === undefined) return;
  const prev = p.getDynamicProperty(PREV_SPAWN) as string | undefined;
  try {
    if (prev && prev !== "none") {
      const v = JSON.parse(prev) as { x: number; y: number; z: number; dimension: string };
      const loc: DimensionLocation = { dimension: world.getDimension(v.dimension), x: v.x, y: v.y, z: v.z };
      p.setSpawnPoint(loc);
    } else p.setSpawnPoint(undefined);
  } catch {
    // leave it
  }
  p.setDynamicProperty(CP, undefined);
  p.setDynamicProperty(PREV_SPAWN, undefined);
}

/** Players whose checkpoint is in this dungeon get their old spawn point back (used on Remove). */
export function clearCheckpointsFor(d: Dungeon): void {
  for (const p of world.getAllPlayers()) {
    const cp = p.getDynamicProperty(CP) as string | undefined;
    if (cp?.startsWith(`${d.id}:`)) clearCheckpoint(p);
  }
}

function hud(p: Player, w: Where): void {
  if (!hudFree(p)) return;
  const n = w.plan.floors.length;
  const last = w.k === n - 1;
  const goal = last
    ? w.d.boss === "dead"
      ? "§aCleared!"
      : "§cThe Minotaur waits"
    : w.d.opened.includes(w.k)
      ? "§aStairs open"
      : "§eFind the floor key";
  const time = w.d.startedAt ? ` §8·§7 ${formatTime((w.d.clearedMs ?? Date.now() - w.d.startedAt) as number)}` : "";
  try {
    p.onScreenDisplay.setActionBar(`§6Floor ${w.k + 1}/${n}§r §8·§r ${goal}${time}`);
  } catch {
    // left
  }
}

function update(p: Player, now: number): void {
  const w = locate(p.dimension.id, p.location);
  if (!w) {
    // Left the dungeon: your normal spawn point comes back.
    if (now % 20 === 0 && p.getDynamicProperty(CP) !== undefined) clearCheckpoint(p);
    return;
  }
  const playing = isPlaying(p);
  if (playing && !w.d.startedAt) {
    w.d.startedAt = Date.now();
    saveDungeons();
  }
  if (playing) {
    checkTraps(p, w.d, w.floor, w.k, w.x, w.z, p.location.y);
    checkSpawns(w, p);
    setCheckpoint(p, w);
  }
  checkBoss(w, p);
  if (now % 20 === 0) hud(p, w);
}

// ---- locked cages, mimics, protected walls

function cageFloor(d: Dungeon, b: Block): number | undefined {
  if (b.typeId !== "minecraft:iron_bars") return undefined;
  const plan = planOf(d);
  for (const f of plan.floors) {
    if (f.exit.kind !== "stairs") continue;
    const c = stairsCentre(d, f);
    const top = d.top - 6 * f.index;
    if (b.y <= top || b.y > top + 3) continue;
    if (cageRing(c.x, c.z).some((v) => v.x === b.x && v.z === b.z)) return f.index;
  }
  return undefined;
}

function mimicAt(d: Dungeon, b: Block): [number, number] | undefined {
  if (b.typeId !== "minecraft:chest") return undefined;
  const plan = planOf(d);
  for (const f of plan.floors) {
    const idx = f.chests.findIndex((ch) => {
      const v = worldPos(d, f.index, ch.x, ch.z);
      return ch.mimic && v.x === b.x && v.y === b.y && v.z === b.z;
    });
    if (idx >= 0 && !d.sprung.includes(`${f.index}:${idx}`)) return [f.index, idx];
  }
  return undefined;
}

function unlock(p: Player, d: Dungeon, k: number): void {
  if (d.opened.includes(k)) return;
  if (mainhand(p)?.typeId !== KEY_ITEM) {
    notice(p, `§eLocked.§r The key for floor ${k + 1} is in a chest somewhere on this floor.`, 80);
    sound(p.dimension, p.location, "random.door_close", 1.4, 0.6);
    return;
  }
  consumeHeld(p);
  d.opened.push(k);
  saveDungeons();
  setCage(d, planOf(d).floors[k], false);
  const c = stairsCentre(d, planOf(d).floors[k]);
  sound(p.dimension, { x: c.x, y: p.location.y, z: c.z }, "random.door_open", 0.7);
  sound(p.dimension, p.location, "random.levelup", 1.2, 0.6);
  notice(p, `§aThe cage opens.§r Take the stairs down to floor ${k + 2}.`, 80);
}

const BREAKABLE = new Set(["minecraft:web", "minecraft:torch", "minecraft:soul_torch", "minecraft:ladder", "minecraft:scaffolding"]);

export function startRuntime(): void {
  // Open every Cage trap that was up when the world was last saved.
  for (const d of allDungeons()) for (const key of [...d.cages]) openCage(d, key);

  system.runInterval(() => {
    const now = system.currentTick;
    if (!allDungeons().length) return;
    for (const p of world.getAllPlayers()) {
      try {
        update(p, now);
      } catch (e) {
        console.warn(`[dc] ${e}`);
      }
    }
  }, 2);

  world.beforeEvents.playerInteractWithBlock.subscribe((ev) => {
    const b = ev.block;
    if (b.typeId !== "minecraft:iron_bars" && b.typeId !== "minecraft:chest") return;
    const d = dungeonTouching(b.dimension.id, b.location);
    if (!d || !d.built) return;
    const gate = cageFloor(d, b);
    if (gate !== undefined && !d.opened.includes(gate)) {
      ev.cancel = true;
      if (ev.isFirstEvent) system.run(() => unlock(ev.player, d, gate));
      return;
    }
    const mimic = mimicAt(d, b);
    if (mimic) {
      ev.cancel = true;
      system.run(() => springMimic(d, mimic[0], mimic[1], ev.player));
    }
  });

  world.beforeEvents.playerBreakBlock.subscribe((ev) => {
    const d = dungeonTouching(ev.block.dimension.id, ev.block.location);
    if (!d || BREAKABLE.has(ev.block.typeId)) return;
    if (isCreative(ev.player)) {
      // Creative players can break things, but not a mimic chest by accident.
      return;
    }
    // Inside the dungeon (not the surface collar): walls hold.
    if (ev.block.y >= d.entrance.y - 1) return;
    ev.cancel = true;
    const p = ev.player;
    system.run(() => notice(p, "§7The dungeon walls are too strong to break."));
  });

  world.beforeEvents.explosion.subscribe((ev) => {
    const blocks = ev.getImpactedBlocks();
    const keep = blocks.filter((b) => {
      const d = dungeonTouching(b.dimension.id, b.location);
      return !d || b.y >= d.entrance.y - 1;
    });
    if (keep.length !== blocks.length) ev.setImpactedBlocks(keep);
  });

  world.afterEvents.playerSpawn.subscribe((ev) => {
    // Your checkpoint belongs to a dungeon that's gone: put your spawn point back.
    const cp = ev.player.getDynamicProperty(CP) as string | undefined;
    if (cp && !allDungeons().some((d) => cp.startsWith(`${d.id}:`))) clearCheckpoint(ev.player);
  });
}

/** Resets progress so the dungeon plays fresh after a rebuild. */
export function resetProgress(d: Dungeon): void {
  d.opened = [];
  d.spawned = [];
  d.sprung = [];
  d.cages = [];
  d.boss = "none";
  d.startedAt = undefined;
  d.clearedMs = undefined;
  saveDungeons();
}

