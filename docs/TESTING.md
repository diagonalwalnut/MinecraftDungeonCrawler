# In-game test list (v0.2)

Import `DungeonCrawler_vX.Y.Z.mcaddon` (from `releases/`, `npm run package`, or the Build workflow's artifact on GitHub), then make a test world with both packs active, difficulty Normal (not Peaceful). Most of these are easiest in Survival with a stack of food; switch to Creative to look around. Numbers (damage, timings, trap counts) are first guesses: tell me what feels off.

## Making and removing
- [ ] The Dungeon Map shows in the Creative inventory (Equipment) with its icon, and crafts from a map and 4 bones.
- [ ] Using it on open ground opens the Size/Difficulty form. Building shows a percentage over the hotbar and finishes with a chat message.
- [ ] A stone collar with 4 lantern posts surrounds a spiral staircase down. The stairs are walkable both ways.
- [ ] Using the map again while standing over the dungeon shows Reset / Remove.
- [ ] Remove puts the land back as it was (check a cave or a build that was underground).
- [ ] Making a second dungeon right next to the first is refused.
- [ ] Large dungeon: does the whole thing build, or are parts missing at the edges? (If so, raise simulation distance.)

## Exploring
- [ ] Floor 1 is stone bricks, floor 2 deepslate, and floor 3 blackstone. Corridors are 3 wide and 4 tall.
- [ ] The first room has a starter chest. Lanterns in room corners, and a few soul lanterns and cobwebs in corridors.
- [ ] The hotbar display shows floor, goal, and time.
- [ ] Mobs appear when you approach rooms and dead ends; deeper floors have tougher mobs.
- [ ] The Key Room has a named Key Keeper and a chest with a glinting Floor Key.
- [ ] The stairs cage won't open without the key ("Locked" message), and opens with it (key used up).
- [ ] The stairs inside the cage lead down into the next floor's first room.
- [ ] Dying sends you back to the start of the last floor you reached. Walking out of the dungeon restores your bed/world spawn.
- [ ] Walls can't be broken in Survival; cobwebs can. A creeper doesn't blow holes in the walls.

## Traps (look for cracked tiles in corridors)
- [ ] Spike trap: dripstone spikes pop up for ~1.5 s, damage + slowness.
- [ ] Arrow trap: arrows from above; they vanish after landing.
- [ ] Flame trap: you catch fire.
- [ ] Poison gas: poison and nausea.
- [ ] Cage trap: bars close the cell, 2-3 mobs appear, bars open once they're dead.
- [ ] Return rune: back to the start of the floor (Hard: the start of the dungeon).
- [ ] Scatter rune: somewhere random on the same floor.
- [ ] Traps don't fire in Creative.

## Mimics and the Minotaur
- [ ] Opening a Mimic chest turns it into a Mimic that chases and bites; its lid chomps. It drops loot.
- [ ] Entering the arena spawns the Minotaur with a title and boss bar.
- [ ] It roars, pauses, then charges. Getting hit knocks you back hard. **Does the charge feel fair?**
- [ ] Charging into a pillar or wall dazes it (stars, message) for 3 s.
- [ ] Below half health it slams the ground when you're close (Hard: two skeletons join).
- [ ] Its model looks right: horns, snout, axe, walking legs, axe arm swings when attacking.
- [ ] Beating it shows "Dungeon cleared!" with your time, a reward chest, and a crying obsidian pad that takes you to the surface.
- [ ] Reset makes the whole dungeon playable again (cages closed, chests refilled, Minotaur back).

## 0.2: themes
- [ ] The map form has a Theme dropdown. Mixed gives each floor a different theme (listed in the chat message and on the Reset/Remove screen).
- [ ] Reaching each floor's first room shows "Floor N: <theme>" with a one-line intro.
- [ ] Crypt: andesite floor, bone block tiles, and skeletons and zombie villagers.
- [ ] Frozen Halls: packed ice walls and floor (slippery), snow hint tiles, soul lanterns, strays. **Is the ice too slippery to fight on?** No flame traps.
- [ ] Jungle Temple: mossy cobblestone, moss tiles, spiders and slimes, and lots of arrow traps.
- [ ] Nether Forge: nether bricks, magma tiles that burn, shroomlights, and blazes and wither skeletons. **Too hard on floor 1?**
- [ ] Chests include the theme's extras and a few Dungeon Coins.

## 0.2: secret walls
- [ ] Some walls have one odd block at eye height. Hitting it (or using it) opens a 3-wide passage with smoke and a sound.
- [ ] Secret vault: sealed 3x3 room with a chest that has more and better loot.
- [ ] Shrine: sealed room with an enchanting table on a pillar. Stepping in heals you fully and gives regeneration, strength, and absorption, once.
- [ ] Hidden shortcut: connects two corridors that are far apart by the maze.
- [ ] Walls without the odd block can't be opened. Reset closes the secret walls again.

## 0.2: merchant and coins
- [ ] Every floor after the first has a named Merchant by the stairs. It can't be hurt or pushed and looks at you.
- [ ] Its trade screen opens and offers food, potions, and gear for Dungeon Coins or emeralds. **Prices fair?**
- [ ] Dungeon mobs drop coins about half the time.
- [ ] Floor Map: used inside the dungeon, shows the distance and direction to the key and the stairs for 60 seconds, then stops. Outside a dungeon it says it only works inside.
- [ ] A dungeon made with 0.1, after updating to 0.2, still plays the same (Classic, no secrets or merchants).
