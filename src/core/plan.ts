// Pure dungeon generator: mazes, rooms, traps, enemies, and chests for every floor.
// No Minecraft imports, so it can be unit tested. Coordinates here are "floor-local" blocks:
// x and z start at 0 on the dungeon's west and north outer walls. Wall lines sit on multiples of
// CELL, and cell (c, r) is the open 3x3 square from 4c+1 to 4c+3 (x) and 4r+1 to 4r+3 (z).
import { Rng } from "./rng";
import { Theme, ThemeChoice, THEME_ORDER, THEMES } from "./themes";

export const CELL = 4;

export type Size = "small" | "medium" | "large";
export type Difficulty = "easy" | "normal" | "hard";

export const SIZES: Record<Size, { cells: number; floors: number; label: string }> = {
  small: { cells: 9, floors: 1, label: "Small: 1 floor" },
  medium: { cells: 11, floors: 2, label: "Medium: 2 floors" },
  large: { cells: 15, floors: 3, label: "Large: 3 floors" },
};

interface Tuning {
  label: string;
  /** Chance that a dead end gets opened into a loop. More loops make the maze easier. */
  braid: number;
  /** Share of corridor cells that hide a trap. */
  trapDensity: number;
  /** How many of a trap's 9 floor tiles are cracked (the hint). */
  trapHints: number;
  /** Chance a dead end has mobs waiting in it. */
  lurkers: number;
  monsterGroup: [number, number];
  guards: [number, number];
  treasureGuards: [number, number];
  mimicChance: number;
  /** Secret vaults/shrines and shortcuts per floor. */
  secrets: [number, number];
}

export const DIFFICULTIES: Record<Difficulty, Tuning> = {
  easy: {
    label: "Easy",
    braid: 0.55,
    trapDensity: 0.05,
    trapHints: 5,
    lurkers: 0.3,
    monsterGroup: [2, 3],
    guards: [1, 1],
    treasureGuards: [0, 1],
    mimicChance: 0.15,
    secrets: [3, 1],
  },
  normal: {
    label: "Normal",
    braid: 0.3,
    trapDensity: 0.08,
    trapHints: 3,
    lurkers: 0.45,
    monsterGroup: [3, 4],
    guards: [1, 2],
    treasureGuards: [1, 1],
    mimicChance: 0.25,
    secrets: [2, 1],
  },
  hard: {
    label: "Hard",
    braid: 0.12,
    trapDensity: 0.11,
    trapHints: 2,
    lurkers: 0.6,
    monsterGroup: [4, 6],
    guards: [2, 3],
    treasureGuards: [1, 2],
    mimicChance: 0.4,
    secrets: [1, 1],
  },
};

export type RoomKind = "start" | "stairs" | "arena" | "key" | "treasure" | "monster";
export interface Rect {
  c: number;
  r: number;
  w: number;
  h: number;
}
export interface Room extends Rect {
  kind: RoomKind;
}

export type TrapKind = "spikes" | "arrows" | "flames" | "gas" | "cage" | "return" | "scatter";
export const TRAP_WEIGHTS: readonly (readonly [TrapKind, number])[] = [
  ["spikes", 3],
  ["arrows", 3],
  ["flames", 2],
  ["gas", 2],
  ["cage", 2],
  ["return", 1.2],
  ["scatter", 1.5],
];

export interface Trap {
  c: number;
  r: number;
  kind: TrapKind;
  /** Which of the cell's 9 floor tiles are cracked (index = dz * 3 + dx). */
  hints: number[];
}

export interface Spawn {
  x: number;
  z: number;
  mobs: string[];
  /** The group guarding the key: its leader is the Key Keeper. */
  keeper: boolean;
  /** Mobs appear when a player comes this close (blocks). */
  radius: number;
}

export interface Chest {
  x: number;
  z: number;
  tier: number;
  mimic: boolean;
  key: boolean;
  starter: boolean;
  /** In a secret vault: one tier better. */
  bonus?: boolean;
}

export type SecretKind = "shortcut" | "vault" | "shrine";
/** A fake wall between cells a and b (indexes r * cols + c) that opens when hit. */
export interface Secret {
  a: number;
  b: number;
  kind: SecretKind;
}

export interface Tile {
  x: number;
  z: number;
}

export interface Floor {
  index: number;
  theme: Theme;
  /** 0-2: how tough this floor is (mobs, loot, look). */
  tier: number;
  cols: number;
  /** east[r * cols + c]: the wall east of cell (c, r) is open. */
  east: boolean[];
  /** south[r * cols + c]: the wall south of cell (c, r) is open. */
  south: boolean[];
  rooms: Room[];
  start: Room;
  /** Stairs room (with the locked cage) or, on the last floor, the Minotaur's arena. */
  exit: Room;
  traps: Trap[];
  spawns: Spawn[];
  chests: Chest[];
  lights: (Tile & { soul: boolean })[];
  webs: Tile[];
  cracks: Tile[];
  mossy: Tile[];
  secrets: Secret[];
}

export interface Plan {
  size: Size;
  difficulty: Difficulty;
  seed: number;
  options: GenOptions;
  cells: number;
  /** Outer width in blocks (both directions). */
  width: number;
  floors: Floor[];
}


const MAX_DOORS: Record<RoomKind, number> = { start: 2, stairs: 1, arena: 1, key: 1, treasure: 1, monster: 2 };

// ---------------------------------------------------------------- geometry helpers

export function interior(r: Rect): { x0: number; z0: number; x1: number; z1: number } {
  return { x0: CELL * r.c + 1, z0: CELL * r.r + 1, x1: CELL * (r.c + r.w) - 1, z1: CELL * (r.r + r.h) - 1 };
}

export function centre(r: Rect): Tile {
  const i = interior(r);
  return { x: (i.x0 + i.x1) / 2, z: (i.z0 + i.z1) / 2 };
}

export function inRect(r: Rect, c: number, row: number): boolean {
  return c >= r.c && c < r.c + r.w && row >= r.r && row < r.r + r.h;
}

/** True if block (x, z) is inside the room's open floor area. */
export function inInterior(r: Rect, x: number, z: number): boolean {
  const i = interior(r);
  return x >= i.x0 && x <= i.x1 && z >= i.z0 && z <= i.z1;
}

/** The cell whose open 3x3 square holds block (x, z), or undefined on a wall line. */
export function cellAt(x: number, z: number): { c: number; r: number } | undefined {
  if (x % CELL === 0 || z % CELL === 0 || x < 0 || z < 0) return undefined;
  return { c: Math.floor(x / CELL), r: Math.floor(z / CELL) };
}

const overlaps = (a: Rect, b: Rect, gap: number) =>
  a.c < b.c + b.w + gap && b.c < a.c + a.w + gap && a.r < b.r + b.h + gap && b.r < a.r + a.h + gap;

const dist = (a: Rect, b: Rect) => {
  const ca = centre(a);
  const cb = centre(b);
  return Math.abs(ca.x - cb.x) + Math.abs(ca.z - cb.z);
};

// ---------------------------------------------------------------- the maze

class Grid {
  readonly n: number;
  readonly east: boolean[];
  readonly south: boolean[];
  constructor(readonly cols: number) {
    this.n = cols * cols;
    this.east = new Array(this.n).fill(false);
    this.south = new Array(this.n).fill(false);
  }
  neighbours(i: number): number[] {
    const c = i % this.cols;
    const r = Math.floor(i / this.cols);
    const out: number[] = [];
    if (r > 0) out.push(i - this.cols);
    if (c < this.cols - 1) out.push(i + 1);
    if (r < this.cols - 1) out.push(i + this.cols);
    if (c > 0) out.push(i - 1);
    return out;
  }
  private wall(a: number, b: number): [boolean[], number] {
    if (b === a + 1) return [this.east, a];
    if (b === a - 1) return [this.east, b];
    if (b === a + this.cols) return [this.south, a];
    return [this.south, b];
  }
  isOpen(a: number, b: number): boolean {
    const [arr, i] = this.wall(a, b);
    return arr[i];
  }
  set(a: number, b: number, open: boolean): void {
    const [arr, i] = this.wall(a, b);
    arr[i] = open;
  }
  degree(i: number): number {
    return this.neighbours(i).filter((n) => this.isOpen(i, n)).length;
  }
  /** Steps from `from` to every cell (-1 if unreachable). */
  distances(from: number): number[] {
    const d = new Array(this.n).fill(-1);
    d[from] = 0;
    const queue = [from];
    for (let q = 0; q < queue.length; q++) {
      const cur = queue[q];
      for (const nb of this.neighbours(cur)) {
        if (d[nb] < 0 && this.isOpen(cur, nb)) {
          d[nb] = d[cur] + 1;
          queue.push(nb);
        }
      }
    }
    return d;
  }
  connected(from: number): boolean {
    return this.distances(from).every((v) => v >= 0);
  }
}

function placeBest(rng: Rng, taken: Rect[], w: number, h: number, cols: number, score: (r: Rect) => number): Rect | undefined {
  const options: { rect: Rect; s: number }[] = [];
  for (let r = 0; r + h <= cols; r++)
    for (let c = 0; c + w <= cols; c++) {
      const rect = { c, r, w, h };
      if (taken.some((t) => overlaps(t, rect, 1))) continue;
      options.push({ rect, s: score(rect) + rng.next() });
    }
  if (!options.length) return undefined;
  options.sort((a, b) => b.s - a.s);
  return rng.pick(options.slice(0, Math.max(1, Math.ceil(options.length * 0.12)))).rect;
}

function placeRandom(rng: Rng, taken: Rect[], sizes: [number, number][], cols: number): Rect | undefined {
  for (let tries = 0; tries < 200; tries++) {
    const [w, h] = rng.pick(sizes);
    const rect = { c: rng.int(0, cols - w), r: rng.int(0, cols - h), w, h };
    if (!taken.some((t) => overlaps(t, rect, 1))) return rect;
  }
  return undefined;
}

export function tierFor(floor: number, difficulty: Difficulty): number {
  return Math.min(2, floor + (difficulty === "hard" ? 1 : 0));
}

function mobs(rng: Rng, pool: readonly string[], [min, max]: [number, number]): string[] {
  const n = rng.int(min, max);
  return Array.from({ length: n }, () => rng.pick(pool));
}

function corners(room: Rect): Tile[] {
  const i = interior(room);
  return [
    { x: i.x0, z: i.z0 },
    { x: i.x1, z: i.z0 },
    { x: i.x0, z: i.z1 },
    { x: i.x1, z: i.z1 },
  ];
}

function buildFloor(rng: Rng, plan: Plan, index: number, startRect: Rect | undefined, theme: Theme): Floor {
  const cols = plan.cells;
  const tune = DIFFICULTIES[plan.difficulty];
  const last = index === SIZES[plan.size].floors - 1;
  const tier = tierFor(index, plan.difficulty);
  const grid = new Grid(cols);
  const def = THEMES[theme];
  const pool = def.mobs[tier];
  const trapWeights = TRAP_WEIGHTS.map(([k, w]) => [k, w * (def.traps[k] ?? 1)] as const);

  // ---- rooms
  const half = Math.floor((cols - 2) / 2);
  const start: Room = { ...(startRect ?? { c: half, r: half, w: 2, h: 2 }), kind: "start" };
  const rooms: Room[] = [start];
  const exitSize = last ? 3 : 2;
  const exitRect = placeBest(rng, rooms, exitSize, exitSize, cols, (r) => dist(r, start))!;
  const exit: Room = { ...exitRect, kind: last ? "arena" : "stairs" };
  rooms.push(exit);
  if (!last) {
    const [w, h] = rng.pick([
      [2, 2],
      [2, 1],
      [1, 2],
    ] as [number, number][]);
    const key = placeBest(rng, rooms, w, h, cols, (r) => Math.min(dist(r, start), dist(r, exit) * 1.2));
    if (key) rooms.push({ ...key, kind: "key" });
  }
  const extra = plan.size === "small" ? 1 : plan.size === "medium" ? 2 : 3;
  for (let i = 0; i < extra; i++) {
    const m = placeRandom(rng, rooms, [[2, 2], [3, 2], [2, 3], [2, 1], [1, 2]], cols);
    if (m) rooms.push({ ...m, kind: "monster" });
    const t = placeRandom(rng, rooms, [[2, 2], [2, 1], [1, 2]], cols);
    if (t) rooms.push({ ...t, kind: "treasure" });
  }

  const roomOf = new Array(grid.n).fill(-1);
  rooms.forEach((room, ri) => {
    for (let r = room.r; r < room.r + room.h; r++)
      for (let c = room.c; c < room.c + room.w; c++) {
        roomOf[r * cols + c] = ri;
        if (c + 1 < room.c + room.w) grid.set(r * cols + c, r * cols + c + 1, true);
        if (r + 1 < room.r + room.h) grid.set(r * cols + c, (r + 1) * cols + c, true);
      }
  });
  const roomCells = (ri: number) => {
    const room = rooms[ri];
    const out: number[] = [];
    for (let r = room.r; r < room.r + room.h; r++) for (let c = room.c; c < room.c + room.w; c++) out.push(r * cols + c);
    return out;
  };

  // ---- maze: depth-first carving; stepping into a room claims the whole room
  const visited = new Array(grid.n).fill(false);
  const stack: number[] = [];
  const visit = (cell: number) => {
    const group = roomOf[cell] >= 0 ? rng.shuffle(roomCells(roomOf[cell])) : [cell];
    for (const g of group) {
      visited[g] = true;
      stack.push(g);
    }
  };
  const startCell = start.r * cols + start.c;
  visit(startCell);
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = grid.neighbours(cur).filter((n) => !visited[n]);
    if (!options.length) {
      stack.pop();
      continue;
    }
    const nb = rng.pick(options);
    grid.set(cur, nb, true);
    visit(nb);
  }

  // ---- braid some dead ends into loops
  for (let i = 0; i < grid.n; i++) {
    if (roomOf[i] >= 0 || grid.degree(i) !== 1 || !rng.chance(tune.braid)) continue;
    const closed = grid.neighbours(i).filter((n) => !grid.isOpen(i, n));
    const deadEnds = closed.filter((n) => roomOf[n] < 0 && grid.degree(n) === 1);
    const pool = deadEnds.length ? deadEnds : closed.filter((n) => roomOf[n] < 0);
    if (pool.length) grid.set(i, rng.pick(pool), true);
  }

  // ---- limit room doorways, keeping every cell reachable
  rooms.forEach((room, ri) => {
    const doors: [number, number][] = [];
    for (const cell of roomCells(ri))
      for (const nb of grid.neighbours(cell)) if (roomOf[nb] !== ri && grid.isOpen(cell, nb)) doors.push([cell, nb]);
    rng.shuffle(doors);
    let open = doors.length;
    for (const [a, b] of doors) {
      if (open <= MAX_DOORS[room.kind]) break;
      grid.set(a, b, false);
      if (grid.connected(startCell)) open--;
      else grid.set(a, b, true);
    }
  });

  // ---- traps in corridors, not right next to the start
  const steps = grid.distances(startCell);
  const corridor = [...Array(grid.n).keys()].filter((i) => roomOf[i] < 0);
  const trapCells = rng.shuffle(corridor.filter((i) => steps[i] >= 3));
  const trapCount = Math.max(1, Math.round(corridor.length * tune.trapDensity));
  const traps: Trap[] = trapCells.slice(0, trapCount).map((i) => ({
    c: i % cols,
    r: Math.floor(i / cols),
    kind: rng.weighted(trapWeights),
    hints: rng.shuffle([...Array(9).keys()]).slice(0, tune.trapHints).sort((a, b) => a - b),
  }));
  const trapAt = new Set(traps.map((t) => t.r * cols + t.c));

  // ---- enemies and chests
  const spawns: Spawn[] = [];
  const chests: Chest[] = [];
  const lights: (Tile & { soul: boolean })[] = [];
  const chest = (t: Tile, extra: Partial<Chest> = {}) =>
    chests.push({ ...t, tier, mimic: false, key: false, starter: false, ...extra });
  for (const room of rooms) {
    const mid = centre(room);
    const reach = (CELL * Math.max(room.w, room.h)) / 2 + 3;
    const spots = rng.shuffle(corners(room));
    switch (room.kind) {
      case "start":
        if (index === 0) chest(spots.pop()!, { starter: true, tier: 0 });
        break;
      case "key":
        chest(spots.pop()!, { key: true });
        spawns.push({
          ...mid,
          mobs: [def.keepers[tier], ...mobs(rng, pool, tune.guards)],
          keeper: true,
          radius: reach,
        });
        break;
      case "treasure": {
        const n = room.w * room.h >= 4 ? 2 : 1;
        for (let k = 0; k < n; k++) chest(spots.pop()!, { mimic: rng.chance(tune.mimicChance) });
        const guards = mobs(rng, pool, tune.treasureGuards);
        if (guards.length) spawns.push({ ...mid, mobs: guards, keeper: false, radius: reach });
        break;
      }
      case "monster":
        spawns.push({ ...mid, mobs: mobs(rng, pool, tune.monsterGroup), keeper: false, radius: reach });
        if (rng.chance(0.5)) chest(spots.pop()!);
        break;
      default:
        break;
    }
    // Lanterns in the free corners (stairs and arena keep theirs too).
    for (const s of spots) lights.push({ ...s, soul: false });
  }
  for (const i of corridor) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    if (grid.degree(i) === 1 && !trapAt.has(i) && rng.chance(tune.lurkers)) {
      spawns.push({
        x: CELL * c + 2,
        z: CELL * r + 2,
        mobs: mobs(rng, pool, plan.difficulty === "hard" ? [1, 2] : [1, 1]),
        keeper: false,
        radius: 6,
      });
    }
    if (rng.chance(0.12)) lights.push({ x: CELL * c + 1 + 2 * rng.int(0, 1), z: CELL * r + 1 + 2 * rng.int(0, 1), soul: true });
  }

  // ---- decoration: cobwebs up in corridor corners, worn floor tiles (which also hide the traps)
  const webs: Tile[] = [];
  for (const i of corridor)
    if (rng.chance(0.08)) webs.push({ x: CELL * (i % cols) + 1 + 2 * rng.int(0, 1), z: CELL * Math.floor(i / cols) + 1 + 2 * rng.int(0, 1) });
  const cracks: Tile[] = [];
  const mossy: Tile[] = [];
  for (let r = 0; r < cols; r++)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const trap = traps.find((t) => t.c === c && t.r === r);
      for (let t = 0; t < 9; t++) {
        const tile = { x: CELL * c + 1 + (t % 3), z: CELL * r + 1 + Math.floor(t / 3) };
        if (trap) {
          if (trap.hints.includes(t)) cracks.push(tile);
        } else if (rng.chance(roomOf[i] >= 0 ? 0.03 : 0.04)) cracks.push(tile);
        else if (rng.chance(0.06)) mossy.push(tile);
      }
    }

  const secrets = plan.options.secrets
    ? addSecrets(new Rng(plan.seed * 7 + index * 101 + 13), grid, roomOf, rooms, startCell, steps, trapAt, { spawns, chests, lights, webs }, tier, tune.secrets)
    : [];

  return {
    index,
    theme,
    secrets,
    tier,
    cols,
    east: grid.east,
    south: grid.south,
    rooms,
    start,
    exit,
    traps,
    spawns,
    chests,
    lights,
    webs,
    cracks,
    mossy,
  };
}

export interface GenOptions {
  /** Floor themes. Default "classic" (the original look). */
  theme?: ThemeChoice;
  /** Secret walls, vaults, and shrines (added in 0.2). */
  secrets?: boolean;
}

/** The theme of each floor. Mixed gives every floor a different theme. */
export function floorThemes(choice: ThemeChoice, floors: number, seed: number): Theme[] {
  if (choice !== "mixed") return Array(floors).fill(choice);
  const order = new Rng(seed ^ 0x5eed5).shuffle([...THEME_ORDER]);
  return Array.from({ length: floors }, (_, i) => order[i % order.length]);
}

/**
 * Builds the whole dungeon plan. The same seed and options always give the same dungeon.
 * Themes and secrets use their own random streams, so a Classic dungeon without secrets is
 * exactly what version 0.1 built from the same seed.
 */
export function generate(size: Size, difficulty: Difficulty, seed: number, options: GenOptions = {}): Plan {
  const cells = SIZES[size].cells;
  const plan: Plan = { size, difficulty, seed, options, cells, width: cells * CELL + 1, floors: [] };
  const rng = new Rng(seed);
  const themes = floorThemes(options.theme ?? "classic", SIZES[size].floors, seed);
  for (let i = 0; i < SIZES[size].floors; i++) {
    const prev = plan.floors[i - 1];
    plan.floors.push(buildFloor(rng, plan, i, prev ? { c: prev.exit.c, r: prev.exit.r, w: 2, h: 2 } : undefined, themes[i]));
  }
  return plan;
}

// ---------------------------------------------------------------- secrets

function addSecrets(
  rng: Rng,
  grid: Grid,
  roomOf: number[],
  rooms: Room[],
  startCell: number,
  steps: number[],
  trapAt: Set<number>,
  content: { spawns: Spawn[]; chests: Chest[]; lights: Tile[]; webs: Tile[] },
  tier: number,
  [vaults, shortcuts]: [number, number],
): Secret[] {
  const cols = grid.cols;
  const secrets: Secret[] = [];
  const used = new Set<number>();
  const inCell = (t: Tile, i: number) => cellAt(Math.floor(t.x), Math.floor(t.z))?.c === i % cols && cellAt(Math.floor(t.x), Math.floor(t.z))?.r === Math.floor(i / cols);
  const exitIndex = rooms.findIndex((r) => r.kind === "stairs" || r.kind === "arena");

  // Vaults and shrines: a dead end gets walled off and reopened through a secret wall instead.
  const deadEnds = rng.shuffle(
    [...Array(grid.n).keys()].filter((i) => roomOf[i] < 0 && grid.degree(i) === 1 && !trapAt.has(i) && steps[i] >= 3),
  );
  for (const i of deadEnds) {
    if (secrets.length >= vaults) break;
    if (used.has(i)) continue;
    const open = grid.neighbours(i).find((n) => grid.isOpen(i, n))!;
    const others = grid.neighbours(i).filter((n) => n !== open && !used.has(n) && roomOf[n] !== exitIndex);
    if (!others.length) continue;
    grid.set(i, open, false);
    const b = rng.pick(others);
    // Still connected once the secret wall is open? (It always is: i only hung off `open`.)
    grid.set(i, b, true);
    const ok = grid.connected(startCell);
    grid.set(i, b, false);
    if (!ok) {
      grid.set(i, open, true);
      continue;
    }
    used.add(i);
    used.add(b);
    const kind: SecretKind = rng.chance(0.35) ? "shrine" : "vault";
    secrets.push({ a: i, b, kind });
    content.spawns.splice(0, content.spawns.length, ...content.spawns.filter((s) => !inCell(s, i)));
    content.lights.splice(0, content.lights.length, ...content.lights.filter((l) => !inCell(l, i)));
    content.webs.splice(0, content.webs.length, ...content.webs.filter((l) => !inCell(l, i)));
    if (kind === "vault")
      content.chests.push({ x: CELL * (i % cols) + 2, z: CELL * Math.floor(i / cols) + 2, tier: Math.min(2, tier + 1), mimic: false, key: false, starter: false, bonus: true });
  }

  // Shortcuts: a closed wall between two corridor cells that are far apart by the maze.
  for (let s = 0; s < shortcuts; s++) {
    const options: { a: number; b: number; gain: number }[] = [];
    for (let i = 0; i < grid.n; i++) {
      if (roomOf[i] >= 0 || used.has(i) || trapAt.has(i)) continue;
      for (const n of grid.neighbours(i)) {
        if (n < i || roomOf[n] >= 0 || used.has(n) || trapAt.has(n) || grid.isOpen(i, n)) continue;
        const gain = Math.abs(steps[i] - steps[n]);
        if (gain >= 8) options.push({ a: i, b: n, gain });
      }
    }
    if (!options.length) break;
    options.sort((x, y) => y.gain - x.gain);
    const pick = rng.pick(options.slice(0, Math.max(1, Math.ceil(options.length * 0.3))));
    used.add(pick.a);
    used.add(pick.b);
    secrets.push({ a: pick.a, b: pick.b, kind: "shortcut" });
  }
  return secrets;
}

/** Floor-local blocks of a secret wall (3 wide, 1 thick), and the tell-tale block in the middle. */
export function secretWall(s: Secret, cols: number): { x0: number; z0: number; x1: number; z1: number; hint: Tile } {
  const lo = Math.min(s.a, s.b);
  const hi = Math.max(s.a, s.b);
  const c = lo % cols;
  const r = Math.floor(lo / cols);
  if (hi === lo + 1) {
    const x = CELL * c + CELL;
    return { x0: x, z0: CELL * r + 1, x1: x, z1: CELL * r + 3, hint: { x, z: CELL * r + 2 } };
  }
  const z = CELL * r + CELL;
  return { x0: CELL * c + 1, z0: z, x1: CELL * c + 3, z1: z, hint: { x: CELL * c + 2, z } };
}

/** The cell (index) of a vault or shrine: the side of the wall that's otherwise sealed. */
export const secretCell = (s: Secret) => s.a;

// ---------------------------------------------------------------- queries used at runtime

export function isOpen(f: Floor, c: number, r: number, dir: "n" | "e" | "s" | "w"): boolean {
  const cols = f.cols;
  if (dir === "e") return c < cols - 1 && f.east[r * cols + c];
  if (dir === "w") return c > 0 && f.east[r * cols + c - 1];
  if (dir === "s") return r < cols - 1 && f.south[r * cols + c];
  return r > 0 && f.south[(r - 1) * cols + c];
}

export function roomAt(f: Floor, x: number, z: number): Room | undefined {
  return f.rooms.find((room) => inInterior(room, x, z));
}

/** Corridor cells (not in a room and not trapped): where a Scatter trap can drop you. */
export function scatterCells(f: Floor): { c: number; r: number }[] {
  const out: { c: number; r: number }[] = [];
  for (let r = 0; r < f.cols; r++)
    for (let c = 0; c < f.cols; c++)
      if (!f.rooms.some((room) => inRect(room, c, r)) && !f.traps.some((t) => t.c === c && t.r === r)) out.push({ c, r });
  return out;
}
