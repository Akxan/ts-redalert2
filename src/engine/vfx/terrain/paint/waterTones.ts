import { TheaterType } from "@/engine/TheaterType";
/** Steps of the water colour from the deep sea to the wet edge of the bank. */
export const WATER_TONES = 14;
export const STONE_TONES = 7;
/** Rows of the colours along the bank. */
export enum BankTone {
    Slate = 0,
    Mossy,
    /** Snow on the stones. */
    Capped,
    /** Ground that the waves reach. */
    Wet
}
const BLUE = [0x0c2b55, 0x0f3563, 0x134070, 0x174b7b, 0x1c5686, 0x22628f, 0x2a6f98, 0x367ea0, 0x478da8, 0x5c9db1, 0x76aeb9, 0x92bfc2, 0xaecec9, 0xcbdccf];
const TEAL = [0x0d3349, 0x103f57, 0x144b64, 0x195870, 0x1f667b, 0x267486, 0x2e838f, 0x3a9296, 0x4ba19c, 0x62b0a3, 0x7ebfab, 0x9cccb4, 0xbad8c0, 0xd6e2cc];
const FROST_BLUE = [0x0f2a4c, 0x133559, 0x184066, 0x1e4c72, 0x26597d, 0x306788, 0x3c7592, 0x4b849c, 0x5d93a6, 0x72a3b1, 0x8ab3bc, 0xa4c3c8, 0xbfd3d5, 0xdae4e4];
const FROST_TEAL = [0x103146, 0x143c52, 0x19485f, 0x20556b, 0x296377, 0x347182, 0x42808d, 0x528f97, 0x669ea1, 0x7cadac, 0x95bcb7, 0xafcac4, 0xc9d8d2, 0xe0e7e2];
const SLATE = [0x1b2133, 0x2f374f, 0x46506c, 0x606b87, 0x7f889d, 0xa3a7ae, 0xc6c4bb];
const MOSSY = [0x1e2430, 0x333a45, 0x4e5550, 0x6d7258, 0x8f9065, 0xb1ab80, 0xd0c7a3];
const CAPPED = [0x2a3547, 0x53647b, 0x8496aa, 0xaebccb, 0xcfdae4, 0xe6eef3, 0xffffff];
const WET_SAND = [0x33271a, 0x483823, 0x5e4a2d, 0x755d39, 0x8c7147, 0xa38657, 0xb99b69];
const WET_GRAVEL = [0x28303c, 0x3b4653, 0x505e6c, 0x687785, 0x82919d, 0x9dabb5, 0xb9c4cb];
/** Colours of the water, two rows of RGB triples: bluer and greener water. */
export function createWaterTones(theater: TheaterType): Float32Array {
    return toTriples(theater === TheaterType.Snow ? [...FROST_BLUE, ...FROST_TEAL] : [...BLUE, ...TEAL]);
}
/** Colours along the bank, a row of RGB triples for every `BankTone`. */
export function createBankTones(theater: TheaterType): Float32Array {
    return toTriples([...SLATE, ...MOSSY, ...CAPPED, ...(theater === TheaterType.Snow ? WET_GRAVEL : WET_SAND)]);
}
function toTriples(colors: number[]): Float32Array {
    return Float32Array.from(colors.flatMap((color) => [color >> 16, (color >> 8) & 255, color & 255]), (part) => part / 255);
}
