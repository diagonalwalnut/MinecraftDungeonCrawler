import { world } from "@minecraft/server";
import { startBosses } from "./mc/boss";
import { FLOOR_MAP_ITEM, MAP_ITEM } from "./mc/loot";
import { useMap } from "./mc/map";
import { loadDungeons } from "./mc/registry";
import { startRuntime, useFloorMap } from "./mc/runtime";
import { startTraps } from "./mc/traps";

world.afterEvents.worldLoad.subscribe(() => {
  loadDungeons();
  startTraps();
  startBosses();
  startRuntime();
  world.afterEvents.itemUse.subscribe((ev) => {
    if (ev.itemStack.typeId === MAP_ITEM) useMap(ev.source);
    else if (ev.itemStack.typeId === FLOOR_MAP_ITEM) useFloorMap(ev.source);
  });
});
