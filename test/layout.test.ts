import { describe, expect, it } from "vitest";
import { bodyBox, cageRing, DEPTH, floorAt, floorY, formatTime, fullBox, place, Placement, spiral } from "../src/core/layout";
import { centre, generate } from "../src/core/plan";

describe("place", () => {
  it("centres the first room under the player and goes DEPTH blocks down", () => {
    const plan = generate("large", "normal", 5);
    const p = place(plan, { x: 100.7, y: 70, z: -20.2 }, -64) as Placement;
    const mid = centre(plan.floors[0].start);
    expect(p.ox + mid.x).toBe(100);
    expect(p.oz + mid.z).toBe(-21);
    expect(p.top).toBe(70 - DEPTH);
    const body = bodyBox(plan, p);
    expect(body.max.x - body.min.x + 1).toBe(plan.width);
    expect(body.min.y).toBe(p.top - 12);
    expect(fullBox(plan, p).max.y).toBe(73);
  });

  it("lifts the dungeon off the bottom of the world, or refuses", () => {
    const plan = generate("large", "normal", 5);
    const p = place(plan, { x: 0, y: -40, z: 0 }, -64) as Placement;
    expect(bodyBox(plan, p).min.y).toBe(-62);
    expect(typeof place(plan, { x: 0, y: -50, z: 0 }, -64)).toBe("string");
  });
});

describe("floorAt", () => {
  it("maps heights to floors", () => {
    const p = { top: 50 };
    expect(floorAt(p, floorY(p, 0) + 1)).toBe(0);
    expect(floorAt(p, 55)).toBe(0);
    expect(floorAt(p, 50)).toBe(0);
    expect(floorAt(p, 49)).toBe(1);
    expect(floorAt(p, floorY(p, 2) + 1.5)).toBe(2);
  });
});

describe("spiral", () => {
  it("steps down one block at a time around the post", () => {
    const s = spiral(0, 0, 10, 4);
    expect(s.steps.map((v) => v.y)).toEqual([10, 9, 8, 7, 6, 5]);
    for (let i = 1; i < s.steps.length; i++) {
      const a = s.steps[i - 1];
      const b = s.steps[i];
      expect(Math.abs(a.x - b.x) + Math.abs(a.z - b.z)).toBe(1);
    }
    // The last step is one above the floor, next to where you step off.
    expect(s.steps[s.steps.length - 1].y).toBe(5);
  });
  it("cage ring is the 5x5 outline", () => {
    expect(cageRing(0, 0)).toHaveLength(16);
  });
});

describe("formatTime", () => {
  it("formats", () => {
    expect(formatTime(65_000)).toBe("01:05");
    expect(formatTime(3_725_000)).toBe("1:02:05");
  });
});
