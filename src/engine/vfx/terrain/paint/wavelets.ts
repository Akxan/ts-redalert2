/** World units after which the patterns of the sea repeat (see `uDrift`), and seconds after which the clock of the shaders starts again. */
const REPEAT = 65536;
const CLOCK = 2048;
/** Where the waves go: the same way as the swell. */
const MAIN = Math.PI * 1.25;
/** On the ground towards the sun of the 3D view. */
const SUNWARD = [-0.4068, 0.9135] as const;
/** Waves of this game are slow: as if seen from higher up than they are. */
const PACE = 0.42;
/** What pulls the water back down, world units per second squared. */
const GRAVITY = 502;
interface Train {
    /** World units from crest to crest. */
    length: number;
    /** Degrees between its way and that of the swell. */
    turn: number;
    /** Steepness compared to the others. */
    steep: number;
    /** How much bends in the water bend its crests. */
    bend: number;
}
/** Lengths that have no common measure, and ways all around the wind: the more they differ, the less order is seen. */
export const TRAINS: readonly Train[] = [
    { length: 211, turn: 16, steep: 0.62, bend: 1 },
    { length: 137, turn: -47, steep: 0.86, bend: -1.4 },
    { length: 101, turn: 63, steep: 0.78, bend: 1.7 },
    { length: 73, turn: -12, steep: 1, bend: -1.1 },
    { length: 55, turn: 38, steep: 0.9, bend: 2.3 },
    { length: 41, turn: -71, steep: 0.74, bend: -2 },
    { length: 31, turn: 6, steep: 0.6, bend: 2.9 },
];
/** Whole numbers of turns in REPEAT and CLOCK let everything go on when the numbers start again. */
export function createWave({ length, turn, steep, bend }: Train): { turns: [number, number]; speed: number; slope: [number, number]; bend: number } {
    const angle = MAIN + turn * Math.PI / 180, x = Math.cos(angle), z = Math.sin(angle);
    const beats = Math.max(1, Math.round(PACE * Math.sqrt(GRAVITY * 2 * Math.PI / length) * CLOCK / (2 * Math.PI)));
    return { turns: [Math.round(x * REPEAT / length), Math.round(z * REPEAT / length)], speed: beats / CLOCK, slope: [x * steep, z * steep], bend };
}
const waves = TRAINS.map(createWave);
/** Makes the slope towards the sun as wide spread as a normal distribution of 1. */
const SCALE = 1 / Math.sqrt(waves.reduce((sum, { slope: [x, z] }) => sum + (x * SUNWARD[0] + z * SUNWARD[1]) ** 2 / 2, 0));
/**
 * GLSL: the small waves that the wind drives over water. Trains of different length and way cross each other, so that no
 * crest goes far and no two are alike. What the sun lights on them is broken, of every size, and belongs to the water.
 */
export const WAVELETS = `
/** Slope (x, z) of the small waves. Towards the sun it spreads around 0 like a normal distribution of width 1. @param bent What bends the crests, in turns */
vec2 waveletsAt(vec2 p, float seconds, float bent) {
    vec2 slope = vec2(0.0), q = p * ${(1 / REPEAT).toExponential(6)};
${waves.map(({ turns, speed, slope, bend }) => `    slope += vec2(${slope.map((part) => (part * SCALE).toFixed(4)).join(', ')}) * cos(6.2831853 * (dot(q, vec2(${turns.map((turn) => turn.toFixed(1)).join(', ')})) - seconds * ${speed.toFixed(8)} + bent * ${bend.toFixed(1)}));`).join('\n')}
    return slope;
}`;
