import { Surface } from "../../core/GroundModel";
import { SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import { viewFrame } from "../../core/ViewFrame";
import type { Point } from "../Facade";
import type { LifeSprites } from "../lifeSprites";
import type { LifeStage } from "../LifeStage";
import type { Mood } from "./Mood";
import type { Scout } from "./Scout";
interface Butterfly extends Point {
    heading: number;
    height: number;
    beat: number;
    color: number;
    left: number;
    isScared: boolean;
}
const MAX_BUTTERFLIES = 4;
const SPEED = 105;
const FADE = 0.6;
/** Size beside models, whose proportions are true. */
const MODEST = 0.4;
/** Open and closed wings, closed ones only for a moment. */
const WINGS = [0, 0, 1, 2, 1];
/** Share of the air that carries them along, and its speed from which on they give up and are blown away. */
const CARRIED = 0.85;
const TOO_MUCH = 420;
const point: Point = { x: 0, y: 0, z: 0 };
const flow = { x: 0, y: 0, z: 0 };
/** They flutter over the grass while the sun shines and nobody shoots. */
export class Butterflies {
    private butterflies: Butterfly[] = [];
    private pause = 3;
    constructor(private ctx: VfxContext, private stage: LifeStage, private sprites: LifeSprites, private scout: Scout) { }
    get count(): number {
        return this.butterflies.length;
    }
    update(dt: number, { isCalm, gloom }: Mood): void {
        const { random } = this.ctx;
        const isWelcome = isCalm && gloom < 0.35;
        this.pause -= dt;
        if (this.pause <= 0) {
            this.pause = random.range(3, 9);
            if (isWelcome) {
                this.add();
            }
        }
        for (const butterfly of this.butterflies) {
            butterfly.left -= isWelcome ? dt : dt * 6;
            this.flutter(butterfly, dt);
        }
        this.butterflies = this.butterflies.filter(({ x, y, z, left }) => left > 0 && this.ctx.view.contains(x, y, z, 30));
    }
    draw(): void {
        const { palette, light, models } = this.ctx, scale = models.isShown ? MODEST : 1;
        for (const { x, y, z, beat, color, left } of this.butterflies) {
            const wings = WINGS[Math.floor(beat * WINGS.length) % WINGS.length];
            this.stage.put(this.sprites.butterfly, color * this.sprites.butterfly.frames + wings, palette.row("master"),
                x, y, z, Math.min(1, left / FADE), light.tintAt(x, z), 8, SpriteFlag.None, scale);
        }
    }
    add(): void {
        const { random, ground } = this.ctx;
        if (this.butterflies.length < MAX_BUTTERFLIES && this.scout.pick(point) && ground.surfaceAt(point.x, point.z) === Surface.Grass && !ground.hasRoof(point.x, point.z)) {
            this.butterflies.push({
                ...point, heading: random.range(0, Math.PI * 2), height: random.range(60, 130), beat: random.next(),
                color: random.int(0, this.sprites.butterfly.variants - 1), left: random.range(9, 20), isScared: false,
            });
        }
    }
    frighten(x: number, z: number, radius: number): void {
        for (const butterfly of this.butterflies) {
            if (!butterfly.isScared && Math.hypot(butterfly.x - x, butterfly.z - z) < radius) {
                butterfly.isScared = true;
                butterfly.heading = Math.atan2(butterfly.z - z, butterfly.x - x);
                butterfly.left = Math.min(butterfly.left, 2.5);
            }
        }
    }
    clear(): void {
        this.butterflies.length = 0;
    }
    private flutter(butterfly: Butterfly, dt: number): void {
        const { random, ground, wind } = this.ctx;
        const speed = butterfly.isScared ? SPEED * 2.6 : SPEED;
        butterfly.heading += random.spread(9) * dt * (butterfly.isScared ? 0.3 : 1);
        butterfly.beat = (butterfly.beat + dt * 3.4) % 1;
        butterfly.height = Math.min(butterfly.isScared ? 500 : 170, Math.max(35, butterfly.height + (random.spread(260) + (butterfly.isScared ? 120 : 0)) * dt));
        flow.x = wind.x * 0.4;
        flow.y = 0;
        flow.z = wind.z * 0.4;
        if (viewFrame.isSolid && !this.ctx.air.isCalm(butterfly.x, butterfly.z)) {
            this.ctx.air.at(butterfly.x, butterfly.y, butterfly.z, flow);
            if (Math.hypot(flow.x, flow.z) > TOO_MUCH) {
                this.frighten(butterfly.x - flow.x, butterfly.z - flow.z, Math.hypot(flow.x, flow.z) + 1);
            }
            flow.x *= CARRIED;
            flow.z *= CARRIED;
            butterfly.height = Math.min(700, Math.max(20, butterfly.height + flow.y * CARRIED * dt));
        }
        butterfly.x += (Math.cos(butterfly.heading) * speed + flow.x) * dt;
        butterfly.z += (Math.sin(butterfly.heading) * speed + flow.z) * dt;
        const target = ground.groundY(butterfly.x, butterfly.z) + butterfly.height + Math.sin(butterfly.beat * Math.PI * 2) * 12;
        butterfly.y += (target - butterfly.y) * Math.min(1, dt * 7);
    }
}
