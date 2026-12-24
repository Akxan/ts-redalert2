# New menus: contract for everybody who builds them

The player's words: **"还有。游戏开始前的 菜单 都要做优化 最好重新做 直接适配屏幕全屏"** (all menus before a match have to be improved, best made anew, and fit the screen directly, full screen);
earlier: "这个加载图 做成像素风 精致点 ，要有设计艺术，现在看着太丑了" (pixel style, refined, with the art of design), "主页各种动画都没有声音", "和音乐", "现在每次推出都是退出到首页 再依次进入" (going back must go back ONE step), "希望 弹出这个的时候 按esc可以关掉".

## 1. The design is decided: **战区 (Theatre of war)**
Study: `lab/results/menu-design/theatre/` (`index.html` with `js/`, `css/`, and above all `DESIGN.md`: layout, numbers, colours, letters, motion, sounds, map, every page). It is binding: the finished game must look like the pictures in `theatre/shots/`, at every window size.
When `lab/results/menu-design/VERDICT.md` exists, its criticism of the theatre design is to be cured in the real one too.
The study is plain HTML; the game is TypeScript + React 19 + own scene objects. Take over its code where it is good (map, title letters, sounds of the controls), as clean TypeScript in the style of the game.

## 2. How it is built today
`src/gui/UiScene.ts` gives the menus a box of 800 x 600 (`menuViewport`), used only by `screen/mainMenu/MainMenuRootScreen.ts`. `component/MainMenu.ts` draws the frame with pictures (sidebar with buttons, status bar, picture on the left); `MainMenuController.ts` drives it (push, pop, sidebar buttons, title, preview, version, content component).
Each page is a screen class (`SkirmishScreen`, `MapSelScreen`, `LanSetupScreen`, `OnlineScreen`, `LobbyScreen`, `QuickGameScreen`, `CustomGameScreen`, `LoginScreen`, `ReplaySelScreen`, `ModSelScreen`, `ScoreScreen`, options, patch notes, credits …) with React forms inside a fixed box.
Some pages also appear inside a match (options, sound, keyboard, diplomacy): they get the new parts as well and must work in both places.

## 3. The new base (first stage; three groups at once, workspaces cloned from `lab/w/shell`, branch of the same name)
**frame** (`lab/w/shell-frame`), owns `src/gui/shell/*.ts(x)`, `UiScene`, `MainMenuRootScreen`, `MainMenuController`:
- `MenuShell` takes the place of `MainMenu` and offers the same methods (`setContentComponent, setButtons, showButtons, hideButtons, isSidebarCollapsed, onSidebarToggle, setSidebarTitle, toggleSidebarPreview, setSidebarPreview, getSidebarPreviewSize, toggleVideo, showVersion, hideVersion, setSidebarMpContent, setViewport`), so that a page which is not converted yet still works in a plain plate. It fills the whole window, sizes by `rem` as in DESIGN.md section 2.
- New for converted pages: `controller.setPage(page: MenuPage)`:
```ts
export interface MenuPage {
    title: string;
    /** Left column (work) and right column (side); `wide` uses both. */
    work?: ReactNode; side?: ReactNode; wide?: ReactNode;
    /** The amber button at the foot of the right column. */
    primary?: { label: string; disabled?: boolean; why?: string; onClick(): void };
    /** What the map behind shows. */
    view?: MapView;
    /** Tip or reason in the foot; keys at the right. */
    tip?: string; keys?: readonly { key: string; label: string }[];
    /** Word beside the arrow at the left. Without it there is no way back. */
    back?: { label: string; onClick(): void };
}
```
- Head, foot with ruler, transitions, sounds of the frame, keyboard (arrows, Enter, Esc = one step back, Tab), focus, gamepad if cheap, small windows, right behaviour when the window changes, nothing scrolls but lists.
- Start page: one click or key = sound, music and full screen (`src/gui/FullScreen.ts`; Escape stays usable by `navigator.keyboard.lock(['Escape'])` where it exists); setting "开始时进入全屏" (on), and a small button for full screen and sound on every page. If the browser refuses, the menu simply fills the window. Coming back from a match does not show the start page again.
**parts** (`lab/w/shell-parts`), owns `src/gui/shell/parts/*` and `public/css/theatre.css` (replaces what `pixel-menu.css` did for menus; the display inside a match keeps its own):
`Plate, PixelTitle, PrimaryButton, Button, IconButton, Select, Lamp (check box), Slider, Field, Tabs, Words (tabs of a list), List + ListRow, Table + Row, MapPhoto (picture of a map with start flags, ore, water), NationFlag, ColourChip, Chat, Question (dialog, also the general message box of the game), Notice, KeyHint, ProgressRuler, FileRow, StatBar`,
each as a React component with typed props, keyboard, sounds, focus, disabled with a reason, long words, all states; one page `#/tests/parts` that shows them all in every state.
**world** (`lab/w/shell-world`), owns `src/gui/shell/world/*`: the living map as in the study:
```ts
export interface MapView { lon: number; lat: number; /** degrees of longitude in the free part of the window */ width: number; daylight?: 'half' | 'night' | 'morning' | 'dusk' }
export interface WorldMap {
    readonly element: HTMLElement;
    flyTo(view: MapView, ms?: number): void;
    /** The part of the window that is not covered by plates, in css pixels. */
    setFreePart(rect?: { x: number; y: number; width: number; height: number }): void;
    light(nations: readonly { id: NationId; side: 'allied' | 'soviet' | 'neutral' }[]): void;
    ring(place?: { lon: number; lat: number }, label?: { title: string; text?: string }): void;
    lead(from?: { x: number; y: number }): void;
    flags(list: readonly { lon: number; lat: number; nation: NationId; colour?: string; name?: string }[]): void;
    setDaylight(kind: MapView['daylight'], ms?: number): void;
    setQuality(level: EffectsQuality): void; pause(isPaused: boolean): void; resize(): void; dispose(): void;
}
```
plus the place of every battlefield on the globe (all maps the game knows, a believable place for each by its name and kind of land), the shader kept cheap (15 pictures a second at rest, none when hidden, one still picture on Minimal, no WebGL2: still picture or plain colour), its WebGL context released before a match starts and made again afterwards (browsers allow only few, and the match needs the card), data files small and self made (`theatre/tools/build_world.py` goes to `scripts/menu/`).
**First commit within twenty minutes: the interfaces with simple versions behind them**, so that the others can call them; look into each other's workspaces, do not write there. Then a joiner makes `lab/w/shell` out of the three.

## 4. The pages (second stage; five groups at once, workspaces cloned from the joined `lab/w/shell`)
| Group | Workspace | Pages |
|---|---|---|
| **home** | `lab/w/menu-home` | main menu, start page, test entrance and its list, credits and information, patch notes, login / new name, mods, streaming entry, own files import (`own.html`), language |
| **skirmish** | `lab/w/menu-skirmish` | lobby of a match alone, choice of a map (search, filters, kinds of match, own map file, all maps with photo), the forms shared with lobbies online |
| **online** | `lab/w/menu-online` | LAN (create, join by code, by hand, invite), online (address, name, list of rooms, create, password), waiting room with chat, quick game, custom game, ladder and rules |
| **options** | `lab/w/menu-options` | options: game, picture, sound (with list of music), keyboard, storage; choice of recordings; the same pages inside a match, diplomacy and match menu with the new parts |
| **passage** | `lab/w/menu-passage` | loading pages (alone, several players), result after a match (victory, defeat, recording), dialogs and notices everywhere, the way out of a match back to the menu, errors that a player can meet |
Every page: at 1024x768, 1280x720, 1512x860, 1920x1080, 2560x1080 and 3840x2160; Chinese and English (Spanish texts come at the very end); mouse only and keyboard only; Esc goes back exactly one step and closes what is open first; nothing is lost that the page could do before (list the functions of the old page first, tick them off afterwards).
No file of another group is changed; wishes to the base go to `lab/results/menus/wishes.md` and are done by the joiner if small.
Behaviour that must stay: options are kept, last lobby settings are kept, a click on another map keeps the players, music and its rules, sounds of the originals when they were imported, `window.__ra2debug` handles, addresses (`#/tests/...`), texts through `Strings` (new keys in `zh-CN.json` and `en-US.json`, alphabetical like the others).

## 5. Quality
Looks like the study, moves like the study, sounds like the study. No layout jump, no flash, no empty moment between pages. Text sharp at every scaling, at least 4.5 : 1 contrast, targets at least 40 px. Tests: the old ones of `src/test` that concern menus still pass or are adapted with a reason; new ones for the frame (push, pop, Esc, focus) and the parts.
Pictures with `lab/harness/run.mjs` (scenarios of `scenarios/menu.mjs`; they click by words and classes: adapt your own copies in your `-tmp` folder, the joiner brings the harness up to date). Results `lab/results/menus/<group>.md`, pictures `lab/results/menus/<group>/`.
