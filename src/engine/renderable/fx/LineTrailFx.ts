import * as THREE from 'three';
import { ObjectArt } from '@/game/art/ObjectArt';
import { getBeamColors, type BeamColors } from '@/engine/vfx/energy/beamColors';
import type { PixelStrokes } from '@/engine/vfx/energy/PixelStrokes';
import { StrokeFx } from '@/engine/vfx/energy/StrokeFx';
const MAX_POINTS = 48;
/** World units between two points of the trail. */
const POINT_DISTANCE = 50;
/** Lifetime of the usual trail at speed 1. */
const TRAIL_SECONDS = 2.5;
interface TrailPoint {
    x: number;
    y: number;
    z: number;
    born: number;
}
/** Tail of a missile that cools down in steps: white, bright, dark, broken into pixels. */
export class LineTrailFx extends StrokeFx {
    private colors: BeamColors;
    private lifeSeconds: number;
    /** The last entry is the missile itself. */
    private points: TrailPoint[] = [];
    private place = new THREE.Vector3();
    private isFinished = false;
    /**
     * @param color 0xRRGGBB
     * @param decrement The higher, the shorter the trail
     */
    constructor(private getTarget: () => THREE.Object3D | undefined, color: number, decrement: number, speed: number) {
        super('fx_linetrail', MAX_POINTS * 2);
        this.colors = getBeamColors(color);
        this.lifeSeconds = Math.min(4, (TRAIL_SECONDS * ObjectArt.DEFAULT_LINE_TRAIL_DEC) / Math.max(1, decrement) / speed);
    }
    /** The missile is gone, its trail fades. */
    finish(): void {
        this.isFinished = true;
    }
    protected draw(strokes: PixelStrokes, seconds: number): boolean {
        const { points } = this;
        const target = this.isFinished ? undefined : this.getTarget();
        if (target) {
            target.getWorldPosition(this.place);
            this.follow(seconds);
        }
        while (points.length && (points.length > MAX_POINTS || seconds - points[0].born > this.lifeSeconds)) {
            points.shift();
        }
        for (const isEdge of [true, false]) {
            for (let i = 1; i < points.length; i++) {
                this.strokePiece(strokes, points[i - 1], points[i], (seconds - points[i].born) / this.lifeSeconds, isEdge);
            }
        }
        return !this.isFinished || points.length > 1;
    }
    private follow(seconds: number): void {
        const { points, place } = this;
        const last = points[points.length - 2];
        const isFar = !last || Math.hypot(place.x - last.x, place.y - last.y, place.z - last.z) > POINT_DISTANCE;
        if (isFar || points.length < 2) {
            points.push({ x: place.x, y: place.y, z: place.z, born: seconds });
        }
        else {
            Object.assign(points[points.length - 1], { x: place.x, y: place.y, z: place.z, born: seconds });
        }
    }
    private strokePiece(strokes: PixelStrokes, from: TrailPoint, to: TrailPoint, age: number, isEdge: boolean): void {
        const { core, light, bright, dark } = this.colors;
        if (isEdge) {
            if (age < 0.45) {
                strokes.add(from.x, from.y, from.z, to.x, to.y, to.z, 4, dark, 0.5, 2);
            }
            return;
        }
        const color = age < 0.1 ? core : age < 0.25 ? light : age < 0.55 ? bright : dark;
        strokes.add(from.x, from.y, from.z, to.x, to.y, to.z, age < 0.25 ? 2 : 1, color, age < 0.55 ? 1 : age < 0.8 ? 0.7 : 0.35, 3);
    }
}
