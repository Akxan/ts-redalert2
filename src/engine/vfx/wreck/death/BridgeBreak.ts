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
const PLATES = 2.4;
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
    constructor(private tools: WreckTools) { }
    drop(death: DeckDeath): void {
        const { ctx, art, schedule } = this.tools;
        const { y, look, isHigh, isAlongX } = death;
        const x = death.x + death.width / 2;
        const z = death.z + death.depth / 2;
        if (isHigh) {
            ctx.signals.blast.emit({ x, y: y + 10, z, power: 0.6, kind: "building" });
        }
        if (!ctx.view.contains(x, y, z, SEEN_MARGIN)) {
            return;
        }
        ctx.signals.downfall.emit({ x, y, z, what: "bridge", fabric: death.fabric, size: BRIDGE_SIZE, seconds: isHigh ? fallSeconds(HIGH * LEVEL) : 0.3 });
        const frame = isHigh && !isAlongX ? FRAME_Y : FRAME_X;
        const row = look && art.getRow(look);
        const pictures = look && row !== undefined && !this.breakUp(death, look, frame) && !look.figure ? art.getDeck(look, frame) : undefined;
        if (pictures?.slabs) {
            this.dropSlabs(death, pictures.slabs, pictures, row!);
        }
        this.throwPieces(death);
        if (isHigh) {
            schedule.after(fallSeconds(HIGH * LEVEL), () => this.leaveRubble(death));
        }
    }
    /** The deck breaks into plates that let go one after the other. False without a picture or on slow devices. */
    private breakUp(death: DeckDeath, look: ObjectLook, frame: number): boolean {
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
        const count = Math.round(((width * depth) / (TILE * TILE)) * PLATES);
        const plates = shatterMassive(whole.solid, fillBoxes(boxes, middle, whole), inside, count, random);
        const rotation = fromDirection(0);
        solids.makeRoom(plates.length);
        for (const { solid, center } of plates) {
            const place = turnVector(rotation, whole.center.x + center.x, whole.center.y + center.y, whole.center.z + center.z);
            solids.palette.share(row);
            const plate = solids.add({
                members: [{ solid, x: 0, y: 0, z: 0 }], row, rotation: rotation.slice(), material: getMaterial(fabric), isHeld: true,
                x: x + width / 2 + place.x * VOXEL, y: ground + place.y * VOXEL, z: z + depth / 2 + place.z * VOXEL, bounce: 0.12, friction: 0.7,
                rust: figure?.rust, mud: figure?.mud, soot: figure?.soot, cover: figure, keep: figure ? random.range(60, 100) : random.range(16, 26),
            });
            if (plate) {
                schedule.after(random.range(0.03, isHigh ? 0.5 : 0.35), () => this.letGo(plate));
            }
        }
        solids.palette.release(row);
        return true;
    }
    /** One side of a plate gives way first. */
    private letGo(plate: Piece): void {
        const { ctx: { random }, debris } = this.tools;
        const { x, y, z } = plate.body;
        if (!plate.isGone) {
            plate.release(random.spread(50), random.range(-60, 30), random.spread(50), random.spread(1.3), random.spread(0.4), random.spread(1.3));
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
    private throwPieces(death: DeckDeath): void {
        const { ctx, debris } = this.tools;
        const { random, bodies, particles, palette, weather } = ctx;
        const types = getFabricTypes(debris, death.fabric);
        const tiles = (death.width * death.depth) / (TILE * TILE);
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
