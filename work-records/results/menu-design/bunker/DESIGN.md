# War room

## The idea

The player stands in a command bunker of the cold war, and every page is a thing in that one room: the briefing table is the match against the computer, the map wall the choice of the map, the radio desk every form of online play, the switchboard the options, the film projector the replays, the wall of honour the result. The home page shows the room as a whole, with the open leaf of the blast door as a plain list of commands beside it; a thing lights up when the pointer or the keyboard is on it, and the view glides to it when it is chosen. The pages themselves are calm: three surfaces only (paper, steel, glass), one amber action per page, everything else quieter than the text.

## Measures

One picture pixel `--p` is 1/432 of the window height (2.0 px at 1512x860, 2.5 at 1080, 3.33 at 1440, 5 at 2160). `--u` is the same rounded to whole screen pixels: every line, bevel and shadow is a multiple of it, so frames and picture have the same grain. The page unit is

    rem = clamp(14px, min(100vh / 54, 100vw / 72), 44px)

so 54 rem fill the height and 72 or more the width: whatever is scarcer decides. 14.2 px at 1024x768, 14 at 1280x720, 15.9 at 1512x860, 20 at 1920x1080 and 2560x1080, 26.7 at 1440, 40 at 2160.

| Window | rem | Page width | What changes |
|---|---|---|---|
| 1024x768 (4:3) | 14.2 | 72 rem, margin 1.5 | second media query (`max-aspect-ratio: 3/2`): narrower side column, door leaf 24 rem, facts under the map instead of beside it, map list in one column |
| 1280x720 | 14 | 84 rem, margin 3.7 | controls keep 40 px, the rows move closer |
| 1366x768, 1512x860, 1920x1080, 2560x1440, 3840x2160 (16:9) | 14.2 to 40 | 84 rem, margin about 5.5 | the reference; all in proportion |
| 2560x1080, 3440x1440 (21:9) | 20, 26.7 | 84 rem in the middle | margin 22 rem a side: more of the room, not longer lines |
| wider than 2.4:1 | | 84 rem | the picture is filled by width and loses a little at the top and bottom |

Every page has the same frame. Head 5.4 rem: way back, title, place in the hierarchy, at the right sound and full screen. Foot 5.6 rem: at the left what the thing under the pointer does (or why something is not possible, in amber), at the right the actions with the amber one last. Between them the body, never scrolling; lists scroll in themselves. The way back, the title and the main action are always at the same place.

## Numbers (custom properties in style.css)

- Type: Fira Sans Condensed 500 and 700 for Latin letters and digits, the Chinese system font of the player for the rest. Sizes 0.9 rem but never below 14 px (`--s`: heads of columns, remarks), 1 (text, fields), 1.2 (heads inside a page), 1.3 (commands), 1.45 (main action), 1.55 to 2 (names of maps, room number). Digits in columns are tabular.
- Lettering: titles, main command and result are drawn, not set (`lettering()` in paint.js): the system font at four times the size, a pixel is filled from 46 % coverage, five tones from cream to gold from top to bottom, one bright pixel on every upper edge, one dark pixel around, half a shadow. Never below 17 picture pixels, because thin strokes close below that. Title 21, main command 23, place name 34, result 38.
- Space: window margin `--m` 2.5 rem (1.5 at 4:3), page width `--wide` 84 rem, between blocks 1.5, inside sheets 1 to 1.7, between rows 0.22 (at least 3 px), between label and control 0.6 to 1.
- Controls: height `--h` max(40 px, 2.6 rem), with touch max(46 px, 2.8 rem). Main action 3.9 rem high. Door leaf `--leaf` 27 rem (24 at 4:3), its last 4 rem are the hazard stripe and stay free, main command 7 rem, other commands max(44 px, 3.7 rem).
- Steel ink `#06080c #0c1117 #141b23 #1f2933 #2e3b47`, steel `#485865 #6b7c87 #97a7af #c3cfd1 #edf2ee`, paper `#92845f #b8a983 #cbbd98 #d9ccab #ebe1c6`, pen `#1c232b #514b3c #6f664f`, amber `#ffb42a #ffd98a #a8650f #2a1702`.
- Side: Allied `#5cabe6 #1f4f8c #0f2a4c`, Soviet `#f0644a #8c231a #471210`. The side colours only what is chosen, ticks and bars; amber always means "this is where you are" and "this goes on". Good `#59c06a`, bad `#ef5136`, on paper `#2b6a38` and `#a32a1c`.

| Element | Rest | Pointer | Keyboard | Pressed | Chosen | Not available |
|---|---|---|---|---|---|---|
| Button (steel) | face `#2a3743`, light line above, dark line below, corners cut by one `--u` | face `#3a4b5a` | amber line inside | face darker, bevel turned round, text one `--u` lower | | face `#182027`, text `#6b7c87`, the reason in the foot |
| Main action | amber `#f2a62c`, dark letters, 3.9 rem | `#ffbe4d` | double line dark and cream | `#c9821a` | | olive `#3a3425`, the reason in the foot |
| Button on paper | only a line in `#6f664f` | paper lighter, line dark | double line in the colour of the side | paper darker | | |
| Field, select | well one tone darker than the surface, line below | one tone lighter | line around | list opens in 120 ms | chosen entry amber and bold | 45 % |
| Tick (rules) | 1.55 em box, tick in the colour of the side | paper lighter, line dark | double line | one `--u` lower | | |
| Lever (options) | knob left, well dark | knob brighter | amber line | | knob right, well amber | |
| Slider | rail .56 em, knob 1.1 x 1.7 em, value at the right in digits | knob brighter | line around the knob, left and right change by one step | follows the pointer | | |
| List row | 2.6 to 4.3 rem, no lines, every second row a little lighter | `#2e3b47` | amber line inside | | colour of the side, amber bar at the left | |

Frames: a surface has one light line above, one dark below and a hard shadow of 2 x 3 `--u`. There is never a frame inside a frame; blocks inside a surface are parted by a single line or by space.

## Motion and sound

| What happens | Motion | Sound in the study | Key of the game |
|---|---|---|---|
| Click on the start page | full screen is asked for (300 ms at most, then it goes on anyway), the door slides to the left in 720 ms, the lamps of the hall come on after 260 ms; the list can be used at once | low rumble and a clank | GUIOpenSound |
| From the room to a thing | the view goes to the thing (1.9 times, 300 ms), the near picture is there after 90 ms, the page rises by 1.2 rem | short relay | GUIMainButtonSound |
| Back | the same way round, the leaf of the door comes back in 300 ms | lower relay | GUICloseSound |
| Pointer or keyboard on something | colour in 90 ms, in the room the lamps of the thing in 160 ms | tick, very quiet, at most 20 a second | GUIMoveInSound |
| Button, row, tab | bevel turned round at once | relay | GUITabSound |
| Tick, lever, choice of the side | knob in 90 ms | lever: two short strikes | GUICheckboxSound |
| Select opens, closes | 120 ms, 0.4 rem | paper | GUIComboOpenSound, GUIComboCloseSound |
| Start of a match | a note, then the loading picture | lever | GUIBuildSound |

Nothing makes the player wait: pages take input from the first frame, transitions only cover it. With "reduce motion" all of them are off. Music: menu.mp3 everywhere, victory.mp3 on the result; both fade in 400 ms.

## The pictures and what they cost

The room is a small three-dimensional scene (about 60,000 triangles, with the tanks and soldiers of the game's own model pack) and is drawn offline by a path tracer of 220 lines (`paint/trace.cpp`): white light only, every group of lamps in a layer of its own. "Developing" (`paint/develop.py`, `hall.py`, `near.py`) then chooses colour and strength of each lamp, paints what shines by itself (map wall, dials, scopes) point by point, reduces to 24 to 88 colours chosen by eye distance and removes lone pixels. That is why one drawing gives the dark room, the lit room, the room with one thing lit and both sides without painting twice, and why light, shadow and colour always agree. Everything is made by code in this folder; nothing comes from the original game.

- Size 1036 x 432, shown from the window height; 16:9 sees columns 196 to 964, 4:3 368 to 944, 21:9 nearly all. Nothing one needs lies outside the middle.
- Shown sharply at any size: the canvas holds the picture enlarged by the next whole number without smoothing, the browser takes off the rest (at most one third of a pixel of softness). Whole numbers are used as soon as they are within 4.5 %.
- Lit things are separate transparent pictures with only the pixels that change (3 to 7 KB each) and fade in; no filter, no blending mode.
- Files: home page 49 (room) + 27 (dark room) + 33 (door) + 31 KB (six lit things) = 140 KB, briefing table 58, map glass 10, switches 38, radio 36, honour 51 KB. Allied side 334 KB in all, Soviet side 364 KB, fonts 47 KB, program and lists 78 KB, style 42 KB.
- The idle page draws nothing between two events: the pictures are still, opaque layers. Life comes from the small lamps: three times a second one of 35 (room), 46 (radio) or 9 (switches) goes out or comes back, a rectangle of 2 to 7 picture pixels whose place is read from the scene (`paint/life.py`). No animation runs in between. On the start page the line dims every 1.1 s in five steps. Memory: one layer in window size for the room, one for the near picture, one for the door.
- Measured at 1512x860, drawn by the processor without a graphics card, each page 8 s at rest, per frame at 60 a second: main thread 0.09 ms on `#home`, 0.04 on `#lobby`, 0.14 on `#waiting`, 0.10 on `#start`, of which script and layout together stay below 0.01. The whole browser with all its processes: 0.23, 0.12, 0.25 and 0.21 ms. Memory of the program 1.0 to 1.8 MB, 420 to 1020 nodes.
- Quality "Minimal": same pictures, transitions and lit things off.

## Pages of today that are not in the study

| Page | How it is laid out in this system |
|---|---|
| skirmish with two players | the same sheet; empty places stay as closed rows, so nothing jumps |
| custom campaigns | switch wall layout: list left, picture and text right, "开始" amber |
| bot-upload, bot-upload-error | paper slip over the briefing table: drop field, rules in three lines, result line; an error is the same slip with the reason in red pen and "选择其他文件" |
| lan-entry | radio wall: room plate with a large field for the number at the left, "创建房间" as second block, the name on top |
| lan-join, lan-join-manual | same page, state "正在连接" as line in the log; manual joining opens the slip with the two code fields |
| lan-invite | slip over the radio wall: number large, link, code picture |
| online: name, room list, create, by number, password, delay | radio wall: list of rooms as glass with columns name, map, places, delay (four bars and digits), kind; right the room plate with name and "创建房间"; password in a slip |
| lobby of the server, quick game, custom game, ladder, ladder rules, login, new account | room list layout; ladder as the table of the result page; login and account as slips |
| online waiting room | the study's #waiting; with the server the delay is a column |
| options: sound, keyboard, storage | inside #options of the study, all built |
| replays, replays-empty | #replays of the study; empty: projector dark, one line "还没有录像" and the way to 遭遇战 |
| keep-replay | no page of its own: "保留录像" on the result page puts the star, a second press renames |
| import, game files missing | door closed, slip on it with the two ways as large rows and a bar of progress |
| boot-error, message-box, confirm, prompt | slip: head 1.6 rem, text, at most two buttons, amber only if the answer is harmless |
| toast | paper strip above the foot, 2.2 s |
| bug-report | slip with two fields, the added information behind a line "包含的信息" |
| loading, loading-mp, loading-soviet | as today; this system takes its lettering, picture pixel and colours from there |
| score-mp, defeat, eight players | wall of honour with eight rows of 3.4 rem; after a defeat the spots are off (dark layer), the lettering in steel instead of gold |
| test entry, assets, mechanics, scenes | switchboard layout: groups at the left, switches at the right, no picture of its own |
| 直播互动 | radio wall: left the connection and its state, right the list of gifts and what they send, log below as in the waiting room |
| credits | film projector: the text runs on the bright screen |
| patch notes | glass over the map wall: versions left, text right, at most 60 characters a line |
| mod selection | list left, picture and facts right, as #maps |
| in-game menu, options, sound, keyboard, diplomacy, connection, quit | steel plate of 34 rem in the middle of the darkened battlefield, commands as on the door leaf; options are the panel of #options with the same rail; diplomacy is the roster of the waiting room; quitting is a slip |
| pointers, HUD | unchanged; buttons of the HUD take the same steel, amber and side colours |

## What the builder has to watch out for

- Pictures: two sides times room, dark room, door, five near pictures, map glass, six lit things. Load the side of the player's last country first, near pictures when the home page stands still. Never put them into one sheet: each is only read once.
- `aim()` moves only one transformed layer. Do not animate `left`, `width` or filters, do not blur.
- Lettering is drawn after `document.fonts` is ready and again when window or language changes. English and Spanish: the drawn titles shrink to the free width in steps of one picture pixel (not below 14), long commands may take two lines of 1.1 rem, the leaf grows to 30 rem, heads of columns get a tip instead of a second line.
- Columns of the roster are shared by lobby, waiting room and diplomacy; keep one component. Taken colours and start places change places with the other player instead of being refused.
- "Not possible" is always said in the foot in amber and the main action turns olive; the reason comes from the same function that locks the button.
- The start page needs a real click for sound, full screen and `keyboard.lock(['Escape'])`. If full screen is refused or left with a long press of Esc, everything goes on in the window; Esc then goes back one page as long as the lock is held, otherwise the browser uses it first.
- Focus: arrows go to the nearest thing in that direction (`step()`), lists choose while moving, Enter on the chosen row does the main action, Esc closes list, slip and page in this order. After arriving by keyboard the most likely thing has the focus.
- The font file for weight 600 in the game's font folder (`...SnJuMR0cg.woff2`) is a web page saved under a wrong name, not a font. Use 500 and 700 only, or replace it.
- A preview that was never shown costs 40 to 80 ms of processor time in the study (4 to 5 ms for the small one in the list), therefore the list paints its small ones in slices of 6 ms per frame and the large one waits until the arrow key rests for 45 ms. Keep both rules when the real previews are decoded.
- The previews of maps are painted from name, climate and share of water; in the game the real previews go into the same frames (3:2, reduced to the picture pixel and to 32 colours, so that they keep the look).
- Numbers of maps per kind and the places on the globe are samples; the total of 170 is real. The place of a map has to be added to the map list once (longitude, latitude).

## Files

`index.html` the pages, `style.css` measures, colours and surfaces, `data.js` texts and lists, `paint.js` everything that is a picture (plates, lettering, flags, crests, maps, globe), `app.js` pages, transitions, keyboard, fields, sound. `art/` the pictures of both sides, `shots/` the pictures of the pages, `paint/` the scene, the path tracer and the development. To draw everything again: `WORK=<empty folder> paint/queue.sh`, then `python3 paint/export.py allied,soviet` and `python3 paint/life.py`.

In the study `#replays` is built as well, to show that the system carries on. "Upload", "custom campaign", "live interaction" and "test entry" only say where their layout is written. After "开始游戏" the study goes on to the result, where the game shows its loading picture and the match.
