// Generates the item and entity definitions, models, animations, textures, recipe, and language files.
// Run with `npm run gen`. Output is committed so the packs work without running this.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Canvas } from "./png.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BP = join(ROOT, "packs/DungeonCrawlerBP");
const RP = join(ROOT, "packs/DungeonCrawlerRP");
const FORMAT = "1.21.60";
const NS = "dc";

const write = (path, data) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 2) + "\n");
};

for (const d of ["items", "entities", "recipes", "loot_tables", "trading"]) rmSync(join(BP, d), { recursive: true, force: true });
for (const d of ["textures", "entity", "models", "animations", "render_controllers"]) rmSync(join(RP, d), { recursive: true, force: true });

const lang = [];
const itemAtlas = {};

// ---------------------------------------------------------------- pixel helpers
let seed = 1;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const shade = (c, f) => c.map((v) => clamp(v * f));
const jitter = (c, n) => {
  const d = (rnd() - 0.5) * n;
  return c.map((v) => clamp(v + d));
};

const PAL = {
  k: [24, 22, 26],
  K: [60, 56, 62],
  w: [236, 226, 200],
  W: [255, 250, 235],
  r: [150, 28, 28],
  R: [220, 50, 40],
  y: [250, 210, 60],
  Y: [255, 236, 140],
  o: [200, 130, 40],
  b: [110, 70, 40],
  B: [160, 110, 60],
  p: [214, 196, 150],
  P: [236, 222, 184],
  g: [120, 120, 128],
};

function sprite(rows) {
  const c = new Canvas(16, 16);
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== "." && c.set(x, y, PAL[ch])));
  return c;
}

function saveItemTex(name, canvas) {
  const rel = `textures/items/dc/${name}`;
  write(join(RP, rel + ".png"), canvas.png());
  itemAtlas[`dc_${name}`] = { textures: rel };
}

// ---------------------------------------------------------------- items
const ITEM_ART = {
  dungeon_map: [
    "................",
    ".PPPPPPPPPPPPPP.",
    ".PpppppppppppPP.",
    ".PpkkkkkpkkkpPP.",
    ".Ppk...kpk.kpPP.",
    ".Ppk.k.kkk.kpPP.",
    ".Ppk.k.....kpPP.",
    ".Ppk.kkkkk.kpPP.",
    ".Ppk.....k.kpPP.",
    ".PpkkkkR.k.kpPP.",
    ".Ppk...RRk.kpPP.",
    ".PpkkkkkkkkkpPP.",
    ".PpppppppppppPP.",
    ".PPPPPPPPPPPPPP.",
    "..bbbbbbbbbbbb..",
    "................",
  ],
  dungeon_coin: [
    "................",
    "................",
    "................",
    ".....oooooo.....",
    "....oyyyyyyo....",
    "...oyYYyyYYyo...",
    "...oyYyooyYyo...",
    "...oyyoyyoyyo...",
    "...oyyoyyoyyo...",
    "...oyYyooyYyo...",
    "...oyYYyyYYyo...",
    "....oyyyyyyo....",
    ".....oooooo.....",
    "................",
    "................",
    "................",
  ],
  floor_map: [
    "................",
    "..PPPPPPPPPPPP..",
    "..PpppppppppPP..",
    "..PpBBBBBpBpPP..",
    "..Ppp.pBp.BpPP..",
    "..PpB.p.pBBpPP..",
    "..PpBBBpp.ppPP..",
    "..Ppp.pBBBBpPP..",
    "..PpBpp.y.ppPP..",
    "..PpB.ByyyBpPP..",
    "..PpBBBpyBBpPP..",
    "..PpppppppppPP..",
    "..PPPPPPPPPPPP..",
    "...bb......bb...",
    "................",
    "................",
  ],
  dungeon_key: [
    "................",
    "................",
    "....yyyy........",
    "...yYYYYy.......",
    "..yYy..yYy......",
    "..yY....Yy......",
    "..yY....Yy......",
    "..yYy..yYy......",
    "...yYYYYyo......",
    "....yyyyYyo.....",
    ".........Yyo....",
    "..........Yyoyo.",
    "...........YyYo.",
    "............Yyo.",
    "...........yYo..",
    "................",
  ],
};

const ITEMS = {
  dungeon_map: { name: "Dungeon Map", stack: 1, category: "equipment" },
  dungeon_key: { name: "Dungeon Key", stack: 16, category: "items" },
  dungeon_coin: { name: "Dungeon Coin", stack: 64, category: "items" },
  floor_map: { name: "Floor Map", stack: 16, category: "equipment" },
};
for (const [id, it] of Object.entries(ITEMS)) {
  saveItemTex(id, sprite(ITEM_ART[id]));
  write(join(BP, `items/${id}.json`), {
    format_version: FORMAT,
    "minecraft:item": {
      description: { identifier: `${NS}:${id}`, menu_category: { category: it.category } },
      components: {
        "minecraft:icon": { textures: { default: `dc_${id}` } },
        "minecraft:display_name": { value: `item.${NS}:${id}.name` },
        "minecraft:max_stack_size": it.stack,
        ...(id === "dungeon_key" ? { "minecraft:glint": true } : {}),
      },
    },
  });
  lang.push(`item.${NS}:${id}.name=${it.name}`);
}

// ---------------------------------------------------------------- entity models
// Each model is a list of bones made of coloured boxes. Box UVs are packed into the texture
// automatically and painted with the box's colour (plus noise and per-face details).

function buildModel(id, texW, bones, opts) {
  let u = 0;
  let v = 0;
  let rowH = 0;
  const placed = [];
  for (const bone of bones)
    for (const cube of bone.cubes) {
      const [w, h, d] = cube.s;
      const rw = 2 * (w + d);
      const rh = d + h;
      if (u + rw > texW) {
        u = 0;
        v += rowH;
        rowH = 0;
      }
      placed.push({ cube, uv: [u, v] });
      cube.uv = [u, v];
      u += rw;
      rowH = Math.max(rowH, rh);
    }
  let texH = 16;
  while (texH < v + rowH) texH *= 2;
  const tex = new Canvas(texW, texH);
  for (const { cube, uv } of placed) {
    const [w, h, d] = cube.s;
    const [cu, cv] = uv;
    const faces = {
      top: [cu + d, cv, w, d],
      bottom: [cu + d + w, cv, w, d],
      right: [cu, cv + d, d, h],
      front: [cu + d, cv + d, w, h],
      left: [cu + d + w, cv + d, d, h],
      back: [cu + 2 * d + w, cv + d, w, h],
    };
    for (const [name, [x0, y0, fw, fh]] of Object.entries(faces)) {
      const f = name === "top" ? 1.12 : name === "bottom" ? 0.7 : name === "back" ? 0.9 : 1;
      for (let y = 0; y < fh; y++)
        for (let x = 0; x < fw; x++) {
          // Darker towards the bottom of side faces, for a bit of shape.
          const g = name === "top" || name === "bottom" ? 1 : 1.06 - (0.16 * y) / Math.max(1, fh - 1);
          tex.set(x0 + x, y0 + y, jitter(shade(cube.c, f * g), cube.noise ?? 18));
        }
      cube.paint?.[name]?.(tex, x0, y0, fw, fh);
    }
  }
  const geo = {
    format_version: "1.12.0",
    "minecraft:geometry": [
      {
        description: {
          identifier: `geometry.${id}`,
          texture_width: texW,
          texture_height: texH,
          visible_bounds_width: opts.boundsW,
          visible_bounds_height: opts.boundsH,
          visible_bounds_offset: [0, opts.boundsH / 2, 0],
        },
        bones: bones.map((b) => ({
          name: b.name,
          ...(b.parent ? { parent: b.parent } : {}),
          pivot: b.pivot,
          ...(b.rotation ? { rotation: b.rotation } : {}),
          cubes: b.cubes.map((c) => ({ origin: c.o, size: c.s, uv: c.uv, ...(c.inflate ? { inflate: c.inflate } : {}) })),
        })),
      },
    ],
  };
  return { geo, tex };
}

const FUR = [104, 66, 40];
const FUR_DARK = [74, 46, 28];
const MUZZLE = [150, 110, 80];
const HORN = [232, 220, 190];
const HOOF = [40, 34, 32];
const LEATHER = [96, 60, 36];
const IRON = [150, 152, 160];
const WOOD = [110, 74, 44];

const eyes = (tex, x0, y0, w, h) => {
  // Two glowing red eyes in the upper half of the face.
  const ey = y0 + Math.floor(h * 0.35);
  for (const ex of [x0 + 2, x0 + w - 4]) {
    tex.set(ex, ey, [255, 60, 40]);
    tex.set(ex + 1, ey, [255, 120, 60]);
    tex.set(ex, ey - 1, [40, 20, 16]);
    tex.set(ex + 1, ey - 1, [40, 20, 16]);
  }
};
const nostrils = (tex, x0, y0, w, h) => {
  const ny = y0 + Math.floor(h / 2);
  tex.set(x0 + 2, ny, [40, 24, 20]);
  tex.set(x0 + w - 3, ny, [40, 24, 20]);
  // Nose ring
  for (let x = x0 + 2; x < x0 + w - 2; x++) tex.set(x, y0 + h - 1, [212, 180, 60]);
};
const belt = (tex, x0, y0, w) => {
  for (let x = x0; x < x0 + w; x++) tex.set(x, y0, [60, 36, 20]);
};
const tipDark = (tex, x0, y0, w, h) => {
  for (let x = x0; x < x0 + w; x++) tex.set(x, y0, [120, 110, 90]);
};

const minotaurBones = [
  { name: "root", pivot: [0, 0, 0], cubes: [] },
  {
    name: "body",
    parent: "root",
    pivot: [0, 18, 0],
    cubes: [
      { o: [-8, 18, -4], s: [16, 9, 8], c: FUR },
      { o: [-10, 27, -5], s: [20, 9, 10], c: FUR },
      { o: [-8.5, 15, -4.5], s: [17, 5, 9], c: LEATHER, paint: { front: belt, back: belt } },
    ],
  },
  {
    name: "head",
    parent: "body",
    pivot: [0, 36, 0],
    cubes: [
      { o: [-5, 35, -7], s: [10, 10, 9], c: FUR_DARK, paint: { front: eyes } },
      { o: [-4, 35, -11], s: [8, 6, 4], c: MUZZLE, paint: { front: nostrils } },
      { o: [5, 42, -4], s: [4, 3, 3], c: HORN },
      { o: [8, 44, -4], s: [3, 6, 3], c: HORN, paint: { top: tipDark } },
      { o: [-9, 42, -4], s: [4, 3, 3], c: HORN },
      { o: [-11, 44, -4], s: [3, 6, 3], c: HORN, paint: { top: tipDark } },
      { o: [5, 39, -2], s: [3, 2, 2], c: FUR_DARK },
      { o: [-8, 39, -2], s: [3, 2, 2], c: FUR_DARK },
    ],
  },
  {
    name: "rightArm",
    parent: "body",
    pivot: [-12, 34, 0],
    cubes: [
      { o: [-15, 15, -3], s: [5, 21, 6], c: FUR },
      { o: [-15.5, 15, -3.5], s: [6, 4, 7], c: LEATHER },
      // Big axe held forward
      { o: [-13.5, 14, -16], s: [2, 2, 16], c: WOOD },
      { o: [-14.5, 9, -18], s: [4, 12, 3], c: IRON, noise: 10 },
    ],
  },
  {
    name: "leftArm",
    parent: "body",
    pivot: [12, 34, 0],
    cubes: [
      { o: [10, 15, -3], s: [5, 21, 6], c: FUR },
      { o: [9.5, 15, -3.5], s: [6, 4, 7], c: LEATHER },
    ],
  },
  {
    name: "rightLeg",
    parent: "root",
    pivot: [-4, 18, 0],
    cubes: [
      { o: [-7, 3, -3], s: [6, 15, 6], c: FUR_DARK },
      { o: [-7.5, 0, -3.5], s: [7, 3, 7], c: HOOF, noise: 8 },
    ],
  },
  {
    name: "leftLeg",
    parent: "root",
    pivot: [4, 18, 0],
    cubes: [
      { o: [1, 3, -3], s: [6, 15, 6], c: FUR_DARK },
      { o: [0.5, 0, -3.5], s: [7, 3, 7], c: HOOF, noise: 8 },
    ],
  },
];

// Mimic: a chest with teeth, a tongue, and eyes on the lid.
const lidFace = (tex, x0, y0, w, h) => {
  const ey = y0 + 1;
  for (const ex of [x0 + 3, x0 + w - 5]) {
    tex.set(ex, ey, [255, 220, 60]);
    tex.set(ex + 1, ey, [30, 20, 10]);
  }
  for (let x = x0; x < x0 + w; x++) tex.set(x, y0 + h - 1, [70, 44, 24]);
};
const mouth = (tex, x0, y0, w, h) => tex.fill([90, 16, 24], x0 + 1, y0 + 1, w - 2, h - 2);
const teeth = (tex, x0, y0, w, h) => {
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) tex.set(x0 + x, y0 + y, x % 2 ? [40, 20, 20] : [240, 236, 220]);
};
const bands = (tex, x0, y0, w, h) => {
  for (let y = y0; y < y0 + h; y++) {
    tex.set(x0, y, [70, 70, 76]);
    tex.set(x0 + w - 1, y, [70, 70, 76]);
  }
};
const mimicBones = [
  {
    name: "base",
    pivot: [0, 0, 0],
    cubes: [
      { o: [-7, 0, -7], s: [14, 9, 14], c: [140, 96, 52], paint: { top: mouth, front: bands, back: bands, left: bands, right: bands } },
      { o: [-6, 9, -6], s: [12, 2, 1], c: [240, 236, 220], paint: { front: teeth, back: teeth } },
      { o: [-3, 9, -4], s: [6, 1, 7], c: [200, 60, 70], noise: 10 },
    ],
  },
  {
    name: "lid",
    parent: "base",
    pivot: [0, 9, 7],
    cubes: [
      { o: [-7, 9, -7], s: [14, 5, 14], c: [150, 104, 58], paint: { front: lidFace, bottom: mouth } },
      { o: [-6, 7, -6], s: [12, 2, 1], c: [240, 236, 220], paint: { front: teeth, back: teeth } },
      { o: [-1, 7, -8], s: [2, 4, 1], c: [200, 170, 60], noise: 6 },
    ],
  },
];

// Merchant: a hooded traveller with a big pack and a lantern.
const ROBE = [70, 52, 96];
const ROBE_DARK = [48, 34, 70];
const SKIN_SHADOW = [40, 30, 34];
const hoodFace = (tex, x0, y0, w, h) => {
  tex.fill(SKIN_SHADOW, x0 + 1, y0 + 2, w - 2, h - 3);
  tex.set(x0 + 2, y0 + 4, [250, 220, 90]);
  tex.set(x0 + w - 3, y0 + 4, [250, 220, 90]);
};
const trim = (tex, x0, y0, w, h) => {
  for (let x = x0; x < x0 + w; x++) tex.set(x, y0 + h - 1, [212, 180, 60]);
};
const merchantBones = [
  { name: "root", pivot: [0, 0, 0], cubes: [] },
  {
    name: "body",
    parent: "root",
    pivot: [0, 12, 0],
    cubes: [
      { o: [-4, 0, -3], s: [8, 24, 6], c: ROBE, paint: { front: trim, back: trim } },
      { o: [-4.5, 11, -3.5], s: [9, 2, 7], c: [120, 84, 44] },
      // Backpack with a bedroll
      { o: [-4, 10, 3], s: [8, 11, 4], c: [120, 84, 44] },
      { o: [-5, 21, 3], s: [10, 3, 4], c: [150, 60, 50] },
    ],
  },
  {
    name: "head",
    parent: "body",
    pivot: [0, 24, 0],
    cubes: [
      { o: [-4, 24, -4], s: [8, 9, 8], c: ROBE_DARK, paint: { front: hoodFace } },
      { o: [-1, 26, -5], s: [2, 3, 1], c: [190, 150, 120] },
    ],
  },
  {
    name: "arms",
    parent: "body",
    pivot: [0, 21, 0],
    cubes: [{ o: [-6, 14, -5], s: [12, 4, 4], c: ROBE }],
  },
  {
    name: "lantern",
    parent: "body",
    pivot: [6, 20, -2],
    cubes: [
      { o: [6, 12, -3], s: [3, 4, 3], c: [250, 200, 80], noise: 6 },
      { o: [7, 16, -2], s: [1, 4, 1], c: [60, 60, 66], noise: 4 },
    ],
  },
];

const models = {
  minotaur: buildModel("dc_minotaur", 128, minotaurBones, { boundsW: 4, boundsH: 4 }),
  mimic: buildModel("dc_mimic", 64, mimicBones, { boundsW: 2, boundsH: 2 }),
  merchant: buildModel("dc_merchant", 64, merchantBones, { boundsW: 2, boundsH: 3 }),
};
for (const [id, m] of Object.entries(models)) {
  write(join(RP, `models/entity/dc_${id}.geo.json`), m.geo);
  write(join(RP, `textures/entity/dc/${id}.png`), m.tex.png());
}

write(join(RP, "animations/dc_minotaur.animation.json"), {
  format_version: "1.8.0",
  animations: {
    "animation.dc_minotaur.walk": {
      loop: true,
      bones: {
        leftLeg: { rotation: ["math.cos(q.modified_distance_moved * 30) * 32 * q.modified_move_speed", 0, 0] },
        rightLeg: { rotation: ["-math.cos(q.modified_distance_moved * 30) * 32 * q.modified_move_speed", 0, 0] },
        leftArm: { rotation: ["-math.cos(q.modified_distance_moved * 30) * 22 * q.modified_move_speed", 0, 0] },
        rightArm: { rotation: ["math.cos(q.modified_distance_moved * 30) * 22 * q.modified_move_speed", 0, 0] },
      },
    },
    "animation.dc_minotaur.attack": {
      loop: true,
      bones: { rightArm: { rotation: ["-math.sin(q.attack_time * 180) * 110", 0, 0] } },
    },
    "animation.dc_minotaur.look": {
      loop: true,
      bones: { head: { rotation: ["q.target_x_rotation * 0.6", "q.target_y_rotation * 0.8", 0] } },
    },
  },
});
write(join(RP, "animations/dc_mimic.animation.json"), {
  format_version: "1.8.0",
  animations: {
    "animation.dc_mimic.chomp": {
      loop: true,
      bones: {
        lid: { rotation: ["-math.abs(math.sin(q.life_time * 500)) * 32 * (q.has_target ? 1 : 0)", 0, 0] },
        base: { position: [0, "math.abs(math.sin(q.life_time * 500)) * 1.5 * math.min(1, q.modified_move_speed * 3)", 0] },
      },
    },
  },
});

write(join(RP, "animations/dc_merchant.animation.json"), {
  format_version: "1.8.0",
  animations: {
    "animation.dc_merchant.look": {
      loop: true,
      bones: {
        head: { rotation: ["q.target_x_rotation", "q.target_y_rotation", 0] },
        lantern: { rotation: [0, 0, "math.sin(q.life_time * 90) * 6"] },
      },
    },
  },
});

write(join(RP, "render_controllers/dc.render_controllers.json"), {
  format_version: "1.8.0",
  render_controllers: {
    "controller.render.dc_default": {
      geometry: "Geometry.default",
      materials: [{ "*": "Material.default" }],
      textures: ["Texture.default"],
    },
  },
});

// ---------------------------------------------------------------- entities
const CLIENT = {
  minotaur: { anims: { walk: "animation.dc_minotaur.walk", attack: "animation.dc_minotaur.attack", look: "animation.dc_minotaur.look" }, egg: ["#5a3a22", "#e8dcbc"] },
  mimic: { anims: { chomp: "animation.dc_mimic.chomp" }, egg: ["#8c6034", "#c8323c"] },
  merchant: { anims: { look: "animation.dc_merchant.look" }, egg: ["#463460", "#d4b43c"] },
};
for (const [id, c] of Object.entries(CLIENT)) {
  write(join(RP, `entity/${id}.entity.json`), {
    format_version: "1.10.0",
    "minecraft:client_entity": {
      description: {
        identifier: `${NS}:${id}`,
        materials: { default: "entity_alphatest" },
        textures: { default: `textures/entity/dc/${id}` },
        geometry: { default: `geometry.dc_${id}` },
        render_controllers: ["controller.render.dc_default"],
        animations: c.anims,
        scripts: { animate: Object.keys(c.anims) },
        spawn_egg: { base_color: c.egg[0], overlay_color: c.egg[1] },
      },
    },
  });
}

const targetPlayers = (radius) => ({
  priority: 2,
  must_see: false,
  reselect_targets: true,
  within_radius: radius,
  entity_types: [{ filters: { test: "is_family", subject: "other", value: "player" }, max_dist: radius }],
});

write(join(BP, "entities/minotaur.json"), {
  format_version: FORMAT,
  "minecraft:entity": {
    description: { identifier: `${NS}:minotaur`, is_spawnable: true, is_summonable: true },
    components: {
      "minecraft:type_family": { family: ["minotaur", "monster", "mob"] },
      "minecraft:health": { value: 160, max: 160 },
      "minecraft:attack": { damage: 9 },
      "minecraft:collision_box": { width: 1.4, height: 3 },
      "minecraft:movement": { value: 0.3 },
      "minecraft:movement.basic": {},
      "minecraft:navigation.walk": { can_path_over_water: true, avoid_water: true, avoid_damage_blocks: true },
      "minecraft:jump.static": {},
      "minecraft:physics": {},
      "minecraft:pushable": { is_pushable: false, is_pushable_by_piston: true },
      "minecraft:knockback_resistance": { value: 0.8 },
      "minecraft:follow_range": { value: 48, max: 48 },
      "minecraft:boss": { name: "Minotaur", hud_range: 40, should_darken_sky: false },
      "minecraft:nameable": {},
      "minecraft:experience_reward": { on_death: "100" },
      "minecraft:loot": { table: "loot_tables/entities/dc_minotaur.json" },
      "minecraft:damage_sensor": { triggers: [{ cause: "fall", deals_damage: "no" }] },
      "minecraft:behavior.float": { priority: 0 },
      "minecraft:behavior.hurt_by_target": { priority: 1 },
      "minecraft:behavior.melee_attack": { priority: 2, speed_multiplier: 1.2, track_target: true },
      "minecraft:behavior.nearest_attackable_target": targetPlayers(40),
      "minecraft:behavior.random_stroll": { priority: 6, speed_multiplier: 0.7 },
      "minecraft:behavior.look_at_player": { priority: 7, look_distance: 12 },
      "minecraft:behavior.random_look_around": { priority: 8 },
    },
  },
});
write(join(BP, "loot_tables/entities/dc_minotaur.json"), {
  pools: [
    { rolls: 1, entries: [{ type: "item", name: "minecraft:beef", weight: 1, functions: [{ function: "set_count", count: { min: 3, max: 6 } }] }] },
    { rolls: 1, entries: [{ type: "item", name: "minecraft:leather", weight: 1, functions: [{ function: "set_count", count: { min: 2, max: 5 } }] }] },
  ],
});

write(join(BP, "entities/mimic.json"), {
  format_version: FORMAT,
  "minecraft:entity": {
    description: { identifier: `${NS}:mimic`, is_spawnable: true, is_summonable: true },
    components: {
      "minecraft:type_family": { family: ["mimic", "monster", "mob"] },
      "minecraft:health": { value: 36, max: 36 },
      "minecraft:attack": { damage: 5 },
      "minecraft:collision_box": { width: 0.9, height: 0.9 },
      "minecraft:movement": { value: 0.3 },
      "minecraft:movement.basic": {},
      "minecraft:navigation.walk": { avoid_water: true, avoid_damage_blocks: true },
      "minecraft:jump.static": {},
      "minecraft:physics": {},
      "minecraft:pushable": { is_pushable: true, is_pushable_by_piston: true },
      "minecraft:follow_range": { value: 24, max: 24 },
      "minecraft:nameable": {},
      "minecraft:experience_reward": { on_death: "15" },
      "minecraft:behavior.float": { priority: 0 },
      "minecraft:behavior.hurt_by_target": { priority: 1 },
      "minecraft:behavior.melee_attack": { priority: 2, speed_multiplier: 1.3, track_target: true },
      "minecraft:behavior.nearest_attackable_target": targetPlayers(16),
    },
  },
});

// The Merchant: stands still, can't be hurt, and trades for Dungeon Coins and emeralds.
write(join(BP, "entities/merchant.json"), {
  format_version: FORMAT,
  "minecraft:entity": {
    description: { identifier: `${NS}:merchant`, is_spawnable: true, is_summonable: true },
    components: {
      "minecraft:type_family": { family: ["dungeon_merchant", "npc", "mob"] },
      "minecraft:health": { value: 20, max: 20 },
      "minecraft:collision_box": { width: 0.6, height: 2.1 },
      "minecraft:movement": { value: 0 },
      "minecraft:physics": {},
      "minecraft:pushable": { is_pushable: false, is_pushable_by_piston: false },
      "minecraft:knockback_resistance": { value: 1 },
      "minecraft:nameable": { always_show: true },
      "minecraft:damage_sensor": { triggers: [{ cause: "all", deals_damage: "no" }] },
      "minecraft:economy_trade_table": {
        display_name: "entity.dc:merchant.name",
        table: "trading/dc_merchant.json",
        new_screen: true,
        persist_trades: true,
      },
      "minecraft:behavior.trade_with_player": { priority: 1 },
      "minecraft:behavior.look_at_trading_player": { priority: 2 },
      "minecraft:behavior.look_at_player": { priority: 3, look_distance: 8, probability: 1 },
    },
  },
});

const coin = (n) => [{ item: `${NS}:dungeon_coin`, quantity: n }];
const emerald = (n) => [{ item: "minecraft:emerald", quantity: n }];
const potion = (data, n = 1) => ({ item: "minecraft:potion", quantity: n, functions: [{ function: "set_data", data }] });
const trade = (wants, gives, max = 12) => ({ wants, gives: [gives], trader_exp: 0, max_uses: max, reward_exp: false });
write(join(BP, "trading/dc_merchant.json"), {
  tiers: [
    {
      total_exp_required: 0,
      groups: [
        {
          num_to_select: 3,
          trades: [
            trade(coin(4), { item: "minecraft:cooked_beef", quantity: 4 }),
            trade(coin(3), { item: "minecraft:bread", quantity: 6 }),
            trade(coin(10), { item: "minecraft:golden_apple", quantity: 1 }, 3),
            trade(coin(4), { item: "minecraft:torch", quantity: 16 }),
            trade(coin(5), { item: "minecraft:arrow", quantity: 16 }),
          ],
        },
        {
          num_to_select: 3,
          trades: [
            trade(coin(8), potion(21), 4),
            trade(coin(8), potion(28), 4),
            trade(coin(6), potion(14), 4),
            trade(coin(6), potion(12), 4),
            trade(coin(5), potion(5), 4),
            trade(coin(10), potion(31), 3),
          ],
        },
        {
          num_to_select: 2,
          trades: [
            trade(coin(12), { item: `${NS}:floor_map`, quantity: 1 }, 2),
            trade(emerald(4), { item: `${NS}:floor_map`, quantity: 1 }, 2),
            trade(coin(14), { item: "minecraft:shield", quantity: 1 }, 1),
            trade(coin(16), { item: "minecraft:iron_chestplate", quantity: 1 }, 1),
            trade(emerald(3), { item: "minecraft:ender_pearl", quantity: 1 }, 4),
          ],
        },
      ],
    },
  ],
});

lang.push(`entity.${NS}:minotaur.name=Minotaur`, `entity.${NS}:mimic.name=Mimic`, `entity.${NS}:merchant.name=Dungeon Merchant`);
lang.push(`item.spawn_egg.entity.${NS}:merchant.name=Dungeon Merchant Spawn Egg`);
lang.push(`item.spawn_egg.entity.${NS}:minotaur.name=Minotaur Spawn Egg`, `item.spawn_egg.entity.${NS}:mimic.name=Mimic Spawn Egg`);

write(join(RP, "sounds.json"), {
  entity_sounds: {
    entities: {
      [`${NS}:minotaur`]: {
        volume: 1,
        pitch: [0.6, 0.8],
        events: { ambient: "mob.ravager.ambient", hurt: "mob.ravager.hurt", death: "mob.ravager.death", step: "mob.ravager.step" },
      },
      [`${NS}:mimic`]: {
        volume: 1,
        pitch: [0.8, 1.2],
        events: { hurt: "random.chestclosed", death: "random.chestopen", step: "mob.zombie.wood" },
      },
    },
  },
});

// ---------------------------------------------------------------- recipe
write(join(BP, "recipes/dungeon_map.json"), {
  format_version: "1.20.10",
  "minecraft:recipe_shaped": {
    description: { identifier: `${NS}:dungeon_map` },
    tags: ["crafting_table"],
    pattern: [" B ", "BMB", " B "],
    key: { B: { item: "minecraft:bone" }, M: { item: "minecraft:map" } },
    result: { item: `${NS}:dungeon_map`, count: 1 },
    unlock: [{ context: "AlwaysUnlocked" }],
  },
});

// ---------------------------------------------------------------- atlases, language, icons
write(join(RP, "textures/item_texture.json"), { resource_pack_name: "dungeoncrawler", texture_name: "atlas.items", texture_data: itemAtlas });

const packLang = (desc) => [`pack.name=Dungeon Crawler`, `pack.description=${desc}`];
write(join(RP, "texts/en_US.lang"), [...packLang("Textures and models for the Dungeon Crawler add-on."), ...lang].join("\n") + "\n");
write(join(BP, "texts/en_US.lang"), [...packLang("Maze dungeons with traps, mobs, keys, loot, and a Minotaur."), ...lang].join("\n") + "\n");
write(join(RP, "texts/languages.json"), ["en_US"]);
write(join(BP, "texts/languages.json"), ["en_US"]);

// Pack icon (also used on the website): a horned bull head over a dark stone archway.
export function packIcon(size = 128) {
  const c = new Canvas(size, size);
  const s = size / 32;
  const px = (x, y, col) => c.fill(col, Math.round(x * s), Math.round(y * s), Math.ceil(s), Math.ceil(s));
  seed = 7;
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const brick = (y % 4 === 0 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 0) ? 0.7 : 1;
      px(x, y, jitter(shade([92, 92, 100], brick), 14));
    }
  // Dark doorway
  for (let y = 6; y < 32; y++)
    for (let x = 6; x < 26; x++) {
      const inArch = y >= 14 || Math.hypot(x - 15.5, y - 14) < 10;
      if (inArch) px(x, y, [14, 12, 16]);
    }
  const HEAD = [
    "..ww..................ww..",
    ".wWw..................wWw.",
    ".wW....................Ww.",
    ".wWw..................wWw.",
    "..wWw................wWw..",
    "...wWwbbbbbbbbbbbbbbwWw...",
    "....wbbBBBBBBBBBBBBbbw....",
    ".bbbbBBBBBBBBBBBBBBBBbbbb.",
    "bBBbbBBBBBBBBBBBBBBBBbbBBb",
    ".bbb.BBRRBBBBBBBBRRBB.bbb.",
    ".....BBRRBBBBBBBBRRBB.....",
    ".....bBBBBBBBBBBBBBBb.....",
    "......bBBBBBBBBBBBBb......",
    "......bBpppppppppBBb......",
    ".......pPPPPPPPPPp........",
    ".......pPkPPPPPkPp........",
    ".......pPPPPPPPPPp........",
    "........pyyyyyyyp.........",
    ".........y.....y..........",
  ];
  HEAD.forEach((row, y) => [...row].forEach((ch, x) => ch !== "." && px(x + 3, y + 8, PAL[ch])));
  return c;
}
write(join(RP, "pack_icon.png"), packIcon().png());
write(join(BP, "pack_icon.png"), packIcon().png());

console.log(`Generated ${Object.keys(ITEMS).length} items, ${Object.keys(models).length} entities with models.`);
