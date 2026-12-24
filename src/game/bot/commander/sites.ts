import type { GameApi } from '@/game/api/GameApi';
import { LandType } from '@/game/type/LandType';
import { distance, nearest, type Own, type Place, type Sight } from './Sight';
/** What matters for the place of a building. */
export enum Site {
    /** Close to the yard and away from the enemy. */
    Inside,
    /** Units have to get out of it. */
    Open,
    Ore,
    /** Between the base and the enemy. */
    Front,
    /** Near what an enemy in the air wants to hit. */
    Middle,
    Water
}
/** Cells on the side where a war factory lets its vehicles out. */
const WAY_OUT = 3;
/** Cells around a refinery in which its ore counts. */
const ORE_REACH = 13;
/** Places that are tried at most in one go. */
const TRIES = 60;
interface Rect {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
}
/**
 * Finds a place for a building beside what is already there, with ways between the houses.
 * @param front Where an enemy would come from
 */
export function findSite(sight: Sight, name: string, site: Site, front: Place): any {
    const { api, buildings } = sight, { foundation: { width, height } } = api.getBuildingPlacementData(name), { adjacent } = api.rulesApi.getBuilding(name) as { adjacent: number };
    const houses = buildings.filter(({ rules }) => !rules.wall), size = { width, height };
    const cells = findCells(api, houses, size, adjacent, site === Site.Water), weigh = createScale(sight, site, front, size, cells);
    // Gaps between the houses if there is room for them, and none if not.
    for (const gap of [1, 0]) {
        const taken = houses.map((house) => surround(house, gap)), free = cells.filter(({ rx, ry }) => !taken.some((rect) => overlaps(rect, { x: rx, y: ry, width: width + (site === Site.Open ? WAY_OUT * gap : 0), height })));
        const ranked = free.map((tile) => ({ tile, weight: weigh(tile) })).sort((a, b) => a.weight - b.weight || a.tile.rx - b.tile.rx || a.tile.ry - b.tile.ry);
        for (const { tile } of ranked.slice(0, TRIES)) {
            if (api.canPlaceBuilding(sight.name, name, tile)) {
                return tile;
            }
        }
        const rest = ranked.slice(TRIES), step = Math.max(1, Math.floor(rest.length / TRIES));
        for (let i = 0; i < rest.length; i += step) {
            if (api.canPlaceBuilding(sight.name, name, rest[i].tile)) {
                return rest[i].tile;
            }
        }
    }
    return undefined;
}
/** All upper corners with which a building of that size would stand near enough to another one. */
function findCells(api: GameApi, houses: readonly Own[], { width, height }: { width: number; height: number }, adjacent: number, onWater: boolean): any[] {
    const found = new Map<string, any>();
    for (const { rx, ry, foundation, rules } of houses) {
        if (rules.baseNormal) {
            const { width: w = 1, height: h = 1 } = foundation as { width?: number; height?: number };
            for (const tile of api.mapApi.getTilesInRect({ x: rx - adjacent - width, y: ry - adjacent - height, width: w + 2 * adjacent + width + 1, height: h + 2 * adjacent + height + 1 })) {
                if (!onWater === (tile.landType !== LandType.Water)) {
                    found.set(`${tile.rx},${tile.ry}`, tile);
                }
            }
        }
    }
    return [...found.values()];
}
function createScale({ home, ore, buildings }: Sight, site: Site, front: Place, { width, height }: { width: number; height: number }, cells: readonly any[]): (tile: Place) => number {
    const center = ({ rx, ry }: Place): Place => ({ rx: rx + width / 2, ry: ry + height / 2 }), away = distance(home, front) || 1;
    /** From -1 = behind the yard to 1 = before it. */
    const forward = (place: Place): number => ((place.rx - home.rx) * (front.rx - home.rx) + (place.ry - home.ry) * (front.ry - home.ry)) / away;
    switch (site) {
        case Site.Ore: {
            const [left, right, top, bottom] = [Math.min, Math.max, Math.min, Math.max].map((pick, i) => cells.length ? cells.reduce((edge, { rx, ry }) => pick(edge, i < 2 ? rx : ry), i % 2 ? -Infinity : Infinity) : 0);
            const near = ore.filter(({ rx, ry }) => rx > left - ORE_REACH && rx < right + ORE_REACH && ry > top - ORE_REACH && ry < bottom + ORE_REACH), refineries = buildings.filter(({ rules }) => rules.refinery);
            return (tile) => {
                const at = center(tile), other = nearest(refineries, at);
                let worth = 0;
                for (const field of near) {
                    const way = Math.abs(field.rx - at.rx) + Math.abs(field.ry - at.ry);
                    if (way < 2 * ORE_REACH) {
                        worth += field.worth / (4 + way);
                    }
                }
                return -worth * (other ? Math.min(1, 0.3 + distance(other, at) / 14) : 1) + distance(at, home) * 0.2;
            };
        }
        case Site.Front:
            return (tile) => distance(center(tile), front);
        case Site.Middle: {
            const guarded = buildings.filter(({ rules }) => rules.isBaseDefense && rules.name !== 'GAPILL' && rules.name !== 'NALASR');
            return (tile) => distance(center(tile), home) - Math.min(9, distance(center(tile), nearest(guarded, tile) ?? { rx: -99, ry: -99 }));
        }
        case Site.Water:
            return (tile) => distance(center(tile), home);
        default:
            return (tile) => distance(center(tile), home) + (site === Site.Inside ? 0.5 : -0.15) * forward(center(tile));
    }
}
function surround({ rx, ry, foundation, rules }: Own, gap: number): Rect {
    const { width = 1, height = 1 } = foundation as { width?: number; height?: number }, isTower = rules.isBaseDefense;
    const edge = isTower ? 0 : gap;
    return { x: rx - edge, y: ry - edge, width: width + 2 * edge + (rules.weaponsFactory ? WAY_OUT * gap : 0), height: height + 2 * edge };
}
function overlaps(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
