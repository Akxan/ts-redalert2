import type { LoadedModel } from '../model/ModelLibrary';
import type { Pose } from '../model/Pose';
import { drawBags, drawBanner, drawBlood, drawCurtain, drawGlow, drawPlank, drawRoom, drawShards, drawSoot, KitMesh } from './kit';
import type { Opening } from './openings';
import type { Lookout, Room } from './plan';
/** Numbers of the parts that belong to one window, -1 where there is no room for something. */
export interface WindowFittings {
    /** The dark room, what is left of the glass and of the curtain. */
    readonly open: number;
    readonly bags: number;
    readonly planks: number;
    /** Above it, after a fire. */
    readonly soot: number;
    /** Below it. */
    readonly blood: number;
    /** The room as long as it burns. */
    readonly glow: number;
}
/** The colours of the owner below one of the windows. */
export interface Banner {
    readonly window: number;
    readonly allied: number;
    readonly soviet: number;
}
/** What soldiers bring into a house, all of it as one model whose origin is that of the house. */
export interface Furniture {
    readonly model: LoadedModel;
    readonly windows: readonly WindowFittings[];
    /** The dark behind each door that was cut out. */
    readonly halls: readonly number[];
    readonly banners: readonly Banner[];
}
/** World units of wall that a banner and a stain need. */
const BANNER_WALL = 24;
const STAIN_WALL = 10;
const MOST_BANNERS = 3;
/** Windows as high as this one get one plank, and those get one that leans. */
const PLANK_WINDOW = 40;
const TALL_WINDOW = 44;
/** How high the tallest soot and the longest stain get. */
const SOOT_HEIGHT = 66;
const STAIN_HEIGHT = 46;
/** Rows of sandbags that a window has room for. */
export function countRows({ height, door }: Pick<Lookout, 'height' | 'door'>): number {
    return door >= 0 ? 1 : height > 34 ? 2 : height > 22 ? 1 : 0;
}
/** Draws it in small steps. @param halls Doors that were cut out, and the rooms behind them */
export function* furnish(windows: readonly Lookout[], halls: readonly (Opening & Room)[]): Generator<void, Furniture> {
    const mesh = new KitMesh(), rooms = halls.map((hall) => {
        const part = beginAt(mesh, 'hall', hall);
        drawBehind(mesh, hall, drawRoom);
        return part;
    });
    const fittings: WindowFittings[] = [];
    for (const [i, window] of windows.entries()) {
        yield;
        fittings.push(fitOut(mesh, i, window, rooms));
    }
    const banners = chooseBanners(windows).map((number) => {
        const [allied, soviet] = [false, true].map((isSoviet) => {
            const part = beginAt(mesh, 'banner', windows[number]);
            drawBanner(mesh, isSoviet, windows[number].below);
            return part;
        });
        return { window: number, allied, soviet };
    });
    return { model: mesh.finish('GARRISON'), windows: fittings, halls: rooms, banners };
}
function fitOut(mesh: KitMesh, i: number, window: Lookout, halls: readonly number[]): WindowFittings {
    const { width, height, depth, door, above, below } = window, rows = countRows(window), none = -1;
    let bags = none, planks = none, soot = none, blood = none;
    let open = halls[door] ?? none;
    if (door < 0) {
        open = beginAt(mesh, 'room', window);
        drawBehind(mesh, window, drawRoom);
        drawShards(mesh, 0.4 - depth, height, width);
        if (i % 4 === 2) {
            drawCurtain(mesh, 1 - depth, height, width / 2 - 6);
        }
    }
    if (rows) {
        bags = beginAt(mesh, 'bags', window);
        drawBags(mesh, rows, width);
    }
    const isLeaning = i % 3 === 1 && height > TALL_WINDOW, isLevel = i % 3 === 0 && height > PLANK_WINDOW;
    if (door < 0 && (isLeaning || isLevel)) {
        planks = beginAt(mesh, 'planks', window);
        drawPlank(mesh, isLeaning ? height - 12 : height - 5, width + (isLeaning ? 14 : 10), isLeaning ? -0.5 : 0.07);
    }
    if (door < 0) {
        soot = beginAt(mesh, 'soot', window, height - 3);
        drawSoot(mesh, Math.min(SOOT_HEIGHT, above + 3), width * 1.4);
    }
    if (door < 0 && below > STAIN_WALL) {
        blood = beginAt(mesh, 'blood', window);
        drawBlood(mesh, Math.min(STAIN_HEIGHT, below));
    }
    const glow = beginAt(mesh, 'glow', window);
    drawBehind(mesh, window, drawGlow);
    return { open, bags, planks, soot, blood, glow };
}
/** Begins a part at the middle of a sill, on the front of its wall. */
function beginAt(mesh: KitMesh, name: string, { x, y, z, nx, nz, height, depth }: Opening, up = 0): number {
    return mesh.begin(name, x + nx * depth, y - height / 2 + up, z + nz * depth, { nx, nz });
}
/** Draws the box behind an opening, from the floor to a little above it. */
function drawBehind(mesh: KitMesh, { y, height, depth, room, left, right, floor }: Opening & Room, draw: typeof drawRoom): void {
    const low = y - height / 2 - floor;
    draw(mesh, -depth, -low, (left - right) / 2, room, low + height + 8, left + right);
}
/** At most one on each side of the house, where the wall has room for it. */
function chooseBanners(windows: readonly Lookout[]): number[] {
    const chosen: number[] = [];
    for (let side = 0; side < 4; side++) {
        let best = -1;
        windows.forEach(({ side: own, below, door }, i) => {
            if (own === side && door < 0 && below >= BANNER_WALL && below > (windows[best]?.below ?? 0)) {
                best = i;
            }
        });
        if (best >= 0) {
            chosen.push(best);
        }
    }
    return chosen.slice(0, MOST_BANNERS);
}
/** Hides all of it. */
export function clearAway({ matrices }: Pose): void {
    matrices.fill(0);
}
/**
 * Shows a part of the furniture, moved away from its place.
 * @param tall Share of its height that it has got already
 */
export function putUp({ matrices }: Pose, { def: { parts } }: LoadedModel, part: number, x = 0, y = 0, z = 0, tall = 1): void {
    const at = part * 12, { pivot } = parts[part];
    matrices.fill(0, at, at + 12);
    matrices[at] = matrices[at + 10] = 1;
    matrices[at + 5] = tall;
    matrices[at + 3] = pivot[0] + x;
    matrices[at + 7] = pivot[1] + y;
    matrices[at + 11] = pivot[2] + z;
}
export function takeAway({ matrices }: Pose, part: number): void {
    matrices.fill(0, part * 12, part * 12 + 12);
}
