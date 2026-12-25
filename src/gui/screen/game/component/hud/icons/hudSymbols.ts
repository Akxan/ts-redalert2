/** Brightness of a part: "light" catches the light, "dark" is a hole or a shadow. */
export type SymbolTone = "light" | "mid" | "dark";
export interface SymbolPart {
    tone: SymbolTone;
    /** SVG path data. */
    path: string;
    /** Width of the line for parts that are drawn as a line instead of a filled shape. */
    line?: number;
}
export interface HudSymbol {
    /** Width of the drawing board, its height is always 24. */
    width: number;
    /** From back to front. */
    parts: readonly SymbolPart[];
}
const fill = (tone: SymbolTone, path: string): SymbolPart => ({ tone, path });
const line = (tone: SymbolTone, width: number, path: string): SymbolPart => ({ tone, path, line: width });
const draw = (...parts: SymbolPart[]): HudSymbol => ({ width: 24, parts });
const drawWide = (width: number, ...parts: SymbolPart[]): HudSymbol => ({ width, parts });
const circle = (x: number, y: number, radius: number): string => `M${x - radius} ${y}a${radius} ${radius} 0 1 0 ${2 * radius} 0a${radius} ${radius} 0 1 0 ${-2 * radius} 0Z`;
/** Head and shoulders of a small soldier who stands at (x, y). */
const soldier = (x: number, y: number): SymbolPart[] => [
    fill("mid", `M${x - 3} ${y}v-5.4a2.6 2.6 0 0 1 2.6-2.6h.8a2.6 2.6 0 0 1 2.6 2.6v5.4h-1.7v5h-2.6v-5Z`),
    fill("light", circle(x, y - 10.4, 2)),
];
const team = (digit: string, ...soldiers: SymbolPart[][]): HudSymbol => drawWide(13 + soldiers.length * 7.4, ...soldiers.flat(), line("light", 2.7, digit));
const triangleLeft = (x: number): SymbolPart => fill("light", `M${x} 4.5v15l-9.5-7.5Z`);
const triangleRight = (x: number): SymbolPart => fill("light", `M${x} 4.5v15l9.5-7.5Z`);
/** The symbols on the buttons of the sidebar and the command bar. */
export const hudSymbols = {
    structures: draw(
        fill("mid", "M2 21.5v-10l6-3.8v3.8l6-3.8v13.8Z"),
        fill("light", "M15 21.5V4.6l1.4-1.6h3.2L21 4.6v16.9Z"),
        fill("light", "M2 11.5l6-3.8v1.7l-6 3.8Z M8 11.5l6-3.8v1.7l-6 3.8Z"),
        fill("dark", "M4 21.5v-5h7.6v5Z M16.7 6.6h2.6v2h-2.6Z M16.7 10.6h2.6v2h-2.6Z M16.7 14.6h2.6v2h-2.6Z"),
        line("light", 1.2, "M4 18.2h7.6 M18 3V.8"),
    ),
    defences: draw(
        fill("mid", "M6 20l1.6-5.4h6.8L16 20Z"),
        fill("light", "M3.4 19.4h15.2v2.4H3.4Z"),
        fill("light", "M12.6 7.5l8-4.6 1.5 2.6-8 4.6Z"),
        fill("mid", "M19.6 2l2-1.1 2.3 4-2 1.1Z"),
        fill("light", "M4.4 9.6a3.6 3.6 0 0 1 3.6-3.6h4.6l2.4 2.4v4l-2 2.4H7.4l-3-2.8Z"),
        fill("dark", "M6.6 9.2h4.4v1.7H6.6Z M8.4 16h5.2l.4 1.5H8Z"),
    ),
    infantry: draw(
        fill("mid", "M1.2 22.2c0-4.6 2.6-6.8 6.2-7.2h4.4c3.6.4 6.2 2.6 6.2 7.2Z"),
        fill("light", "M5.8 9.8h7.6v2.8c0 2.4-1.6 3.9-3.8 3.9s-3.8-1.5-3.8-3.9Z"),
        fill("dark", "M5.8 10.7h7.6v2.1H5.8Z M4.4 18.8h2.8v3.4H4.4Z M11.9 18.8h2.8v3.4h-2.8Z"),
        fill("light", "M3.4 10c0-4.7 2.5-7.6 6.2-7.6s6.2 2.9 6.2 7.6l1.4.5V12H2v-1.5Z"),
        fill("light", "M19.3 1h1.7v6.2h1v5.6h1.7v2.6H22v1.4l1.2 2.2v3.2h-4.6V19l.4-2.2V7.2h.3Z"),
    ),
    vehicles: draw(
        fill("mid", "M3.4 14.8h17.2c2 0 2.9 1.6 2 3.2l-1.4 2.5c-.5.9-1.1 1.3-2 1.3H4.8c-.9 0-1.5-.4-2-1.3L1.4 18c-.9-1.6 0-3.2 2-3.2Z"),
        fill("dark", [4.9, 8.45, 12, 15.55, 19.1].map((x) => circle(x, 18.4, 1.35)).join("")),
        fill("light", "M2.2 14l1.9-3.2h15.5l2.4 3.2Z"),
        fill("light", "M6 10l1-3.6c.2-.7.7-1 1.4-1h5.6c.7 0 1.2.3 1.4 1l.3 1h6.1v-.7h2v3.4h-2V9.5h-5.5l.2.5Z"),
        fill("dark", "M8.8 7h3.6v1.3h-3.6Z"),
    ),
    repair: draw(
        fill("mid", "M11.9 8.5l9.2 9.2a2.3 2.3 0 0 1-3.3 3.3l-9.2-9.2Z"),
        fill("light", "M5.3 2.5a5.6 5.6 0 1 1-2.8 2.8l3.3 3.3 2.8-2.8Z"),
        fill("dark", circle(18.7, 18.7, 1)),
    ),
    sell: draw(
        line("mid", 2, "M12 2v20"),
        line("light", 2.8, "M16.7 8.3c-.5-2-2.2-3.2-4.7-3.2-2.7 0-4.5 1.3-4.5 3.4 0 4.9 9.2 2 9.2 7 0 2.2-1.9 3.5-4.7 3.5-2.7 0-4.4-1.2-4.9-3.3"),
    ),
    diplomacy: draw(
        line("mid", 1.5, "M4.8 22L16 5.2 M19.2 22L8 5.2"),
        fill("light", "M8 5.2C5.8 4 3.6 6.4 1 4.6l3 7c2.4 1.2 4.4-1 7.3.1Z"),
        fill("light", "M16 5.2c2.2-1.2 4.4 1.2 7-.6l-3 7c-2.4 1.2-4.4-1-7.3.1Z"),
        fill("dark", "M5 6.9c1.6.3 2.8-.7 4.2-.1l.9 1.6c-1.4-.5-2.8.5-4.4.1Z M19 6.9c-1.6.3-2.8-.7-4.2-.1l-.9 1.6c1.4-.5 2.8.5 4.4.1Z"),
    ),
    options: draw(
        fill("light", "M10.2 1.8h3.6l.6 2.9 2 .8 2.5-1.6 2.5 2.5-1.6 2.5.8 2 2.9.6v1l-2.9 2.6-.8 1.5 1.6 2.5-2.5 2.5-2.5-1.6-2 .8-.6 2.9h-3.6l-.6-2.9-2-.8-2.5 1.6-2.5-2.5 1.6-2.5-.8-2-2.9-.6v-3.6l2.9-.6.8-2-1.6-2.5 2.5-2.5 2.5 1.6 2-.8Z"),
        fill("dark", circle(12, 12, 4.3)),
        fill("mid", circle(12, 12, 2.3)),
    ),
    down: draw(line("light", 3.4, "M3.5 8.2l8.5 7.6 8.5-7.6")),
    up: draw(line("light", 3.4, "M3.5 15.8l8.5-7.6 8.5 7.6")),
    team1: team("M3 8l3.6-2.6v13.4", soldier(15, 15.2)),
    team2: team("M2.6 8.6c.2-2.2 1.6-3.2 3.5-3.2 2.2 0 3.6 1.2 3.6 3.2 0 3.6-7 5.2-7 9.9h7.4", soldier(16.5, 13.9), soldier(23, 17)),
    team3: team("M2.6 7.8c.5-1.6 1.7-2.4 3.4-2.4 2.1 0 3.5 1.2 3.5 3.1s-1.5 3.2-4.2 3.2c3 0 4.6 1.3 4.6 3.5 0 2.2-1.6 3.5-3.9 3.5-1.9 0-3.2-.8-3.7-2.5", soldier(16.5, 13.9), soldier(23, 17), soldier(29.5, 13.9)),
    sameType: drawWide(28,
        ...soldier(9.5, 15.7), ...soldier(18.5, 15.7),
        line("light", 1.7, "M2 7V3h4 M22 3h4v4 M26 18.5v4h-4 M6 22.5H2v-4"),
    ),
    attackMove: draw(
        line("mid", 2.8, "M2.6 21.4l8.2-8.2"),
        fill("mid", "M4.4 12.4h7.2v7.2Z"),
        line("light", 2, "M15 3.6a5.4 5.4 0 1 1 0 10.8a5.4 5.4 0 1 1 0-10.8Z"),
        line("light", 2, "M15 .8v4.6 M15 12.6v4.6 M6.8 9h4.6 M18.6 9h4.6"),
        fill("light", circle(15, 9, 1.3)),
    ),
    deploy: draw(
        line("mid", 2.2, "M2.6 14.5v6.3h18.8v-6.3"),
        fill("light", "M10 2h4v7.5h4.6L12 16.8 5.4 9.5H10Z"),
    ),
    guard: draw(
        fill("light", "M12 1.8l9 2.6v7.2c0 5-3.5 8.7-9 10.8-5.5-2.1-9-5.8-9-10.8V4.4Z"),
        fill("mid", "M12 1.8l9 2.6v7.2c0 5-3.5 8.7-9 10.8Z"),
        line("dark", 2.2, "M7.4 11.6l3.5 3.6 6-7"),
    ),
    stop: draw(
        fill("light", "M7.6 1.8h8.8l5.8 5.8v8.8l-5.8 5.8H7.6l-5.8-5.8V7.6Z"),
        fill("dark", "M6 10h12v4H6Z"),
    ),
    waypoints: draw(
        line("mid", 1.9, "M4.5 7.5l5.5 11 9-13"),
        fill("light", circle(4.5, 7, 3)), fill("light", circle(10, 18.7, 3)), fill("light", circle(19.2, 5, 3)),
        fill("dark", circle(4.5, 7, 1.1) + circle(10, 18.7, 1.1) + circle(19.2, 5, 1.1)),
    ),
    beacon: draw(
        fill("mid", "M12 9.5l5.2 12.7H6.8Z"),
        fill("dark", "M12 13.7l1.2 3.1h-2.4Z M10 18.7h4l.7 1.9H9.3Z"),
        fill("light", circle(12, 7.5, 2.3)),
        line("light", 1.7, "M7.7 11.3a5.8 5.8 0 0 1 0-7.6 M16.3 11.3a5.8 5.8 0 0 0 0-7.6"),
        line("mid", 1.7, "M4.6 13.5a9.6 9.6 0 0 1 0-12 M19.4 13.5a9.6 9.6 0 0 0 0-12"),
    ),
    cheer: draw(
        line("light", 2.6, "M3.8 3.2l4.7 7.3 M20.2 3.2l-4.7 7.3"),
        fill("mid", "M7.7 9.5h8.6l-1.3 7.2v5.5h-2.2v-5h-1.6v5H9v-5.5Z"),
        fill("light", circle(12, 5.6, 2.8)),
    ),
    rewind: draw(triangleLeft(12), triangleLeft(21.5)),
    play: draw(fill("light", "M6 3v18l14.5-9Z")),
    pause: draw(fill("light", "M5 3.5h5v17H5Z M14 3.5h5v17h-5Z")),
    speed: draw(triangleRight(2.5), triangleRight(12)),
} satisfies Record<string, HudSymbol>;
export type HudSymbolName = keyof typeof hudSymbols;
