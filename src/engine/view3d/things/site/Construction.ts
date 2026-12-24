import { AnimationType } from '@/engine/renderable/entity/building/AnimationType';
import { Coords } from '@/game/Coords';
import { BuildStatus } from '@/game/gameobject/Building';
import { SideType } from '@/game/SideType';
import type { Plot } from '../../ground/SiteGround';
import type { Figure } from '../../model/Figure';
import { hash } from '../hash';
import { findVehicleScale } from '../proportions';
import type { Moment, Wardrobe } from '../Skin';
import type { Site } from './Site';
import type { Unfolding } from './Unfolding';
/** Ticks in which a piece of a wall is up. It holds shots off from the first moment on. */
const WALL_TICKS = 8;
/** Share of the work on a wall after which its post stands, and only the arms to its neighbours are missing. */
const POST = 0.5;
/** Seconds until the lamps of a new house stay on, and until its machines run at full speed. */
const LIGHTING_UP = 0.75;
const STARTING = 1.6;
/** Share of the work in which machines that run come to rest before they are taken down. */
const STOPPING = 0.07;
/** A yard that was packed up looks there, in radians. */
const PACKED_DIRECTION = 1.5 * Math.PI;
/** Tells how much of a building stands, opens a building site while it goes up or comes down, and starts lamps and machines when it is finished. */
export class Construction {
    /** The work on it, undefined when nobody works there. */
    site?: Site;
    /** Share of it that stands, 1 = it is finished. */
    private share = 1;
    /** The construction vehicle that it comes out of or goes into. */
    private vehicle?: Unfolding;
    /** Handed over by the vehicle, before the work begins. */
    private parked?: Figure;
    /** Of a wall: how many arms it had until now. */
    private arms?: number;
    /** Tick at which the work began, and whether it takes the house down. */
    private since?: number;
    private isLeaving = false;
    /** Seconds since it was finished, and the time by which its machines run. Unknown if it has always stood there. */
    private age?: number;
    private clock = 0;
    /** @param unit Building of the match @param drawn its renderable */
    constructor(private readonly wardrobe: Wardrobe, private readonly unit: any, private readonly drawn: any) { }
    /** The vehicle that has just stood here becomes this building. Its figure belongs to it from now on. */
    unfoldFrom(vehicle: Figure): void {
        this.parked = vehicle;
    }
    /** Without a model of the yard there is nothing that a vehicle could unfold into. */
    dropVehicle(): void {
        this.removeVehicle(this.parked);
        this.parked = undefined;
    }
    /** Finds out how much of it stands. The ticks have to be counted from the first one on, even if nobody sees it yet. */
    read(moment: Moment): void {
        this.share = this.findShare(moment);
    }
    /**
     * @param dt Seconds since the last frame
     * @param isPosed Do the parts of the figure stand where they were in the last frame?
     * @returns Share of it that stands, 1 = it is finished
     */
    update(figure: Figure, dt: number, isPosed: boolean): number {
        const { wardrobe: { sites }, unit, share } = this;
        if (this.site && (share >= 1 || this.site.figure !== figure)) {
            this.close();
            // The lamps go on one after the other, and the machines start.
            this.age = this.clock = 0;
        }
        if (share < 1 && !this.site && sites) {
            const { isLeaving } = this;
            if (isLeaving && isPosed) {
                figure.pose.keep();
            }
            const { rules } = unit;
            const vehicle = this.parked ?? (isLeaving ? this.packUp(figure) : undefined);
            this.site = sites.begin(figure, {
                owner: unit.owner.country?.side === SideType.GDI ? 'allied' : 'soviet', plot: this.findPlot(), isLeaving,
                kind: unit.wallTrait ? 'wall' : rules.waterBound ? 'harbour' : 'house',
            });
            this.vehicle = vehicle && sites.unfold(vehicle, this.site.plan.side);
            this.parked = undefined;
        }
        if (this.age !== undefined) {
            this.age = Math.min(STARTING, this.age + dt);
            this.clock += dt * this.age / STARTING;
        }
        return share;
    }
    /** Are its lamps on? They flicker before they stay on. */
    get isLit(): boolean {
        const { site, age, unit: { id } } = this;
        return !site && (age === undefined || age > LIGHTING_UP || hash(id, Math.floor(age * 16), 3) < age / LIGHTING_UP);
    }
    /** The time by which its machines run. @param time Seconds since the beginning of the match */
    findTime(time: number): number {
        return this.age === undefined ? time : this.clock;
    }
    /** Puts the parts of the model where they are now. @returns Does anybody work there? */
    pose(): boolean {
        const { site, share } = this;
        if (!site) {
            return false;
        }
        if (this.isLeaving) {
            site.figure.pose.blend((1 - share) / STOPPING);
        }
        site.advance(share);
        site.pose();
        return true;
    }
    /** Hands out what is only there while somebody works, for the next picture. */
    show(): void {
        this.site?.show();
        if (this.vehicle && !this.vehicle.show(this.share) && !this.isLeaving) {
            this.removeVehicle(this.vehicle.figure);
            this.vehicle = undefined;
        }
    }
    dispose(): void {
        const { site, unit, wardrobe: { sites } } = this;
        if (unit.isDestroyed) {
            if (site) {
                sites?.wreck(site);
            }
            else if (!unit.wallTrait && !unit.rules.waterBound) {
                sites?.leave(this.findPlot());
            }
        }
        this.close();
        this.dropVehicle();
    }
    private close(): void {
        const { site, vehicle, wardrobe: { sites } } = this;
        if (site) {
            sites?.end(site.figure);
        }
        this.removeVehicle(vehicle?.figure);
        this.site = this.vehicle = undefined;
    }
    private removeVehicle(figure?: Figure): void {
        if (figure) {
            this.wardrobe.sites?.end(figure);
            this.wardrobe.figures.remove(figure);
        }
    }
    private findPlot(): Plot {
        const { tile: { rx, ry } } = this.unit, { width, height } = this.unit.getFoundation();
        return { rx, ry, width, height };
    }
    /** The vehicle that a yard is packed up into, where the match will put it. */
    private packUp({ place: { y } }: Figure): Figure | undefined {
        const { unit, wardrobe } = this, into = unit.unitOrderTrait?.getTasks?.().find((task: any) => task.morphInto)?.morphInto;
        const vehicle = into && wardrobe.make(into.imageName.toUpperCase(), unit.owner.color.asHex());
        if (vehicle) {
            const { x, y: z } = unit.art.foundationCenter ?? { x: 0, y: 0 };
            vehicle.place.set((unit.tile.rx + x + 0.5) * Coords.LEPTONS_PER_TILE, y, (unit.tile.ry + z + 0.5) * Coords.LEPTONS_PER_TILE);
            vehicle.face(PACKED_DIRECTION);
            vehicle.scale = findVehicleScale(vehicle.model);
            vehicle.pose.reset();
            vehicle.pose.compute();
        }
        return vehicle;
    }
    /** Counts the ticks from the moment on at which the match began with it: 0 = nothing is there .. 1 = complete. */
    private findShare({ tick, progress }: Moment): number {
        const { unit, wardrobe: { isBeginning, sites } } = this;
        if (unit.wallTrait) {
            return this.findWallShare(tick + progress);
        }
        const status: BuildStatus = unit.buildStatus, isLeaving = status === BuildStatus.BuildDown;
        if (status === BuildStatus.Ready) {
            this.since = undefined;
            return 1;
        }
        const ticks = sites?.ticks ?? 1;
        if (this.since === undefined || isLeaving !== this.isLeaving) {
            // What is there at the start of a match has been there for long. In the middle of one the pictures tell how far it is.
            this.since = isBeginning ? tick - ticks * (tick > ticks ? this.findPicture() : 1) : tick;
            this.isLeaving = isLeaving;
        }
        const share = Math.min(1, Math.max(0, (tick + progress - this.since) / ticks));
        return isLeaving ? 1 - share : share;
    }
    /** It is up soon, and when a neighbour comes it reaches out to it. */
    private findWallShare(now: number): number {
        let arms = 0;
        for (let bits = this.unit.wallTrait.wallType & 15; bits; bits >>= 1) {
            arms += bits & 1;
        }
        if (arms !== this.arms) {
            const isNew = this.arms === undefined;
            this.since = this.wardrobe.isBeginning || !isNew && arms < this.arms! ? -Infinity : isNew ? now : Math.max(this.since!, now - WALL_TICKS * POST);
            this.arms = arms;
        }
        return Math.min(1, Math.max(0, (now - this.since!) / WALL_TICKS));
    }
    /** How far the pictures of the classic view have come. */
    private findPicture(): number {
        const { currentAnimType, animObjects, animations } = this.drawn;
        const animation = currentAnimType === AnimationType.BUILDUP || currentAnimType === AnimationType.UNBUILD ? animations.get(animObjects.get(currentAnimType)?.[0]) : undefined;
        if (!animation) {
            return 1;
        }
        const { start, end } = animation.props;
        return Math.min(1, Math.max(0, (animation.getCurrentFrame() - start) / Math.max(1, end - start)));
    }
}
