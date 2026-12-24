# 战区 (THEATRE OF WAR)

## 1. The idea

The menu is the war itself: a relief map of the real world in pixel art fills the window, half of it in daylight, half in the night with the lights of its cities, and the camera never leaves it.
Every choice is a place on this map. The main menu points at the last battlefield, a country lights up in the colour of its side, a battlefield is a point the camera flies to, the people in a waiting room are flags at home in their countries, and after a victory day breaks over the country that was won.
Everything that is not the map is quiet: one kind of dark plate, one line, one amber colour for "this is chosen" and "press here", and one ruler at the foot which measures longitude here and progress on the loading page.

## 2. How a page is laid out

All sizes hang on the letter size of the page, `rem = clamp(14px, min(1.8vh, 1.34vw), 64px)`.

| window | rem | 1 map pixel (`--px`) | picture inside |
| --- | --- | --- | --- |
| 1024 x 768 | 14 | 2 px | 512 x 384 |
| 1280 x 720 | 14 | 2 px | 640 x 360 |
| 1512 x 860 | 15.5 | 2 px | 756 x 430 |
| 1920 x 1080 | 19.4 | 2 px | 960 x 540 |
| 2560 x 1080 | 19.4 | 2 px | 1280 x 540 |
| 3440 x 1440 | 25.9 | 3 px | 1147 x 480 |
| 3840 x 2160 | 38.9 | 5 px | 768 x 432 |

`--px = max(2, round(height / 480))` is also the thickness of every line and the grid of all icons and large letters.

Five fixed lines hold every page:

- **Left and right edge** `--edge = clamp(1.75rem, 3.6vw, 3.4rem)`. Title, menu, plates, ruler and tip all begin on it. Only the amber mark of the chosen entry hangs outside, 8 map pixels to the left.
- **Head** 0 to `6.1rem` (5.4 below 760 lines): way back, title, and at the right sound and full screen. Way back and title never move, on no page.
- **Work** from the head to `5.5rem` above the lower edge (5.4 below 760 lines): left column `clamp(41rem, 54vw, 58rem)`, a gap of 2rem, right column up to the right edge; plates in it are at most 30rem wide and stand on the right edge.
- **Primary button** always the last thing in the right column: same lower right corner and same height on lobby, map choice, waiting room and score. It takes the whole column (30rem), shares it with one quiet button where there is a second action (map choice, waiting room), and is 22rem wide on the score page.
- **Foot** 4.6rem: ruler, coordinates of what is chosen, tip at the left, keys at the right.

How it behaves:

- 4:3 (1024 x 768): the left column keeps 41rem, the gap is 1.4rem, table cells lose padding, the photo shrinks with its column, the map keeps the free place above it. Nothing is hidden except the word for the arrow keys.
- 16:9 and 16:10: as drawn. Lower than 712 lines (a browser window on a small laptop that is not full screen) the table of the players scrolls like a list, everything else keeps its size.
- 21:9 and 32:9: columns stop at 58rem and 30rem, the options at 96rem, the result at 66rem. All further width is map, which is why the camera takes its centre from the free part of the window (`openSpot()`) and not from the window.
- English and Spanish may be 60 % longer: table heads, menu entries and buttons have that room; the words beside the lamps may take two lines inside their 40 px; the name of a country in the table ends in three dots only as the very last help.
- Only lists scroll (maps, music, keys, files, chat), and they show it with their own bar: a line with a lamp, 14 px wide to the touch.

## 3. The numbers (all are custom properties in `css/theatre.css`)

**Colours**

| name | value | use |
| --- | --- | --- |
| `--plate` | `rgba(10,18,38,.9)` | every plate; the map shimmers through by a tenth |
| `--cell` / `--cell2` | `#121f3d` / `#1b2d54` | select, button / the same under the pointer |
| field | `#0b152c` | what can be written in |
| chosen row | `#223867` | list row, with a 2 map pixel amber edge |
| `--line` / `--line2` | `#3a5078` / `#213254` | ruler, frames of lamps / hairline between rows |
| `--text` / `--dim` / `--bright` | `#bccbe1` / `#869ab9` / `#f4f7fc` | text 11:1, side information 6.4:1, what matters 17:1 on the plate |
| not available | `#6b7f9f` on `rgba(18,31,61,.62)`, 4:1 | never the only sign: the foot says why |
| `--amber` / `--amber2` / `--amber3` | `#f5b548` / `#ffdc93` / `#6b4718` | chosen and primary / numbers that count / pressed |
| `--blue` / `--red` | `#5fa8f0` / `#f0604a` | Allied and Soviet: own row, own numbers, country on the map |
| `--green` | `#7bd873` | ready |

The theme is one property: `--side` is blue, red or `#8fa3bf` (neutral). It colours the row of the player (24 % in the cell) and the lit country, never buttons or lines. Amber stays amber on both sides.

**Letters**: Fira Sans Condensed 500 and 700 and the Chinese font of the system (600 in the css is answered by the 700 file). No pixel font: large words are drawn from the same fonts onto the map grid (4 x finer, threshold .46, five to six tones from light above to warm below, a dark edge), exactly as on the loading page. Below 28 map pixels they are taken from weight 500 with threshold .42, so that 遭, 警 and 戴 stay open.

| step | size | at 860 / 1080 | use |
| --- | --- | --- | --- |
| victory | 7.6rem | 118 / 148 | one word on the score page |
| name | 6.4rem | 99 / 124 | start page |
| first entry | 4.7rem | 73 / 91 | 遭遇战 on the main menu |
| title | 2.7rem | 42 / 52 | title of a page, room number 2.1rem |
| entry | 1.6rem, 600 | 25 / 31 | menu, numbers of the score, amber button (700, +.06em) |
| strong | 1.32rem, 600 | 20 / 26 | name of a map, value of a slider, tabs of the options, title of a question |
| list | 1.12rem, 600 | 17 / 22 | names in lists, heads of a sheet |
| text | 1rem, 500 | 15.5 / 19.4 | everything else |
| smallest | `max(14px, .92rem)` | 14.3 / 18 | keys, version, numbers of the ruler |

There are no other sizes; whatever is new takes one of these.

**Spacing**: 3 px between cells of one row and between rows of the table; .7rem inside a control; 1rem between plates; 1.1 to 1.6rem inside a plate; 2rem between columns. Nothing else.

**Plate**: colour `--plate`, one line of 1 map pixel on its upper edge, the first 3.4rem of it amber, the rest `--line`. No frame, no corners, no shadow, never a plate in a plate. Only pictures have a frame (1 map pixel `#6d83a8`, 1 map pixel dark, inside the picture).

**Primary button**: height `max(52px, 4rem)`, width of its column, amber with a light upper and a brown lower line, corners cut by one map pixel; under the pointer `#ffc862` and the arrow moves 3 map pixels; pressed: dark upper line, text one map pixel lower; focus: light inner frame 1.5 map pixels; not available: `#1b2947` with text `#7f8fab`.

**Button, select, row of a table**: height `--row = max(40px, 2.86rem)`, no frame. Select: arrow at the right; open: amber lower line, the list hangs 3 px below it (above it when there is no room), rows `max(40px, 2.7rem)`, chosen row with amber edge, taken colours and places dimmed but still selectable (they swap).
**Lamp (check box)**: square 1.32rem, off: frame `--line`; on: amber with a dark tick; the whole word is the target, 40 px high.
**Slider**: a small ruler: one tick per step, amber up to the value, thumb 4 map pixels x 1.25rem, value in `--amber2` at the right. Arrows change by one step, page keys by five.
**Tabs of a page** stand in a column of 12.5rem at the left (options); tabs of a list are words with an amber line below (kinds of match).
**List row**: `max(48px, 3.36rem)` with a small picture of 96 x 54; the list snaps to whole rows.
**Focus**: 2 px amber frame, only for the keyboard.

## 4. What moves and what is heard

| action | picture | sound |
| --- | --- | --- |
| pointer or focus on something | colour changes in 160 ms | short tick (`UiBlips` hover), at most every 70 ms |
| other entry of the main menu | mark jumps, the line runs to the new place in 260 ms, the camera leans over in 620 ms | the same tick |
| into a page | old page gone in 110 ms, lines of the plates draw in 260 ms, contents slide in by 8 map pixels in 220 ms; the camera flies on behind them, 720 ms and up | `GUIMainButtonSound`, then `GUIMoveInSound` |
| back (Esc, arrow at the left) | the same, camera flies back | `UiBlips` back, `GUIMoveOutSound` |
| tab, filter | contents change at once, line grows in 160 ms | `GUITabSound` |
| select opens / closes | 120 ms, 4 px | `GUIComboOpenSound` / `GUIComboCloseSound` |
| lamp | at once | `GUICheckboxSound` |
| slider | thumb follows the pointer | one tick per step, at most every 35 ms |
| country in the open list | camera flies there in 520 ms, the country lights up in 260 ms, name and special weapon stand beside it; closing the list flies back | tick |
| other map | camera flies in 620 ms, photo and card change at once | tick |
| something that is not possible | nothing moves, the foot says why | `UiBlips` error |
| question, notice | 140 ms | `GUIOpenSound` / `GUICloseSound` |
| first click | night becomes morning in 1.3 s | low hit and rise, music starts |
| start of the match | head and page fade in 200 ms, only the ruler stays and fills from left to right: it is the progress bar of the loading page (shown in the study) | `GUIMainButtonSound`, low hit |
| victory / defeat | the sun comes up in 2.6 s / goes down | music `凯旋` / `陷落`, one tick per finished bar |

**Flights.** The camera starts softly and arrives softly (`3t² - 2t³`). A long way is flown higher up and takes up to 1.6 times as long: main menu to 遭遇战 0.9 s, from there to Cuba 0.8 s. When something new is chosen on the way, the new flight begins with the speed the camera has, so nothing jerks, however fast somebody runs through a list. The page can be used from its first moment, nobody ever waits for the camera.

The restrained light: on start page and main menu the camera leans up to 0.6 % of the width towards the pointer. Nothing else follows the pointer.
`prefers-reduced-motion` and the setting 画质 最低: all times 1 ms, the camera jumps, clouds, ships and planes stand still (the study does this for `prefers-reduced-motion`).

## 5. The map

- Data 110 KB, no other picture: coasts and nine countries as outlines (Natural Earth 1:110m, public domain), four small grey pictures in the Mercator square (height, moisture, city lights, sea floor), made by `tools/build_world.py` in 7 s. Mountains, deserts, lakes, islands and cities are written there by hand with their real places.
- Borders are never drawn. Only the nine countries that can be played light up; 苏俄 has the outline of 1950 to 1990. This avoids every quarrel about a border.
- WebGL2 at the small inner size of the table above, in three steps: **ground** (relief under an angle, 14 steps along the view, writes "material + step of light"), **tidy** (single pixels disappear, coasts get their line), **light** (sun, night, lamp, clouds and their shadows, city lights, graticule, lit country). Ground and tidy only run while the camera moves. The last step picks one of 16 materials x 16 steps of light from a painted table (`PAINT` in `js/world.js`, five keys per material, violet at dusk), so the picture lives from 256 colours. Clouds are laid over it in three steps of cover, the lamp in eight, the lit country in one tint: nowhere is there a smooth gradient.
- Fronts, convoys with escort, planes with their shadow, rings, the leading line and flags are drawn in 2D on the same grid. Lines that do not move are kept in a picture and only drawn again when the camera moves.
- Where the camera stands. `span` is the part of the Mercator square (360 degrees) that fits into the height of the window, so the window shows `360 x span x width / height` degrees of longitude at its centre; "centre" is the point of the window where the place lies.

| page | looks at (lon, lat) | span | tilt | centre | light |
| --- | --- | --- | --- | --- | --- |
| start | 18, 41 | .335 | 40 | 60 %, 50 % | night, city lights |
| main menu | 6 + (lon of the place - 14) / 10, at most 6 to each side; 41.5 + (lat of the place - 45) x .08 | .272 | 36 | 60 % (4:3: 64 %), 50 % | sun at 66, -13: day in the east, night in the west; dark towards the left for the words |
| 遭遇战, 选择地图 | the battlefield | .125 | 38 | middle of the free part | night, warm lamp on the place: radius .62 of the free height, at least .2 and at most .32 of the window |
| country in the open list | middle of the country | its own `view` in `js/data.js`, wider when the free part is low | 34 | middle of the free part | lamp at half, country in the colour of its side |
| waiting room | 14, 44 | window height / (free width x 1.44), .5 to 1.6 | 20 | middle of the free part | night, wide soft lamp |
| options | 20, 40 | .3 | 38 | 55 %, 50 % | night |
| victory | 2.4, 47.6 (the country that was won) | .105 | 42 | 80 %, 40 % | sun from 108, 6 to 74, 2 in 2.6 s, country lit by .8 |
| match begins | stays | to .07 in 2.6 s | stays | stays | stays |

- Clock: 15 pictures a second at rest, 60 while the camera flies, none in a hidden window, one single picture with quality Minimal.
- Without WebGL2 the plates stand on `#050a18`; better: one ready picture per page (about 90 KB each as WebP) from the same program.
- Work of the graphics card, counted: at rest about 16 texture reads per inner pixel 15 times a second (a 756 x 430 picture: 80 million a second, nothing for any card). While the camera flies about 50 to 65 reads more per inner pixel (counted on the real height picture for main menu, lobby, victory and the Himalaya), 60 times a second, for 0.6 to 1.4 s (2.6 s when a match begins). It would be 205 to 240 without the short cut in the march: one look tells the highest possible peak of a place, and most of the world lies under the ray. On weak cards (quality 低) fly with 30 pictures a second: half of that. A new picture is only ordered when the card has finished the last one (`busy` in `js/world.js`), and flights keep real time: a slow card shows fewer pictures, never slower ones.
- Work of the processor and size of the files: see the end of this section.

COST

## 6. The other pages of today in this system

"Work" = left column, "side" = right column with the primary button at its foot.

| page | how it is laid out |
| --- | --- |
| loading, match alone | already made; the ruler and the tip stand on the same lines as here, so only the map changes into the painting |
| loading, several players | the same; players as rows of the table (flag, name, small ruler with their progress) |
| 局域网联机, entrance | work: three large entries as on the main menu (创建房间, 加入房间, 手动输入) with the own name in a field above; side: free map with the own flag |
| join a room by code | side: field for the number in title size and 加入 as primary; work: rooms found in the net as list rows (name, map, players, delay) |
| join by hand | work: two steps, one plate each: field with the text of the other side, own answer with 复制文本; side: what happens now, as lines of the chat |
| invite | question of 34rem over the waiting room: number, code picture, 复制文本 |
| 联机, connect and name | question of 34rem over the map: address, name, 连接 |
| 联机, list of rooms | exactly the page 选择地图: search and filters above, rooms as rows (map picture, name, kind, places, delay), side: photo, card, 加入房间; 创建房间 beside it |
| 联机, create a room / password | question of 34rem with two fields |
| quick game, custom game | quick game: page 遭遇战 with only the own row and the kinds of match; custom game: list of rooms |
| ladder, rules of the ladder | list rows with rank as large number, the rules as text in the side column |
| login, new account | question of 34rem with two or three fields, 登录 as primary |
| 录像回放 | page 选择地图: list with date, map, players, length, result; side: photo with the start places, card, 播放; 改名, 删除, 导出 as quiet buttons beside it |
| 录像回放, empty | the same page, one sentence in the middle of the list: 还没有录像，打完一局会自动保存 |
| keep a replay | question of 34rem with the name in a field |
| 直播互动 | page 遭遇战: work: red and blue side as two tables (gift, unit, number), rules below; side: photo, card, 开始 |
| MOD | page 选择地图 with the picture of the mod instead of the photo |
| score of several players, defeat | page 胜利: up to eight rows, the table grows upwards; at a defeat the sun goes down and the country lights up red |
| 选项: 常规, 声音, 键盘, 存储 | in the study: the other four tabs of the page 选项 |
| patch notes, about, names of the makers | tab column at the left as in the options (versions), one plate with text of at most 40rem |
| 底层测试入口, assets, mechanics, scenes | tab column at the left (group), list rows in the plate, chosen thing at the right |
| import of the game files | page 开始: name above, below it the two ways as large entries, field for the file; the ruler is the progress bar |
| no graphics, broken files (boot error) | start page without a map: name, one sentence what is wrong, one what helps, 重试 as primary, technical text in a list that scrolls |
| upload of a computer player, its error | question of 34rem: file, what was found, 使用; error: the line with the mistake in red above the buttons |
| report of a fault | question of 40rem: large field, lamp 附上记录, 发送 |
| message, yes or no, question with a field | question of 34rem in the middle, the map darkens to a third, first button is the safe one, Esc closes it |
| short notice | one line above the foot, amber edge, 2.2 s |
| tip at the pointer | does not exist in the menus: the foot says it, always at the same place |
| menu in the match | the battle stays visible and darkens to a third; at the left the entries of the main menu (继续, 选项, 外交, 重新开始, 退出) on the same line and in the same sizes, no map; the foot with ruler shows the time of the match |
| options, sound, keys in the match | the same pages as in the menu, over the battle; what cannot be changed now is dim and the foot says why |
| 外交 | page 胜利 without the word: rows with flag, name, side, lamps for alliance and mute; chat in the side column |
| connection | the same rows with delay as number and small ruler |
| 退出 | question with 退出战斗 and 继续战斗, 继续 is chosen |
| signs 胜利 / 失败 in the match | the word in the letters of the score page, 7.6rem, centred on the battle, 2 s, then the score page |
| HUD | not part of this study; when it is touched: `--plate`, one upper line, amber only for "chosen", the same icons |

## 7. What the builder has to watch out for

1. The map is **one** element which lives as long as the menu. Pages are only laid over it and tell it where to look (`view(ms)`). Made anew per page it would flicker and cost 200 ms each time.
2. Compile the three programs without waiting (`KHR_parallel_shader_compile`, as `finish()` does) and show plates and words at once; the map fades in when it is ready.
   All small 2D pictures (letters, flags, photos, ruler, what moves on the map) are asked for with `willReadFrequently: true`, so they live in ordinary memory: words and plates stand at once and never wait for the graphics card, only the map does.
3. Give its graphics context back (`WEBGL_lose_context`) before the battle starts, and make it again afterwards; the battlefield needs the memory. The first picture after it can be the last still.
4. Set the inner size in whole numbers and the element to `inner x --px`, not to 100 %, otherwise pixels get different sizes. With DPR 1.5 one map pixel is 3 device pixels, that is fine; browser zoom of 110 % is not, there `--px` must be rounded to whole device pixels.
5. Draw the large letters again when the font has loaded and when the size of the window changes; they are pictures and need `role="img"` and a name.
6. The chosen map of a match may have no place in the list (own maps): take the place from the name when it is known, otherwise from the first letter in a small table per climate. 170 places are in `js/data.js`.
7. The first click opens the full screen, which changes the size of the window in the middle of the sunrise: lay the page out anew at once, but let the camera fly on from where it is (`resize()` in `js/app.js`). The camera must take the free part of the window as its centre after every change of size; the ring, the line to the photo and the mark on the ruler all stand on the same place then.
8. Focus: after a page change on the thing one most likely wants (main menu: last entry, lobby: 开始游戏, maps: chosen row, waiting room: field of the chat). Esc closes in the order list, question, page, always one step. While a question is open the page behind it is `inert`; afterwards the focus returns to where it was. A page that can be reached from two others (选择地图 from 遭遇战 and from the waiting room) goes back to the one it came from. `keyboard.lock(['Escape'])` only works in full screen.
   Looking is not choosing: moving through the maps shows them, but Esc brings the earlier map back, only 使用地图 (or Enter, or a double click) takes the new one. In a waiting room a map with fewer places than people is refused and the foot says why; a new map is told in the chat.
9. Moving through the open list of countries flies the camera with every step. Let a newer flight take over from where the camera is now and with the speed it has (`glide` does this), never queue them.
10. In the browser the first sound needs a click: that is what the start page is for. Full screen is asked for in the same click, if 开始时进入全屏 is on; when it is refused, go on without a word.
11. Clouds, ships and guns must stand still when the window is hidden, and everything with quality Minimal.
12. The project's own file for Fira Sans Condensed 600 (`public/res/fonts/...tarWSnJuMR0cg.woff2`) is not a font but a saved web page of 1979 bytes. Everything in weight 600 falls back to another font today. Either get the real file or remove its `@font-face`, then the 700 file answers, as in this study.
13. The strongest light on a page is the amber button. When something new is added, first ask whether it may be amber: at most one filled amber surface per page.
14. Tests and pictures without a graphics card (software rendering): one new view of the map costs about 3 s of processor time there, a flight forty times that. Let such runs ask for reduced motion (`prefers-reduced-motion`): the camera jumps and every page needs one view only. `study.rest()` and `study.hold` in `js/app.js` show how a page is stopped for a picture.

## 8. Newer than the first version (for those who began to build at 14:40)

| what | where |
| --- | --- |
| Letter sizes put in order: only .92, 1, 1.12, 1.32, 1.6 and 2.1rem, and the four drawn sizes 2.7, 4.7, 6.4 and 7.6rem | `css/theatre.css`, table in 3 |
| Flights start and end softly, keep their speed when a newer one takes over, and lose only those numbers the newer one touches | `glide`, `tick` in `js/world.js` |
| Relief needs a quarter of the texture reads, the picture is the same to the last pixel | loop in `GROUND`, `js/world.js` |
| No new picture is ordered before the card has finished the last one | `busy` in `js/world.js`, `frame` in `js/app.js` |
| Graphics card asked for only after the page stands; all 2D pictures live in ordinary memory | constructor in `js/world.js`, `willReadFrequently` in all three programs |
| A change of the window size no longer breaks off a flight (full screen on the first click) | `resize` in `js/app.js` |
| Question: page behind it `inert`, safe button first, focus returns | `ask` in `js/app.js` |
| Map choice returns to the page it came from; Esc brings the earlier map back; a map with too few places is refused with the reason | `pages.maps` in `js/app.js` |
| Map choice: points of the battlefields only above the foot | `sketch` in `js/app.js` |
| Waiting room: the whole own row is tinted, not only its cells | `css/theatre.css` |
| Score: the facts stand on the foot of the word 胜利 | `.won` in `css/theatre.css` |
| Windows lower than 712 lines: the table of the players scrolls | end of `css/theatre.css` |
