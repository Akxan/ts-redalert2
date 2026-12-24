/** Colour ramps of the "8-bit field console" look, dark to light. */
export const PixelRamps = {
    ink: ["#050608", "#0b0e12", "#141a20", "#1f2830", "#2e3a44"],
    steel: ["#46545f", "#66767f", "#8f9ea3", "#bcc8c8", "#e8efe9"],
    olive: ["#151a0e", "#232c16", "#39471f", "#566b2c", "#7f9640", "#b0c35e"],
    amber: ["#5a2f05", "#94540a", "#d1870f", "#ffb42a", "#ffd966", "#fff3b8"],
    red: ["#2a0606", "#560d0b", "#8e1712", "#c92a1c", "#ef5136", "#ff8f62"],
    blue: ["#07142b", "#0f2a52", "#1c4a86", "#2f76bd", "#5cabe6", "#a9def7"],
    green: ["#062312", "#0c4722", "#177a35", "#33b34a", "#7ee06a", "#d0f8a6"],
    fire: ["#3a0d05", "#7d1c06", "#c9400a", "#f3790f", "#ffb52b", "#ffe777", "#fffbe0"],
    snow: ["#5d7488", "#86a0b2", "#b3c9d6", "#dbe8ee", "#ffffff"],
    earth: ["#24170c", "#40290f", "#654419", "#8d6629", "#b98f47", "#dcbf7d"],
} as const;
export type PixelRamp = readonly string[];
/** Picks a ramp colour by brightness 0..1. */
export function rampAt(ramp: PixelRamp, brightness: number): string {
    const index = Math.round(Math.min(1, Math.max(0, brightness)) * (ramp.length - 1));
    return ramp[index];
}
/** `#rrggbb` as a number, the form three.js materials take. */
export function rampHex(color: string): number {
    return parseInt(color.slice(1), 16);
}
