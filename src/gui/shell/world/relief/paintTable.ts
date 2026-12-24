import { mix } from '../geo';
/** Shades of light of every material. */
export const LIGHT_STEPS = 16;
/** Colours at five of these steps: deep night, night, dusk (always a little violet), day, full sun. The others lie between them. */
const KEY_STEPS = [0, 3, 6, 10, 15] as const;
/** In the order of the numbers that the shader of the ground gives them. */
const MATERIALS: readonly (readonly [string, string, string, string, string])[] = [
    ['#040814', '#081128', '#1a2148', '#0f3152', '#245f86'], // 0 deep sea
    ['#050b1a', '#0b1733', '#232a56', '#143e63', '#33789b'], // 1 sea
    ['#071024', '#0f2142', '#343566', '#1b5275', '#4f98af'], // 2 shelf
    ['#0a1830', '#163058', '#50456f', '#2c7590', '#85c8c6'], // 3 shallow water
    ['#141b2e', '#33405f', '#a06a62', '#dcbd80', '#fff0c4'], // 4 line of the coast
    ['#111427', '#222741', '#864b46', '#c59153', '#f7d592'], // 5 desert
    ['#0f1527', '#1d273e', '#6e4748', '#a08a4c', '#e2cd88'], // 6 steppe
    ['#0c1625', '#1a2a3c', '#594849', '#788842', '#c6c976'], // 7 fields
    ['#091321', '#142436', '#433e48', '#486a3a', '#99af62'], // 8 forest
    ['#07121d', '#102331', '#363a44', '#2c5c36', '#769f55'], // 9 rain forest
    ['#091423', '#152839', '#3f4157', '#395e4c', '#8aa882'], // 10 taiga
    ['#10192d', '#22314a', '#675668', '#838d74', '#cfd5b1'], // 11 tundra
    ['#12162a', '#282d45', '#76525c', '#97826d', '#eddbbb'], // 12 rock
    ['#1a2540', '#3a4b70', '#a98399', '#d0d8de', '#ffffff'], // 13 snow
    ['#142038', '#293d62', '#857894', '#9fbbc9', '#e9f5f8'], // 14 ice on the sea
    ['#131d37', '#29395c', '#b58792', '#dfe1e4', '#ffffff'], // 15 cloud
];
export const MATERIAL_COUNT = MATERIALS.length;
const channel = (color: string, index: number): number => parseInt(color.slice(1 + index * 2, 3 + index * 2), 16);
/** The whole picture lives from these 256 colours: one row per material, one column per step of light. */
export function paintTable(): Uint8Array {
    const pixels = new Uint8Array(LIGHT_STEPS * MATERIAL_COUNT * 4);
    MATERIALS.forEach((keys, material) => {
        for (let step = 0; step < LIGHT_STEPS; step++) {
            let key = 0;
            while (key < KEY_STEPS.length - 2 && step > KEY_STEPS[key + 1]) {
                key++;
            }
            const between = (step - KEY_STEPS[key]) / (KEY_STEPS[key + 1] - KEY_STEPS[key]);
            const at = (material * LIGHT_STEPS + step) * 4;
            for (let i = 0; i < 3; i++) {
                pixels[at + i] = Math.round(mix(channel(keys[key], i), channel(keys[key + 1], i), between));
            }
            pixels[at + 3] = 255;
        }
    });
    return pixels;
}
