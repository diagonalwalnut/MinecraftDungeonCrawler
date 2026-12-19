// Floor themes: the blocks a floor is built from, who lives there, which traps it favours,
// and a little extra loot. "Classic" is the original look (stone, then deepslate, then blackstone).
import type { TrapKind } from "./plan";

export type Theme = "classic" | "crypt" | "frozen" | "jungle" | "nether";
export type ThemeChoice = Theme | "mixed";

export interface Palette {
  wall: string;
  floor: string;
  /** Hint tiles over traps (and the odd ordinary tile). */
  crack: string;
  /** Random decorative floor tiles. */
  moss: string;
  step: string;
  /** Pillars, stair posts, and the tell-tale block in a secret wall. */
  post: string;
  light: string;
  corridorLight: string;
  /** Decoration hung in corridor ceilings (or undefined for none). */
  ceilingDeco?: string;
}

export interface ThemeDef {
  label: string;
  /** One palette, or one per tier (classic changes as you go down). */
  palettes: Palette[];
  /** Mob pools by tier (0-2). */
  mobs: string[][];
  keepers: string[];
  /** Multiplies the base trap weights. */
  traps: Partial<Record<TrapKind, number>>;
  /** Extra loot rolled into every chest: [item, min, max]. */
  loot: [string, number, number][];
  intro: string;
}

const STONE: Palette = {
  wall: "minecraft:stone_bricks",
  floor: "minecraft:stone_bricks",
  crack: "minecraft:cracked_stone_bricks",
  moss: "minecraft:mossy_stone_bricks",
  step: "minecraft:smooth_stone",
  post: "minecraft:chiseled_stone_bricks",
  light: "minecraft:lantern",
  corridorLight: "minecraft:soul_lantern",
  ceilingDeco: "minecraft:web",
};

export const THEMES: Record<Theme, ThemeDef> = {
  classic: {
    label: "Classic",
    palettes: [
      STONE,
      {
        wall: "minecraft:deepslate_bricks",
        floor: "minecraft:deepslate_tiles",
        crack: "minecraft:cracked_deepslate_tiles",
        moss: "minecraft:cobbled_deepslate",
        step: "minecraft:polished_deepslate",
        post: "minecraft:chiseled_deepslate",
        light: "minecraft:lantern",
        corridorLight: "minecraft:soul_lantern",
        ceilingDeco: "minecraft:web",
      },
      {
        wall: "minecraft:polished_blackstone_bricks",
        floor: "minecraft:polished_blackstone_bricks",
        crack: "minecraft:cracked_polished_blackstone_bricks",
        moss: "minecraft:gilded_blackstone",
        step: "minecraft:polished_blackstone",
        post: "minecraft:chiseled_polished_blackstone",
        light: "minecraft:lantern",
        corridorLight: "minecraft:soul_lantern",
        ceilingDeco: "minecraft:web",
      },
    ],
    mobs: [
      ["minecraft:zombie", "minecraft:zombie", "minecraft:skeleton", "minecraft:skeleton", "minecraft:spider"],
      ["minecraft:husk", "minecraft:stray", "minecraft:skeleton", "minecraft:zombie", "minecraft:cave_spider", "minecraft:witch"],
      ["minecraft:vindicator", "minecraft:wither_skeleton", "minecraft:bogged", "minecraft:stray", "minecraft:husk", "minecraft:witch"],
    ],
    keepers: ["minecraft:zombie", "minecraft:husk", "minecraft:vindicator"],
    traps: {},
    loot: [],
    intro: "Old stone halls.",
  },
  crypt: {
    label: "Crypt",
    palettes: [
      {
        ...STONE,
        wall: "minecraft:stone_bricks",
        floor: "minecraft:polished_andesite",
        crack: "minecraft:cracked_stone_bricks",
        moss: "minecraft:bone_block",
        post: "minecraft:chiseled_stone_bricks",
        corridorLight: "minecraft:soul_lantern",
      },
    ],
    mobs: [
      ["minecraft:zombie", "minecraft:skeleton", "minecraft:skeleton", "minecraft:zombie_villager", "minecraft:spider"],
      ["minecraft:skeleton", "minecraft:zombie", "minecraft:zombie_villager", "minecraft:cave_spider", "minecraft:witch", "minecraft:stray"],
      ["minecraft:wither_skeleton", "minecraft:skeleton", "minecraft:vindicator", "minecraft:witch", "minecraft:zombie_villager"],
    ],
    keepers: ["minecraft:skeleton", "minecraft:zombie_villager", "minecraft:wither_skeleton"],
    traps: { spikes: 1.5, gas: 1.5, return: 1.5 },
    loot: [
      ["minecraft:bone", 2, 6],
      ["minecraft:arrow", 4, 10],
    ],
    intro: "A crypt. Something rattles in the dark.",
  },
  frozen: {
    label: "Frozen Halls",
    palettes: [
      {
        wall: "minecraft:packed_ice",
        floor: "minecraft:packed_ice",
        crack: "minecraft:snow",
        moss: "minecraft:blue_ice",
        step: "minecraft:snow",
        post: "minecraft:blue_ice",
        light: "minecraft:soul_lantern",
        corridorLight: "minecraft:soul_lantern",
        ceilingDeco: undefined,
      },
    ],
    mobs: [
      ["minecraft:stray", "minecraft:stray", "minecraft:zombie", "minecraft:skeleton"],
      ["minecraft:stray", "minecraft:stray", "minecraft:zombie", "minecraft:witch", "minecraft:skeleton"],
      ["minecraft:stray", "minecraft:vindicator", "minecraft:witch", "minecraft:stray", "minecraft:zombie"],
    ],
    keepers: ["minecraft:zombie", "minecraft:stray", "minecraft:vindicator"],
    traps: { flames: 0, arrows: 1.5, cage: 1.5, scatter: 1.5 },
    loot: [
      ["minecraft:snowball", 4, 12],
      ["minecraft:pumpkin_pie", 1, 3],
    ],
    intro: "Frozen halls. The floor is slick ice.",
  },
  jungle: {
    label: "Jungle Temple",
    palettes: [
      {
        wall: "minecraft:mossy_cobblestone",
        floor: "minecraft:mossy_stone_bricks",
        crack: "minecraft:cracked_stone_bricks",
        moss: "minecraft:moss_block",
        step: "minecraft:mossy_cobblestone",
        post: "minecraft:chiseled_stone_bricks",
        light: "minecraft:lantern",
        corridorLight: "minecraft:lantern",
        ceilingDeco: "minecraft:web",
      },
    ],
    mobs: [
      ["minecraft:spider", "minecraft:zombie", "minecraft:skeleton", "minecraft:spider", "minecraft:slime"],
      ["minecraft:cave_spider", "minecraft:spider", "minecraft:witch", "minecraft:bogged", "minecraft:zombie"],
      ["minecraft:bogged", "minecraft:cave_spider", "minecraft:witch", "minecraft:vindicator", "minecraft:spider"],
    ],
    keepers: ["minecraft:zombie", "minecraft:witch", "minecraft:vindicator"],
    traps: { arrows: 2, gas: 1.5, flames: 0.5 },
    loot: [
      ["minecraft:melon_slice", 3, 8],
      ["minecraft:cocoa_beans", 2, 6],
      ["minecraft:emerald", 1, 3],
    ],
    intro: "An overgrown temple. Mind the darts.",
  },
  nether: {
    label: "Nether Forge",
    palettes: [
      {
        wall: "minecraft:nether_brick",
        floor: "minecraft:polished_blackstone_bricks",
        crack: "minecraft:cracked_polished_blackstone_bricks",
        moss: "minecraft:magma",
        step: "minecraft:polished_blackstone",
        post: "minecraft:gilded_blackstone",
        light: "minecraft:lantern",
        corridorLight: "minecraft:shroomlight",
        ceilingDeco: undefined,
      },
    ],
    mobs: [
      ["minecraft:magma_cube", "minecraft:skeleton", "minecraft:husk", "minecraft:husk"],
      ["minecraft:blaze", "minecraft:magma_cube", "minecraft:wither_skeleton", "minecraft:husk"],
      ["minecraft:blaze", "minecraft:wither_skeleton", "minecraft:wither_skeleton", "minecraft:magma_cube"],
    ],
    keepers: ["minecraft:husk", "minecraft:wither_skeleton", "minecraft:wither_skeleton"],
    traps: { flames: 2.5, gas: 0.5 },
    loot: [
      ["minecraft:gold_ingot", 1, 4],
      ["minecraft:quartz", 2, 6],
      ["minecraft:blaze_rod", 1, 2],
    ],
    intro: "A forge in the deep. Don't stand on the magma.",
  },
};

export const THEME_ORDER: Theme[] = ["crypt", "frozen", "jungle", "nether"];

export const THEME_CHOICES: [ThemeChoice, string][] = [
  ["mixed", "Mixed (a different theme each floor)"],
  ["classic", "Classic (stone, deepslate, blackstone)"],
  ["crypt", "Crypt"],
  ["frozen", "Frozen Halls"],
  ["jungle", "Jungle Temple"],
  ["nether", "Nether Forge"],
];

export function paletteFor(theme: Theme, tier: number): Palette {
  const p = THEMES[theme].palettes;
  return p[Math.min(tier, p.length - 1)];
}
