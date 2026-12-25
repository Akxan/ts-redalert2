import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import { findPersonScale } from "@/engine/view3d/things/proportions";
import type { Body } from "@/engine/view3d/things/Body";
import type { VfxContext } from "../../core/VfxContext";
import type { Look } from "../SoldierArt";
import { Doll, type Surroundings } from "./Doll";
/** Models for the crews of vehicles, which are not in the files of the game, by their suit. */
const CREWS: Record<string, readonly string[]> = {
    crew0: ["GI"], crew1: ["CONS"], crew2: ["INIT"], crew3: ["ROCK", "CLEG"], crew4: ["SEAL"], crew5: ["CIV1", "CIV2", "CIV3", "CIVA", "CIVB", "CIVC"],
};
/** Angle of a figure for the eight directions of the pictures: 0 = away from the viewer, then to the left. */
const EIGHTH = Math.PI / 4;
/** What nobody holds any more, from the top of a wreck for example, stays a moment before the ground takes it in. */
const LINGERING = 1.5;
/** So many bodies fall by themselves at the same time. The others do it with the movements of their models. */
const MOST_LIMP: Record<QualityProfile["tier"], number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 4, [EffectsQuality.Medium]: 10, [EffectsQuality.High]: 18, [EffectsQuality.Ultra]: 28,
};
/** Seconds after which one that lies on the ground may be stopped to make room for the next one. */
const SETTLING = 1.2;
/** World units between two bodies that may touch. */
const ARM_LENGTH = 110;
/** Pixels around the screen in which it matters how somebody falls. */
const VIEW_MARGIN = 120;
/**
 * Steps that all falling bodies together take in a frame, and the most and the fewest per second for one of them. Where many
 * fall at once each of them takes fewer: nobody sees that a joint opens by some centimetres for the moment of an impact.
 */
const MOST_STEPS = 48;
const FINEST = 240;
const COARSEST = 120;
/**
 * The 3D figures of the dead. There is exactly one for each of them: the one that he had when he was alive, or a new one
 * for somebody who was inside something. In the classic view there are none, and pictures show the same.
 */
export class Dolls implements Surroundings {
    private readonly dolls: Doll[] = [];
    private readonly others: Doll[] = [];
    /** Steps per second for those who fall. */
    rate = FINEST;
    private version: number;
    constructor(private readonly ctx: VfxContext) {
        this.version = ctx.models.version;
    }
    get count(): number {
        return this.dolls.length;
    }
    /** How many move by themselves right now. */
    get limp(): number {
        let sum = 0;
        for (const { limp } of this.dolls) {
            sum += limp ? 1 : 0;
        }
        return sum;
    }
    get ground() {
        return this.ctx.ground;
    }
    mudAt(x: number, z: number): number {
        return this.ctx.terrain.mudAt(x, z);
    }
    /** Is there room for one more that falls by itself? One that hardly moves any more makes room for it. */
    admit({ x, y, z }: { x: number; y: number; z: number }): boolean {
        const most = MOST_LIMP[this.ctx.quality.tier];
        if (!most || !this.ctx.view.contains(x, y, z, VIEW_MARGIN)) {
            return false;
        }
        if (this.limp < most) {
            return true;
        }
        let calmest: Doll | undefined, least = Infinity;
        for (const doll of this.dolls) {
            const { limp } = doll;
            if (limp?.hasLanded && limp.isDown && limp.age > SETTLING && limp.haste < least) {
                calmest = doll;
                least = limp.haste;
            }
        }
        calmest?.freeze();
        return !!calmest;
    }
    /** Is the battlefield shown with figures? */
    get isShown(): boolean {
        return this.ctx.models.isShown;
    }
    /** The match lets go of somebody's figure. Undefined if a picture shows him. */
    take(thing: object): Doll | undefined {
        this.checkView();
        const body = this.ctx.models.takeBody(thing);
        return body && this.add(body);
    }
    /**
     * A figure for somebody who was not on the map until now.
     * @param facing Number of the direction he looks to, like in the images of the match
     */
    make({ name, owner, drawn }: Look, { x, y, z }: { x: number; y: number; z: number }, facing?: number): Doll | undefined {
        const { models, random } = this.ctx;
        this.checkView();
        if (!models.isShown) {
            return undefined;
        }
        const body = this.makeBody(drawn ? random.pick(CREWS[name] ?? CREWS.crew0) : name.toUpperCase(), owner,
            facing === undefined ? random.next() * Math.PI * 2 : findAngle(facing));
        if (!body) {
            return undefined;
        }
        body.figure.place.set(x, y, z);
        const doll = this.add(body);
        if (drawn) {
            // Nobody has room for a pack and a rifle on his seat.
            doll.hide("gear");
            doll.hide("weapon");
        }
        return doll;
    }
    /** The same body once more, at the same place in the same pose. */
    copy(doll: Doll): Doll | undefined {
        const { model } = doll, body = this.makeBody(doll.skeleton.model.name, undefined, doll.facing);
        if (!body) {
            return undefined;
        }
        body.figure.team = model.team;
        const copy = doll.copy(body);
        this.dolls.push(copy);
        return copy;
    }
    /** Nothing of him is left. */
    remove(doll: Doll | undefined): void {
        const index = doll ? this.dolls.indexOf(doll) : -1;
        if (index >= 0) {
            this.dolls[index].dispose();
            this.dolls.splice(index, 1);
        }
    }
    /**
     * Tells a body what happens to it. Nothing that goes wrong with one of them may end the others, or even the match.
     * @returns False if it had to be taken away
     */
    drive(doll: Doll, action: (doll: Doll) => void): boolean {
        try {
            action(doll);
            return true;
        }
        catch (error) {
            this.drop(doll, error);
            return false;
        }
    }
    /** Shows what has happened to them since the last frame. Everybody who has one must hold it before. */
    update(dt: number): void {
        this.checkView();
        const { ground } = this.ctx;
        this.rate = Math.max(COARSEST, Math.min(FINEST, MOST_STEPS / (this.limp * dt)));
        for (let i = this.dolls.length - 1; i >= 0; i--) {
            const doll = this.dolls[i];
            try {
                const { x, y, z } = doll;
                doll.idle = doll.isHeld ? 0 : doll.idle + dt;
                doll.isHeld = false;
                if ((doll.isLost || doll.idle > LINGERING) && !doll.vanish(dt, ground.floorY(x, z, y))) {
                    this.remove(doll);
                    continue;
                }
                if (doll.isUnsupported) {
                    doll.settle();
                }
                const passed = doll.wake(dt);
                if (!passed) {
                    continue;
                }
                if (doll.limp) {
                    doll.crowd(this.findOthers(doll));
                }
                doll.update(passed, ground.roofY(x, z) > y + 10);
            }
            catch (error) {
                this.drop(doll, error);
            }
        }
    }
    clear(): void {
        this.dolls.splice(0).forEach((doll) => doll.dispose());
    }
    /** Those who lie so close to him that he may fall onto them. */
    private findOthers(doll: Doll): readonly Doll[] {
        const { others } = this, { x, y, z } = doll;
        others.length = 0;
        for (const other of this.dolls) {
            if (Math.abs(other.x - x) + Math.abs(other.z - z) < ARM_LENGTH * 1.4 && other !== doll && other.isSolid &&
                Math.hypot(other.x - x, other.y - y, other.z - z) < ARM_LENGTH) {
                others.push(other);
            }
        }
        return others;
    }
    private drop(doll: Doll, error: unknown): void {
        console.error("A body is taken away after an error", error);
        this.remove(doll);
    }
    private makeBody(name: string, color: number | undefined, angle: number): Body | undefined {
        const body = this.ctx.models.makeBody(name, color, angle);
        if (body) {
            body.figure.scale = findPersonScale(body.figure.model);
        }
        return body;
    }
    private add(body: Body): Doll {
        const doll = new Doll(this.ctx.models, this.ctx.random, this, body);
        this.dolls.push(doll);
        return doll;
    }
    /** The figures go with the view that shows them. */
    private checkView(): void {
        const { version } = this.ctx.models;
        if (version !== this.version) {
            this.version = version;
            this.dolls.splice(0).forEach((doll) => doll.forget());
        }
    }
}
/** @param facing Number of a direction in the images of the match */
export function findAngle(facing: number): number {
    // 0 looks along −x and −z, and every step turns to the left.
    return Math.PI * 0.75 + facing * EIGHTH;
}
