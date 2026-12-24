import type { PixelPicture } from "@/gui/screen/mainMenu/component/PixelArt";
/** Tanks that drive along the progress bar. The letter p is the colour of the player. */
export const alliedTank: PixelPicture = {
    rows: [
        "....k.......................",
        "....k.......................",
        "....k...dddddd..............",
        "....k..cbbbbbbdd............",
        "....k.cbbppbbbbbc.........dc",
        "....k.abbppbbbbbbdddddddddcb",
        "....k.abbbbbbbbbbaaaaaaaaaab",
        "..cccccaaaaaaaaaaccccccc....",
        ".cbbbbbbbbbbbbbbbbbbbbbbcc..",
        ".abbbabbbabbbabbbabbbabbbbc.",
        ".aaaaaaaaaaaaaaaaaaaaaaaaaat",
        "ttwwwtwwwtwwwtwwwtwwwtwwwwt.",
        ".twawtwawtwawtwawtwawtwawt..",
        "..tttttttttttttttttttttt....",
    ],
    colors: {
        k: "var(--fc-steel0, #46545f)",
        a: "var(--fc-steel0, #46545f)",
        b: "var(--fc-steel1, #66767f)",
        c: "var(--fc-steel2, #8f9ea3)",
        d: "var(--fc-steel3, #bcc8c8)",
        p: "var(--player, #ffb42a)",
        t: "var(--fc-ink3, #1f2830)",
        w: "var(--fc-steel0, #46545f)",
    },
};
export const sovietTank: PixelPicture = {
    rows: [
        "............................",
        "...k........................",
        "...k.....dddddd.............",
        "...k...dbbbbbbbcc.........dc",
        "...k..cbbppbbbbbbcdddddddddb",
        "...k..bbbppbbbbbbbaaaaaaaaaa",
        "...k..abbbbbbbbbbbcccccccccb",
        "...k...aaaaaaaaaaaaaaaaaaaaa",
        ".cccccccccccccccccccccccc...",
        "cbbbbbbbbbbbbbbbbbbbbbbbbcc.",
        "abaabbaabbaabbaabbaabbaabbbc",
        "ttwwwtwwwtwwwtwwwtwwwtwwwwtt",
        ".twawtwawtwawtwawtwawtwawtt.",
        "..tttttttttttttttttttttttt..",
    ],
    colors: {
        k: "var(--fc-olive2, #39471f)",
        a: "var(--fc-olive2, #39471f)",
        b: "var(--fc-olive3, #566b2c)",
        c: "var(--fc-olive4, #7f9640)",
        d: "var(--fc-olive5, #b0c35e)",
        p: "var(--player, #ffb42a)",
        t: "var(--fc-ink3, #1f2830)",
        w: "var(--fc-steel0, #46545f)",
    },
};
/** Dust behind the tracks: four pictures of twelve pixels side by side. */
export const trackDust: PixelPicture = {
    rows: [
        ".....................................b...b......",
        "..........................b..b..........b...b...",
        "..................b.b....b.b...b.....b..........",
        ".........b.......bccb......b.bb..........b..b...",
        "........bcb.....bbcbb.b..b..bb.b.b....b.........",
        ".......bbccb...b.bbb.b.....b...b..........b.....",
        "........bbb.....b.b.b........b..................",
    ],
    colors: {
        b: "#8d6629",
        c: "#b98f47",
    },
};
