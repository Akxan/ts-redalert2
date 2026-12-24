import { PLACE, PLACES, WORN, type OreCell } from './OreField';
import { noiseAt, smoothstep } from './oreNoise';
/** Cells beyond the ore into which boots and belts have carried the dust, at the most. */
const REACH = 3;
/** Beyond these shares of `REACH` it gets less, and none is left. */
const NEAR = 0.1, FAR = 1.05;
/** Sizes of the noise that makes tongues and bays of one to three cells, and of the one that frays them. */
const TONGUES = 5200, FRAYS = 7000;
/** Directions in which the noise is laid over the map. It is made of squares itself: along the cells their sides would show again in the outline. */
const TURNED = { x: 0.829, z: 0.559 }, BITES_TURNED = { x: 0.454, z: 0.891 };
/** Noise at which a tongue is short, and as long as it can be. Far apart, or all of them would end at one distance and draw a square around the field. */
const LONG = [0.22, 0.84] as const;
/** How far the finer noise moves the ends of the tongues, as a share of `REACH`. */
const NIBBLED = 0.5;
/** Cells around the ore where hardly any grass is left, how far the noise moves that border, and the least
 * noise that counts: the bare patch of the map mostly ends one or two cells away, and that is where its square corners are. */
const HEM = 1.75, RAGGED = 1.7, CALMEST = 0.34;
/**
 * The border of that is chewed by noise of a cell and of half a cell, or it would run along beside the ore in straight lines. How far, in cells.
 * Noise much finer than a place would be lost: the painter of the land sees the mean of four places, and that is a straight line again.
 */
const CHEWED = 2.2, BITES = [9000, 7600] as const;
/** Cells over which it goes over into the grass. */
const THINS = 1.1;
/** The most that is worn there: grass gets thin and stops, but no ore lies in it. */
const MOST = 0.62;
/**
 * The worn ground around the ore that a map begins with. Maps lay their ore on a patch of bare earth that ends along the sides of
 * cells, in steps like a staircase: tongues of trodden earth run out over these steps, so that nobody can count the cells.
 */
export class OreApron {
    /** For every place of the map, row by row, as `OreField` counts worn earth, 0..255. */
    readonly worn: Uint8Array;
    readonly cells = new Set<number>();
    constructor(ore: Iterable<OreCell>, private readonly width: number, private readonly height: number, private readonly levels: Int8Array) {
        const lies = new Uint8Array(width * height);
        this.worn = new Uint8Array(width * height * PLACES * PLACES);
        for (const { rx, ry } of ore) {
            lies[rx + ry * width] = 1;
            for (let y = Math.max(0, ry - REACH); y <= Math.min(height - 1, ry + REACH); y++) {
                for (let x = Math.max(0, rx - REACH); x <= Math.min(width - 1, rx + REACH); x++) {
                    this.cells.add(x + y * width);
                }
            }
        }
        for (const cell of this.cells) {
            this.wear(cell % width, Math.floor(cell / width), lies);
        }
    }
    private wear(rx: number, ry: number, lies: Uint8Array): void {
        const { width, height, levels, worn } = this, level = levels[rx + ry * width], near: OreCell[] = [];
        for (let y = Math.max(0, ry - REACH); y <= Math.min(height - 1, ry + REACH); y++) {
            for (let x = Math.max(0, rx - REACH); x <= Math.min(width - 1, rx + REACH); x++) {
                // Nobody walks up a cliff.
                if (lies[x + y * width] && Math.abs(levels[x + y * width] - level) <= 1) {
                    near.push({ rx: x, ry: y });
                }
            }
        }
        for (let i = 0; near.length && i < PLACES * PLACES; i++) {
            const column = rx * PLACES + i % PLACES, row = ry * PLACES + Math.floor(i / PLACES), u = (column + 0.5) / PLACES, v = (row + 0.5) / PLACES;
            let away = Infinity;
            for (const cell of near) {
                away = Math.min(away, Math.hypot(Math.max(0, cell.rx - u, u - cell.rx - 1), Math.max(0, cell.ry - v, v - cell.ry - 1)));
            }
            const x = (u * TURNED.x + v * TURNED.z) * PLACES * PLACE, z = (v * TURNED.x - u * TURNED.z) * PLACES * PLACE;
            const across = (u * BITES_TURNED.x + v * BITES_TURNED.z) * PLACES * PLACE, along = (v * BITES_TURNED.x - u * BITES_TURNED.z) * PLACES * PLACE;
            const tongue = 0.7 * noiseAt(x + 1300, z + 400, TONGUES, 0) + 0.3 * noiseAt(x, z + 700, FRAYS, 1);
            const bite = 0.55 * noiseAt(across + 210, along + 1500, BITES[0], 1) + 0.45 * noiseAt(across, along + 90, BITES[1], 2) - 0.5;
            const share = MOST * smoothstep(0, 0.22, smoothstep(...LONG, tongue) + NIBBLED * bite - NEAR - (FAR - NEAR) * away / REACH);
            const hem = smoothstep(0, THINS, HEM + RAGGED * (Math.max(CALMEST, tongue) - 0.5) + CHEWED * bite - away);
            worn[column + row * width * PLACES] = Math.round(Math.max(share, hem) * WORN * 255);
        }
    }
}
