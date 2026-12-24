import { Vector3 } from "three";
import type { Figure } from "@/engine/view3d/model/Figure";
import { landAir } from "../terrain/paint/LandAir";
import type { LampSink } from "../core/LampLight";
import { MOST_HULLS } from "./dustShader";
import { paintEarth, SMALL_PUFF } from "./earth";
import { smooth, TILE, type IronContext } from "./IronContext";
import type { Field } from "./IronStage";
import { halfOf, middleOf } from "./middleOf";
import type { Guard } from "./Shells";
/** Seconds from the shot until the iron slams onto what it protects. */
export const SLAM_SECONDS = 0.95;
/** Until the last piece on the ground is gone. */
const END_SECONDS = SLAM_SECONDS + 7.4;
/** World units around the target in which the field works. */
const REACH = 3 * TILE;
/** Iron in the air by quality level, from Auto to Ultra. */
const PIECES = [0, 0, 380, 1200, 2500, 4200];
const DARK_RED = 0xa01c10;
const HOT = 0xff5a30;
const middle = new Vector3();
/**
 * The curtain comes down: iron rises out of the ground along the lines of a magnetic field, hangs there for a moment while the
 * sky above darkens, and slams together onto everything in the middle.
 */
export class Strike {
    /** People whom it has caught. */
    readonly bodies: Figure[] = [];
    private age = 0;
    private hasSlammed = false;
    /** @param y Of the ground or the bridge in the middle */
    constructor(private readonly ctx: IronContext, readonly x: number, private readonly y: number, readonly z: number,
        private readonly guards: readonly Guard[], private readonly field: Field | undefined) {
        if (field) {
            const { dust } = field;
            dust.place.set(x, y, z);
            dust.floor.measure(ctx, x, z, y);
            dust.count = PIECES[ctx.quality.tier];
            paintEarth(field.light.earth, ctx.ground.surfaceAt(x, z, y));
        }
        ctx.signals.iron.emit({ x, y: y + 60, z, kind: "rise", strength: 1 });
    }
    get isOver(): boolean {
        return this.age > END_SECONDS;
    }
    /** Somebody else needs the field. */
    stop(): void {
        this.age = END_SECONDS + 1;
        this.hide();
    }
    update(dt: number): void {
        const { x, z, field, ctx } = this;
        this.age += dt;
        const { age } = this;
        if (age < SLAM_SECONDS) {
            landAir.pull(this, x, z, REACH * 0.95, smooth(0.05, 0.6, age / SLAM_SECONDS));
            this.tearOut(dt);
        }
        else if (!this.hasSlammed) {
            this.hasSlammed = true;
            this.slam();
        }
        if (!field) {
            return;
        }
        if (this.isOver) {
            this.hide();
            return;
        }
        const { dust, light } = field, share = age / SLAM_SECONDS, after = age - SLAM_SECONDS;
        const hulls = this.placeHulls();
        dust.stage.set(age, SLAM_SECONDS, hulls, REACH);
        light.field.set(age, SLAM_SECONDS, after < 0 ? smooth(0.15, 0.55, share) * 0.85 : 1 - smooth(0, 0.28, after), 0);
        // The whirl comes down with the iron.
        const fall = smooth(0.74, 1.06, share);
        light.storm.set(900 - 520 * fall, 780 - 715 * fall, 400 - 360 * fall, smooth(0.02, 0.5, share) * (1 - smooth(0, 0.3, after)));
        const run = Math.max(0, after) / 0.75, dark = smooth(0.05, 0.6, share) * (1 - smooth(0, 0.35, after));
        light.ground.set(REACH * 1.25, dark, 60 + (REACH * 1.2 - 60) * (1 - (1 - Math.min(1, run)) ** 2), after > 0 ? Math.max(0, 1 - run) : 0);
        light.update(ctx.quality.tier > 2);
        if (after > END_SECONDS - SLAM_SECONDS - 0.05) {
            this.hide();
        }
    }
    light(lamps: LampSink): void {
        const { x, y, z, age } = this, share = age / SLAM_SECONDS, after = age - SLAM_SECONDS;
        if (after < 0) {
            lamps.add(x, y + 330, z, 900, DARK_RED, 0.75 * smooth(0.1, 0.8, share));
        }
        else if (after < 0.6) {
            lamps.add(x, y + 160, z, 1000, after < 0.12 ? HOT : DARK_RED, 1.5 * (1 - after / 0.6) ** 2);
        }
    }
    /** Earth flies up where the iron comes out of the ground. */
    private tearOut(dt: number): void {
        const { ctx, x, y, z, age } = this, { random, kit, ground, particles } = ctx;
        if (age > 0.55 * SLAM_SECONDS) {
            return;
        }
        for (let i = ctx.amount(70 * dt); i > 0; i--) {
            const angle = random.next() * Math.PI * 2, far = 120 + random.next() * 300, px = x + Math.cos(angle) * far, pz = z + Math.sin(angle) * far;
            const py = ground.floorY(px, pz, y);
            const isDust = random.chance(0.4);
            particles.spawn(isDust ? kit.dust : kit.chip, px, py + 4, pz, -Math.cos(angle) * 50, random.range(130, 330), -Math.sin(angle) * 50, isDust ? SMALL_PUFF : 1,
                kit.surfaceRow(ground.surfaceAt(px, pz, y)));
        }
    }
    private slam(): void {
        const { ctx, x, y, z, guards } = this, { kit, random, particles, ground, signals, palette } = ctx;
        ctx.air.blast(x, y, z, 72);
        kit.flash(x, y + 60, z, 420, "blood", 0.5, 1);
        for (const { figure, isInView } of guards) {
            if (figure && isInView) {
                const { place, model: { def: { bounds } }, scale } = figure, top = bounds[4] * scale;
                kit.burst(kit.spark, ctx.amount(13), place.x, place.y + top * 0.6, place.z, 520, 520);
            }
        }
        // A ring of dust runs outwards over the ground.
        for (let i = 0, count = ctx.amount(48); i < count; i++) {
            const angle = (i + random.next()) / count * Math.PI * 2, dx = Math.cos(angle), dz = Math.sin(angle), far = random.range(250, 400);
            const px = x + dx * far, pz = z + dz * far, speed = random.range(480, 920), surface = ground.surfaceAt(px, pz, y);
            // Some of it is iron.
            particles.spawn(kit.dust, px, ground.floorY(px, pz, y) + 8, pz, dx * speed, random.range(20, 90), dz * speed, random.chance(0.3) ? 2 : 1, i % 3 ? kit.surfaceRow(surface) : palette.row("oil"));
        }
        signals.iron.emit({ x, y: y + 60, z, kind: "slam", strength: 1 });
        signals.shock.emit({ x, y, z, strength: 0.9 });
        signals.surge.emit({ x, z, radius: REACH * 1.3, seconds: 0.9 });
        signals.ripple.emit({ x, z, radius: 330, height: 22 });
    }
    /** Where the iron flies to: units may have driven on. @returns how many there are */
    private placeHulls(): number {
        const { hulls } = this.field!.dust;
        let count = 0;
        const add = (figure: Figure) => {
            if (count < MOST_HULLS) {
                const { x, y, z } = middleOf(figure, middle);
                hulls[count++].set(x, y, z, halfOf(figure).girth);
            }
        };
        for (const { figure } of this.guards) {
            if (figure) {
                add(figure);
            }
        }
        this.bodies.forEach(add);
        return count;
    }
    private hide(): void {
        if (this.field) {
            this.field.dust.count = 0;
            this.field.light.hide();
        }
    }
}
