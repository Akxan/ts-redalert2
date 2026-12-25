import type { Vector3 } from "three";
import type { Entrance } from "@/engine/view3d/garrison/entrances";
import type { Outfit } from "@/engine/view3d/garrison/Outfit";
import type { HousePlan } from "@/engine/view3d/garrison/plan";
import type { Figure } from "@/engine/view3d/model/Figure";
import type { LoadedModel } from "@/engine/view3d/model/ModelLibrary";
import type { Pose } from "@/engine/view3d/model/Pose";
import type { UnitProfile } from "../traffic/UnitProfile";
import type { SmallFabric } from "../wreck/death/fabric";
import { Stronghold } from "./Stronghold";
import { approach, smooth, type Body, type DrawnPerson, type GarrisonContext, type MatchBuilding, type MatchPerson, type Point, type Tracer } from "./tools";
import { Entering, Leaving } from "./walkers";
import { Way, type Corner } from "./Way";
import { findWhereabouts, setWhereabouts } from "./whereabouts";
import type { WindowFx } from "./WindowFx";
import { Windows } from "./Windows";
/** Seconds in which a door opens and closes, and how long somebody holds it for the next one. */
const OPENING = 0.38;
const CLOSING = 0.8;
const HOLDING = 0.5;
/** World units before a door at which it begins to open for somebody, and behind it to let him pass. */
const NEAR_DOOR = 100;
const THROUGH = 40;
/** Share of a door that has to be open for somebody. */
const PASSABLE = 0.5;
/** World units before a closed door at which one waits, between two in a row, and around a door in which only one fits. */
const BEFORE = 26;
const APART = 37;
const DOORWAY = 46;
/** Seconds until the first one comes out, and between two of them. */
const FIRST = 0.35;
const NEXT = 0.34;
/** World units that somebody goes on against a house without a door before he is gone, and between two looks there. */
const AGAINST_WALL = 150;
const LOOK = 12;
/** Corner in the way through a door that is its threshold, counted from its end inside. */
const THRESHOLD = 2;
/** Percent of health below which whoever comes out is covered with dust, and clouds of it per second. */
const DUSTY = 34;
const CLOUDS = 5;
/** World units around a house that still belong to it on the screen, and the height of its middle. */
const MARGIN = 420;
const MIDDLE = 90;
/** World units per root of the power of a blast in which windows break. */
const BLAST_REACH = 150;
interface Door {
    readonly entrance: Entrance;
    /** How far it is open, 0..1. */
    share: number;
    /** Seconds until it closes again. */
    wait: number;
}
/** A house that people go into, fight from and come out of. It moves its doors and windows, and everybody around them. */
export class House implements Outfit {
    readonly model: LoadedModel;
    version = 0;
    /** Nobody is there or on the way, every door is shut and every window whole: the house can go on without all this. */
    isDone = false;
    private readonly doors: Door[];
    private readonly windows: Windows;
    private readonly stronghold: Stronghold;
    private readonly comers: Entering[] = [];
    private readonly goers: Leaving[] = [];
    private readonly place: Point;
    /** Is it on the screen? Whoever comes back to it finds everybody at his window. */
    private isInView = true;
    private team = 0;
    private color = 0;
    private brokenPanes = 0;
    private isAsleep = false;
    private health = 100;
    /** When its door was opened last to come out. */
    private lastLeft = -Infinity;
    private time = 0;
    /**
     * @param place Where it stands: somebody may be on his way in before it is drawn for the first time
     * @param isKnown Nobody was in there yet when it was seen last
     */
    constructor(private readonly ctx: GarrisonContext, private readonly fx: WindowFx, private readonly tracer: Tracer, readonly building: MatchBuilding, private readonly plan: HousePlan, fabric: SmallFabric, { x, y, z }: Readonly<Point>, private isKnown: boolean) {
        this.place = { x, y, z };
        this.model = plan.model;
        this.doors = plan.entrances.map((entrance) => ({ entrance, share: 0, wait: 0 }));
        this.windows = new Windows(ctx, fx, plan, fabric);
        this.stronghold = new Stronghold(ctx, fx, building, plan, this.windows);
        this.health = building.healthTrait.health;
    }
    get isShown(): boolean {
        return this.isInView;
    }
    get isDark(): boolean {
        return this.stronghold.isDark;
    }
    pose(pose: Pose): void {
        const { plan: { panes }, windows, doors } = this;
        for (let i = 0; i < panes.length; i++) {
            if (panes[i] >= 0 && windows.isBroken(i)) {
                pose.show(panes[i], false);
            }
        }
        for (const { share, entrance: { leaves, isOpen } } of doors) {
            for (const { part, axis: [x, y, z], angle } of share > 0 ? leaves : []) {
                if (isOpen) {
                    pose.show(part, false);
                }
                else {
                    pose.turn(part, x, y, z, angle * smooth(share));
                }
            }
        }
    }
    findMuzzle(target: Readonly<Point>): Vector3 | undefined {
        return this.plan.windows.length ? this.stronghold.findMuzzle(target, this.tick, this.place) : undefined;
    }
    /** Of the match. Everybody who asks for a shot in the same one gets the same window. */
    tick = 0;
    /** Somebody has got to the house, and the match has taken him away. @param stride How far he was with his steps, 0..1 */
    receive(person: MatchPerson, body: Body, profile: UnitProfile, stride: number): void {
        const { ctx, tracer, plan: { yard, entrances }, place } = this, { x, z } = body.figure.place;
        const route = yard.find(x - place.x, z - place.z), entrance = route && entrances[route.door];
        const corners: Corner[] = [[x, z]];
        if (route && entrance) {
            this.addCorners(corners, route.corners);
            entrance.path.slice(1).forEach((corner) => corners.push(this.toCorner(corner)));
        }
        else {
            corners.push(this.findWall(x, z));
        }
        const way = new Way(corners, this.heightAt), { marks } = way, gate = entrance ? marks[marks.length - 1 - THRESHOLD] : Infinity;
        this.comers.push(new Entering(ctx, tracer, person, body, way, gate, entrance ? route!.door : -1, profile, stride));
        this.isAsleep = this.isDone = false;
    }
    /** Somebody comes out: the match has him outside already. */
    release(person: MatchPerson, drawn: DrawnPerson, profile: UnitProfile, isRecruit: boolean): void {
        const { ctx, tracer, plan: { yard, entrances }, place, comers, goers, time } = this, { x, z } = person.position.worldPosition;
        const still = comers.findIndex((comer) => comer.person === person);
        let corners: Corner[], gate = 0, door = -1, wait = 0;
        if (still >= 0) {
            // He has not even been inside.
            const [comer] = comers.splice(still, 1);
            corners = [[comer.x, comer.z], [x, z]];
            comer.remove();
        }
        else {
            const route = yard.find(x - place.x, z - place.z), entrance = route && entrances[route.door];
            if (!route || !entrance) {
                setWhereabouts(person);
                return;
            }
            door = route.door;
            corners = entrance.path.map((corner) => this.toCorner(corner)).reverse();
            // The place before the door is on the ground, however high that is there.
            corners[corners.length - 1] = [corners[corners.length - 1][0], corners[corners.length - 1][1]];
            const outside: Corner[] = [];
            this.addCorners(outside, route.corners);
            corners.push(...outside.reverse().slice(1), [x, z]);
            wait = isRecruit ? 0 : Math.max(FIRST, this.lastLeft + NEXT - time);
            this.lastLeft = time + wait;
        }
        const way = new Way(corners, this.heightAt);
        if (door >= 0) {
            gate = way.marks[THRESHOLD];
        }
        goers.push(new Leaving(ctx, tracer, person, drawn, way, gate, door, profile, wait));
        if (this.building.healthTrait.health < DUSTY) {
            ctx.covers?.get(person)?.splash(0, 1);
        }
        this.isAsleep = this.isDone = false;
    }
    /** A shot leaves it. */
    fire(): void {
        const target = this.building.attackTrait?.currentTarget?.getWorldCoords();
        if (target && this.isInView && this.plan.windows.length) {
            this.stronghold.fire(target, this.tick, this.time, this.place);
        }
    }
    /** Something hits its wall. @param force 0..1 */
    strike(place: Readonly<Point>, force: number): void {
        const window = this.isTouched ? this.windows.find(place, this.place) : -1;
        if (window >= 0) {
            this.windows.hit(window, this.place, force);
            this.stronghold.startle(window, force, this.place);
            this.isAsleep = false;
        }
    }
    /** Something explodes near to it. */
    blast(from: Readonly<Point>, power: number): void {
        const { place, windows, plan, ctx: { random }, stronghold } = this, reach = BLAST_REACH * Math.sqrt(power);
        if (!this.isTouched || Math.hypot(from.x - place.x, from.z - place.z) > reach + MARGIN) {
            return;
        }
        plan.windows.forEach(({ x, y, z, nx, nz }, i) => {
            const dx = from.x - place.x - x, dy = from.y - place.y - y, dz = from.z - place.z - z, way = Math.hypot(dx, dy, dz), force = 1 - way / reach;
            // The walls keep it from the windows on the other side.
            if (force > 0 && dx * nx + dz * nz > -20) {
                if (random.chance(force * 1.4)) {
                    windows.hit(i, place, Math.min(1, force * 0.9));
                }
                stronghold.startle(i, Math.min(1, force * power), place);
                this.isAsleep = false;
            }
        });
    }
    update(dt: number, time: number, tick: number, figure: Figure): void {
        this.time = time;
        this.tick = tick;
        const { building, place, ctx: { view, models }, windows, stronghold, comers, goers } = this, units = building.garrisonTrait?.units;
        const { x, y, z } = figure.place, isInView = figure.isVisible && figure.state !== "ruin" && view.contains(x, y + MIDDLE, z, MARGIN);
        place.x = x;
        place.y = y;
        place.z = z;
        if (!isInView) {
            if (this.isInView) {
                this.finish();
                stronghold.remove(models.version);
                windows.setVisible(false);
            }
            this.isInView = this.isKnown = false;
            return;
        }
        if (!this.isInView) {
            this.isInView = true;
            this.isAsleep = false;
            windows.setVisible(true);
        }
        const inside = Math.max(0, (units?.length ?? 0) - comers.length);
        if (this.isAsleep && !inside) {
            return;
        }
        if (inside) {
            this.team = figure.team;
            this.color = building.owner.color.asHex();
        }
        this.lead(dt);
        let isMoving = comers.length > 0 || goers.length > 0;
        this.doors.forEach((door, i) => {
            isMoving = this.move(door, i, dt) || isMoving;
        });
        if (this.plan.windows.length) {
            const isBusy = stronghold.update(dt, place, this.team, inside, units, this.color, this.isKnown);
            isMoving = windows.update(dt, place, this.team, this.color) || isBusy || isMoving;
        }
        else {
            windows.update(dt, place, this.team, this.color);
        }
        this.isKnown = true;
        if (windows.version !== this.brokenPanes) {
            this.brokenPanes = windows.version;
            this.version++;
        }
        this.isAsleep = !isMoving;
        this.isDone = !isMoving && !windows.isTouched;
    }
    /** What changes slowly: how much of it burns, and whether it is night. Some times per second. */
    look(): void {
        const { building: { healthTrait: { health }, garrisonTrait }, windows, stronghold, place } = this;
        if (!this.isInView || !this.plan.windows.length) {
            return;
        }
        const inside = garrisonTrait?.units.length ?? 0;
        stronghold.dim(place, inside);
        if (this.isTouched) {
            stronghold.burn(place, health, !this.isKnown);
            this.isAsleep &&= this.health === health;
        }
        if (health >= 100 && this.health < 100 && !inside) {
            windows.mend();
            this.isAsleep = false;
        }
        this.health = health;
        for (const person of garrisonTrait?.units ?? []) {
            if (!findWhereabouts(person)) {
                setWhereabouts(person, stronghold.findRoom(place, person.id));
            }
        }
    }
    /** @returns Those who still come out of it: they go on without the house */
    remove(version: number): Leaving[] {
        const { comers, goers, windows, stronghold } = this;
        comers.forEach((comer) => comer.remove());
        comers.length = 0;
        windows.remove(version);
        stronghold.remove(version);
        goers.forEach((goer) => goer.hurry(this.ctx.random.next() * 0.3));
        return goers.splice(0);
    }
    /** Have soldiers changed anything about it? */
    private get isTouched(): boolean {
        return this.isInView && (this.windows.isTouched || !!this.building.garrisonTrait?.isOccupied());
    }
    /** Everybody is where he wants to go. */
    private finish(): void {
        this.comers.forEach((comer) => comer.remove());
        this.goers.forEach((goer) => goer.release());
        this.comers.length = this.goers.length = 0;
        this.doors.forEach((door, i) => {
            door.share = door.wait = 0;
            this.windows.showHall(i, false);
        });
        this.version++;
    }
    /** One after the other through the door. */
    private lead(dt: number): void {
        const { comers, goers, ctx: { random } } = this;
        for (let i = 0; i < comers.length; i++) {
            const comer = comers[i], { gate, entrance } = comer;
            let end = comer.at > gate || this.isPassable(entrance) ? Infinity : gate - BEFORE;
            for (let k = 0; k < i; k++) {
                if (comers[k].entrance === entrance && entrance >= 0) {
                    end = Math.min(end, gate - comers[k].gate + comers[k].at - APART);
                }
            }
            if (goers.some((goer) => goer.entrance === entrance && goer.delay <= 0 && Math.abs(goer.at - goer.gate) < DOORWAY) && comer.at < gate - DOORWAY / 2) {
                end = Math.min(end, gate - DOORWAY);
            }
            comer.update(dt, end);
        }
        for (let i = 0; i < goers.length; i++) {
            const goer = goers[i], { gate, entrance } = goer;
            // It falls shut behind the last one, who still has some way to go.
            let end = goer.at > gate || this.isPassable(entrance) ? Infinity : gate - BEFORE;
            for (let k = 0; k < i; k++) {
                if (goers[k].entrance === entrance && entrance >= 0 && goer.at < gate + APART) {
                    end = Math.min(end, gate - goers[k].gate + goers[k].at - APART);
                }
            }
            if (goer.at < gate - DOORWAY / 2 && comers.some((comer) => comer.entrance === entrance && Math.abs(comer.at - comer.gate) < DOORWAY)) {
                end = Math.min(end, gate - DOORWAY);
            }
            goer.update(dt, Math.max(goer.at, end));
            if (this.health < DUSTY && goer.isOutside && goer.at < gate + 160 && random.chance(dt * CLOUDS)) {
                this.fx.choke(goer.x, goer.y, goer.z);
            }
        }
        for (let i = comers.length - 1; i >= 0; i--) {
            if (comers[i].isGone) {
                comers.splice(i, 1);
            }
        }
        for (let i = goers.length - 1; i >= 0; i--) {
            if (goers[i].isGone) {
                goers.splice(i, 1);
            }
        }
    }
    private isPassable(entrance: number): boolean {
        const door = this.doors[entrance];
        return !door || door.entrance.isOpen || door.share >= PASSABLE;
    }
    /** @returns Whether it is not shut */
    private move(door: Door, number: number, dt: number): boolean {
        const { ctx: { signals }, windows, place } = this, { share: before, entrance: { isOpen, place: [x, y, z] } } = door;
        if (this.isNeeded(number)) {
            door.wait = HOLDING;
        }
        door.wait -= dt;
        const goal = door.wait > 0 ? 1 : 0;
        door.share = isOpen ? goal : approach(before, goal, dt / (goal ? OPENING : CLOSING));
        const { share } = door;
        if (share !== before) {
            this.version++;
            windows.showHall(number, share > 0);
            // It hits the wall beside it, or falls into its lock.
            if (!isOpen && (share === 1 || share === 0)) {
                const wx = place.x + x, wy = place.y + y + 30, wz = place.z + z;
                signals.clatter.emit({ x: wx, y: wy, z: wz, speed: share ? 150 : 185, material: "wood", surface: this.ctx.ground.surfaceAt(wx, wz, wy) });
            }
        }
        return share > 0;
    }
    private isNeeded(door: number): boolean {
        for (const { entrance, gate, at, isGone } of this.comers) {
            if (entrance === door && !isGone && gate - at < NEAR_DOOR && at < gate + THROUGH) {
                return true;
            }
        }
        for (const { entrance, gate, at, isGone, delay } of this.goers) {
            if (entrance === door && !isGone && delay < OPENING * PASSABLE && at < gate + THROUGH) {
                return true;
            }
        }
        return this.stronghold.isInDoorway(door);
    }
    private readonly heightAt = (x: number, z: number): number => {
        const { place, plan: { yard }, ctx: { ground } } = this;
        return Math.max(ground.mapY(x, z), place.y + yard.heightAt(x - place.x, z - place.z));
    };
    private toCorner([x, y, z]: readonly [number, number, number]): Corner {
        const { place } = this;
        return [place.x + x, place.z + z, place.y + y];
    }
    private addCorners(corners: Corner[], places: readonly number[]): void {
        for (let i = 0; i < places.length; i += 2) {
            corners.push([this.place.x + places[i], this.place.z + places[i + 1]]);
        }
    }
    /** Without a door he goes towards the middle until he is at the wall. */
    private findWall(x: number, z: number): Corner {
        const { place, plan: { yard } } = this, wayX = place.x - x, wayZ = place.z - z, length = Math.hypot(wayX, wayZ) || 1;
        let way = 0;
        while (way < Math.min(length, AGAINST_WALL) && yard.isFree(x + wayX / length * way - place.x, z + wayZ / length * way - place.z)) {
            way += LOOK;
        }
        way += LOOK;
        return [x + wayX / length * way, z + wayZ / length * way];
    }
}
