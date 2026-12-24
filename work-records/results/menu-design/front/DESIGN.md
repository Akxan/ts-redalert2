# FRONT LINE: the battlefield is the menu

**The idea.** Behind every page lies one wide, living picture: a trench, a tank in the mud, a burning city, and the only light comes from that fire. Heavy steel is pushed in from the left like the leaf of a gate and carries the commands; its free rim glows exactly where the fire stands behind it. On every deeper page the camera tilts down until the burning skyline stands on the upper rim of the steel, as if the player looked over a parapet, so the picture stays alive without ever lying under a text.

Open `index.html` from the disk. `#start #home #lobby #maps #options #waiting #score`; groups of the options directly: `#options/game /picture /sound /keys /storage`; an open select for pictures: `#lobby/lobby:0:c`. 开始游戏 leads to the victory page, 联机 and 局域网联机 lead to the waiting room. Names, texts and maps are the real ones; the previews of the maps are painted from name, landscape, water and number of players. `tools/pictures.mjs` takes pictures of any page in any size, `tools/walk.mjs` walks through the study with real keys and clicks and measures the cost of the resting pages.

---

## 1. Grid

One unit for everything, set on `html`: `font-size: clamp(14px, min(1.86vh, 1.34vw), 44px)`.

| window | 1 rem | picture pixel | visible picture | steel of a page |
|---|---|---|---|---|
| 1024x768 | 14 px | 2 px | 512x384 | 1001 px |
| 1280x720 | 14 px | 2 px | 640x360 | 1252 px |
| 1366x768 | 14.3 px | 2 px | 683x384 | 1314 px |
| 1512x860 | 16 px | 2 px | 756x430 | 1472 px |
| 1920x1080 | 20 px | 2 px | 960x540 | 1848 px |
| 2560x1080 | 20 px | 2 px | 1280x540 | 1848 px |
| 2560x1440 | 26.8 px | 3 px | 854x480 | 2464 px |
| 3440x1440 | 26.8 px | 3 px | 1147x480 | 2464 px |
| 3840x2160 | 40 px | 4 px | 960x540 | 3696 px |

* `--edge: clamp(1.25rem, 3.6vw, 3.5rem)` left margin of everything: emblem, commands, way back, first column.
* `--head: clamp(6.75rem, 14.5vh, 8.25rem)` strip with way back, title and tools; the steel of a page begins below it.
* `--plate-w: min(100vw - var(--strip), 92rem)`, `--strip: clamp(.5rem, 2.2vw, 2.5rem)`. The steel never grows beyond 92 rem. Wider windows get more battlefield at the right, not longer lines.
* `--lean` 2 rem (3 rem on the home page): the right edge of the steel leans by this much from top to bottom.
* Inside: padding 1.5rem top, 1.35rem bottom, `--edge` left, `--lean + 1.5rem` right. Columns are 2.25rem apart, the right column is `--side: clamp(18.5rem, 28vw, 26rem)`.
* The same places on every page: way back top left, title beside it, sound and full screen top right, explanation line bottom left, **main action bottom right**.
* A page never scrolls. What is left over in height goes to the map preview (`flex: 1`, at most `.92 * --side` high), to the rows and the preview of the options (rows between `--row` + .75rem and + 1.5rem), to the chat and to lists; only lists scroll.
* The waiting room has one column more than the match page. Below 1240 px its colour column shows the swatch only (3.9rem, the name stays for screen readers), so that names, countries and the state of the players are never cut.
* Room for English and Spanish: names sit in columns with `minmax(0, fr)` and an ellipsis, buttons have no fixed width, the 27rem of the home steel hold "Partida contra el ordenador" at 1.95rem on two lines.

## 2. Numbers (all in `css/menu.css`, `:root`)

**Colours**

| name | value | used for |
|---|---|---|
| `--ink` | `#080b12` | darkest place |
| `--plate` | `#10161f` | steel (painted, tones `#06080e` to `#53636f`) |
| `--well` | `#0a0e15` | fields that take something in |
| `--lift` / `--lift-2` | `#1b2532` / `#26333f` | hover, chosen segment |
| `--line` / `--line-2` | `#243040` / `#3a4a5a` | thin lines, empty boxes |
| `--bone` | `#f4ecdc` | titles, names, chosen things |
| `--text` | `#cfcbc1` | everything that is read (11 : 1 on steel) |
| `--mute` | `#97a4b1` | headings of columns, explanations, times and notes in the chat (7 : 1) |
| `--off` | `#667384` | not available |
| `--ember` | `#ffb84f` | **the only signal colour**: focus, chosen, values |
| `--ember-2` / `--molten` / `--deep` | `#f3790f` / `#c9400a` / `#7d1c06` | depth of the main button and of glowing steel |
| `--allied` / `--soviet` | `#5cabe6` / `#ef5136` | side of the player: own row, lettering of the victory, flag |
| `--ok` / `--bad` | `#8fdc72` / `#ff8a68` | ready / refused, deleting |

**Letters.** `Fira Sans Condensed` 500 and 700 for Latin, then PingFang SC, Hiragino Sans GB, Microsoft YaHei, Noto Sans SC. Nothing below 14 px.

| step | size | weight | at 1512x860 | used for |
|---|---|---|---|---|
| `--f0` | `max(14px, .875rem)` | 500 | 14 px | column headings, times, counts |
| `--f1` | 1 rem | 500 | 16 px | everything one reads |
| `--f2` | 1.25 rem | 700 | 20 px | values of sliders |
| | 1.7 rem | 700 | 27 px | name of the map |
| `--f3` | 1.95 rem | 700 | 31 px | commands of the home page, main button |
| title | 2.75 rem, at least 21 picture pixels | pixel letters | 44 px | title of a page |
| first command | 5.5 rem | pixel letters | 88 px | 遭遇战 |
| result | 8.6 rem | pixel letters | 138 px | 胜利！ |

Pixel letters are the lettering of the loading pictures: the system font drawn four times too large, reduced by coverage, a bright upper edge, five tones from top to bottom, a dark outline (`Draw.letters`). **Only titles**; everything that is read or operated is in smooth letters.

**Spacing.** .3, .6, .9, 1.35, 2.25 rem. Groups are separated by 1.5 rem of air or by one line of 1 px `rgba(120,145,170,.13)`, never by a frame. There is no box inside the steel except the picture of the map.

**Steel** (`Draw.steel`, painted at picture resolution, 95 % opaque). Rim of 9 picture pixels at the open sides, groove behind it, bolts on the rim every 52 pixels, brushed tones from noise. The outermost pixel is a glowing line in seven tones, `#2a1518` to `#ffe6a6`; its brightness follows the distance to the fire (Gauss, 24 % of the width, 30 % of the height). In the morning the same line is cold: `#101a2b` to `#e2f4ff`.

**Controls.** One height: `--row: max(40px, 2.875rem)`; buttons `max(44px, 3.1rem)`; main button 4.75rem. Corners are cut in three steps of one picture pixel (`--cut`).

| | rest | hover | focus | pressed | chosen | not available |
|---|---|---|---|---|---|---|
| command (home) | text | glowing bar .55rem at the window edge, warm light behind it, text white, moves .65rem | the same as hover | moves .3rem, light 60 % | | |
| button | steel `#253243` over `#1d2836`, light upper line | 28 % brighter | ring 1 picture pixel `--ember` inside | 18 % darker, ember text | | `#141b25`, `--off`, reason in the explanation line |
| main button | `#ffc14d`, `#ff9e2b`, `#ef7612` in three bands | 12 % brighter | dark ring and bright ring | 14 % darker | | dull steel, reason stands above it |
| quiet button | text only | ember on 9 % ember | ring | | | `--off` |
| select | text and small arrow (38 %) | 10 % ember behind it, arrow full | 12 % ember, ring | 28 % ember | | text without arrow |
| slider | groove .4rem `#05070b`, filled with ember; steel knob 1.2 x 1.7rem; hit area 1.9rem | knob 25 % brighter | ring around the knob | | | |
| check box | box 1.375rem, empty, `--mute` text; the whole row is the target | ember frame | ring outside | `--ember-2` | filled with ember, dark tick, `--bone` text | |
| segments (2 to 3 choices) | `--well`, `--mute` | white | ring | | `--lift-2`, ember line below, bold | |
| list row | text | 10 % ember | ring | | ember text, warm light from the left | |

**Selects** open one shared list (`.pop`): `#161f2b`, one line `#45576a`, rows of `--row`, at least as wide as its field, below it or above it, at most 70 % of the window, the chosen row marked with an ember bar. Taken colours and places name their owner and swap with him. **Dialogs** are 44rem wide, no frame but one ember line on top, buttons at the lower right, the rest of the window 66 % dark.

## 3. Motion and sound

| action | picture | time | sound of the study | in the game |
|---|---|---|---|---|
| first click or key | shutters: steel of the home page comes from the left | 200 ms | heavy steel, deep push, long room | `GUIMoveInSound`, music fades in over 1.5 s |
| to a page | home steel leaves left, page steel follows from the left, scene darkens, camera tilts down | 280 ms, `cubic-bezier(.2,.8,.2,1)`; camera about 400 ms | steel sliding, then the stop | `GUIMoveInSound` |
| to a deeper page | the new plate slides over the old one | 280 ms | the same | `GUIMoveInSound` |
| back | title gone in 80 ms, plate leaves to the left, camera rises | 280 ms | lighter, reversed | `GUIMoveOutSound` |
| pointer or focus on something | light, see the table above | 120 ms | very soft scrape, no tone | quiet `GUITabSound`, at most every 60 ms |
| button | darker while pressed | at once | struck steel, short | `GUIMainButtonSound` |
| select opens / closes | list drops .5rem | 140 ms | struck steel | `GUIComboOpenSound` / `GUIComboCloseSound` |
| check box | tick appears | at once | latch | `GUICheckboxSound` |
| slider, segment, list row | value follows the finger | at once | notch | `GUITabSound` |
| refused | nothing moves, the reason appears in `--bad` | at once | two dull blows | `ScoldSound` |
| player ready, match begins | main button becomes molten | at once | two bright pieces of steel | existing sound for joining |
| victory | night turns into morning, bars grow one after the other | 800 ms, bars 700 ms with 50 ms between them | | `score` music |
| far gun | flash behind the skyline, thunder 1.1 to 1.6 s later from the same direction | every 7 to 17 s | muffled gun in a large room | quiet `amb*` recording, ambience volume |

Nothing beeps: all sounds of the study are noise and struck metal. In the game use the recordings that are already there.

The pointer moves the camera by at most 4.5 picture pixels to each side and carries a weak warm lamp over the steel (`#lamp`, 34rem, 8 % in the middle). With "reduce motion" or effect quality Minimal: no journeys, no embers, one still picture.

**Keys.** Arrows go to the nearest thing in that direction (`step()`), left and right move a slider, Enter or Space opens and chooses, Enter on a map uses it, Esc closes list, then dialog, then page; on the home page it does nothing. Option + F is full screen. In full screen the page asks for `navigator.keyboard.lock(['Escape'])`, so that Esc goes back one page (holding Esc still leaves the full screen).

## 4. The picture behind it

* `tools/paint.py` paints 14 planes (1344 px wide for everything that crosses the picture) with 8 to 40 colours each, `tools/cut.py` takes tank and obstacles from our own loading pictures, `tools/solid.py` renders soldiers, guns and sandbags as small solids. All of it is lit by one fire at column 836. `art/places.json` holds where each plane belongs.
* One picture pixel is a whole number of device pixels: the smallest `p` for which 1280p covers the width and 560p covers the height. The horizon lies at 56.5 % of the height, the fire at 62 % of the width (74 % in narrow windows, so that the tank stands free beside the steel).
* Planes are plain images that are moved by `transform` in whole device pixels (follow factors: sky .10, smoke .16, city .20 and .28, field .42, tanks .44 to .72, trench 1.40, soldiers 1.46). Between them lie five small canvases in picture resolution: sky (searchlights, tracers, flashes), city (fires), water (glitter), mist (painted once, only moved), front (exhaust, muzzle flash, embers).
* 20 pictures a second, nothing at all while the window is hidden. No layout, no style, no CSS animation in the resting page, no blur and no blend modes.
* `#score` uses the same planes with other colour tables (`tools/dawn.py`): the morning after. In the game the 14 tables can be swapped in code instead of loading the files a second time. The flag on the aerial is that of the player; after a defeat the night picture stays, the word stands in the tones `blood`, no flag; for a draw in `bone`.

**Cost**

COST_TABLE

## 5. Every other page of today

Unless something else is said: title at the top, steel below it, left column = list or form, right column = details, main action bottom right.

| page | in this system |
|---|---|
| splash, loading of the program | start page without the invitation; in its place the ember line of a slider that fills, one line of text below |
| import of the game files | page with three large rows (folder, archive, address), right column explains the chosen one, main action 导入; progress as on the splash |
| boot-error, bug-report | dialog over the start page: what happened, what helps, details in a scrolling field, 复制 quiet, main action 重新加载 |
| info-credits, credits | quiet button beside the version on the home page; page with one scrolling column of 46rem, the picture stays free at the right |
| test-entry, assets, mechanics, scenes | same page as the options: groups at the left, rows at the right; opened from the lower edge of the home page |
| bot-upload, bot-upload-error | dialog over the match page: list of the robots, 选择文件, reason of a failure in `--bad` |
| lan-entry | left: player name and recent rooms as list rows; right: 创建房间 as main action, 加入房间 as steel button above it |
| lan-invite | dialog: QR code on white at the left, connection text with 复制 at the right |
| lan-join, lan-join-manual | dialog in three numbered lines: camera, picture, text; the manual field opens below the third line |
| online rooms | the map page with rooms instead of maps: left filter, middle list (name, map, players, delay), right preview and 加入; 创建房间 as steel button |
| online create, enter code, join by link | dialog with one field and its main action |
| waiting-guest | waiting room; the guest changes only his own row, main action is 准备 / 取消准备 |
| open places in a room | row without colour bar, select 开放 / 关闭 in the first column |
| login, newAccount | dialog of 30rem, fields below each other |
| ladder, ladderRules, quickGame, customGame | table as on the victory page; the rules in the right column |
| modSel, patchNotes | list left, description right, main action 使用 |
| replays, replays-empty | list left (map, players, date, length), right column preview, players and result; main action 播放; 保留 导出 导入 删除 as quiet buttons; the empty list says how a replay comes into being |
| keep-replay, prompt | dialog with one field |
| message-box, confirm | dialog; the safe answer is steel, the other one is the main action, deleting in `--bad` |
| toast | steel strip with an ember line, centred above the lower edge, 2.6 s |
| loading, loading-mp, loading-soviet | the painted loading pictures stay as they are; the steel leaves to the left and the picture fades in below it |
| score-defeat, score-mp | the victory page, see section 4; more than 8 rows cannot happen |
| live (直播互动) | form left (room, platform, gifts), right column shows the state and 开始; the match page gives the rest |
| in-match menu | narrow steel of the home page over the darkened battle: 继续, 选项, 外交, 保存录像, 退出; the battle goes on at the right |
| in-match options, sound, keyboard | the option page over the battle; the preview is left out, because the battle itself is the preview |
| diplo, diplo-mp | the table of players with columns 结盟, 静音, 状态 |
| connection, quit | dialog |
| hud (observer, chat, tooltip, no radar, both sides) | side bar, unit bar and messages take steel, rim, `--cut`, ember for focus and the side colours; no lettering in pixels there |
| hud-victory, hud-defeat | the word in pixel letters as on the victory page, 6 rem, over the battle that goes on; then the victory page slides in |
| pointers | the drawn pointers of the game are used on the menu pages too, there only the arrow; that something can be pressed is shown by its light |

## 6. For the builder

1. **Order of the work:** variables and `Draw.steel` first, then the shell (head, tools, plate, camera), then page by page. The shell must live above the pages (one React root), otherwise the picture starts anew on each page.
2. Repaint the steel only when its size changes. It costs 30 to 90 ms, so do it before the plate moves, not while it moves; pages of the same size may share one canvas picture.
3. `aim()` in `ui.js`: the horizon rises to the upper rim of the steel. If more than 14rem are free at the right the camera stays level, because the picture is seen in full height there.
4. Move planes in whole **device** pixels. Fractions make the pixels swim.
5. The canvases are only written, never read back; from the disk a read would be refused.
6. `visibility` must change at once when a page appears (no transition on the way in), or the first element cannot take the focus.
7. The first click must both unlock the sound and ask for full screen in the same event. If full screen is refused go on without it. Escape can only be locked while the page is in full screen, and in Chromium browsers only; elsewhere Esc leaves the full screen and does nothing more.
8. A main button that is not available stays reachable with the keys (`aria-disabled`, not `disabled`), so that the reason can be read.
9. The real previews of the maps have many shapes: put them into the same field with `object-fit: contain` on `--ink` and take the start numbers from the map. Keep the coloured squares, 1.75rem, with a dark outline.
10. Tiles of the map list are painted when they come into view, 6 ms per picture at most.
11. 巨富 and 抢地盘 have no map in the list used here; the row is shown as not available with a reason. Check this against the lists of the game.
12. On touch there is no hover: the explanation line shows the text of the thing touched last.
13. The home page needs the state of the server for 联机; until it is known, the row is left out and slides in, the rows below it keep their places in the lower part.
