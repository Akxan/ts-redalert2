import type { HeavyBlock } from "../../core/BodyPool";
import type { VfxContext, VfxWorld } from "../../core/VfxContext";
import { getLandmarkKind, LandmarkKind } from "../../outdoors/landmarks/Landmarks";
import { Drive, UnitProfiles, type UnitProfile, type UnitType } from "../../traffic/UnitProfile";
import { measureBox } from "../../wreck/solid/box";
import type { Drifter, Plane } from "./Drifter";
const TILE = 256;
/** World units from the middle of a thing to its bark or its paint, and its height. */
const POSTS: Partial<Record<LandmarkKind, readonly [radius: number, height: number]>> = {
    [LandmarkKind.Tree]: [13, 400], [LandmarkKind.Mast]: [8, 500], [LandmarkKind.Lamp]: [6, 400], [LandmarkKind.Pole]: [5, 200], [LandmarkKind.Crate]: [30, 50], [LandmarkKind.Fence]: [15, 62],
};
/** What stops something else a little, and how it sounds: nothing gives way. */
const GRIP = 0.7;
const BOUNCE = 0.7;
/** Neighbours of a tile, for walls and fences that go on there. */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** Hulls of these stand on the ground. */
const GROUNDED = [Drive.Tracks, Drive.Wheels, Drive.Hover, Drive.Rotor, Drive.Jet, Drive.Wings, Drive.None];
/** Share of a hull below which there is room for something low, and how far a unit may be away in height. */
const LEVEL = 60;
/** World units per second of a unit whose place has only jumped. */
const ABSURD = 1600;
interface Post {
    readonly x: number;
    readonly z: number;
    readonly radius: number;
    readonly height: number;
    readonly isFence: boolean;
}
interface MapThing {
    readonly rules: { readonly name: string; readonly wall?: boolean };
    readonly tile?: { readonly rx: number; readonly ry: number };
    isTerrain?(): boolean;
    isOverlay?(): boolean;
    isBuilding?(): boolean;
}
interface Unit extends UnitType {
    readonly isSpawned: boolean;
    readonly direction?: number;
    readonly position: { readonly worldPosition: Readonly<{ x: number; y: number; z: number }> };
}
interface Hull {
    unit: Unit;
    profile: UnitProfile;
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirZ: number;
    vx: number;
    vz: number;
    reach: number;
}
/** What loose things roll against: hulls, wrecks, trunks, poles, walls and fences. */
export class Obstacles {
    private readonly posts = new Map<number, Post>();
    private readonly profiles: UnitProfiles;
    private readonly hulls: Hull[] = [];
    private readonly blocks: HeavyBlock[] = [];
    /** Place and radius of each block in a row, because every thing looks at every one of them. */
    private around = new Float64Array(256);
    private count = 0;
    private world?: VfxWorld;
    constructor(private readonly ctx: VfxContext) {
        this.profiles = new UnitProfiles();
    }
    connect(world: VfxWorld): void {
        this.world = world;
        const objects = world.game.getWorld?.();
        if (!objects) {
            return;
        }
        const add = world.guard((thing: MapThing) => this.add(thing)), remove = world.guard((thing: MapThing) => this.remove(thing));
        objects.getAllObjects().forEach((thing: MapThing) => this.add(thing));
        objects.onObjectSpawned.subscribe(add);
        objects.onObjectRemoved.subscribe(remove);
        world.onDispose(() => {
            objects.onObjectSpawned.unsubscribe(add);
            objects.onObjectRemoved.unsubscribe(remove);
        });
    }
    /** Call it once per frame while anything moves. */
    update(dt: number): void {
        const { world, hulls } = this;
        let count = 0;
        this.blocks.length = 0;
        this.ctx.bodies.heavies.forEach((heavy) => heavy.each?.(this.addBlock));
        if (this.around.length < this.blocks.length * 4) {
            this.around = new Float64Array(this.blocks.length * 8);
        }
        this.blocks.forEach(({ x, y, z, radius }, i) => {
            const { around } = this, at = i * 4;
            around[at] = x;
            around[at + 1] = y;
            around[at + 2] = z;
            around[at + 3] = radius;
        });
        for (const units of world ? [world.scan.vehicles, world.scan.aircraft] as Unit[][] : []) {
            for (const unit of units) {
                const profile = unit.isSpawned ? this.profiles.get(unit) : undefined;
                if (!profile || !GROUNDED.includes(profile.drive)) {
                    continue;
                }
                const { x, y, z } = unit.position.worldPosition;
                if (y > this.ctx.ground.floorY(x, z, y) + LEVEL) {
                    continue;
                }
                const hull = (hulls[count] ??= { unit, profile, x, y, z, dirX: 1, dirZ: 0, vx: 0, vz: 0, reach: 0 }), angle = ((unit.direction ?? 0) * Math.PI) / 180;
                const vx = hull.unit === unit ? (x - hull.x) / dt : 0, vz = hull.unit === unit ? (z - hull.z) / dt : 0, isSteady = Math.hypot(vx, vz) < ABSURD;
                hull.unit = unit;
                hull.profile = profile;
                hull.x = x;
                hull.y = y;
                hull.z = z;
                hull.vx = isSteady ? vx : 0;
                hull.vz = isSteady ? vz : 0;
                hull.dirX = -Math.sin(angle);
                hull.dirZ = -Math.cos(angle);
                hull.reach = Math.hypot(Math.max(profile.front, profile.rear), profile.side);
                count++;
            }
        }
        this.count = count;
    }
    /** Adds the sides that something is close to. @returns How many planes there are now */
    collect(thing: Drifter, planes: readonly Plane[], count: number): number {
        const { place: { x, y, z }, radius } = thing;
        for (let i = 0; i < this.count && count < planes.length; i++) {
            const hull = this.hulls[i], { reach } = hull, dx = x - hull.x, dz = z - hull.z;
            if (Math.abs(dx) > reach + radius || Math.abs(dz) > reach + radius) {
                continue;
            }
            const { profile: { front, rear, side, top }, dirX, dirZ, vx, vz } = hull;
            if (y > hull.y + top + radius) {
                continue;
            }
            const along = dx * dirX + dz * dirZ, across = dz * dirX - dx * dirZ, over = y - hull.y - top;
            const ahead = along > 0 ? along - front : -along - rear, aside = Math.abs(across) - side, most = Math.max(ahead, aside, over);
            if (most > radius) {
                continue;
            }
            if (most === over) {
                planes[count++].set(0, 1, 0, x, hull.y + top, z, GRIP, BOUNCE, 0.05, vx, vz);
                continue;
            }
            const isAhead = ahead > aside, way = (isAhead ? along : across) < 0 ? -1 : 1, nx = isAhead ? dirX * way : -dirZ * way, nz = isAhead ? dirZ * way : dirX * way;
            planes[count++].set(nx, 0, nz, x - nx * most, y, z - nz * most, GRIP, BOUNCE, 0, vx, vz);
        }
        const { around } = this;
        for (let i = 0; i < this.blocks.length && count < planes.length; i++) {
            const dx = x - around[i * 4], dy = y - around[i * 4 + 1], dz = z - around[i * 4 + 2], reach = around[i * 4 + 3] + radius;
            if (dx * dx + dy * dy + dz * dz <= reach * reach) {
                count = this.rest(thing, this.blocks[i], planes, count);
            }
        }
        const column = Math.floor(x / TILE), row = Math.floor(z / TILE), nextColumn = x - column * TILE < TILE / 2 ? -1 : 1, nextRow = z - row * TILE < TILE / 2 ? -1 : 1;
        for (let i = 0; i < 4 && count < planes.length; i++) {
            const post = this.posts.get(keyOf(column + (i & 1 ? nextColumn : 0), row + (i & 2 ? nextRow : 0)));
            if (post) {
                count = this.lean(thing, post, planes, count);
            }
        }
        return count;
    }
    clear(): void {
        this.count = this.hulls.length = this.blocks.length = 0;
    }
    private readonly addBlock = (block: HeavyBlock): void => {
        this.blocks.push(block);
    };
    /** The side of a wreck that it is closest to, however that one lies. */
    private rest({ place: { x, y, z }, radius }: Drifter, { x: atX, y: atY, z: atZ, rotation: r, support }: HeavyBlock, planes: readonly Plane[], count: number): number {
        const dx = x - atX, dy = y - atY, dz = z - atZ;
        const box = measureBox(support), ownX = r[0] * dx + r[3] * dy + r[6] * dz - box.x, ownY = r[1] * dx + r[4] * dy + r[7] * dz - box.y, ownZ = r[2] * dx + r[5] * dy + r[8] * dz - box.z;
        const outX = Math.abs(ownX) - box.halfX, outY = Math.abs(ownY) - box.halfY, outZ = Math.abs(ownZ) - box.halfZ, most = Math.max(outX, outY, outZ);
        // What lies in the middle of it was part of it or has got below it, and stays there.
        if (most > radius || most < -radius) {
            return count;
        }
        const axis = most === outX ? 0 : most === outY ? 1 : 2, side = (axis === 0 ? ownX : axis === 1 ? ownY : ownZ) < 0 ? -1 : 1;
        const nx = r[axis] * side, ny = r[axis + 3] * side, nz = r[axis + 6] * side;
        planes[count++].set(nx, ny, nz, x - nx * most, y - ny * most, z - nz * most, GRIP, BOUNCE, 0.02);
        return count;
    }
    /** The closest point of a post, or of a wall that runs on to its neighbours. */
    private lean({ place: { x, y, z }, radius }: Drifter, { x: atX, z: atZ, radius: thick, height, isFence }: Post, planes: readonly Plane[], count: number): number {
        const floor = this.ctx.ground.groundY(atX, atZ);
        if (y - radius * 0.5 > floor + height) {
            return count;
        }
        let nearX = atX, nearZ = atZ, least = Math.hypot(x - atX, z - atZ);
        if (isFence) {
            for (const [sideX, sideZ] of SIDES) {
                if (!this.posts.get(keyOf(Math.floor(atX / TILE) + sideX, Math.floor(atZ / TILE) + sideZ))?.isFence) {
                    continue;
                }
                const way = Math.min(TILE / 2, Math.max(0, (x - atX) * sideX + (z - atZ) * sideZ)), toX = atX + sideX * way, toZ = atZ + sideZ * way, far = Math.hypot(x - toX, z - toZ);
                if (far < least) {
                    least = far;
                    nearX = toX;
                    nearZ = toZ;
                }
            }
        }
        if (least > thick + radius || least < 0.5) {
            return count;
        }
        const nx = (x - nearX) / least, nz = (z - nearZ) / least;
        planes[count++].set(nx, 0, nz, nearX + nx * thick, y, nearZ + nz * thick, GRIP, BOUNCE, 0);
        return count;
    }
    private add(thing: MapThing): void {
        const { tile, rules } = thing, kind = thing.isOverlay?.() && rules.wall ? LandmarkKind.Fence
            : thing.isTerrain?.() || thing.isOverlay?.() || thing.isBuilding?.() ? getLandmarkKind(rules.name) : undefined;
        const size = kind === undefined ? undefined : POSTS[kind];
        if (tile && size) {
            this.posts.set(keyOf(tile.rx, tile.ry), { x: (tile.rx + 0.5) * TILE, z: (tile.ry + 0.5) * TILE, radius: size[0], height: size[1], isFence: kind === LandmarkKind.Fence });
        }
    }
    private remove({ tile, rules }: MapThing): void {
        if (tile && (rules.wall || getLandmarkKind(rules.name) !== undefined)) {
            this.posts.delete(keyOf(tile.rx, tile.ry));
        }
    }
}
const keyOf = (rx: number, ry: number) => rx * 4096 + ry;
