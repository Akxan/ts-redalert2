# Harness: run the real app headless, without retail files

`$S` = `$WORK/lab`. Everything here lives in `$S/harness`.

    node $S/harness/run.mjs --ws $S/w/<name> --scenario menu --out /path/shot.png

Starts (or reuses) a dev server for that workspace, builds changed assets, opens headless Chrome with the real GPU,
drives the app to the end state of the scenario, prints app errors, saves the picture. A run takes 2 to 5 seconds
after the first one. Exit code 1 = the scenario did not reach its end state (a picture of the failure is saved).
Your edits are picked up on the next run, there is no hot reload. The dev server stays alive between runs (three hours without
use end it) and is replaced by itself when `vite.config.ts` of the workspace changes.
Everybody shares one machine: eight browsers run at a time, a further run waits up to 45 seconds for its turn. Measure with `--perf` when
nobody else is busy; the result tells how many `otherRuns` there were and the `machineLoad`. When it is never quiet, compare
`processorMsPerFrame` instead of `fps`: that is what the `page` and the `graphics` process really used. Under load the same state gave 5 to 12 fps, but 325 to 374 ms
of processor time. Measure before and after in turns, at least twice.

## Scenarios that work right now

Menus and dialogs (`scenarios/menu.mjs`):

| Name | Shows |
|---|---|
| `splash` | start picture while the files are loading |
| `import` | first start: box that asks for the game files |
| `boot-error` | the game files cannot be loaded: error box before there is a menu |
| `menu` | main menu, side buttons in place, menu film (own art, 12 s loop) or painted scene running |
| `options`, `options-sound`, `options-keyboard`, `options-storage` | the four option pages (keyboard: with a command selected) |
| `skirmish`, `skirmish-full` | skirmish lobby as a new player sees it / eight player map with all places taken |
| `map-select` | mode and map lists with preview |
| `bot-upload`, `bot-upload-error` | computer opponents of the player: two uploaded with success message / archive refused |
| `lan-entry`, `lan-waiting`, `lan-invite`, `lan-join`, `lan-join-manual` | LAN page before a room exists / inside an own room / invitation dialog with QR code / join dialog with camera / with text |
| `replays`, `replays-empty`, `keep-replay` | replay list with eleven recordings, first one selected / list of a new player / name for a recording to keep |
| `info-credits`, `credits` | button page, credits text |
| `test-entry`, `test-assets`, `test-mechanics`, `test-scenes` | tester page buttons and their three groups |
| `message-box`, `confirm`, `prompt` | box with one button / two buttons / text input, over the menu |
| `toast` | three short messages on top of the menu |
| `loading`, `loading-soviet`, `loading-mp` | loading screen: Allied at 45 percent, Soviet at 82, eight players with teams and progress |
| `score`, `score-mp` | score screen: skirmish won (Allied art), eight players and lost (Soviet art) |

The interface of a match, without a match behind it: quick and always the same (`scenarios/hud.mjs`):

| Name | Shows |
|---|---|
| `hud`, `hud-soviet` | over a terrain picture, structures tab, one building in work, low power for the Soviets |
| `hud-busy`, `hud-busy-soviet` | vehicles tab with every item state (building, queued, on hold, ready, disabled), three flashing tabs |
| `hud-noradar`, `hud-noradar-soviet` | radar closed, crest on the cover |
| `hud-tooltip`, `hud-tooltip-soviet` | the mouse rests on a build picture / on a button of the command bar, tooltip open |
| `hud-chat` | match over the network, a chat line is being typed (needs the repaired chat, see known problems) |
| `hud-victory`, `hud-defeat` | the match is over |
| `hud-observer` | replay or observer: statistics of three players, clock, playback buttons |
| `pointers` | all mouse pointers of the match, animated, drawn by the app's own `PointerSprite`. For the motion: `--frames 9 --every 85 --sheet x.png` |
| `game-menu`, `game-menu-soviet` | in-match menu, button page |
| `game-menu-options`, `game-menu-sound`, `game-menu-keyboard`, `game-menu-diplo`, `game-menu-quit` | the sub pages of the in-match menu (sound and quit: Soviet) |
| `game-menu-diplo-mp`, `game-menu-connection` | diplomacy page of a network match with chat / waiting for a player whose connection is lost |
| `bug-report` | box with the address for bug reports |

A real match (`scenarios/game.mjs`, person 2):

| Name | Shows |
|---|---|
| `game`, `game-soviet`, `game-snow`, `game-urban` | own base with guards, harvester at work, items in production |
| `game-battle`, `game-battle-snow`, `game-battle-urban` | both armies fight in view, losses are replaced |
| `game-destroy` | structures, vehicles and soldiers are destroyed one after another, again and again; every way a soldier can die |
| `game-bridge` | a column crosses the bridge, the part behind it is blown up; river, beach and town in view |
| `game-nuke`, `game-storm`, `game-iron`, `game-chrono`, `game-paradrop` | the superweapons |
| `game-select`, `game-place` | selected group with health bars and target lines / placing a structure |
| `game-markers` | every mark the app writes into the battlefield at once: health in three colours, ranks, group numbers, freight, passengers, soldiers in a house, repair, planted bomb, mind control, assembly point, first factory, planned way, beacon, ranges, somebody behind a structure |
| `game-menu-live`, `game-diplomacy`, `game-options` | in-match menu over a running match |
| `game-result`, `game-result-lost`, `game-score` | end of a match |
| `game-observer`, `game-replay` | watching computer players / a recorded match in the replay screen |
| `zoo-vehicles`, `zoo-civil`, `zoo-navy`, `zoo-infantry`, `zoo-structures`, `zoo-structures-soviet`, `zoo-structures-damaged` | everything next to each other |
| `zoo-effects`, `zoo-effects-special` | explosions, hits, splashes / time travel, crates and their bonuses, fires, muzzle flashes; all of them repeat |
| `selfcheck-match` | proves the calls of `scenarios/game.mjs`, one line each. Run it after changes to that file or to the app's `game/` |

Does the display leave the simulation alone (`scenarios/replay.mjs`):

| Name | What it does |
|---|---|
| `replay-old` | plays a ten minute match that was recorded with the unchanged app (player and three computer opponents, all fighting) and compares 30 hashes of the complete game state. **Run it after every merge.** It fails when display code takes a random number from the game, changes an object or the order of anything: such a change breaks network matches and the recordings people have |
| `replay` | the whole way of a player: match, quit, score, list of recordings, playback from the list, hashes compared |
| `moment` | the same moment of that match in every workspace, stopped at exactly the same turn: **pictures before and after a change**. A base under attack; other places: `--tick 5480 --cell 44,87`, `--tick 5110 --cell 61,69`, `--tick 1720 --cell 86,43`. With `--frames` or `--perf 5` the match goes on, so a measurement compares the same battle. Add `--weather off --effects high`, both change by themselves otherwise |
| `replay-new` | records the match again, unchanged workspace only. Needed when `replay-old` fails in the unchanged workspace too (rules or tiles of the harness changed) |

Pages with an address of their own (`scenarios/pages.mjs`). They call the classes of a match in their own way, run them after changes to constructors of `WorldView`, `RenderableFactory`, `Renderer`, `Theater`:

| Name | Shows |
|---|---|
| `live`, `live-battle` | live interaction mode before the first viewer / when the armies meet. A stand-in answers for the local program, which is not in the repository |
| `test-vxl`, `test-shp`, `test-sound` | viewers for models, pictures, sounds |
| `test-building`, `test-vehicle`, `test-infantry`, `test-aircraft`, `test-lobby` | one object at a time, lobby form |
| `test-world`, `test-movement`, `test-sandbox`, `test-performance` | map, units under way, map to place things on, benchmark numbers |

All pictures of one file at once: `node $S/harness/run.mjs --ws $S/w/<name> --scenario @menu --keep-going --out '/path/{name}.png'`, the same with `@hud`, `@game`, `@pages`, `@replay`,
and `@all` for everything. The last line tells how many were ok and which ones failed.
The `hud` scenarios leave handles for `--js`, `--eval` and `--script`: `ra2.hud`, `ra2.sidebarModel` (tabs, items, `powerGenerated`, `powerDrained`), `ra2.messageList`, `ra2.gameMenu`, `ra2.pointer`, `ra2.uiScene`, `ra2.gameScreen`.

## Options

| Option | Meaning |
|---|---|
| `--ws <dir>` | workspace to run. `--url http://localhost:4103` uses a server you started yourself |
| `--scenario a,b,c` | one or more; with several, `{name}` in `--out` is replaced (`--out 'shots/{name}.png'`). `@menu`, `@hud`, `@game`, `@pages`, `@replay` = every scenario of that file, `@all` = everything (about ten minutes on a quiet machine). `--keep-going` does not stop at a failure |
| `--size 1280x800` | browser window. The app itself defaults to 1024x768 in a larger window, as for a new player |
| `--fit`, `--res 1280x720`, `--fullscreen` | app fills the window / fixed resolution option / behaves as in full screen |
| `--weather off`, `--effects minimal`, `--filter palette` | picture options of the upgraded app, saved as if the player had chosen them: weather `random off rain storm fog snow sand`, effects `auto minimal low medium high ultra` (auto follows the load of the machine), pixel filter `off palette pixel2 pixel3`. **Fix the first two when you compare pictures or numbers** |
| `--touch` | phone or tablet (coarse pointer), combine with `--size 844x390`, upright: `--size 390x844` |
| `--dpr 2` | device pixel ratio |
| `--out x.png`, `--crop x,y,w,h` | screenshot |
| `--frames 12 --every 80 --sheet x.png [--crop ..] [--cols 6] [--scale 0.5]` | contact sheet over time, for animations |
| `--eval file.js`, `--js 'code'` | run code in the page at the end state (`ra2` = `window.__ra2debug`), prints the result. An expression, a function `(ra2) => ...` or statements with `return` |
| `--script file.mjs` | `export default async ({ page, ctx }) => {}` run in node with the Playwright page at the end state |
| `--perf 5` | JSON: frame intervals, script time and GPU time per frame, processor time per frame of the page and of the graphics process (with `--swiftshader` that one draws every pixel; `--throttle` falsifies the number of the page), slow frames, long tasks, draw calls, triangles, main thread load, layouts per second, heap, console messages per second (muted while measuring). With `--quiet` stdout holds only the JSON |
| `--unlocked` | no 60 Hz limit, to compare raw speed |
| `--throttle 4`, `--swiftshader` | slow CPU / software rendering, to judge old devices |
| `--reduced-motion`, `--ls key=value` | as named; `--ls` can be repeated |
| `--locale en-US` | English string table (own wording) and `en-US.json`, to check the length of English labels |
| `--init file.js` | run a script in the page before the app starts (counters, fixed `Math.random`, traces) |
| `--strict-autoplay` | browser rules for sound and film as for a real first visit, so the app asks for sound permission |
| `--verbose`, `--warnings` | all console output / also warnings |
| `--tick`, `--cell` | moment and place for the scenario `moment` |
| `--mouse x,y`, `--click x,y` | hover or click there (window coordinates) before the picture is taken; several points: `'900,280;900,322'` |
| `--settle 1500` | wait after the end state |
| `--list`, `--status`, `--stop`, `--stop-all` | scenarios / servers / end the server of `--ws` / end all |

## Known app problems the pictures show (not faults of the harness)

In the unchanged app. In the merged state of 17:43 (`w/next`) all scenarios of `@menu`, `@hud`, `@pages` and `@replay` are ok; still open there: the dots of
`live-battle`, the end of a match with computer players only.

- The menu film stands still on its first picture when it is loaded before React's container is in the page (`MenuVideo` relies on `autoplay`). `menu` then prints a note.
- A new player gets credits 0 and unit count 0 in the lobby: `MpDialogSettings.readIni` returns 0 for keys the mode ini does not set.
- `score-mp`: TypeError `getLastGameReport` in the console (`ScoreScreen` calls an undefined `wolService`).
- `keep-replay`: the dialog throws in the unchanged app because `MainMenuRootScreen` hands no `uiScene` to `ReplaySelScreen`. The scenario lends it one and prints a note.
- `hud-chat` fails in the unchanged app: `Messages` does not pass `isComposing` on to `HudChat`, the line never opens.
- `hud-observer`: the statistics panel lies on top of the messages. Computer players are called `@@AI2@@` in recordings.
- `test-lobby` fails in the unchanged app: TypeError `key.startsWith` in `LobbyFormTester`, the page stays empty.
- `test-movement`, `test-sandbox`: buildings are black shapes, the pages do not ask for the building pictures.
- `live-battle`: single dark dots between the ground tiles at zoom 0.75 and 1.5 (picture points fall exactly on tile borders).
- English locale: several home screen buttons are Chinese in the source.
- `game-observer`: a match with computer players only ends in its first tick, although the lobby lets the player watch two of them (`Game.checkGameEndConditions` needs a pair of enemies with a human in it). `startMatch({ observer: true })` lends the app a check without that condition. The statistics show `@@AI2@@` here too (`ReplayStatsOverlay` draws the raw name).
- `game-options`: the option page of the match is taller than its frame, the last group runs over the command bar.
- `game-destroy` prints `computeBoundingSphere(): Computed radius is NaN`: an Apocalypse tank that blows up shoots its cannon at itself, the ground distance is 0 and `Projectile` divides by it. The impact effect gets a height of NaN and is never seen.
- Flames on structures of one cell are cut at the front edge of the cell (depth of the sprite in `Building.createFireObjects`); the flames of the harness stand on their anchor and stay whole.

## lib (for whoever writes assets)

| File | Exports |
|---|---|
| `lib/mix.mjs` | `writeMix(files)`, `readMix(bytes)`, `hashName(name)`. `files`: Map, array of pairs or object `name -> Uint8Array or string` |
| `lib/shp.mjs` | `writeShp(frames, { width, height, compression, crop })`. Frames are `Ind` or `{ w, h, data, x?, y? }`. `crop: false` for art whose reader ignores frame offsets. Frames never share data: the app leaves the first of two equal neighbours empty when they do |
| `lib/pal.mjs` | `Pal`: `ramp(name, [colors], n)`, `idx(name, t)`, `near(color)`, `house(t)` (index 16-31, 1 = bright), `toBytes()`. `palFrom(paints, { extra, bits })` fits a palette to true colour pictures |
| `lib/pcx.mjs` | `writePcx(paint)` 24 bit, `writePcx(ind, pal)` 8 bit. Alpha 0 becomes magenta, which the game reads as transparent |
| `lib/csf.mjs` | `writeCsf({ 'GUI:Ok': '...' }, { language: 100 })` |
| `lib/webm.mjs` | `writeWebm({ width, height, fps, frames })` packs encoded VP8 frames (`assets/ui/_film.mjs` records the menu film with it) |
| `lib/zip.mjs` | `writeZip({ 'bot.ts': 'text or bytes' })`, not compressed |
| `lib/wav.mjs` | `writeWav(samples)`, `writeBag({ name: samples }) -> { idx, bag }`, `tone(seconds, t => value)` |
| `lib/draw.mjs` | `Paint` (RGB surface with alpha and house mask: `rect frame bevel ellipse ring poly line path text blit outline map speckle toInd toPng save`), `Ind`, `contactSheet`, `rng`, `noise2`, `fbm`, `dithered`, `vgrad`, `hgrad`, `bayer` |
| `lib/bytes.mjs` | `ByteWriter` (little endian), handy for vxl, hva, tmp, map packs |
| `lib/tmp.mjs`, `lib/map.mjs` | `writeTmp({ w, h, tiles })` terrain tiles, `writeMap({ size, theater, tiles, overlays, waypoints, sections })` |
| `lib/vxl.mjs`, `lib/hva.mjs` | `writeVxl(sections, { palette })`, `nearestNormal(x, y, z)`, `writeHva(sections)`. Check after changes: `lib/selfcheck-world.mjs`, started like the one below |
| `assets/ui/_kit.mjs` | gunmetal and crimson look of the interface: `steel bevelPlate recess rivet tube glow hazard uiPalette` |
| `assets/ui/_scene.mjs`, `_posters.mjs` | painted battle landscapes (menu backdrop, loading pictures) |
| `assets/ui/_emblem.mjs`, `_flags.mjs` | Allied wings and Soviet star with laurel, country flags |
| `assets/ui/_terrain.mjs` | map previews, bird's eye view |
| `assets/ui/_cameo.mjs` | small vehicles, soldiers, ships, aircraft for the 60x48 pictures (`Pen` paints 4x larger and averages down) |

Paint in RGB, mark team coloured parts with `{ house: true }`, then `paint.toInd(pal)`; indices 0 (transparent) and 16-31 (house) are never picked by accident.
Check after changes to lib: `cd $S/w/<any workspace> && $S/bun/node_modules/.bin/bun $S/harness/lib/selfcheck.mjs`.

## Tools

`node tools/sheet.mjs out.png 0.5 4 a.png b.png ...` small overview of pictures (scale, columns) · `node tools/zoom.mjs in.png x,y,w,h 5 out.png` a part with
large pixels · `tools/preview-*.mjs` contact sheets of the interface art in `shots/` · `tools/check-cameos.mjs` every cameo the rules name exists ·
`tools/match-art.mjs` pictures of the match out of `dist/`, or a whole map, without starting the app ·
`tools/check-match-art.mjs` everything that can appear in a match has its picture or model in all three theaters, with enough frames ·
`tools/shp-shared.mjs`, `tools/shp-size.mjs` problems and sizes of SHP files · `tools/sound-levels.mjs` silent, clipped or broken sounds.

## Asset modules

`assets/ui/*.mjs` (person 1) and `assets/game/*.mjs` (person 2): `export default async function build(ctx)`.

- `ctx.add('anims.mix', 'fire01.shp', bytes)` puts a file into a mix of `dist/game-res/v2/`. Any mix name of `src/engine/resourceConfigs.ts` works.
- `ctx.addCdn('maps/mp03t4.map', bytes)` writes a plain file, served as `/cdn/maps/mp03t4.map`.
- Maps the app asks for by a fixed name are listed in `dist.mjs` (`2_reconcile.map` of the live page is `mp03t4.map`).
- `ctx.gamedata('inimix-art.ini')` text of an extracted ini, `ctx.repoFile('public/ini.mix')` bytes of a repo file.
- Modules run in parallel workers and are cached; one is rebuilt when it, a relative import or a file in `export const deps = ['...']` changes. A module that throws keeps its last good output, so nobody else is blocked.
- Files starting with `_` are helpers. Game modules are merged last, so they can replace a file of a ui module (for example my stand-in `shroud.shp` in `ui.mix`).
- `node build.mjs` builds and lists the mixes, `--force` rebuilds, `--only game/voxels` builds one module. `run.mjs` builds changed modules by itself.
- A scenario file with `export const assets = 'ui'` (menu.mjs, hud.mjs) only waits for `assets/ui`; changed game modules are built by the next run of a match scenario.

## Scenario files

`scenarios/*.mjs`: `export const assets = 'ui'` (optional, see above) and `export default { name: { about, run: async ({ page, ctx }) => { ... }, size?, ls?, touch?, timeout? } }`. A scenario throws when it does not get to its end state.
`ctx.open({ hash, query })`, `ctx.run('menu')` (run another scenario first), `ctx.ra2((ra2, arg) => ..., arg)` (code in the page with `window.__ra2debug`), `ctx.waitFor((ra2, arg) => bool, arg, 'what')`, `ctx.sleep(ms)`, `ctx.shot(file)`, `ctx.opts`.
Reusable steps: `scenarios/menu.mjs` exports `home settled through visible dialog onScreen press skirmish mapSelect lanWaiting replays atRest steady backdrop Screen`, `scenarios/hud.mjs` exports `hud({ page, ctx }, { side, state, observer, menu, radar, power, messages, online })`, `scenarios/game.mjs` exports `startMatch(ctx, options)`, `tools(page)` and the calls that go with it, see below.

## Setting up a match

    import { startMatch, tools, spawnUnit, order, centerOn, ORDER, COUNTRY, MAPS } from '../scenarios/game.mjs';
    export default async ({ page, ctx }) => {
        await startMatch(ctx, { map: MAPS.snow, country: COUNTRY.russia, color: 1, enemy: { countryId: COUNTRY.america, colorId: 2 } });
        await tools(page);                                                     // window.__tools, needed by all calls below
        const tank = await spawnUnit(page, 'vehicle', 'HTNK', 'me', 68, 60, { facing: 90, veteran: 2 });
        await order(page, tank, ORDER.attackMove, { rx: 75, ry: 52 });
        await centerOn(page, 70, 56);
    };

Run it with `--scenario menu --script file.mjs`; frames, sheets and `--perf` work as with every scenario.

| Call | Does |
|---|---|
| `startMatch(ctx, { map, country, color, start, enemy, bots, observer, credits, units, seed })` | skirmish from the real lobby. Bots: `difficulty` 2 stands still (default), 4 builds and attacks |
| `spawnUnit(page, type, name, owner, rx, ry, { facing, veteran, health, ready })` | unit or structure, on the nearest free cell; returns its id. Owner: `'me'`, `'enemy'`, `'civ'`, a name. `type` may be `null`. `ready: false` shows the build-up |
| `army(page, owner, cell, [[name, dx, dy, opts], ...])`, `buildBase(page, owner, 'allied' or 'soviet', rx, ry)` | many at once, places in screen pixels around a cell / a finished base with walls |
| `order(page, ids, ORDER.attackMove, { rx, ry } or { id })`, `select(page, ids, group)`, `queue(page, 'MTNK', 3)`, `garrison(page, owner, cell, 'E1', 5)` | as the player would do it. What the app does not allow is ignored |
| `superweapon(page, 'nuke', cell)`, `effect(page, 'EXPLOLRG', cell)`, `destroy(page, id)` | `'iron' 'storm' 'chrono' 'paradrop' 'paradropAmerican'`: the structure must stand / an animation without consequences / as if shot down |
| `centerOn(page, rx, ry)`, `reveal(page)`, `startCell(page, 0)` | camera, shroud, cells of the four start positions |
| `setSpeed(page, 1)`, `step(page, 100)`, `waitTicks(page, 30)` | 1 = 15 ticks per second, 4 = 60, 0 = stand still / runs 100 ticks at once / waits for them |
| `watchAnims(page)`, `seenAnim(page, 'NUKE', 1)`, `info(page)`, `idsOf(page, owner, name)` | wait until an effect has started / tick, credits, numbers / ids |

In the page `window.__tools` has the same and more: `war` (two armies that never run out), `doom` (destroys a list again and again), `crate`, `clear` (takes trees and houses away),
`px(cell, dx, dy)` (cell under a screen point), `get(id)`, `all()`. Keep in mind: a player without structures has lost, so give `me` a `GACNST` out of view.

Places worth a look. Temperate (`mp03t4.map`): starts 40,91 91,38 86,137 140,87; bay with both shores 50,119; bridge and town 89,88. Snow (`mp15s4.map`): coast 68,49, bridge 89,88.
Urban (`mp33u4.map`): houses at the river 98,95, bridge 89,88.

Art of the match (`assets/game`): `_render.mjs` is a small renderer for solid models with the light, shadow and pixel look of all structures, trees, soldiers; `_kit.mjs`, `_parts.mjs`, `_materials.mjs` hold walls, roofs,
windows, pipes, paint. `_vehicles.mjs` and `_civil.mjs` draw with the same renderer in voxel units. `_blast.mjs` and `_fx2d.mjs` paint fire, smoke, water. `_layout.mjs` and `_maps.mjs` lay out the maps, `_ground.mjs` and `_cells.mjs` paint the ground.
Frame counts and sizes come from the game's own `art.ini` (`_gamedata.mjs`). Effects, vehicles and overlays without a drawing get a plain stand-in from `aa-fallback.mjs`. Structures and soldiers of the campaign that stand
on none of the maps have no picture; `node tools/check-match-art.mjs --all` names them. Everything a match can show is drawn: run that tool after changes to the art or the maps.
