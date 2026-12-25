import { fallSeconds, PACE } from "@/engine/view3d/things/proportions";
import type { SpriteRef } from "../../core/SpriteBank";
import type { ObjectLook } from "../art/ArtSource";
import { fillBoxes } from "../art/boxes";
import type { BuildingArt } from "../art/buildingArt";
import { locatePixel, type Footprint } from "../art/footprint";
import { shatterMassive } from "../solid/carve";
import type { Piece } from "../solid/Piece";
import { fromDirection, turnVector } from "../solid/rotation";
import { VOXEL } from "../units";
import { HEAP_MODELS } from "../pieces/DebrisTypes";
import type { Fabric } from "../sprites/rubbleSprites";
import { SEEN_MARGIN, type WreckTools } from "../WreckTools";
import { getDustRow, getFabricTypes, getMaterial } from "./fabric";
const TILE = 256;
const LEVEL = 104.5;
/** Levels of the map between a high bridge and the ground. */
const HIGH = 4;
/** Pictures of an undamaged piece along the x and the y axis of the map. */
const FRAME_X = 1;
const FRAME_Y = 10;
/** Levels of the map from the water to the road of a low bridge. */
const LOW = 0.55;
/** One piece of it sounds like a building this large. */
const BRIDGE_SIZE = 0.7;
/** Pieces for each tile of the deck. */
const PLATES = 3.6;
/** How far a collapse runs along a bridge in a second, in world units, and the seconds in which a piece belongs to the same one. */
const RUN = 1300, SAME = 0.5;
/** Seconds between the first crack of a piece and the fall of its last plate: it groans before it goes. */
const GROANING = [0.12, 0.75] as const;
/**
 * Where the deck goes through when it is half broken, like the holes in its model (`kindOf` in scripts/models/nature/bridges.mjs):
 * world units along and across the road from the middle of the piece, and their radius.
 */
const HOLES = [[-38, 179, 70], [51, -64, 70], [0, -282, 51]] as const;
/** The same in the pieces beside it, which crack towards the broken one. */
const CRACKS = [[-160, 141], [-179, -128], [160, 77], [173, -218]] as const;
/** Small plates per tile when only holes break out of it. */
const CRUMBS = 9;
/** Seconds in which the rubble below a high bridge heaps up. */
const RISING = 0.5;
/** One piece of a bridge, `y` is the height of its deck. */
export interface DeckDeath extends Omit<Footprint, "levels"> {
    look?: ObjectLook;
    fabric: Fabric;
    /** Hangs far above the ground instead of lying on the water. */
    isHigh: boolean;
    /** Direction of the bridge. */
    isAlongX: boolean;
}
/** Bridges break apart and drop their deck on whatever is below. */
export class BridgeBreak {
    /** The piece that went first, the others follow. */
    private first?: { x: number; z: number; time: number };
    constructor(private tools: WreckTools) { }
    /** It still stands, but in some places the road falls through. */
    crack(death: DeckDeath): void {
        const { ctx: { random, view }, art, debris, schedule } = this.tools;
        const { y, look, isHigh, isAlongX } = death, x = death.x + death.width / 2, z = death.z + death.depth / 2;
        if (!view.contains(x, y, z, SEEN_MARGIN)) {
            return;
        }
        const locate = (along: number, across: number) => isAlongX ? [x + along, z + across] : [x - across, z + along];
        const holes = HOLES.map(([along, across, radius]) => [...locate(along, across), radius]);
        if (look && art.getRow(look) !== undefined) {
            this.breakUp(death, look, isHigh && !isAlongX ? FRAME_Y : FRAME_X, CRUMBS, 0,
                (px, pz) => holes.some(([hx, hz, radius]) => Math.hypot(px - hx, pz - hz) < radius * 1.15));
        }
        for (const [hx, hz, radius] of holes) {
            this.throwPieces({ ...death, x: hx - radius / 2, z: hz - radius / 2, width: radius, depth: radius }, 9);
            schedule.after(random.range(0.05, 0.3), () => debris.puff(hx, y, hz, 22));
            this.hitWater(hx, hz, death, 3, 0.15);
        }
        for (const [along, across] of CRACKS) {
            const [cx, cz] = locate(along, across);
            schedule.after(random.range(0.15, 0.6), () => {
                debris.puff(cx, y, cz, 12);
                this.throwPieces({ ...death, x: cx - 30, z: cz - 30, width: 60, depth: 60 }, 14);
            });
        }
    }
    drop(death: DeckDeath): void {
        const { ctx, art, schedule, debris } = this.tools;
        const { y, look, isHigh, isAlongX } = death;
        const x = death.x + death.width / 2;
        const z = death.z + death.depth / 2;
        if (isHigh) {
            ctx.signals.blast.emit({ x, y: y + 10, z, power: 0.6, kind: "building" });
        }
        if (!ctx.view.contains(x, y, z, SEEN_MARGIN)) {
            return;
        }
        const frame = isHigh && !isAlongX ? FRAME_Y : FRAME_X, start = this.findStart(x, z);
        const row = look && art.getRow(look);
        const pictures = look && row !== undefined && !this.breakUp(death, look, frame, PLATES, start) && !look.figure ? art.getDeck(look, frame) : undefined;
        if (pictures?.slabs) {
            this.dropSlabs(death, pictures.slabs, pictures, row!);
        }
        schedule.after(start, () => {
            this.throwPieces(death);
            ctx.signals.downfall.emit({ x, y, z, what: "bridge", fabric: death.fabric, size: BRIDGE_SIZE, seconds: isHigh ? fallSeconds(HIGH * LEVEL) : 0.3 });
        });
        schedule.after(start + GROANING[0], () => debris.puff(x, y, z, 34));
        schedule.after(start + GROANING[1], () => this.throwPieces(death, 2));
        for (const share of [-0.33, 0, 0.33]) {
            const across = (isAlongX ? death.depth : death.width) * share;
            this.hitWater(isAlongX ? x : x + across, isAlongX ? z + across : z, death, 6, start + ctx.random.range(0.2, GROANING[1]));
        }
        if (isHigh) {
            schedule.after(start + GROANING[1] + fallSeconds(HIGH * LEVEL), () => this.leaveRubble(death));
        }
    }
    /** The collapse runs along the bridge: seconds until it comes to this place. */
    private findStart(x: number, z: number): number {
        const { schedule: { now: time } } = this.tools;
        if (!this.first || time - this.first.time > SAME) {
            this.first = { x, z, time };
        }
        return Math.min(3, Math.hypot(x - this.first.x, z - this.first.z) / RUN);
    }
    /** What falls into the water throws up a column of it. */
    private hitWater(x: number, z: number, { y, isHigh }: DeckDeath, size: number, seconds: number): void {
        const { ctx: { ground }, debris, schedule } = this.tools, floor = y - (isHigh ? HIGH : LOW) * LEVEL;
        if (ground.isWater(x, z)) {
            schedule.after(seconds + fallSeconds(y - floor), () => debris.plunge(x, floor, z, size));
        }
    }
    /**
     * The deck breaks into plates that let go one after the other. False without a picture or on slow devices.
     * @param perTile Plates for each tile
     * @param start Seconds until the first one falls
     * @param isLoose Which of them fall, all if left out
     */
    private breakUp(death: DeckDeath, look: ObjectLook, frame: number, perTile: number, start: number, isLoose?: (x: number, z: number) => boolean): boolean {
        const { ctx: { random }, art, solids, schedule } = this.tools;
        const { x, z, width, depth, fabric, isHigh } = death;
        const ground = death.y - (isHigh ? HIGH : 0) * LEVEL;
        const [right, down] = getPlaceOfPicture(death);
        const footprint = { x, y: ground, z, width, depth, levels: isHigh ? HIGH : LOW };
        const deck = solids.canShowBuildings ? art.getSolidDeck(look, frame, footprint, right, down, fabric) : undefined;
        const row = deck && art.takeRow(solids.palette, look, deck.paints);
        if (!deck || row === undefined) {
            return false;
        }
        const { whole, boxes, middle, inside } = deck, { figure } = look;
        const count = Math.round(((width * depth) / (TILE * TILE)) * perTile);
        const plates = shatterMassive(whole.solid, fillBoxes(boxes, middle, whole), inside, count, random);
        const rotation = fromDirection(0);
        solids.makeRoom(plates.length);
        for (const { solid, center } of plates) {
            const place = turnVector(rotation, whole.center.x + center.x, whole.center.y + center.y, whole.center.z + center.z);
            const middleX = x + width / 2 + place.x * VOXEL, middleZ = z + depth / 2 + place.z * VOXEL;
            if (isLoose && !isLoose(middleX, middleZ)) {
                continue;
            }
            solids.palette.share(row);
            const plate = solids.add({
                members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation: rotation.slice(), material: getMaterial(fabric), isHeld: true,
                x: middleX, y: ground + place.y * VOXEL, z: middleZ, bounce: 0.12, friction: 0.7,
                rust: figure?.rust, mud: figure?.mud, soot: figure?.soot, cover: figure, keep: figure ? random.range(60, 100) : random.range(16, 26),
            });
            if (plate) {
                const wait = start + (isLoose ? random.range(0.02, 0.3) : random.range(...GROANING));
                this.shake(plate, Math.max(0, wait - 0.45), wait);
                schedule.after(wait, () => this.letGo(plate, !!isLoose));
            }
        }
        solids.palette.release(row);
        return true;
    }
    /** It trembles between its cracks before it falls. */
    private shake(plate: Piece, from: number, to: number): void {
        const { ctx: { random }, schedule } = this.tools;
        for (let at = from; at < to; at += 0.05) {
            const isLast = at + 0.05 >= to;
            schedule.after(at, () => {
                if (!plate.isGone && plate.isHeld) {
                    plate.shiftX = isLast ? 0 : random.int(-1, 1);
                    plate.shiftY = isLast ? 0 : random.int(0, 1);
                }
            });
        }
    }
    /** One side of a plate gives way first. @param isStraight Falls through a hole and may not turn far before it is below the road */
    private letGo(plate: Piece, isStraight: boolean): void {
        const { ctx: { random }, debris } = this.tools;
        const { x, y, z } = plate.body;
        if (!plate.isGone) {
            const aside = isStraight ? 14 : 60, turn = isStraight ? 0.9 : 1.9;
            plate.shiftX = plate.shiftY = 0;
            plate.release(random.spread(aside), isStraight ? random.range(-90, -20) : random.range(-60, 60), random.spread(aside),
                random.spread(turn), random.spread(0.4), random.spread(turn));
            debris.puff(x, y, z, plate.reach);
        }
    }
    private dropSlabs(death: DeckDeath, sprite: SpriteRef, { places, fragments }: BuildingArt, row: number): void {
        const { ctx: { random }, slabs } = this.tools;
        const { isHigh } = death;
        const levels = isHigh ? HIGH : 0;
        const box = { ...death, y: death.y - levels * LEVEL, levels };
        const [middleRight, middleDown] = getPlaceOfPicture(death);
        places.forEach(([right, down], image) => slabs.add({
            sprite, image, row, ...locatePixel(box, right + middleRight, down + middleDown),
            vx: PACE * random.spread(110), vy: PACE * (isHigh ? random.range(-80, 60) : random.range(120, 420)), vz: PACE * random.spread(110),
            delay: random.range(0.02, isHigh ? 0.35 : 0.1), isFlat: true, material: getMaterial(death.fabric), fragments,
        }));
    }
    private throwPieces(death: DeckDeath, times = 1): void {
        const { ctx, debris } = this.tools;
        const { random, bodies, particles, palette, weather } = ctx;
        const types = getFabricTypes(debris, death.fabric);
        const tiles = (death.width * death.depth) / (TILE * TILE) * times;
        const place = () => [death.x + random.next() * death.width, death.y + random.range(0, 20), death.z + random.next() * death.depth] as const;
        for (let n = ctx.amount(3 * tiles); n > 0; n--) {
            bodies.spawn(random.pick(types), ...place(), random.spread(100), random.range(60, 280), random.spread(100));
        }
        const row = getDustRow(palette, death.fabric);
        for (let n = ctx.amount(2.5 * tiles * (1 - 0.7 * Math.max(weather.rain, weather.wetness))); n > 0; n--) {
            particles.spawn(debris.rollingDust, ...place(), random.spread(130), random.range(10, 90), random.spread(130), 1, row);
        }
    }
    /** What fell on land stays there. */
    private leaveRubble({ x, z, width, depth, fabric }: DeckDeath): void {
        const { ctx: { random, ground, decals, palette }, rubble } = this.tools;
        const sprite = rubble.heaps[fabric];
        for (let dx = TILE / 2; dx < width; dx += TILE) {
            for (let dz = TILE / 2; dz < depth; dz += TILE) {
                if (!ground.isWater(x + dx, z + dz)) {
                    decals.add({
                        sprite, image: random.int(0, sprite.variants - 1), palette: palette.row("master"),
                        x: x + dx, y: ground.groundY(x + dx, z + dz), z: z + dz, seconds: random.range(80, 110), models: HEAP_MODELS[fabric], rise: RISING,
                    });
                }
            }
        }
    }
}
/** Where the game puts the middle of the picture, in pixels from the north corner of the ground below. */
function getPlaceOfPicture({ isHigh, isAlongX }: DeckDeath): [number, number] {
    return [isAlongX ? -30 : 30, !isHigh ? 30 : isAlongX ? 15 : 0];
}
