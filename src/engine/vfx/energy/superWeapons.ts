import { PIXEL_RISE } from "../core/SpriteBatch";
import { viewFrame } from "../core/ViewFrame";
import { ELECTRIC, RED, type BeamColors } from "./beamColors";
import { SkyBolt, type Anchor } from "./electricity";
import { CurtainFall } from "./ironCurtain";
import { Launch } from "./launch";
import type { Point } from "./ScreenLine";
import type { Act, Stage } from "./Stage";
import { StormCell, addStormPalettes, strikeGround, type StormPalettes } from "./StormCell";
import { StormShade } from "./StormShade";
import { getSurfaceY } from "./surface";
import { Echo, Implosion, RingWave, Shell, Slit } from "./timeEffects";
import type { ObjectShape } from "./weaponEnergy";
const TILE = 256;
const MAX_STORMS = 3;
const CURTAIN: BeamColors = { ...RED, core: RED.light };
/** Starts something after a while of match time. */
class Later implements Act {
    private start?: number;
    constructor(private ticks: number, private action: () => void) { }
    play({ ticks }: Stage): boolean {
        this.start ??= ticks;
        if (ticks - this.start < this.ticks) {
            return true;
        }
        this.action();
        return false;
    }
}
/** Weather storm, iron curtain, chronosphere and the launch of a nuclear missile. */
export class SuperWeapons {
    private shade: StormShade;
    private palettes: StormPalettes;
    private storms: StormCell[] = [];
    constructor(private stage: Stage) {
        this.shade = new StormShade(stage.ctx.root);
        this.palettes = addStormPalettes(stage.ctx);
    }
    update(dt: number): void {
        this.shade.hide();
        this.storms = this.storms.filter((storm) => storm.play(this.stage, dt));
    }
    /**
     * @param center On the ground
     * @param cloudY World height of the clouds
     * @param ticks Match time until it falls apart
     */
    openStorm(center: Point, cloudY: number, ticks: number): void {
        if (viewFrame.isSolid) {
            // `StormModule` shows it, and its bolts.
            return;
        }
        this.storms = [...this.storms.slice(1 - MAX_STORMS), new StormCell(center, cloudY, ticks, this.shade, this.palettes)];
    }
    /** A bolt of the storm hits the ground. */
    strike(target: Point): void {
        if (viewFrame.isSolid) {
            return;
        }
        const { stage } = this;
        const { ctx, kinds } = stage;
        const { random, kit, particles } = ctx;
        const { x, z } = target;
        const y = getSurfaceY(ctx, x, z, target.y);
        const place = { x, y, z };
        const storm = this.storms.find((other) => other.covers(target));
        const source = storm?.discharge(target) ?? { x: x + random.spread(260), y: y + 1500, z: z + random.spread(260) };
        stage.add(new SkyBolt(source, place, 4, ctx));
        strikeGround(stage, place);
        kit.burst(kinds.spark, ctx.amount(16), x, y + 20, z, 700, 900);
        kit.burst(kinds.melt, ctx.amount(8), x, y + 20, z, 420, 800);
        particles.spawn(kinds.glint, x, y + 30, z, 0, 0, 0, 2);
    }
    /** Protects an area of three by three tiles. In the 3D view `IronModule` shows it. */
    ironCurtain(center: Point): void {
        const { stage } = this;
        if (viewFrame.isSolid) {
            return;
        }
        stage.add(new CurtainFall(center, 2.6 * TILE, 1.7 * TILE));
        stage.add(new RingWave(center, 3 * TILE, 1.4 * TILE, 0.9, CURTAIN, 2, 0.35));
        stage.add(new Later(14, () => stage.ctx.kit.flash(center.x, center.y, center.z, 1.7 * TILE, "blood", 0.6, 1)));
    }
    /** In the 3D view `ChronoModule` shows this, the jumps and what is erased. @param ticks Match time until the things at `source` arrive at `target` */
    chronoshift(source: Point | undefined, target: Point | undefined, ticks: number): void {
        if (viewFrame.isSolid) {
            return;
        }
        const { stage } = this;
        const { kit, palette } = stage.ctx;
        if (source) {
            stage.add(new Implosion(source, 2.4 * TILE, ticks, ELECTRIC));
            stage.add(new Later(ticks, () => {
                stage.add(new RingWave(source, 2 * TILE, 40, 0.35, ELECTRIC));
                kit.flash(source.x, source.y, source.z, 1.7 * TILE, "electric", 0.4, 1);
            }));
        }
        if (target) {
            stage.add(new RingWave(target, 2.2 * TILE, 1.7 * TILE, 0.7, ELECTRIC, 1, 0.5));
            stage.add(new Later(ticks, () => {
                stage.add(new Shell(target, 0.6, palette.row("electric")));
                stage.add(new RingWave(target, 0.6 * TILE, 3 * TILE, 0.6, ELECTRIC));
                kit.flash(target.x, target.y, target.z, 1.7 * TILE, "electric", 0.6, 1);
            }));
        }
    }
    /** One thing jumps through time: a miner, a legionnaire, a unit in the chronosphere. */
    jump(from: Point | undefined, to: Point | undefined, shape: ObjectShape, arrived: Anchor): void {
        if (viewFrame.isSolid) {
            return;
        }
        const { stage } = this;
        const { ctx, kinds } = stage;
        for (const place of [from, to]) {
            if (place) {
                stage.add(new Slit(place, shape, place === from, ELECTRIC));
                ctx.kit.flash(place.x, place.y, place.z, 150 + shape.width * 5, "electric", 0.35, 0.8);
                ctx.kit.burst(kinds.mote, ctx.amount(3 + shape.width / 6), place.x, place.y + shape.height * 3, place.z, 160, 130);
            }
        }
        if (to) {
            stage.add(new Echo(arrived, shape, ELECTRIC));
        }
    }
    /** Something is gone from time for good: the gap closes and pulls in the air around it. */
    erase(place: Point, shape: ObjectShape): void {
        if (viewFrame.isSolid) {
            return;
        }
        const { stage } = this;
        const { ctx, kinds } = stage;
        const { x, y, z } = place;
        const radius = (shape.width / 2 + 14) * PIXEL_RISE;
        stage.add(new Slit(place, shape, true, ELECTRIC, 0.5));
        stage.add(new RingWave(place, radius, 20, 0.4, ELECTRIC, 1, 0.3));
        stage.add(new Later(6, () => {
            ctx.kit.flash(x, y, z, 170 + shape.width * 4, "electric", 0.4, 0.9);
            ctx.kit.burst(kinds.mote, ctx.amount(5 + shape.width / 5), x, y + shape.height * 3, z, 190, 220);
            ctx.particles.spawn(kinds.glint, x, y + shape.height * 3, z, 0, 0, 0, 2);
        }));
    }
    /**
     * @param missile Where the middle of the missile is right now
     * @param nozzle Pixels from there down to its engine
     */
    launch(pad: Point, missile: Anchor, nozzle: number): void {
        this.stage.add(new Launch(pad, missile, nozzle));
    }
    dispose(): void {
        this.shade.dispose();
    }
}
