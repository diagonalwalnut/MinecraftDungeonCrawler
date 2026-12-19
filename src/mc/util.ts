import {
  Block,
  BlockPermutation,
  Dimension,
  Entity,
  EntityComponentTypes,
  EquipmentSlot,
  GameMode,
  ItemStack,
  Player,
  system,
} from "@minecraft/server";
import { Vec3 } from "../core/layout";

type StateValue = boolean | number | string;

export function resolvePermutation(typeId: string, states?: Record<string, StateValue>): BlockPermutation {
  return (BlockPermutation as unknown as { resolve(t: string, s?: Record<string, StateValue>): BlockPermutation }).resolve(
    typeId,
    states,
  );
}

/** Get a block, or undefined if its chunk isn't loaded. */
export function blockAt(dim: Dimension, p: Vec3): Block | undefined {
  try {
    return dim.getBlock(p);
  } catch {
    return undefined;
  }
}

/** Sets a block if the spot is loaded. Returns true on success. */
export function setBlock(dim: Dimension, p: Vec3, typeId: string, states?: Record<string, StateValue>): boolean {
  const b = blockAt(dim, p);
  if (!b) return false;
  try {
    b.setPermutation(resolvePermutation(typeId, states));
    return true;
  } catch {
    return false;
  }
}

const PREFIX = "§8[§6Dungeon§8]§r ";

export function tell(player: Player | undefined, text: string): void {
  try {
    player?.sendMessage(PREFIX + text);
  } catch {
    // player left
  }
}

const quietUntil = new Map<string, number>();

/** A short message over the hotbar. The floor display waits a few seconds so it doesn't cover it. */
export function notice(player: Player, text: string, ticks = 60): void {
  try {
    player.onScreenDisplay.setActionBar(text);
    quietUntil.set(player.id, system.currentTick + ticks);
  } catch {
    // player left
  }
}

export function hudFree(player: Player): boolean {
  return (quietUntil.get(player.id) ?? 0) <= system.currentTick;
}

export function title(player: Player, text: string, subtitle?: string): void {
  try {
    player.onScreenDisplay.setTitle(text, { subtitle, fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
  } catch {
    // player left
  }
}

export function sound(dim: Dimension, at: Vec3, id: string, pitch = 1, volume = 1): void {
  try {
    dim.playSound(id, at, { pitch, volume });
  } catch {
    // unloaded
  }
}

export function particle(dim: Dimension, id: string, at: Vec3): void {
  try {
    dim.spawnParticle(id, at);
  } catch {
    // unloaded or unknown particle
  }
}

export function isValid(e: Entity | undefined): e is Entity {
  try {
    return !!e && e.isValid;
  } catch {
    return false;
  }
}

export function mainhand(player: Player): ItemStack | undefined {
  try {
    return player.getComponent(EntityComponentTypes.Equippable)?.getEquipment(EquipmentSlot.Mainhand);
  } catch {
    return undefined;
  }
}

export function gameMode(player: Player): GameMode | undefined {
  try {
    return player.getGameMode();
  } catch {
    return undefined;
  }
}

export const isCreative = (p: Player) => gameMode(p) === GameMode.Creative;

/** Players that traps and bosses go after: not in Creative or Spectator. */
export const isPlaying = (p: Player) => {
  const m = gameMode(p);
  return m === GameMode.Survival || m === GameMode.Adventure;
};

/** Uses up one of the held item (not in Creative). */
export function consumeHeld(player: Player): void {
  if (isCreative(player)) return;
  const eq = player.getComponent(EntityComponentTypes.Equippable);
  const item = eq?.getEquipment(EquipmentSlot.Mainhand);
  if (!eq || !item) return;
  if (item.amount > 1) {
    item.amount -= 1;
    eq.setEquipment(EquipmentSlot.Mainhand, item);
  } else eq.setEquipment(EquipmentSlot.Mainhand, undefined);
}

export function later(ticks: number, fn: () => void): number {
  return system.runTimeout(() => {
    try {
      fn();
    } catch (e) {
      console.warn(`[dc] ${e}`);
    }
  }, ticks);
}

export const centreOf = (v: Vec3): Vec3 => ({ x: v.x + 0.5, y: v.y, z: v.z + 0.5 });
export const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
