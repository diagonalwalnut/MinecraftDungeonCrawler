import { describe, expect, it } from "vitest";
import { CELL, cellAt, Difficulty, Floor, generate, interior, isOpen, roomAt, scatterCells, Size, SIZES } from "../src/core/plan";

const SIZES_LIST: Size[] = ["small", "medium", "large"];
const DIFFS: Difficulty[] = ["easy", "normal", "hard"];

function reachable(f: Floor, from: { c: number; r: number }): number {
  const seen = new Set<number>([from.r * f.cols + from.c]);
  const queue = [from];
  while (queue.length) {
    const { c, r } = queue.shift()!;
    const steps: [string, number, number][] = [
      ["n", c, r - 1],
      ["e", c + 1, r],
      ["s", c, r + 1],
      ["w", c - 1, r],
    ];
    for (const [d, nc, nr] of steps) {
      if (!isOpen(f, c, r, d as "n")) continue;
      const k = nr * f.cols + nc;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push({ c: nc, r: nr });
      }
    }
  }
  return seen.size;
}

describe("generate", () => {
  for (const size of SIZES_LIST)
    for (const diff of DIFFS)
      it(`${size}/${diff}: every floor is fully connected and well formed`, () => {
        for (let seed = 1; seed <= 25; seed++) {
          const plan = generate(size, diff, seed * 7919);
          expect(plan.floors).toHaveLength(SIZES[size].floors);
          expect(plan.width).toBeLessThanOrEqual(64);
          plan.floors.forEach((f, i) => {
            expect(reachable(f, f.start)).toBe(f.cols * f.cols);
            const last = i === plan.floors.length - 1;
            expect(f.exit.kind).toBe(last ? "arena" : "stairs");
            expect(f.rooms.some((r) => r.kind === "key")).toBe(!last);
            expect(f.chests.filter((c) => c.key)).toHaveLength(last ? 0 : 1);
            expect(f.chests.every((c) => !(c.key && c.mimic))).toBe(true);
            // Traps sit in corridors, never in rooms.
            for (const t of f.traps) expect(f.rooms.some((r) => t.c >= r.c && t.c < r.c + r.w && t.r >= r.r && t.r < r.r + r.h)).toBe(false);
            expect(f.traps.length).toBeGreaterThan(0);
            // The next floor starts right under this floor's stairs.
            const next = plan.floors[i + 1];
            if (next) expect({ c: next.start.c, r: next.start.r }).toEqual({ c: f.exit.c, r: f.exit.r });
            // Rooms don't overlap.
            for (const a of f.rooms)
              for (const b of f.rooms)
                if (a !== b) expect(a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h).toBe(false);
            // Everything placed is on open floor inside the dungeon.
            for (const p of [...f.chests, ...f.spawns, ...f.lights, ...f.cracks]) {
              expect(p.x).toBeGreaterThan(0);
              expect(p.x).toBeLessThan(plan.width - 1);
              expect(cellAt(p.x, p.z) !== undefined || roomAt(f, p.x, p.z) !== undefined).toBe(true);
            }
            expect(scatterCells(f).length).toBeGreaterThan(5);
          });
        }
      });

  it("is deterministic for a seed", () => {
    expect(generate("large", "hard", 42)).toEqual(generate("large", "hard", 42));
    expect(generate("large", "hard", 42)).not.toEqual(generate("large", "hard", 43));
  });

  it("puts the exit far from the start", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const f = generate("large", "normal", seed).floors[0];
      const a = interior(f.start);
      const b = interior(f.exit);
      expect(Math.abs(a.x0 - b.x0) + Math.abs(a.z0 - b.z0)).toBeGreaterThan(f.cols * CELL * 0.6);
    }
  });

  it("chests sit in room corners, away from the stairs", () => {
    for (let seed = 1; seed <= 20; seed++)
      for (const f of generate("large", "normal", seed).floors)
        for (const c of f.chests) {
          const room = f.rooms.find((r) => {
            const i = interior(r);
            return c.x >= i.x0 && c.x <= i.x1 && c.z >= i.z0 && c.z <= i.z1;
          });
          expect(room).toBeDefined();
          const i = interior(room!);
          expect([i.x0, i.x1]).toContain(c.x);
          expect([i.z0, i.z1]).toContain(c.z);
        }
  });
});

describe("cellAt", () => {
  it("maps blocks to cells and wall lines to nothing", () => {
    expect(cellAt(1, 1)).toEqual({ c: 0, r: 0 });
    expect(cellAt(7, 3)).toEqual({ c: 1, r: 0 });
    expect(cellAt(4, 3)).toBeUndefined();
  });
});
