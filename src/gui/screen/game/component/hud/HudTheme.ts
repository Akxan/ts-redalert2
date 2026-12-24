import { SideType } from "@/game/SideType";
import { PixelRamps, type PixelRamp } from "@/engine/gfx/pixel/PixelRamps";
import type { PanelStyle } from "@/engine/gfx/pixel/PixelPainter";
export interface HudTheme {
    readonly name: "allied" | "soviet" | "neutral";
    /** Accent ramp of the side, dark to light. */
    readonly accent: PixelRamp;
    /** Text and number colours, top to bottom of a digit. */
    readonly digits: readonly string[];
    readonly text: string;
    readonly textDim: string;
    readonly panel: PanelStyle;
    /** Buttons, dark to light. */
    readonly metal: PixelRamp;
    /** Symbols on the buttons, dark to light. */
    readonly symbol: PixelRamp;
}
const { ink, steel, amber, red, blue, olive } = PixelRamps;
const PANEL_FILL = "rgba(11, 14, 18, 0.88)";
const allied: HudTheme = {
    name: "allied",
    accent: blue,
    digits: [steel[4], blue[5], blue[5], blue[4], blue[4]],
    text: blue[5],
    textDim: steel[2],
    panel: { fill: PANEL_FILL, outline: ink[0], light: blue[3], dark: blue[1] },
    metal: ["#0b1118", "#18232f", "#26364a", "#364d64", "#4c6880", "#97b2c6"],
    symbol: [blue[1], blue[3], blue[4], blue[5]],
};
const soviet: HudTheme = {
    name: "soviet",
    accent: red,
    digits: [amber[5], amber[4], amber[4], amber[3], amber[3]],
    text: amber[4],
    textDim: steel[2],
    panel: { fill: PANEL_FILL, outline: ink[0], light: red[3], dark: red[1] },
    metal: ["#120c09", "#261b15", "#39291f", "#503b2d", "#69523f", "#b2977c"],
    symbol: [amber[0], amber[2], amber[3], amber[4]],
};
const neutral: HudTheme = {
    name: "neutral",
    accent: olive,
    digits: [amber[5], amber[4], amber[4], amber[3], amber[3]],
    text: amber[4],
    textDim: steel[2],
    panel: { fill: PANEL_FILL, outline: ink[0], light: olive[3], dark: olive[1] },
    metal: ["#0d110b", "#1c2318", "#2b3526", "#3d4a36", "#546349", "#9caa8c"],
    symbol: [amber[0], amber[2], amber[3], amber[4]],
};
export function getHudTheme(sideType: SideType | undefined): HudTheme {
    switch (sideType) {
        case SideType.GDI:
            return allied;
        case SideType.Nod:
            return soviet;
        default:
            return neutral;
    }
}
let activeTheme = neutral;
/** Theme of the HUD on screen, for parts that are created outside of it (tooltips, result popup). */
export function getActiveHudTheme(): HudTheme {
    return activeTheme;
}
export function setActiveHudTheme(theme: HudTheme): void {
    activeTheme = theme;
}
