// The Dungeon Map item: make a dungeon under you, or reset or remove the one you're over.
import { Player, world } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { fullBox, place, Placement } from "../core/layout";
import { Difficulty, DIFFICULTIES, generate, Size, SIZES } from "../core/plan";
import { areaLoaded, build, clearMobs, restoreBackup, saveBackup, spawnMerchants } from "./builder";
import { THEME_CHOICES, THEMES } from "../core/themes";
import { addDungeon, dungeonAbove, Dungeon, overlapsAny, planOf, removeDungeon, saveDungeons, whole } from "./registry";
import { clearCheckpointsFor, resetProgress } from "./runtime";
import { resetTrapTimers } from "./traps";
import { isCreative, notice, sound, tell } from "./util";

const SIZE_KEYS = Object.keys(SIZES) as Size[];
const DIFF_KEYS = Object.keys(DIFFICULTIES) as Difficulty[];
let busy = false;

function progressTo(player: Player, verb: string) {
  return (pct: number) => notice(player, `§6${verb} the dungeon... ${pct}%`, 40);
}

async function create(player: Player): Promise<void> {
  const form = new ModalFormData()
    .title("Dungeon Map")
    .dropdown(
      "Size",
      SIZE_KEYS.map((k) => SIZES[k].label),
      { defaultValueIndex: 1 },
    )
    .dropdown(
      "Difficulty",
      DIFF_KEYS.map((k) => DIFFICULTIES[k].label),
      { defaultValueIndex: 1 },
    )
    .dropdown(
      "Theme",
      THEME_CHOICES.map(([, label]) => label),
      { defaultValueIndex: 0 },
    )
    .submitButton("Make the dungeon here");
  const res = await form.show(player);
  if (res.canceled || !res.formValues) return;
  const size = SIZE_KEYS[res.formValues[0] as number];
  const difficulty = DIFF_KEYS[res.formValues[1] as number];
  const theme = THEME_CHOICES[res.formValues[2] as number][0];
  if (busy) return tell(player, "Another dungeon is being built. Try again in a moment.");

  const dim = player.dimension;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const plan = generate(size, difficulty, seed, { theme, secrets: true });
  const placed = place(plan, player.location, dim.heightRange.min);
  if (typeof placed === "string") return tell(player, placed);
  const box = fullBox(plan, placed as Placement);
  const other = overlapsAny(dim.id, box);
  if (other) return tell(player, `That's too close to ${other.ownerName}'s dungeon. Move further away.`);

  const d: Dungeon = {
    ...(placed as Placement),
    id: `d${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    dim: dim.id,
    owner: player.id,
    ownerName: player.name,
    size,
    difficulty,
    seed,
    theme,
    features: 2,
    secretsOpen: [],
    shrinesUsed: [],
    built: false,
    opened: [],
    spawned: [],
    sprung: [],
    cages: [],
    boss: "none",
  };
  if (!areaLoaded(dim, d)) {
    return tell(player, "Part of that area isn't loaded. Try a smaller size, or raise your simulation distance.");
  }
  busy = true;
  try {
    d.backup = saveBackup(dim, d);
    if (!d.backup) tell(player, "§eCouldn't save a copy of the land here, so Remove won't be able to put it back.");
    addDungeon(d);
    // Step aside so the entrance doesn't open under the player.
    player.teleport({ x: d.entrance.x + 0.5, y: d.entrance.y, z: d.entrance.z + 3.5 }, { keepVelocity: false });
    await build(d, progressTo(player, "Building"));
    d.built = true;
    saveDungeons();
    spawnMerchants(d);
    const floors = plan.floors.map((f) => THEMES[f.theme].label);
    sound(dim, player.location, "random.levelup", 0.6);
    tell(
      player,
      `§aYour ${SIZES[size].label.split(":")[0].toLowerCase()} ${DIFFICULTIES[difficulty].label.toLowerCase()} dungeon is ready.§r Floors: ${floors.join(", ")}. Take the spiral stairs down. Each floor's stairs are caged: find the floor key. Look out for walls with an odd block in them. The Minotaur waits at the bottom.`,
    );
  } finally {
    busy = false;
  }
}

async function manage(player: Player, d: Dungeon): Promise<void> {
  const mine = d.owner === player.id || isCreative(player);
  const status = d.boss === "dead" ? "Cleared" : d.startedAt ? "In progress" : "Not started";
  const form = new ActionFormData()
    .title("Dungeon Map")
    .body(
      `${d.ownerName}'s dungeon\n${SIZES[d.size].label}, ${DIFFICULTIES[d.difficulty].label}\nFloors: ${planOf(d).floors.map((f) => THEMES[f.theme].label).join(", ")}\n${status}\n\n` +
        (mine ? "Reset rebuilds it fresh: new enemies, loot, locked cages, and the Minotaur. Remove puts the land back the way it was." : "Only the player who made it (or someone in Creative) can reset or remove it."),
    )
    .button("Reset the dungeon")
    .button("Remove the dungeon")
    .button("Close");
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined || res.selection === 2) return;
  if (!mine) return tell(player, `Only ${d.ownerName} can do that (or someone in Creative).`);
  if (busy) return tell(player, "A dungeon is being built. Try again in a moment.");
  const dim = world.getDimension(d.dim);
  if (!areaLoaded(dim, d)) return tell(player, "Stand closer to the middle of the dungeon so all of it is loaded.");

  if (res.selection === 0) {
    const confirm = await new ActionFormData()
      .title("Reset the dungeon?")
      .body("Everyone inside is sent to the surface, and all progress (keys, cages, the Minotaur, the timer) starts over.")
      .button("Reset")
      .button("Cancel")
      .show(player);
    if (confirm.selection !== 0) return;
    busy = true;
    try {
      evacuate(d);
      clearMobs(d);
      resetTrapTimers(d);
      d.built = false;
      resetProgress(d);
      await build(d, progressTo(player, "Rebuilding"));
      d.built = true;
      saveDungeons();
      spawnMerchants(d);
      tell(player, "§aThe dungeon has been reset.§r Good luck.");
    } finally {
      busy = false;
    }
  } else {
    const confirm = await new ActionFormData()
      .title("Remove the dungeon?")
      .body(d.backup ? "The dungeon disappears and the land goes back to how it was before." : "There's no saved copy of the land here, so the dungeon will be filled in with stone.")
      .button("Remove")
      .button("Cancel")
      .show(player);
    if (confirm.selection !== 0) return;
    evacuate(d);
    clearMobs(d);
    clearCheckpointsFor(d);
    if (!restoreBackup(dim, d)) {
      const b = whole(d);
      tell(player, "Filling the dungeon in with stone.");
      for (let y = b.min.y; y < d.entrance.y - 1; y += 4) {
        try {
          dim.runCommand(`fill ${b.min.x} ${y} ${b.min.z} ${b.max.x} ${Math.min(y + 3, d.entrance.y - 2)} ${b.max.z} stone`);
        } catch {
          // too big
        }
      }
    }
    removeDungeon(d);
    tell(player, "§aThe dungeon is gone.");
  }
}

/** Sends everyone inside to the surface. */
function evacuate(d: Dungeon): void {
  const b = whole(d);
  const e = d.entrance;
  for (const p of world.getDimension(d.dim).getPlayers()) {
    const v = p.location;
    if (v.x >= b.min.x && v.x < b.max.x + 1 && v.z >= b.min.z && v.z < b.max.z + 1 && v.y >= b.min.y && v.y < e.y - 1) {
      p.teleport({ x: e.x + 0.5, y: e.y, z: e.z + 3.5 }, { keepVelocity: false });
    }
  }
}

export function useMap(player: Player): void {
  const d = dungeonAbove(player.dimension.id, player.location);
  const run = d ? manage(player, d) : create(player);
  run.catch((e) => {
    busy = false;
    console.warn(`[dc] ${e}`);
  });
}
