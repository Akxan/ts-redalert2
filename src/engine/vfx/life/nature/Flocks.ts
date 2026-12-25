import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { Point } from "../Facade";
import { BirdKind, type LifeSprites } from "../lifeSprites";
import type { LifeStage } from "../LifeStage";
import type { LifeObject } from "../matchTypes";
import { Flock, isDry } from "./Flock";
import type { Mood } from "./Mood";
import type { Scout } from "./Scout";
const MAX_FLOCKS = 2;
const SHY_RADIUS = 620;
const CHECK_SECONDS = 0.3;
const FAR = 1e4;
const ALTITUDE_PIXELS = 720 / PIXEL_RISE;
const PATH_SAMPLES = 16;
/** Pixels outside of the screen where a flock starts. */
const MARGIN = 110;
/** World units per second of a wind that is worth fighting, how many try it, and steps in world units in which the edge of the view is looked for. */
const STRONG_WIND = 330;
const BRAVE = 0.6;
const EDGE = { step: 160, most: 40, margin: 60 };
const point: Point = { x: 0, y: 0, z: 0 };
/** Now and then a few birds cross the battlefield or look for food on it. */
export class Flocks {
    private flocks: Flock[] = [];
    private pause: number;
    private check = 0;
    constructor(private ctx: VfxContext, private stage: LifeStage, private sprites: LifeSprites, private scout: Scout) {
        this.pause = ctx.random.range(6, 18);
    }
    get count(): number {
        return this.flocks.length;
    }
    update(dt: number, { isRough, isGale, gloom }: Mood, units: Iterable<LifeObject>): void {
        const { random, wind } = this.ctx, areBrave = isGale && viewFrame.isSolid;
        this.pause -= dt;
        if (this.pause <= 0) {
            this.pause = random.range(22, 55);
            if (gloom < 0.75 && !isRough) {
                this.send(random.chance(0.5));
            }
            else if (gloom < 0.75 && areBrave && random.chance(BRAVE)) {
                this.sendAgainstWind();
            }
        }
        this.check -= dt;
        if (this.check <= 0) {
            this.check = CHECK_SECONDS;
            for (const flock of this.flocks) {
                if (isRough && !areBrave) {
                    // From a point far upwind, so they leave with the wind.
                    flock.frighten(-wind.x * FAR, -wind.z * FAR, Infinity);
                }
                else if (flock.isFeeding) {
                    for (const { position: { worldPosition: { x, z } } } of units) {
                        flock.frighten(x, z, SHY_RADIUS);
                    }
                }
            }
        }
        for (const flock of this.flocks) {
            flock.update(dt);
        }
        this.flocks = this.flocks.filter((flock) => {
            if (!flock.isAlive) {
                flock.dispose();
            }
            return flock.isAlive;
        });
    }
    /** @param dt Seconds since the last picture */
    draw(dt: number): void {
        for (const flock of this.flocks) {
            flock.draw(dt);
        }
    }
    frighten(x: number, z: number, radius: number): void {
        for (const flock of this.flocks) {
            flock.frighten(x, z, radius);
        }
    }
    clear(): void {
        this.flocks.forEach((flock) => flock.dispose());
        this.flocks.length = 0;
    }
    /** Lets a flock enter from the side. */
    send(shallLand: boolean): void {
        const { view, random, quality } = this.ctx;
        if (this.flocks.length >= (quality.tier <= EffectsQuality.Low ? 1 : MAX_FLOCKS)) {
            return;
        }
        const side = random.sign();
        const slope = random.spread(0.35);
        const startX = view.centerX - side * (view.halfWidth + MARGIN);
        const startY = view.centerY + random.spread(view.halfHeight * 0.6) - slope * view.halfWidth;
        this.scout.find(startX, startY + ALTITUDE_PIXELS, point);
        const start = { x: point.x, y: point.y + 720, z: point.z };
        const landing = shallLand ? this.findMeadow() : undefined;
        let directionX = side;
        let directionY = slope;
        if (landing) {
            directionX = view.toScreenX(landing.x, landing.z) - startX;
            directionY = view.toScreenY(landing.x, landing.y, landing.z) - startY - ALTITUDE_PIXELS;
        }
        this.flocks.push(new Flock(this.ctx, this.stage, this.sprites, {
            kind: this.crossesWater(startX, startY + ALTITUDE_PIXELS, directionX, directionY) ? BirdKind.Gull : BirdKind.Crow,
            size: random.int(3, 6), start, directionX, directionY, landing,
        }));
    }
    /** In a gale a few of them struggle over the battlefield, with their beaks to the wind. */
    sendAgainstWind(): void {
        const { view, wind, random } = this.ctx, speed = Math.hypot(wind.x, wind.z);
        if (this.flocks.length || speed < STRONG_WIND || !this.scout.find(view.centerX, view.centerY + ALTITUDE_PIXELS, point)) {
            return;
        }
        const aheadX = -wind.x / speed, aheadZ = -wind.z / speed, aside = random.spread(400);
        const start = { x: point.x - aheadZ * aside, y: point.y + 720, z: point.z + aheadX * aside };
        for (let i = 0; i < EDGE.most && view.contains(start.x, start.y, start.z, EDGE.margin); i++) {
            start.x -= aheadX * EDGE.step;
            start.z -= aheadZ * EDGE.step;
        }
        this.flocks.push(new Flock(this.ctx, this.stage, this.sprites, {
            kind: random.chance(0.5) ? BirdKind.Gull : BirdKind.Crow, size: random.int(2, 5), start, directionX: aheadX - aheadZ, directionY: (aheadX + aheadZ) / 2,
        }));
    }
    /** Open ground without buildings where a flock may come down. */
    private findMeadow(): Point | undefined {
        const { ground } = this.ctx;
        for (let i = 0; i < 12; i++) {
            if (this.scout.pick(point) && isDry(ground, point.x, point.z) && !this.isTaken(point)) {
                return { ...point };
            }
        }
        return undefined;
    }
    private isTaken({ x, z }: Point): boolean {
        for (const [dx, dz] of [[0, 0], [256, 0], [-256, 0], [0, 256], [0, -256]]) {
            const tile = this.scout.tileAt(x + dx, z + dz);
            if (!tile || this.scout.objectsOn(tile).length) {
                return true;
            }
        }
        return false;
    }
    /** Gulls stay near lakes and rivers. */
    private crossesWater(startX: number, startY: number, directionX: number, directionY: number): boolean {
        const { view, random, ground } = this.ctx;
        const length = (view.halfWidth + MARGIN) * 2 / (Math.abs(directionX) || 1);
        let water = 0;
        for (let i = 0; i < PATH_SAMPLES; i++) {
            const way = random.next() * length;
            const found = this.scout.find(startX + directionX * way, startY + directionY * way + random.spread(60), point);
            water += found && ground.isWater(point.x, point.z) ? 1 : 0;
        }
        return water >= 2;
    }
}
