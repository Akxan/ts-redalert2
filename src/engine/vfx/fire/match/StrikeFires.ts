import { Ring, type GroundZero } from "../../core/GroundZeros";
import { scorched, type Burn } from "../../core/scorched";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { getPlace } from "../../wreck/match/describe";
import type { MatchObject } from "../../wreck/match/matchTypes";
import type { TreeFires } from "../tree/TreeFires";
import type { TreePictures } from "../tree/TreePictures";
import { isWood } from "./matchFires";
const TILE = 256;
/** Soot where the heat hardly reaches, and how much is added up to the ring in which everything lies flat: on the side towards it, all over what grows, and all over what somebody has built. */
const SIDE = [0.45, 0.5] as const;
const GROWN = [0.3, 0.64] as const;
const BUILT = [0.2, 0.45] as const;
/** On what stands in the middle of the fire. */
const CORE = 0.85;
/** No two things burn alike. */
const LUCK = [0.88, 1.1] as const;
/** Trees that burn down to their wood at the same time, for each quality tier. The others only turn black. */
const TORCHES = [0, 4, 8, 14, 24, 32];
/** Seconds until all leaves are gone: the flash has lit the whole crown at once. */
const BURNING_SECONDS = [2.5, 6] as const;
interface Torch {
    tree: MatchObject;
    age: number;
    seconds: number;
}
/** Whatever the match leaves standing around one of the strongest explosions: the heat has blackened its side, and next to the hole only bare black wood is left of the trees. */
export class StrikeFires {
    private torches: Torch[] = [];
    constructor(private ctx: VfxContext, private world: VfxWorld, private trees: TreeFires) {
        ctx.zeros.onStrike.on((zero) => this.scorch(zero));
    }
    update(dt: number, pictures: TreePictures): void {
        this.torches = this.torches.filter((torch) => {
            const { tree, age, seconds } = torch, share = Math.min(1, age / seconds);
            if (!tree.isDestroyed) {
                this.trees.burn(tree, share, pictures);
            }
            torch.age += dt;
            return share < 1 && !tree.isDestroyed;
        });
    }
    private scorch(zero: GroundZero): void {
        const { ctx: { quality, random }, world: { game: { map } } } = this;
        const { x, z, reach } = zero;
        const seen = new Set<MatchObject>();
        for (let rx = Math.floor((x - reach) / TILE); rx * TILE < x + reach; rx++) {
            for (let ry = Math.floor((z - reach) / TILE); ry * TILE < z + reach; ry++) {
                const tile = map.tiles.getByMapCoords(rx, ry);
                for (const thing of (tile ? map.tileOccupation.getObjectsOnTile(tile) : []) as MatchObject[]) {
                    // The rubble that a house leaves on the map turns black like the house would.
                    if (seen.has(thing) || (thing.isDestroyed && !thing.isBuilding())) {
                        continue;
                    }
                    seen.add(thing);
                    const place = getPlace(thing), isTree = thing.isTerrain();
                    if (isTree || thing.isBuilding() || thing.isVehicle() || thing.isOverlay()) {
                        this.blacken(zero, thing, place.x, place.z, isTree ? GROWN : BUILT);
                    }
                    if (isTree && zero.ringAt(place.x, place.z) >= Ring.Flat && isWood(thing) && this.torches.length < TORCHES[quality.tier]) {
                        this.torches.push({ tree: thing, age: 0, seconds: random.range(...BURNING_SECONDS) });
                    }
                }
            }
        }
        scorched.version++;
    }
    private blacken(zero: GroundZero, thing: object, x: number, z: number, [least, more]: readonly [number, number]): void {
        const near = Math.min(1, (zero.reach - zero.distanceTo(x, z)) / (zero.reach - zero.flat));
        if (near <= 0) {
            return;
        }
        const { burns } = scorched, old = burns.get(thing), luck = this.ctx.random.range(...LUCK);
        const side = luck * (SIDE[0] + SIDE[1] * Math.sqrt(near)), soot = zero.ringAt(x, z) === Ring.Core ? CORE : luck * (least + more * near ** 1.2);
        const burn: Burn = { soot: Math.min(1, soot), side: Math.min(1, side), from: Math.atan2(zero.z - z, zero.x - x) };
        // The stronger one decides from where it was.
        burns.set(thing, old && old.side > burn.side ? { ...old, soot: Math.max(old.soot, burn.soot) } : burn);
    }
}
