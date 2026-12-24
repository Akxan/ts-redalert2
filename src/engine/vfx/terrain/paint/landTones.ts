import { createToneTable, TONE_STEPS } from "../terrainTones";
/** Colours of the painted ground, dark to light. Shadows lean to blue and violet, light to yellow. */
export const LAND_TONES = {
    GRASS_SUN: [0x2c4b2b, 0x4a6b2a, 0x668530, 0x7f9d39, 0x97b143, 0xb0c44f, 0xcfd868, 0xf0f2b8],
    GRASS_SHADE: [0x1f463a, 0x31603f, 0x477747, 0x5b8b4c, 0x719f53, 0x8bb25e, 0xadca76, 0xe0ecba],
    GRASS_DRY: [0x45451f, 0x63602b, 0x807c38, 0x9a9446, 0xb1a954, 0xc7bd69, 0xdbd189, 0xf2ebba],
    /** Grass that a drought has killed. */
    STRAW: [0x46391f, 0x69552d, 0x8d7341, 0xad9156, 0xc8ad6f, 0xddc68e, 0xeddcb0, 0xf9f0d4],
    EARTH: [0x2b1a1c, 0x43291f, 0x5c3d28, 0x755233, 0x8e6a43, 0xa88558, 0xc3a374, 0xdfc598],
    MUD: [0x1d1512, 0x2d2018, 0x402f21, 0x553f2c, 0x6c5239, 0x886b4c, 0xa99272, 0xdad3c0],
    /** The sky in standing water. */
    POOL: [0x1a2229, 0x26313a, 0x34434d, 0x475a65, 0x5f7580, 0x8099a2, 0xadc1c6, 0xe4eff1],
    CRUST: [0x4a3626, 0x6b5139, 0x8a6d4d, 0xa68862, 0xbda079, 0xd0b792, 0xe1ceae, 0xf0e4ca],
    SAND: [0x614a35, 0x826546, 0xa18156, 0xbd9d69, 0xd3b680, 0xe4cd98, 0xf1e1b5, 0xfbf4d8],
    WET_SAND: [0x3f3027, 0x584434, 0x705842, 0x886d50, 0xa08460, 0xb79b74, 0xceb58e, 0xe6d6b6],
    SNOW: [0x6b83a8, 0x88a0c0, 0xa5bad3, 0xbfd0e2, 0xd5e2ee, 0xe7f0f6, 0xf5fafc, 0xffffff],
    SLUSH: [0x3c4650, 0x4e5a63, 0x626f78, 0x78868e, 0x8f9ca3, 0xa8b4b9, 0xc3cdd1, 0xdfe7e9],
    PAVING: [0x3b3c42, 0x55565a, 0x6f6f6f, 0x898783, 0xa29f97, 0xbab5a9, 0xd1cbbc, 0xe8e3d3],
    ROCK: [0x2f2b30, 0x48423f, 0x625a50, 0x7e7463, 0x9a8e78, 0xb5a98f, 0xcfc4a8, 0xe9e0c6],
    STONE: [0x3d4247, 0x5c5f5e, 0x7d7b70, 0x9d9681, 0xbdb393, 0xd9cfac, 0xf0e8cb, 0xfbf6e2],
    MOSS: [0x2b4a30, 0x3d6034, 0x527a38, 0x6d943e, 0x8cad48, 0xadc658, 0xcddb78, 0xe6eba6],
    LEAF: [0x18382f, 0x235039, 0x34683c, 0x4a823f, 0x669b45, 0x88b54e, 0xaecf61, 0xdcea94],
    /** Two colours for every sort of flower: petals and their light side. */
    PETAL: [0xf3efdc, 0xffffff, 0xf0a7c4, 0xfde0e4, 0xf2cf4a, 0xfff2a8, 0x9a86dc, 0xd3c8fa, 0xef8a3c, 0xffd08a, 0x7fa2ea, 0xd2e4ff],
    /** Fallen leaves. */
    AUTUMN: [0x7a3d20, 0xa8582a, 0xcf8136, 0xe3ab4c, 0x8e8a3a, 0xb9ae52, 0x6b4a2c, 0xc56a3a],
    /** Grass that radiation has burnt from inside, what is left of it, and the crust on dead earth. */
    RUST: [0x24100d, 0x431c12, 0x672c17, 0x8a4120, 0xa85a2e, 0xc07a48, 0xd3a074, 0xe6cbab],
    CINDER: [0x08070a, 0x100d11, 0x19151a, 0x241e23, 0x322a2d, 0x443a3b, 0x5c504f, 0x7c706c],
    BLIGHT: [0x0f0b12, 0x1a151e, 0x27202b, 0x362d39, 0x473d49, 0x5a505a, 0x72686f, 0x928990],
    /** Snow that it has eaten. */
    SALLOW: [0x2c2718, 0x474024, 0x645b33, 0x837846, 0xa2965e, 0xbfb47c, 0xd6cd9f, 0xeae4c6],
    /** The meadow of thin blades: fresher and with less contrast, because every blade adds its own. */
    MEADOW_SUN: [0x1d4a28, 0x2f632c, 0x447a31, 0x5c9037, 0x76a63e, 0x92ba4b, 0xb3cd63, 0xdde79a],
    MEADOW_SHADE: [0x123a2f, 0x1c4f38, 0x296441, 0x397949, 0x4c8d50, 0x64a059, 0x86b66b, 0xbad69a],
    /** The first shoots on bare earth, and those that come up where it has burnt. */
    SPROUT: [0x35501f, 0x4e6f2a, 0x6a8d35, 0x88a944, 0xa6c258, 0xc0d674, 0xd9e79b, 0xeff4cb],
    FRESH: [0x15451f, 0x206128, 0x2f7f2f, 0x449c36, 0x60b741, 0x84cd55, 0xaee07d, 0xdcf3b6],
    /** The ground of a field of ore: rust, ochre, and the gold itself. */
    ORE_EARTH: [0x281812, 0x42291b, 0x5e3d22, 0x7a5229, 0x976b33, 0xb58741, 0xd1a555, 0xeac87a],
    GOLD: [0x5a3a12, 0x7d5417, 0xa3721e, 0xc49128, 0xdfae36, 0xf2c94c, 0xfde27a, 0xfff5c0],
    /** Dark rock out of which gems grow. */
    GEM_ROCK: [0x1a1a24, 0x292a38, 0x3a3c4d, 0x4e5163, 0x65697a, 0x7f8393, 0xa0a4b0, 0xc9ccd4],
};
export const PETAL_SORTS = LAND_TONES.PETAL.length / 2;
const WIDTH = LAND_TONES.PETAL.length;
/** First row of the table of `createToneTable` in the same picture: graphics cards give a shader 16 textures only. */
export const TONE_ROWS = Object.keys(LAND_TONES).length;
/** RGBA picture for `uLandTones`: one row per ramp, then the rows of the bare earth. */
export function createLandTones(): { data: Uint8Array; width: number; height: number } {
    const tones = createToneTable();
    const height = TONE_ROWS + tones.rows;
    const data = new Uint8Array(height * WIDTH * 4);
    Object.values(LAND_TONES).forEach((colors, row) => colors.forEach((color, column) =>
        data.set([color >> 16, (color >> 8) & 255, color & 255, 255], (column + row * WIDTH) * 4)));
    for (let row = 0; row < tones.rows; row++) {
        data.set(tones.data.subarray(row * TONE_STEPS * 4, (row + 1) * TONE_STEPS * 4), (TONE_ROWS + row) * WIDTH * 4);
    }
    return { data, width: WIDTH, height };
}
/** GLSL: the rows of that picture under the names of the ramps. */
export function nameRamps(): string {
    return Object.keys(LAND_TONES).map((name, row) => `const int ${name} = ${row};`).join("\n");
}
