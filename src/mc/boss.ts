// The Minotaur (charges, wall stuns, and ground slams) and Mimics.
import { Entity, EntityDamageCause, Player, system, world } from "@minecraft/server";
import { floorY, formatTime, Vec3 } from "../core/layout";
import { centre } from "../core/plan";
import { Theme } from "../core/themes";
import { tagOf } from "./builder";
import { fill, lootFor } from "./loot";
import { allDungeons, Dungeon, dungeonAt, planOf, saveDungeons, worldPos } from "./registry";
import { blockAt, flat, isPlaying, isValid, later, notice, particle, setBlock, sound, title } from "./util";

export const MINOTAUR = "dc:minotaur";
export const MIMIC = "dc:mimic";
const PROP_DUNGEON = "dc:dungeon";
const PROP_TIER = "dc:tier";
const PROP_THEME = "dc:theme";

type Phase = "idle" | "windup" | "charge" | "stunned";
interface State {
  phase: Phase;
  until: number;
  next: number;
  slamNext: number;
  dir: { x: number; z: number };
  started: number;
  helpers: boolean;
}
const states = new Map<string, State>();

const dungeonOf = (e: Entity) => {
  const id = e.getDynamicProperty(PROP_DUNGEON) as string | undefined;
  return id ? allDungeons().find((d) => d.id === id) : undefined;
};

/** Spawns the Minotaur in the middle of the arena. */
export function spawnMinotaur(d: Dungeon): void {
  const plan = planOf(d);
  const k = plan.floors.length - 1;
  const c = centre(plan.floors[k].exit);
  const at = worldPos(d, k, c.x, c.z);
  const dim = world.getDimension(d.dim);
  try {
    const boss = dim.spawnEntity(MINOTAUR, { x: at.x + 0.5, y: at.y, z: at.z + 0.5 });
    boss.addTag(tagOf(d));
    boss.setDynamicProperty(PROP_DUNGEON, d.id);
    if (d.difficulty === "easy") boss.addEffect("weakness", 20000000, { showParticles: false });
    if (d.difficulty === "hard") {
      boss.addEffect("strength", 20000000, { showParticles: false });
      boss.addEffect("resistance", 20000000, { showParticles: false });
    }
    d.boss = "alive";
    saveDungeons();
    sound(dim, at, "mob.ravager.roar", 0.7, 2);
    for (const p of dim.getPlayers({ location: at, maxDistance: 40 })) title(p, "§4The Minotaur", "§7It has your scent.");
  } catch (e) {
    console.warn(`[dc] couldn't spawn the Minotaur: ${e}`);
  }
}

/** True if this dungeon's Minotaur is around (loaded near the arena). */
export function minotaurPresent(d: Dungeon): boolean {
  try {
    return world.getDimension(d.dim).getEntities({ type: MINOTAUR, tags: [tagOf(d)] }).length > 0;
  } catch {
    return true;
  }
}

/** Turns a mimic chest into a Mimic. */
export function springMimic(d: Dungeon, k: number, chestIndex: number, opener: Player): void {
  const f = planOf(d).floors[k];
  const ch = f.chests[chestIndex];
  const at = worldPos(d, k, ch.x, ch.z);
  const dim = world.getDimension(d.dim);
  setBlock(dim, at, "minecraft:air");
  d.sprung.push(`${k}:${chestIndex}`);
  saveDungeons();
  try {
    const m = dim.spawnEntity(MIMIC, { x: at.x + 0.5, y: at.y, z: at.z + 0.5 });
    m.addTag(tagOf(d));
    m.setDynamicProperty(PROP_TIER, ch.tier);
    if ((d.features ?? 1) >= 2) m.setDynamicProperty(PROP_THEME, f.theme);
    m.setDynamicProperty(PROP_DUNGEON, d.id);
  } catch {
    // peaceful
  }
  sound(dim, at, "random.chestopen", 0.5);
  sound(dim, at, "mob.zombie.say", 0.5);
  notice(opener, "§cIt's a Mimic!");
}

function nearestPlayer(e: Entity, max: number): Player | undefined {
  let best: Player | undefined;
  let bestD = max;
  for (const p of e.dimension.getPlayers({ location: e.location, maxDistance: max })) {
    if (!isPlaying(p) || Math.abs(p.location.y - e.location.y) > 3) continue;
    const dd = flat(p.location, e.location);
    if (dd < bestD) {
      bestD = dd;
      best = p;
    }
  }
  return best;
}

function healthShare(e: Entity): number {
  const h = e.getComponent("minecraft:health");
  return h ? h.currentValue / h.effectiveMax : 1;
}

function tick(e: Entity, now: number): void {
  let s = states.get(e.id);
  if (!s) {
    s = { phase: "idle", until: 0, next: now + 80, slamNext: now + 100, dir: { x: 0, z: 0 }, started: 0, helpers: false };
    states.set(e.id, s);
  }
  const dim = e.dimension;
  const d = dungeonOf(e);

  // Below half health: ground slam when players get close, and on Hard two skeletons join in once.
  if (healthShare(e) <= 0.5 && s.phase !== "stunned") {
    if (d?.difficulty === "hard" && !s.helpers) {
      s.helpers = true;
      for (const dx of [-2, 2]) {
        try {
          const sk = dim.spawnEntity("minecraft:skeleton", { x: e.location.x + dx, y: e.location.y, z: e.location.z });
          if (d) sk.addTag(tagOf(d));
        } catch {
          // peaceful
        }
      }
    }
    if (now >= s.slamNext && nearestPlayer(e, 4.5)) {
      s.slamNext = now + 140;
      sound(dim, e.location, "random.explode", 0.5, 0.8);
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * i) / 4;
        particle(dim, "minecraft:large_explosion", { x: e.location.x + Math.cos(a) * 2, y: e.location.y + 0.2, z: e.location.z + Math.sin(a) * 2 });
      }
      for (const p of dim.getPlayers({ location: e.location, maxDistance: 5 })) {
        if (!isPlaying(p)) continue;
        try {
          p.applyDamage(5, { cause: EntityDamageCause.entityAttack, damagingEntity: e });
          p.applyKnockback({ x: (p.location.x - e.location.x) * 0.3, z: (p.location.z - e.location.z) * 0.3 }, 0.8);
        } catch {
          // gone
        }
      }
    }
  }

  switch (s.phase) {
    case "idle": {
      if (now < s.next) return;
      const target = nearestPlayer(e, 18);
      if (!target || flat(target.location, e.location) < 4) {
        s.next = now + 20;
        return;
      }
      // Wind up: stamp and roar, then charge where the player is standing.
      s.phase = "windup";
      s.until = now + 20;
      e.addEffect("slowness", 22, { amplifier: 10, showParticles: false });
      sound(dim, e.location, "mob.ravager.roar", 1.1);
      for (let i = 0; i < 6; i++) particle(dim, "minecraft:basic_smoke_particle", { x: e.location.x, y: e.location.y + 0.3, z: e.location.z });
      return;
    }
    case "windup": {
      if (now < s.until) return;
      const target = nearestPlayer(e, 22);
      if (!target) {
        s.phase = "idle";
        s.next = now + 40;
        return;
      }
      const dx = target.location.x - e.location.x;
      const dz = target.location.z - e.location.z;
      const len = Math.hypot(dx, dz) || 1;
      s.dir = { x: dx / len, z: dz / len };
      s.phase = "charge";
      s.started = now;
      s.until = now + 22;
      try {
        e.removeEffect("slowness");
      } catch {
        // already gone
      }
      sound(dim, e.location, "mob.ravager.step", 0.8, 2);
      return;
    }
    case "charge": {
      e.applyImpulse({ x: s.dir.x * 0.45, y: 0, z: s.dir.z * 0.45 });
      particle(dim, "minecraft:basic_smoke_particle", e.location);
      for (const p of dim.getPlayers({ location: e.location, maxDistance: 2.2 })) {
        if (!isPlaying(p)) continue;
        try {
          p.applyDamage(10, { cause: EntityDamageCause.entityAttack, damagingEntity: e });
          p.applyKnockback({ x: s.dir.x * 2.6, z: s.dir.z * 2.6 }, 0.6);
        } catch {
          // gone
        }
        s.phase = "idle";
        s.next = now + 100 + Math.floor(Math.random() * 60);
        return;
      }
      const v = e.getVelocity();
      if (now - s.started > 6 && Math.hypot(v.x, v.z) < 0.08) {
        // Ran into a wall or pillar: dazed for 3 seconds.
        s.phase = "stunned";
        s.until = now + 60;
        e.addEffect("slowness", 60, { amplifier: 255, showParticles: false });
        sound(dim, e.location, "random.anvil_land", 0.5);
        for (const p of dim.getPlayers({ location: e.location, maxDistance: 24 })) notice(p, "§eThe Minotaur hit the wall and is dazed. Attack!");
        return;
      }
      if (now >= s.until) {
        s.phase = "idle";
        s.next = now + 80 + Math.floor(Math.random() * 60);
      }
      return;
    }
    case "stunned":
      if (now % 10 === 0) particle(dim, "minecraft:critical_hit_emitter", { x: e.location.x, y: e.location.y + 3, z: e.location.z });
      if (now >= s.until) {
        s.phase = "idle";
        s.next = now + 80;
      }
      return;
  }
}

function onMinotaurDeath(e: Entity, at: Vec3): void {
  states.delete(e.id);
  let d: Dungeon | undefined;
  try {
    d = dungeonOf(e);
  } catch {
    // properties unreadable after death
  }
  d ??= dungeonAt(e.dimension.id, at);
  if (!d || d.boss === "dead") return;
  d.boss = "dead";
  d.clearedMs = d.startedAt ? Date.now() - d.startedAt : undefined;
  saveDungeons();
  const plan = planOf(d);
  const k = plan.floors.length - 1;
  const c = centre(plan.floors[k].exit);
  const dim = world.getDimension(d.dim);
  // Reward chest and a glowing pad that takes you back to the surface.
  const pad = worldPos(d, k, c.x, c.z, 0);
  setBlock(dim, pad, "minecraft:crying_obsidian");
  const chestAt = worldPos(d, k, c.x, c.z + 2);
  if (setBlock(dim, chestAt, "minecraft:chest")) {
    const container = blockAt(dim, chestAt)?.getComponent("minecraft:inventory")?.container;
    if (container) fill(container, lootFor("boss", (d.features ?? 1) >= 2 ? plan.floors[k].theme : undefined));
  }
  sound(dim, at, "random.levelup", 0.8, 2);
  const time = d.clearedMs !== undefined ? `Cleared in ${formatTime(d.clearedMs)}` : "Dungeon cleared";
  for (const p of dim.getPlayers({ location: at, maxDistance: 64 })) {
    title(p, "§6Dungeon cleared!", `§7${time}. Step on the crying obsidian to go home.`);
  }
}

/** Where the return pad is (world block on the floor), or undefined if the boss isn't beaten. */
export function returnPad(d: Dungeon): Vec3 | undefined {
  if (d.boss !== "dead") return undefined;
  const plan = planOf(d);
  const k = plan.floors.length - 1;
  const c = centre(plan.floors[k].exit);
  return { x: d.ox + c.x, y: floorY(d, k), z: d.oz + c.z };
}

export function startBosses(): void {
  system.runInterval(() => {
    const now = system.currentTick;
    const dims = new Set(allDungeons().map((d) => d.dim));
    for (const id of dims) {
      let list: Entity[] = [];
      try {
        list = world.getDimension(id).getEntities({ type: MINOTAUR });
      } catch {
        continue;
      }
      for (const e of list) {
        try {
          if (isValid(e)) tick(e, now);
        } catch (err) {
          console.warn(`[dc] minotaur: ${err}`);
        }
      }
    }
  }, 2);

  world.afterEvents.entityDie.subscribe((ev) => {
    const e = ev.deadEntity;
    try {
      if (e.typeId === MINOTAUR) {
        const at = { ...e.location };
        onMinotaurDeath(e, at);
      } else if (e.typeId === MIMIC) {
        const tier = (e.getDynamicProperty(PROP_TIER) as number | undefined) ?? 0;
        const theme = e.getDynamicProperty(PROP_THEME) as Theme | undefined;
        const at = { ...e.location };
        const dim = e.dimension;
        later(1, () => {
          for (const item of lootFor(Math.min(2, Math.max(0, tier)) as 0, theme)) dim.spawnItem(item, at);
        });
      }
    } catch {
      // gone
    }
  });
}
