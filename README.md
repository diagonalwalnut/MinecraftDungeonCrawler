# Dungeon Crawler for Minecraft Bedrock

Use a Dungeon Map and a maze dungeon is carved into the ground under you: floors of winding corridors and rooms, hidden traps, mobs that show up as you explore, locked stairs, loot, Mimic chests, and a Minotaur waiting at the bottom.

## How to play

1. **Get a Dungeon Map.** It's in the Creative inventory (Equipment tab), or craft one in Survival: a map in the middle with a bone on each side (top, bottom, left, right).
2. **Make a dungeon.** Stand where you want the entrance and use the map. Pick a size and difficulty:
   - **Small:** 1 floor, **Medium:** 2 floors, **Large:** 3 floors. Each floor is a maze about 37, 45 or 61 blocks across.
   - **Easy / Normal / Hard** changes how loopy the maze is, how many traps and mobs there are, how easy traps are to spot, and how tough the Minotaur is.

   A stone collar with four lanterns appears around a spiral staircase going down. Anything that was underground there (caves, ores, your builds) is saved first, so Remove can put it back.
3. **Explore.** Each floor looks darker than the last: stone bricks, then deepslate, then blackstone. The bar above your hotbar shows your floor, what you're looking for, and your time.
4. **Find the floor key.** The stairs down are inside a locked iron cage. The floor's key is in a chest in the Key Room, guarded by mobs and a named **Key Keeper**. Use (right-click) the cage while holding the key to open it.
5. **Beat the Minotaur.** The last floor ends in an arena with four pillars. The Minotaur roars, then charges at you. Dodge, and if it runs into a wall or pillar it's dazed for 3 seconds. Below half health it slams the ground when you're close. Beat it for a reward chest, a cleared time, and a crying obsidian pad that takes you back to the surface.

### Traps

Traps are hidden in corridor floors. Their only sign is **cracked floor tiles**: a trap's square has several (5 on Easy, 3 on Normal, 2 on Hard), while ordinary floor only has the odd one. Traps re-arm after 15 seconds.

| Trap | What happens |
|---|---|
| Spike trap | Spikes shoot up out of the floor: damage and slowness |
| Arrow trap | Volleys of arrows from the ceiling |
| Flame trap | You catch fire |
| Poison gas | Poison and nausea (and blindness above Easy) |
| Cage trap | Iron bars slam across the corridor and mobs appear inside with you. The bars drop when they're dead (or after 30 seconds) |
| Return rune | Teleports you back to the start of the floor (on Hard, the start of the dungeon) |
| Scatter rune | Teleports you somewhere random on the floor |

### More

- **Mobs** appear when you get near a room or dead end, and get tougher each floor: zombies, skeletons and spiders at first, then husks, strays, cave spiders and witches, then vindicators, wither skeletons and bogged. They don't spawn on Peaceful.
- **Mimics:** some treasure chests are Mimics. Open one and it bites back. Beat it for its loot.
- **Loot:** chests get better the deeper you go. The first room has a starter chest with torches, bread, a stone sword and a leather tunic.
- **Checkpoints:** reaching the start of a floor sets your respawn point there while you're in the dungeon. Leave the dungeon and your old spawn point comes back.
- **Walls hold:** dungeon walls can't be broken in Survival or Adventure (cobwebs, torches and ladders can), and explosions don't damage them. Creative players can break anything.
- **Reset or remove:** use the Dungeon Map while standing over your dungeon. **Reset** rebuilds it fresh (new loot, enemies, locked cages, Minotaur and timer) and sends everyone inside to the surface. **Remove** puts the land back exactly as it was. Only the player who made the dungeon, or someone in Creative, can do either.

## Download

The newest version is always at [diagonalwalnut.com/download/dungeon-crawler](https://diagonalwalnut.com/download/dungeon-crawler/), which points at [`releases/latest/download/DungeonCrawler.mcaddon`](https://github.com/diagonalwalnut/MinecraftDungeonCrawler/releases/latest/download/DungeonCrawler.mcaddon). Prebuilt files for the current version are also committed in [`releases/`](releases/): `DungeonCrawler_vX.Y.Z.mcaddon` imports both packs, and the `.mcpack` files are the packs separately.

**Windows:** double-click the `.mcaddon`. Then turn on *Dungeon Crawler* under Behavior Packs and Resource Packs for your world. No experiments needed. **Consoles and Realms:** set the world up on a PC, upload it to a Realm, and play it on your console.

## Versioning and releases

The version lives in `VERSION` and shows in each pack's description in Minecraft's pack list (*Version 0.1.0. ...*). In-game pack names never change, because a new name makes Minecraft treat it as a different add-on; only the download file names carry the version.

To release: bump `VERSION` in your PR and run `npm run release`, which stamps the version into both manifests and rebuilds the files in `releases/`. When the PR merges to `main`, the Release workflow builds and publishes GitHub Release `vX.Y.Z` with the files attached, including the fixed-name `DungeonCrawler.mcaddon` that the website links to. diagonalwalnut.com reads the newest release's version from GitHub, so the site shows it without a redeploy. If `VERSION` was not bumped, no new release is made.

## Roadmap

Planned next: themed floors, secret walls and a merchant between floors (0.2); puzzle rooms and more bosses (0.3); a shifting maze and a best-times leaderboard website (0.4).

## Development

Requires Node 22.

```
npm install
npm test            # unit tests for the maze generator and layout
npm run typecheck
npm run package     # stamps VERSION into the manifests and builds dist/DungeonCrawler_vX.Y.Z.mcaddon (+ .mcpack files)
npm run release     # same, and copies the files into releases/ for committing
npm run gen         # regenerate item/entity JSON, models and textures (output is committed)
```

- `src/core/` is pure logic with no Minecraft imports: the seeded maze and room generator (`plan.ts`) and where a dungeon sits in the world (`layout.ts`). A dungeon is saved as just its seed, options, position and progress; the layout is regenerated from the seed.
- `src/mc/` is the Minecraft side: building and removing (`builder.ts`), traps, the Minotaur and Mimics (`boss.ts`), the in-dungeon loop (`runtime.ts`), loot, and the Dungeon Map menu (`map.ts`).
- `packs/DungeonCrawlerBP` and `packs/DungeonCrawlerRP` are the behavior and resource packs.
- Only stable `@minecraft/server` APIs are used, so the add-on stays Marketplace-eligible.

See [docs/TESTING.md](docs/TESTING.md) for the in-game test list.
