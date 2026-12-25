import { Bolt } from "../beams/Bolt";
import { Drain } from "../beams/charges";
import { Gash } from "../beams/Gash";
import { BurntSpot } from "../beams/HotSpot";
import { Ray } from "../beams/Ray";
import { Torch } from "../beams/welding";
import { PIXEL_RISE } from "../core/SpriteBatch";
import type { LightColor } from "../core/VfxKit";
import { SoundWall } from "../waves/SoundWall";
import { ELECTRIC, getBeamColors, getLightColor, type BeamColors } from "./beamColors";
import { CoilAfterglow } from "./charging";
import { Crackle, Creep, getSparkRow, type Anchor } from "./electricity";
import { ScreenLine, type Point } from "./ScreenLine";
import { SonicWake } from "./sonic";
import type { Stage } from "./Stage";
import { Billow, COVERING_DEPTH, getSurfaceY, getWaterDepth, isWet } from "./surface";
import { RingWave } from "./timeEffects";
import type { ObjectShape } from "./weaponEnergy";
/** The unit or building that a beam hits. */
export interface ShotTarget {
    anchor: Anchor;
    shape: ObjectShape;
    /** Metal throws molten drops, flesh does not. */
    isMetal: boolean;
    /** A coil that is fed: it takes the energy in and nothing burns. */
    isFed?: boolean;
}
export interface Shot {
    source: Point;
    target: Point;
    /** Left out when it is the bare ground. */
    hit?: ShotTarget;
}
export interface PowerShot extends Shot {
    /** 1 to 4, see `getElectricPower` and `getLaserPower`. */
    power: number;
    /** How long it is there. */
    seconds: number;
    /** Where those stand to whom electricity jumps over. */
    others?: readonly Anchor[];
    /** Light of a crystal, and not of a lamp. */
    isPrism?: boolean;
}
/** World units between two pools of light below a beam. */
const LIGHT_DISTANCE = 620;
const MAX_LIGHTS = 4;
/** Things wider than this keep the heat away from the ground below them. */
const COVER_WIDTH = 60;
const SPECTRUM = ["fire", "gold", "toxic", "electric"];
/** Beats between two noises of something that eats its way through metal. */
const GRIND_BEATS = 7;
const line = new ScreenLine();
/** Everything around a beam of energy: light, sparks at both ends and along the way. The beam itself belongs to its projectile. */
export class Shots {
    private lastGrind = 0;
    constructor(private stage: Stage) { }
    /** @param color 0xRRGGBB */
    electric({ source, target, power, hit, seconds, others }: PowerShot, color: number = ELECTRIC.bright): void {
        const { stage } = this, { beams } = stage;
        const colors = getBeamColors(color);
        const light = getLightColor(color);
        const row = getSparkRow(stage, color);
        const { ctx, kinds } = stage;
        const { kit, random, particles } = ctx;
        const { x, y, z } = target;
        if (beams.isOn) {
            beams.add(new Bolt(beams, source, target, color, power, seconds, hit, others));
        }
        else {
            this.lightWay(source, target, light, 0.2, 0.45 + power * 0.12);
            stage.add(new Crackle(() => source, { width: 6 + power * 5, height: 4 + power * 3 }, 0.22, power, colors));
            kit.flash(x, y, z, 240 + power * 80, light, 0.3, 0.9);
        }
        if (hit?.isFed) {
            this.feed(hit, color);
            return;
        }
        kit.burst(kinds.spark, ctx.amount(5 + power * 4), x, y, z, 380 + power * 90, 500 + power * 80, 1, row);
        if (hit) {
            if (!beams.isOn) {
                stage.add(new Crackle(hit.anchor, hit.shape, 0.4 + power * 0.12, 2 + power, colors));
            }
            if (hit.isMetal) {
                kit.burst(kinds.melt, ctx.amount(2 + power * 2), x, y, z, 260, 620);
            }
        }
        this.heatGround(target, 34 + power * 12, 0.25 + power * 0.08, hit, true);
        const ground = this.onGround(target);
        if (!beams.isOn && isWet(ctx, x, z, ground.y)) {
            stage.add(new Creep(ground, 170 + power * 60, 4 + power, colors));
        }
        // Charge that is left in the air falls out of the way of the bolt.
        line.set(source, target);
        const drops = ctx.amount(Math.min(14, (line.length / 26) * (0.5 + power * 0.25)));
        for (let i = 0; i < drops; i++) {
            const place = line.at(random.next(), random.spread(7));
            particles.spawn(i & 1 ? kinds.mote : kinds.spark, place.x, place.y, place.z, random.spread(70), random.range(-40, 90),
                random.spread(70), 1, row);
        }
    }
    /** @param color 0xRRGGBB */
    laser({ source, target, power, hit, seconds, isPrism }: PowerShot, color: number): void {
        const { stage } = this;
        const { ctx, kinds, beams } = stage;
        const { kit, random, particles, palette } = ctx;
        const { x, y, z } = target;
        const light = getLightColor(color);
        const row = getSparkRow(stage, color);
        if (beams.isOn) {
            beams.add(new Ray(beams, source, target, color, power, seconds, hit, !!isPrism));
            this.burn(target, 30 + power * 12, hit);
        }
        else {
            this.lightWay(source, target, light, 0.18, 0.4 + power * 0.12);
            particles.spawn(kinds.glint, source.x, source.y, source.z, 0, 0, 0, power > 2 ? 2 : 1, row);
            particles.spawn(kinds.glint, x, y, z, 0, 0, 0, power > 1 ? 2 : 1, row);
            kit.flash(x, y, z, 220 + power * 70, light, 0.35, 0.9);
        }
        kit.burst(kinds.melt, ctx.amount((hit?.isMetal ? 6 : 3) + power * 3), x, y, z, 330 + power * 60, 640);
        // The beam breaks up into the colours of its light.
        const splinters = ctx.amount(power * 3);
        for (let i = 0; i < splinters; i++) {
            const angle = (i / splinters) * Math.PI * 2 + random.spread(0.4);
            const speed = random.range(300, 620);
            particles.spawn(kinds.spark, x, y, z, Math.cos(angle) * speed, random.range(80, 420), Math.sin(angle) * speed, 1,
                palette.row(SPECTRUM[i % SPECTRUM.length]), 0.8);
        }
        this.heatGround(target, 26 + power * 8, 0.3 + power * 0.08, hit);
        this.boilWay(source, target);
    }
    radiation({ source, target, hit }: Shot, colors: BeamColors): void {
        const { stage } = this;
        const { ctx, kinds } = stage;
        const { kit, random, particles } = ctx;
        const acid = ctx.palette.row("acid");
        this.lightWay(source, target, "acid", 0.55, 0.75);
        kit.flash(source.x, source.y, source.z, 200, "acid", 0.4, 0.9);
        kit.flash(target.x, target.y, target.z, 330, "acid", 0.7, 1);
        kit.burst(kinds.spark, ctx.amount(8), target.x, target.y, target.z, 270, 330, 1, acid);
        kit.burst(kinds.acid, ctx.amount(6), target.x, target.y, target.z, 170, 260);
        kit.burst(kinds.fume, ctx.amount(5), target.x, target.y, target.z, 60, 120);
        ctx.signals.corrode.emit({ x: target.x, y: target.y, z: target.z, strength: 0.9 });
        if (hit) {
            stage.add(new Crackle(hit.anchor, hit.shape, 0.6, 3, colors, "acid"));
        }
        else {
            this.heatGround(target, 34, 0.5);
        }
        // What it spits out falls down on its way.
        line.set(source, target);
        const drops = ctx.amount(Math.min(12, line.length / 15));
        for (let i = 0; i < drops; i++) {
            const { x, y, z } = line.at(random.next(), random.spread(4));
            particles.spawn(i % 3 ? kinds.spark : kinds.acid, x, y, z, random.spread(90), random.range(-30, 130), random.spread(90), 1, acid);
        }
    }
    /** A ray that takes things out of time. */
    chrono({ source, target }: Shot): void {
        const { ctx, kinds, beams } = this.stage;
        const { kit } = ctx;
        if (beams.isOn) {
            // `UnitStates` draws it for as long as it holds its target.
            return;
        }
        this.lightWay(source, target, "electric", 0.3, 0.4);
        kit.flash(target.x, target.y, target.z, 260, "electric", 0.45, 0.8);
        this.stage.add(new RingWave(this.onGround(target), 190, 40, 0.4, ELECTRIC, 1, 0.3));
        kit.burst(kinds.mote, ctx.amount(9), target.x, target.y, target.z, 210, 160);
    }
    /** @param source Who calls @param wave Where the front of the sound is right now */
    sonic(source: Point, wave: Anchor): void {
        const { beams } = this.stage;
        if (beams.isOn) {
            beams.add(new SoundWall(source, wave));
        }
        this.stage.add(new SonicWake(wave));
    }
    /** Repairs: white hot drops that fall and go on glowing. */
    weld({ x, y, z }: Point): void {
        const { ctx, kinds, beams } = this.stage;
        ctx.kit.burst(kinds.melt, ctx.amount(5), x, y, z, 190, 420);
        if (beams.isOn) {
            beams.add(new Torch({ x, y, z }, 0.5, ctx.random.range(1, 90)));
            return;
        }
        ctx.kit.flash(x, y, z, 170, "electric", 0.16, 0.7);
        ctx.particles.spawn(kinds.glint, x, y, z);
    }
    /** Something cuts through metal from the inside. */
    cut(anchor: Anchor): void {
        const { ctx, kinds, beams } = this.stage, place = anchor();
        if (!place) {
            return;
        }
        const { x, y, z } = place;
        if (beams.isOn) {
            beams.add(new Gash(anchor, ctx.random.range(1, 90)));
            if (Math.abs(beams.beat - this.lastGrind) > GRIND_BEATS) {
                this.lastGrind = beams.beat;
                ctx.signals.energy.emit({ x, y, z, noise: "grind", strength: 1 });
            }
        }
        else {
            ctx.kit.flash(x, y, z, 150, "fire", 0.14, 0.6);
        }
        ctx.kit.burst(kinds.melt, ctx.amount(7), x, y, z, 330, 560);
        ctx.kit.burst(ctx.kit.wisp, ctx.amount(1), x, y, z, 40, 110);
    }
    /** The energy climbs up a coil and gathers in its ball. */
    private feed({ anchor, shape }: ShotTarget, color: number): void {
        const foot = anchor();
        if (foot) {
            const { ctx, kinds, beams } = this.stage;
            const { x, y, z } = foot;
            if (beams.isOn) {
                beams.add(new Drain({ x, y, z }, { x, y: y + shape.height * PIXEL_RISE, z }, color, 0.5, true));
                return;
            }
            this.stage.add(new CoilAfterglow({ x, y, z }, shape.height, color, 0.5, true));
            ctx.particles.spawn(kinds.glint, x, y + shape.height * PIXEL_RISE, z, 0, 0, 0, 1, getSparkRow(this.stage, color));
        }
    }
    /** Pools of light below a beam, and on what it passes. */
    private lightWay(source: Point, target: Point, color: LightColor, seconds: number, strength: number): void {
        const { ctx } = this.stage;
        const distance = Math.hypot(target.x - source.x, target.z - source.z);
        const count = Math.min(MAX_LIGHTS, Math.floor(ctx.quality.groundLights / 3), Math.ceil(distance / LIGHT_DISTANCE));
        for (let i = 0; i < count; i++) {
            const t = i / count;
            const x = source.x + (target.x - source.x) * t;
            const z = source.z + (target.z - source.z) * t;
            ctx.kit.flash(x, ctx.ground.groundY(x, z), z, 230, color, seconds, strength);
        }
    }
    /** Soot on the ground, steam where water boils and snow melts. */
    private heatGround(target: Point, radius: number, strength: number, hit?: ShotTarget, isBolt = false): void {
        const { ctx } = this.stage;
        const { kit, terrain, weather } = ctx;
        if (hit && hit.shape.width > COVER_WIDTH) {
            return;
        }
        const place = this.onGround(target);
        const { x, y, z } = place;
        const depth = getWaterDepth(ctx, x, z, y);
        if (depth > COVERING_DEPTH) {
            kit.splash(x, y, z, 1.2);
            this.stage.add(new Billow(place, ctx.amount(radius / 7), radius * 1.5, "steam"));
            return;
        }
        if (depth > 1 || terrain.snowAt(x, z) > 0.15 || weather.wetness > 0.4) {
            this.stage.add(new Billow(place, ctx.amount(radius / 16), radius * 0.8, "steam"));
        }
        terrain.scorch(x, z, radius, strength);
        ctx.signals.scald.emit({ x, y, z, power: radius / 40, isBolt });
        kit.burst(kit.wisp, ctx.amount(3), x, y + 10, z, 60, 150);
    }
    /** The ground that a beam meets glows for a moment and stays black for a while. */
    private burn(target: Point, radius: number, hit?: ShotTarget): void {
        const { beams, ctx } = this.stage;
        if (hit && hit.shape.width > COVER_WIDTH) {
            return;
        }
        const place = this.onGround(target);
        if (!isWet(ctx, place.x, place.z, place.y)) {
            beams.add(new BurntSpot(place, radius, 1.6, ctx.random.range(1, 90)));
        }
    }
    /** Drops and flakes that a hot beam meets turn to steam. */
    private boilWay(source: Point, target: Point): void {
        const { ctx } = this.stage;
        const falling = Math.max(ctx.weather.rain, ctx.weather.snowfall);
        if (falling < 0.1) {
            return;
        }
        line.set(source, target);
        const puffs = ctx.amount(falling * Math.min(12, line.length / 24));
        for (let i = 0; i < puffs; i++) {
            const { x, y, z } = line.at(ctx.random.next(), ctx.random.spread(3));
            ctx.particles.spawn(ctx.kit.wisp, x, y, z, 0, 60, 0, 1, ctx.palette.row("steam"));
        }
    }
    private onGround({ x, y, z }: Point): Point {
        return { x, y: getSurfaceY(this.stage.ctx, x, z, y), z };
    }
}
