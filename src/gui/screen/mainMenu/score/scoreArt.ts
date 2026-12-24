import type { PixelPicture } from "../component/PixelArt";
export const winnerStar: PixelPicture = {
    rows: [
        "....a....",
        "...aba...",
        "...aba...",
        "aaaabcccc",
        ".abbbbbc.",
        "..abbbc..",
        "..abbbc..",
        ".abcccbc.",
        ".cc...cc.",
    ],
    colors: {
        a: "var(--fc-amber5, #fff3b8)",
        b: "var(--fc-amber3, #ffb42a)",
        c: "var(--fc-amber2, #d1870f)",
    },
};
export const defeatedSkull: PixelPicture = {
    rows: [
        "..aaaaa..",
        ".aaaaaab.",
        ".a..a..b.",
        ".a..a..b.",
        ".aaa.aab.",
        "..aaaab..",
        "..a.a.b..",
        "..a.a.b..",
        ".........",
    ],
    colors: {
        a: "var(--fc-steel2, #8f9ea3)",
        b: "var(--fc-steel1, #66767f)",
    },
};
