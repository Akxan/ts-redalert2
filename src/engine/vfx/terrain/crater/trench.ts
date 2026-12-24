import type { TerrainGrid } from "../TerrainGrid";
import type { TerrainPage } from "../TerrainPage";
/** World units from the edge of a track to ground that it leaves alone. */
const BESIDE = 28;
/** How deep a heavy track gets into firm ground, what soaked ground adds, and the share of loose earth that it presses together. */
const FIRM = 1.6;
const SOAKED = 4;
const LOOSE = 0.3;
/** Broken rock is loose far down, but its pieces lie on each other and hold: what a track presses them together by, and how damp the dust is that comes up. */
const CRUSHED = 2;
const DUSTY = 0.3;
/** How much deeper it gets when many follow each other. Between the walls of a hollow the first one needs some of it. */
const WORN = 8;
/** How smooth it gets, so that the bars of the tracks are darker than the ground between them. */
const SMOOTH = 0.42;
/**
 * A wheel or track goes over a place in a crater or on its rim. There is nothing level to compare with,
 * so the ground on both sides of the groove limits its depth, however often somebody drives there.
 * @param aside Way of the place from the middle line of the track, along (-dirZ, dirX)
 * @param pressure 1 = the track of a heavy tank
 */
export function packDown(grid: TerrainGrid, page: TerrainPage, i: number, x: number, z: number, dirX: number, dirZ: number, aside: number,
    halfWidth: number, pressure: number): void {
    const { relief, firm, damp, packed } = page;
    const reach = halfWidth + BESIDE;
    const levelAt = (way: number) => grid.dugAt(x - dirZ * (way - aside), z + dirX * (way - aside));
    const right = levelAt(reach);
    const left = levelAt(-reach);
    const beside = (left + right) / 2 + ((right - left) * aside) / (2 * reach);
    const isRock = !!page.rubble && page.rubble[i] > 0;
    const yields = LOOSE * Math.max(0, relief[i] - firm[i]);
    const give = (FIRM + SOAKED * grid.mudOf(page, i) + (isRock ? Math.min(CRUSHED, yields) : yields)) * pressure;
    relief[i] = Math.min(relief[i], Math.max(relief[i], beside - WORN) - give);
    // What was below the surface is still dark.
    damp[i] = Math.max(damp[i], Math.min(1, pressure) * (isRock ? DUSTY : 1));
    packed[i] = Math.max(packed[i], Math.min(1, SMOOTH * pressure));
}
