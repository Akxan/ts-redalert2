import type { Wind } from "../../core/ParticlePool";
import type { SpriteRef } from "../../core/SpriteBank";
import type { Fabric } from "../../wreck/sprites/rubbleSprites";
import { getGlow, isFlat, MarkKind, type HitMark, type SurfacePoint, type TargetState } from "../HitState";
import type { Struck } from "../HitSurfaces";
import type { MarkLayer } from "../MarkLayer";
import { Face, getFace, type WallModel } from "./WallModel";
import { getMarkImage, type WallSprites } from "./wallSprites";
/** A mark glows as long as more than this is left of its heat. */
const HOT = 0.22;
const CENTER = { side: 1, above: 1, below: 1 };
/** Pixels towards the viewer, so that a wall never hides what is on it, and what stands or hangs in front of it. */
const NEARER = 3;
const IN_FRONT = 6;
/** World units that something hangs in front of the wall of a model. */
const OFF_WALL = 5;
/** Pictures per second of cloth in still air, and more of them with every unit of wind. */
const FLUTTER = 5;
const FLUTTER_PER_WIND = 0.05;
/** World units per second at which a cable swings as far as it can. */
const STRONG_WIND = 160;
interface Place {
    readonly x: number;
    readonly y: number;
    readonly z: number;
}
interface Spot extends Place {
    readonly model: WallModel;
    /** False where the picture of this state of the building has no wall. */
    readonly isOnWall: boolean;
}
/** Draws marks on the visible faces of buildings. */
export class WallMarks {
    private spots = new WeakMap<SurfacePoint, Spot>();
    constructor(private layer: MarkLayer, private sprites: WallSprites, private palette: number, private wind: Wind) { }
    /** @param light Tint of the map where the building stands */
    draw(model: WallModel, fabric: Fabric, { marks, repair }: TargetState, now: number, light: number): void {
        for (const mark of marks) {
            const spot = this.getSpot(mark, model);
            if (!spot.isOnWall) {
                continue;
            }
            if (isFlat(mark)) {
                const sprite = this.sprites.marks[mark.kind][fabric];
                this.add(sprite, getMarkImage(sprite, getFace(mark), mark.seed, getGlow(mark, now) > HOT), spot, light, NEARER);
            }
            else {
                this.drawLoose(mark, spot, now, light);
            }
        }
        const face = repair && getFace(repair.place);
        if (repair && face !== Face.Roof) {
            this.add(this.sprites.scaffold, face === Face.Left ? 0 : 1, this.getSpot(repair.place, model), light, IN_FRONT);
        }
    }
    /** What hangs on the wall of a model. Everything that lies flat on it is painted there. */
    hang(mark: HitMark, { x, y, z, outX, outY, outZ }: Struck, now: number, light: number): void {
        if (mark.kind !== MarkKind.Leak) {
            this.drawLoose(mark, { x: x + outX * OFF_WALL, y: y + outY * OFF_WALL, z: z + outZ * OFF_WALL }, now, light);
        }
    }
    private drawLoose({ kind, seed }: HitMark, spot: Place, now: number, light: number): void {
        const { cable, curtain, wet } = this.sprites;
        const breeze = Math.hypot(this.wind.x, this.wind.z);
        if (kind === MarkKind.Cable) {
            const swing = Math.sin(now * (1.9 + (seed % 5) * 0.2) + seed) * Math.min(1, 0.35 + breeze / STRONG_WIND);
            this.add(cable, (seed % cable.variants) * cable.frames + Math.round((swing + 1) * ((cable.frames - 1) / 2)), spot, light, IN_FRONT);
        }
        else if (kind === MarkKind.Cloth) {
            const step = Math.floor(now * (FLUTTER + breeze * FLUTTER_PER_WIND) + seed) % curtain.frames;
            this.add(curtain, (seed % curtain.variants) * curtain.frames + step, spot, light, IN_FRONT);
        }
        else {
            this.add(wet, seed % wet.variants, spot, light, NEARER);
        }
    }
    private add(sprite: SpriteRef, image: number, { x, y, z }: Place, light: number, nearer: number): void {
        this.layer.add(sprite, image, this.palette, x, y, z, light, nearer);
    }
    private getSpot(point: SurfacePoint, model: WallModel): Spot {
        let spot = this.spots.get(point);
        if (spot?.model !== model) {
            const { column, row } = model.getPixel(point);
            spot = { model, isOnWall: model.isCovered(column, row, CENTER), ...model.facade.place(column, row, { x: 0, y: 0, z: 0 }) };
            this.spots.set(point, spot);
        }
        return spot;
    }
}
