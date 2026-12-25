import { EffectsQuality } from "@/performance/quality/VisualQuality";
import { NEUTRAL_TINT } from "../core/LightGrid";
import type { VfxContext } from "../core/VfxContext";
import type { BuildingLooks } from "./BuildingLooks";
import type { Facade, Point } from "./Facade";
import type { GroundDust } from "./GroundDust";
import type { LifeStage } from "./LifeStage";
import type { LifeTypes } from "./LifeTypes";
import type { LifeBuilding } from "./matchTypes";
import { SiteCrew } from "./SiteCrew";
import type { Site } from "@/engine/view3d/things/site/Site";
const MAX_WORKS = 12;
/** Nobody works longer than this, even if the end is never announced. */
const MAX_SECONDS = 15;
/** Part of the time in which the ground is dug up and raises more dust. */
const DIGGING = 0.35;
const SEAM_TRIES = 5;
interface Welder extends Point {
    /** Seconds until it moves to another seam. */
    stay: number;
    /** Seconds until the torch goes on or off. */
    pulse: number;
    isBurning: boolean;
    /** There is nothing to do at the moment. */
    isIdle: boolean;
    view: number;
}
interface Work {
    building: LifeBuilding;
    isSelling: boolean;
    getProgress: () => number;
    welders: Welder[];
    age: number;
    step: number;
    facade: Facade;
    /** The picture before, to find out where something was added. */
    previous?: Facade;
    crates: number;
    /** What the 3D view shows of it, also when it is over. */
    site?: Site;
}
const point: Point = { x: 0, y: 0, z: 0 };
/** Buildings that go up or come down: torches at the upper edge of what stands so far, dust at its foot. */
export class BuildingWorks {
    private works: Work[] = [];
    private readonly crew: SiteCrew;
    constructor(private ctx: VfxContext, private types: LifeTypes, private stage: LifeStage, private looks: BuildingLooks,
        private dust: GroundDust) {
        this.crew = new SiteCrew(ctx, types, dust);
    }
    get count(): number {
        return this.works.length;
    }
    has(building: LifeBuilding): boolean {
        return this.works.some((work) => work.building === building);
    }
    /** @param getProgress Share of the work that is done, 0 to 1 */
    start(building: LifeBuilding, isSelling: boolean, getProgress: () => number): void {
        this.stop(building);
        const { tier } = this.ctx.quality;
        if (tier <= EffectsQuality.Minimal) {
            return;
        }
        const ground = this.looks.getGround(building);
        if (building.rules.wall || this.works.length >= MAX_WORKS) {
            this.settle(ground, 0.5);
            return;
        }
        const { tilesX, tilesY } = ground.site;
        const crew = tier <= EffectsQuality.Low || isSelling ? 1 : Math.min(3, 1 + Math.floor((tilesX * tilesY) / 4));
        this.works.push({
            building, isSelling, getProgress, age: 0, step: -1, facade: ground,
            welders: Array.from({ length: crew }, () => ({ x: 0, y: 0, z: 0, stay: 0, pulse: 0, isBurning: false, isIdle: false, view: 0 })),
            crates: isSelling ? 2 + Math.min(6, tilesX * tilesY) : 0,
        });
    }
    /** The last piece is in its place, or the last one was carried away. */
    finish(building: LifeBuilding): void {
        const work = this.works.find((other) => other.building === building);
        if (work) {
            this.stop(building);
            if (work.site) {
                if (work.isSelling) {
                    this.crew.clear(work.site);
                }
                else {
                    this.crew.settle(work.site, 1);
                    this.crew.polish(work.site);
                }
            }
            else if (work.isSelling) {
                this.clearSite(work);
            }
            else {
                this.settle(work.facade, 1);
                this.polish(work.facade);
            }
        }
    }
    stop(building: LifeBuilding): void {
        this.works = this.works.filter((work) => work.building !== building);
    }
    update(dt: number): void {
        for (const work of this.works) {
            work.age += dt;
            if (work.age > MAX_SECONDS || !work.building.isSpawned) {
                this.stop(work.building);
            }
            else {
                this.updateWork(work, dt);
            }
        }
    }
    private updateWork(work: Work, dt: number): void {
        const site = this.ctx.models.findSite(work.building);
        if (site) {
            if (!work.site) {
                // Until its model was there they stood where the classic view has its walls.
                work.welders.forEach((welder) => (welder.stay = 0));
            }
            work.site = site;
            this.crew.update(site, dt);
            for (const welder of work.welders) {
                if (this.movesOn(welder, dt)) {
                    welder.isIdle = !this.crew.findSeam(site, welder);
                }
                this.weld(welder, dt, this.crew.getHeat(site));
            }
            if (work.crates && this.ctx.random.chance(dt * 5)) {
                work.crates--;
                this.crew.dropCrate(site);
            }
            return;
        }
        if (this.ctx.models.find(work.building)) {
            // Its model is complete already, or not begun.
            return;
        }
        const progress = Math.min(1, Math.max(0, work.getProgress()));
        this.follow(work, work.isSelling ? 1 - progress : progress);
        const { facade } = work;
        for (const welder of work.welders) {
            if (this.movesOn(welder, dt)) {
                this.findSeam(work, welder);
            }
            this.weld(welder, dt);
        }
        const rate = (facade.outline.width / 9) * (progress < DIGGING ? 1.5 : 0.7);
        for (let i = this.ctx.amount(rate * dt); i > 0; i--) {
            this.raiseDust(facade, this.pickColumn(facade), 1);
        }
        if (work.crates && this.ctx.random.chance(dt * 5)) {
            work.crates--;
            this.dropCrate(facade);
        }
    }
    private follow(work: Work, progress: number): void {
        const steps = this.looks.countBuildSteps(work.building);
        const step = Math.min(steps - 1, Math.floor(progress * steps));
        const facade = step === work.step ? undefined : this.looks.getBuildStep(work.building, step);
        if (facade) {
            work.previous = work.step < 0 ? undefined : work.facade;
            work.facade = facade;
            work.step = step;
        }
    }
    /** @returns Is it time for another seam? */
    private movesOn(welder: Welder, dt: number): boolean {
        welder.stay -= dt;
        if (welder.stay > 0) {
            return false;
        }
        welder.stay = this.ctx.random.range(0.3, 0.7);
        return true;
    }
    /** @param sparks Share of them that fly */
    private weld(welder: Welder, dt: number, sparks = 1): void {
        const { ctx, types } = this;
        const { random, particles, kit, palette } = ctx;
        if (welder.isIdle) {
            return;
        }
        welder.pulse -= dt;
        if (welder.pulse <= 0) {
            welder.isBurning = !welder.isBurning;
            welder.pulse = welder.isBurning ? random.range(0.08, 0.24) : random.range(0.03, 0.12);
            if (welder.isBurning) {
                kit.flash(welder.x, ctx.ground.groundY(welder.x, welder.z), welder.z, 150, "electric", 0.14, 0.5);
            }
        }
        if (!welder.isBurning) {
            return;
        }
        welder.view = dt > 0 ? random.int(0, types.sprites.weld.frames - 1) : welder.view;
        const electric = palette.row("electric");
        this.stage.glow.add(types.sprites.weld, welder.view, electric, welder.x, welder.y, welder.z, 1, 0, 1, NEUTRAL_TINT, 14);
        if (welder.view < 2) {
            this.stage.glow.add(kit.sprites.glow[0], 0, electric, welder.x, welder.y, welder.z, 1, 0, 0.45, NEUTRAL_TINT, 13);
        }
        for (let i = ctx.amount(46 * sparks * dt); i > 0; i--) {
            particles.spawn(types.weldSpark, welder.x, welder.y, welder.z, random.spread(150), random.range(-40, 190), random.spread(150));
        }
        if (random.chance(dt * 3)) {
            particles.spawn(kit.wisp, welder.x, welder.y + 10, welder.z, 0, 60, 0);
        }
    }
    /** Looks for a place at the upper edge, best where the last picture added something. */
    private findSeam({ facade, previous }: Work, welder: Welder): void {
        let column = this.pickColumn(facade);
        let growth = 0;
        for (let i = 0; i < SEAM_TRIES; i++) {
            const other = this.pickColumn(facade);
            const before = previous?.outline.has(other) ? previous.outline.topAt(other) : facade.outline.bottomAt(other);
            const added = before - facade.outline.topAt(other);
            if (added > growth) {
                growth = added;
                column = other;
            }
        }
        facade.place(column, facade.outline.topAt(column) + this.ctx.random.int(1, 5), welder);
    }
    private pickColumn({ outline }: Facade): number {
        const { random } = this.ctx;
        for (let i = 0; i < SEAM_TRIES; i++) {
            const column = random.int(outline.left, outline.right);
            if (outline.has(column)) {
                return column;
            }
        }
        return outline.left;
    }
    private raiseDust(facade: Facade, column: number, strength: number): void {
        const { random } = this.ctx;
        facade.placeAtFoot(column, point);
        const out = random.range(30, 130) * strength;
        const along = random.spread(40);
        const isLeft = facade.isLeft(column);
        this.dust.puff(point.x, point.z, isLeft ? along : out, random.range(5, 40), isLeft ? out : along);
    }
    private dropCrate(facade: Facade): void {
        const { bodies, random } = this.ctx;
        if (!this.ctx.amount(1)) {
            return;
        }
        const column = this.pickColumn(facade);
        facade.place(column, facade.outline.topAt(column) + 4, point);
        const out = random.range(35, 110);
        const isLeft = facade.isLeft(column);
        bodies.spawn(random.chance(0.45) ? this.types.crate : this.types.plank, point.x, point.y, point.z,
            isLeft ? random.spread(35) : out, random.range(35, 140), isLeft ? out : random.spread(35));
    }
    /** A ring of dust runs out from below the walls. */
    private settle(facade: Facade, strength: number): void {
        const { outline } = facade;
        const count = this.ctx.amount((outline.width / 8) * strength);
        for (let i = 0; i < count; i++) {
            const column = Math.round(outline.left + ((i + this.ctx.random.next()) / count) * (outline.width - 1));
            if (outline.has(column)) {
                this.raiseDust(facade, column, 1.8);
            }
        }
    }
    private polish(facade: Facade): void {
        const { particles, random } = this.ctx;
        const { x, y } = facade.outline.highest();
        facade.place(x, y + 2, point);
        particles.spawn(this.types.glint, point.x, point.y, point.z, 0, 0, 0, 2);
        for (let i = this.ctx.amount(6); i > 0; i--) {
            const column = this.pickColumn(facade);
            facade.place(column, facade.outline.topAt(column) + 2, point);
            particles.spawn(this.types.steamJet, point.x, point.y, point.z, random.spread(40), random.range(80, 160), random.spread(40));
        }
    }
    private clearSite({ facade: { site, outline }, facade, building }: Work): void {
        const { random } = this.ctx;
        this.settle(this.looks.getGround(building), 1.2);
        for (let i = this.ctx.amount(site.tilesX * site.tilesY * 2); i > 0; i--) {
            this.dust.puff(site.x + random.spread(site.tilesX * 110), site.z + random.spread(site.tilesY * 110),
                random.spread(90), random.range(40, 130), random.spread(90));
        }
        for (let i = Math.min(4, 1 + Math.floor(outline.width / 60)); i > 0; i--) {
            this.dropCrate(facade);
        }
    }
}
