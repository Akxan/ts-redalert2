# New menus: everything before a match fills the whole screen

`L=$WORK/lab`. Read `$L/AGENTS.md` first (places, rules of the shared computer, laws of the code), then this.

## What the player says (24 December)
- "游戏开始前的 菜单 都要做优化 最好重新做 直接适配屏幕全屏": all menus before a match are to be improved, best made anew, directly fitted to the full screen.
- "如果直接做全屏的话 那么游戏中 缩放 就不用按tab加滚轮了， 可以直接用滚轮缩放了": then the plain wheel can zoom in the match (done already, not your job).
Earlier wishes that hold here too: "加载图 做成像素风 精致点，要有设计艺术" (the loading pictures were made anew after that and are liked: `$L/w/menus/public/res/loading/*.png`), "主页各种动画都没有声音 和音乐",
every menu needs a way back to the level above, Esc closes what is open, the web page itself never scrolls, everything smooth on a 120 Hz screen, friendly to old computers, triple-A quality,
no names of authors, no advertising. The player reads Chinese; English and Spanish come later, their texts are up to 60 % longer.

## How it is now
`$L/menus/now/*.png`: every page of today at 1512x860 (`menu`, `skirmish`, `skirmish-full`, `map-select`, `options*`, `lan-*`, `replays`, `score*`, `loading`, `import`, `message-box`, `prompt`, `test-*` ...).
All of them sit in a box of 800x600 pixels in the middle of a black window, with the red button column of the original at its right and letters of 12 pixels. That is what the player does not want to see any more.
Only the loading page fills the window.
Code (look, do not change it in the design phase): `$L/w/menus/src/gui/UiScene.ts` (`menuViewport` 800x600), `src/gui/screen/mainMenu/**` (`component/MainMenu.ts` = frame, sprites of the original plus HTML; `MainMenuController.ts`;
`main/HomeScreen.ts`, `lobby/*`, `mapSel/*`, `lan/*`, `online/*`, `replay` list, `score/*`, `infoAndCredits`, `backdrop/*` = the animated pixel battlefield of the home page),
`src/gui/screen/options/*`, `src/gui/component/*` (selects, sliders, dialogs, toasts; React), styles in `public/css/pixel-theme.css`, `pixel-menu.css`, `main-legacy.css`, `loading-screen.css`; texts in `public/res/locale/zh-CN.json`.

## What the new menus have to do
1. **Fill the window at every size**: 1024x768, 1280x720, 1366x768, 1512x860 (the player's own window), 1920x1080, 2560x1440, 3840x2160, 2560x1080 and 3440x1440 (very wide), device pixels 1, 1.5 and 2. No black border, no box in the
   middle, nothing cut off, nothing overlaps, only lists scroll. Letters never below 14 px, 16 to 20 px at 1080 lines, and they grow with the window. Very wide windows get more picture, not longer lines.
2. **One click into real full screen**: a start page ("点击任意处开始" / any key) that also switches sound and music on (browsers allow both only after a click), a setting "开始时进入全屏" (on, remembered), a small button on
   every page. In full screen Esc must go back one page instead of leaving full screen (`navigator.keyboard.lock(['Escape'])` where the browser has it; elsewhere the pages fill the window just the same).
3. **Clear at first sight**: what one does most (遭遇战 against the computer) is the largest target. Title, place in the hierarchy, a way back at the same place on every page. Works with mouse, with the keyboard alone (arrows, Enter, Esc, Tab) and with touch.
   Targets at least 40 px high. States that one can see: hover, focus, pressed, chosen, not available (and why).
4. **Alive**: a full-screen picture with depth and motion, transitions of 150 to 300 ms that never make the player wait, light that reacts to the pointer in a restrained way, a sound for every step (keys of `SoundKey.GUI*` and the pixel sounds of `src/engine/vfx/sound`).
5. **Cheap**: an idle menu page costs less than 2 ms of processor time per frame on this computer; animated pictures at a fixed small inner resolution with a capped rate; no blur filters over the whole screen, no layout per frame; quality level Minimal shows a still picture. Everything loads in less than 300 KB per page of new pictures.
6. **Complete**: every function of today's pages stays. The match settings in particular: up to 8 players with name or strength of the computer, country with flag, colour, start position, team; game speed, credits, units; short game, crates, super weapons, bridges can be destroyed,
   several engineers, dogs, trees burn, base rebuild, build off allies; preview of the map with start positions; search and filter for 170 maps with their previews, number of players, kind of match, own maps.
   Options: general, graphics (with the live preview), sound (volumes, music list), keyboard (all commands), storage (files). LAN: host, join by code, waiting room with chat. Online: name, list of rooms, create, join by link, waiting room, delay. Replays: list, details, play, keep, export, import, delete.
7. **One hand**: it must look as if one art director had made the whole game: loading pictures, menus, HUD of the match (`$L/menus/now/hud*.png`) belong together. Allied blue, Soviet red and neutral steel as themes where a side is known.
8. All art is made by ourselves: painted by code (canvas, SVG, CSS, python with PIL) or taken from what the game already has. Nothing is downloaded. No letters or logos of the original publisher. The fonts are the ones in `public/res/fonts` ("Fira Sans Condensed" for Latin letters,
   `field-console*` for the pixel look) and the Chinese font of the system.

## Tool for design studies
`node $L/menus/shoot.mjs PAGE.html OUT_DIR --sizes 1280x720,1512x860,1920x1080,2560x1080,1024x768 --at '#home,#lobby'` draws a plain page at these sizes (8 seconds for four pictures) and puts them on `OUT_DIR/sheet.png`; it says when something is larger than the window.
Start it with `perl -e 'alarm 110; exec @ARGV' taskpolicy -c utility nice node ...`. Look at every sheet with the Read tool, and at single pictures in full size: a thumbnail hides bad letters.
