// What goes in dungeon chests (and what a Mimic drops). Deeper floors have better loot.
import { Container, ItemStack } from "@minecraft/server";
import { Theme, THEMES } from "../core/themes";

export const KEY_ITEM = "dc:dungeon_key";
export const MAP_ITEM = "dc:dungeon_map";
export const COIN_ITEM = "dc:dungeon_coin";
export const FLOOR_MAP_ITEM = "dc:floor_map";

/** Dungeon Coins in a chest, by tier (the Merchant takes them). */
const COINS: Record<string, [number, number]> = { starter: [3, 3], 0: [2, 5], 1: [3, 7], 2: [5, 10], boss: [15, 25] };
const between = ([a, b]: [number, number]) => a + Math.floor(Math.random() * (b - a + 1));

type Entry = [id: string, min: number, max: number, weight: number];

const STARTER: Entry[] = [
  ["minecraft:torch", 16, 16, 1],
  ["minecraft:bread", 6, 6, 1],
  ["minecraft:stone_sword", 1, 1, 1],
  ["minecraft:leather_chestplate", 1, 1, 1],
];

const TIERS: Entry[][] = [
  [
    ["minecraft:bread", 2, 5, 4],
    ["minecraft:arrow", 4, 12, 3],
    ["minecraft:iron_ingot", 1, 4, 3],
    ["minecraft:coal", 2, 6, 2],
    ["minecraft:torch", 4, 10, 3],
    ["minecraft:bone", 1, 4, 2],
    ["minecraft:emerald", 1, 3, 2],
    ["minecraft:cooked_beef", 2, 4, 2],
    ["minecraft:iron_sword", 1, 1, 1],
    ["minecraft:bow", 1, 1, 1],
    ["minecraft:shield", 1, 1, 0.8],
    ["minecraft:golden_apple", 1, 1, 0.5],
  ],
  [
    ["minecraft:cooked_beef", 2, 5, 3],
    ["minecraft:arrow", 8, 16, 3],
    ["minecraft:iron_ingot", 2, 6, 3],
    ["minecraft:gold_ingot", 2, 5, 2],
    ["minecraft:emerald", 2, 5, 2],
    ["minecraft:torch", 6, 12, 2],
    ["minecraft:diamond", 1, 2, 1],
    ["minecraft:iron_chestplate", 1, 1, 0.7],
    ["minecraft:iron_helmet", 1, 1, 0.7],
    ["minecraft:crossbow", 1, 1, 0.7],
    ["minecraft:ender_pearl", 1, 2, 0.7],
    ["minecraft:golden_apple", 1, 1, 1],
  ],
  [
    ["minecraft:golden_carrot", 3, 6, 3],
    ["minecraft:arrow", 12, 24, 2],
    ["minecraft:diamond", 1, 3, 2],
    ["minecraft:emerald", 3, 8, 2],
    ["minecraft:experience_bottle", 3, 8, 2],
    ["minecraft:golden_apple", 1, 2, 2],
    ["minecraft:ender_pearl", 1, 3, 1],
    ["minecraft:iron_leggings", 1, 1, 1],
    ["minecraft:iron_boots", 1, 1, 1],
    ["minecraft:diamond_sword", 1, 1, 0.5],
    ["minecraft:diamond_helmet", 1, 1, 0.4],
  ],
];

const BOSS: Entry[] = [
  ["minecraft:diamond", 3, 6, 3],
  ["minecraft:emerald", 6, 12, 3],
  ["minecraft:golden_apple", 2, 3, 2],
  ["minecraft:experience_bottle", 8, 16, 2],
  ["minecraft:netherite_scrap", 1, 2, 1],
  ["minecraft:enchanted_golden_apple", 1, 1, 0.6],
  ["minecraft:totem_of_undying", 1, 1, 0.8],
  ["minecraft:diamond_chestplate", 1, 1, 0.6],
];

function roll(table: Entry[], rolls: number): ItemStack[] {
  const total = table.reduce((s, e) => s + e[3], 0);
  const out: ItemStack[] = [];
  for (let i = 0; i < rolls; i++) {
    let r = Math.random() * total;
    for (const [id, min, max, w] of table) {
      r -= w;
      if (r < 0) {
        try {
          out.push(new ItemStack(id, min + Math.floor(Math.random() * (max - min + 1))));
        } catch {
          // item not in this version of the game
        }
        break;
      }
    }
  }
  return out;
}

export type LootKind = "starter" | "boss" | 0 | 1 | 2;

/** Chest contents. `theme` adds that theme's extras (and coins); `extraRolls` is for secret vaults. */
export function lootFor(kind: LootKind, theme?: Theme, extraRolls = 0): ItemStack[] {
  let items: ItemStack[];
  if (kind === "starter") items = STARTER.map(([id, n]) => new ItemStack(id, n));
  else if (kind === "boss") items = roll(BOSS, 8 + extraRolls);
  else items = roll(TIERS[kind], 4 + kind + extraRolls + Math.floor(Math.random() * 3));
  if (theme) {
    const extras = THEMES[theme].loot;
    if (extras.length && Math.random() < 0.7) {
      const [id, min, max] = extras[Math.floor(Math.random() * extras.length)];
      items.push(new ItemStack(id, between([min, max])));
    }
    items.push(new ItemStack(COIN_ITEM, between(COINS[String(kind)])));
  }
  return items;
}

export function makeKey(floor: number): ItemStack {
  const key = new ItemStack(KEY_ITEM, 1);
  key.nameTag = `§eFloor ${floor + 1} Key`;
  key.setLore([`§7Opens the cage around the stairs`, `§7on floor ${floor + 1}.`]);
  return key;
}

/** Puts items in random empty slots. */
export function fill(container: Container, items: ItemStack[]): void {
  const free: number[] = [];
  for (let i = 0; i < container.size; i++) if (!container.getItem(i)) free.push(i);
  for (const item of items) {
    if (!free.length) break;
    const slot = free.splice(Math.floor(Math.random() * free.length), 1)[0];
    container.setItem(slot, item);
  }
}
