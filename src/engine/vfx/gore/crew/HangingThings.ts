import * as THREE from "three";
import type { LoosePiece } from "../../core/pieces/LoosePiece";
import type { ParticleType } from "../../core/ParticlePool";
import { BatchMode, NEARER_PER_DEPTH, SpriteBatch, SpriteFlag } from "../../core/SpriteBatch";
import type { SpriteRef } from "../../core/SpriteBank";
import type { VfxContext } from "../../core/VfxContext";
import type { Place } from "../../core/VfxSignals";
import type { LimbPieces } from "../LimbPieces";
/** Something that sticks to a wreck or to a wall. */
export interface Thing {
    sprite: SpriteRef;
    image: number;
    palette: number;
    x: number;
    y: number;
    z: number;
    seconds: number;
    /** Seconds from one frame of the picture to the next, it stays at the last one. */
    pace: number;
    /** Mirrored. */
    isLeft: boolean;
    /** Where it is now, for things on a wreck that moves. Undefined when that broke up. */
    follow?: () => Place | undefined;
    /** Falls out of it, more in the beginning. */
    sheds?: { type: ParticleType; perSecond: number };
    /** Only for bodies: they do not fade but let go in the end. */
    onEnd?: (place: Place) => void;
    /** Who that is in the 3D view: the name of the model, and the colour of the player. */
    body?: { name: string; owner: number; isBurnt: boolean };
}
interface Hanging extends Thing {
    age: number;
    clock: number;
    piece?: LoosePiece;
}
/** A body of the 3D view comes up from below the edge, so far in world units, and falls over it, so far in radians. */
const BELOW = 46;
const OVER = 1.95;
const CLIMBING_SECONDS = 0.5;
const FALLING_SECONDS = 0.75;
const SWING = 0.05;
/** Its waist above the origin of its model, in world units. */
const WAIST = 49;
/** To the left on the screen, in the world. */
const LEFT = { x: -Math.SQRT1_2, z: Math.SQRT1_2 };
const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(0, 0, 1);
const turn = new THREE.Quaternion(), bend = new THREE.Quaternion(), foot = new THREE.Vector3();
const CAPACITY = 40;
const REDRAW_SECONDS = 0.1;
const FADE_SECONDS = 1.5;
/** In front of the picture of the wreck it sticks to. */
const NEARER = 30;
/** Rain washes blood off this much faster. */
const RAIN = 3;
/** The sides of a wreck get less light than the ground. */
const SHADE = 0.84;
/** Blood that runs down a wreck or a wall and bodies that hang out of a hatch. */
export class HangingThings {
    private batch: SpriteBatch;
    private things: Hanging[] = [];
    private sinceDraw = 0;
    constructor(private ctx: VfxContext, private bodiesOf: LimbPieces) {
        this.batch = new SpriteBatch(CAPACITY, ctx.sprites, ctx.palette, BatchMode.Solid, 1);
        ctx.root.add(this.batch.mesh);
    }
    get count(): number {
        return this.things.length;
    }
    get bodies(): number {
        return this.things.reduce((sum, { onEnd }) => sum + (onEnd ? 1 : 0), 0);
    }
    add(thing: Thing): void {
        if (this.things.length >= CAPACITY) {
            this.things.shift()!.piece?.remove();
        }
        const { body } = thing;
        this.things.push({ ...thing, age: 0, clock: 0, piece: body && this.bodiesOf.makePart(body.name, "over", body.owner, body.isBurnt) });
        this.sinceDraw = REDRAW_SECONDS;
    }
    /** An explosion takes along what sticks around this place. Returns how many of them were bodies. */
    tearOff(x: number, z: number, radius: number): number {
        const before = this.bodies;
        this.things = this.things.filter((thing) => {
            const stays = Math.hypot(thing.x - x, thing.z - z) >= radius;
            stays || thing.piece?.remove();
            return stays;
        });
        this.sinceDraw = REDRAW_SECONDS;
        return before - this.bodies;
    }
    update(dt: number): void {
        const { things } = this;
        if (!things.length && !this.batch.mesh.visible) {
            return;
        }
        this.sinceDraw += dt;
        const isDue = this.sinceDraw >= REDRAW_SECONDS;
        for (let i = things.length - 1; i >= 0; i--) {
            const thing = things[i];
            thing.age += dt * (thing.onEnd ? 1 : 1 + this.ctx.weather.rain * RAIN);
            if (thing.age >= thing.seconds || ((isDue || thing.piece) && !this.move(thing))) {
                things.splice(i, 1);
                thing.piece?.remove();
                thing.onEnd?.(thing);
                this.sinceDraw = REDRAW_SECONDS;
            }
            else {
                thing.sheds && this.shed(thing, thing.sheds, dt);
                thing.piece && hang(thing.piece, thing);
            }
        }
        if (this.sinceDraw >= REDRAW_SECONDS) {
            this.sinceDraw = 0;
            this.draw();
        }
    }
    clear(): void {
        this.things.forEach(({ piece }) => piece?.remove());
        this.things.length = 0;
        this.sinceDraw = REDRAW_SECONDS;
    }
    dispose(): void {
        this.clear();
        this.ctx.root.remove(this.batch.mesh);
        this.batch.dispose();
    }
    /** Returns false when there is nothing left on which it could hang. */
    private move(thing: Hanging): boolean {
        if (!thing.follow) {
            return true;
        }
        const place = thing.follow();
        if (place) {
            thing.x = place.x;
            thing.y = place.y;
            thing.z = place.z;
        }
        return !!place;
    }
    private shed(thing: Hanging, { type, perSecond }: { type: ParticleType; perSecond: number }, dt: number): void {
        const { particles, random } = this.ctx;
        thing.clock += dt * perSecond * (thing.age < 4 ? 1 : 0.4) * random.range(0.2, 1.8);
        if (thing.clock >= 1) {
            thing.clock = 0;
            particles.spawn(type, thing.x + random.spread(20), thing.y - (type.gravity > 0 ? 40 : 0), thing.z + random.spread(20), 0, 0, 0);
        }
    }
    private draw(): void {
        const { batch, ctx: { light, ground, models } } = this;
        batch.begin();
        // A picture on a wall hangs in the air as soon as one looks at it from another side.
        for (const { sprite, image, palette, x, y, z, isLeft, seconds, age, pace, onEnd } of models.isShown ? [] : this.things) {
            const step = Math.min(sprite.frames - 1, Math.floor(age / pace));
            const coverage = onEnd ? 1 : Math.min(1, (seconds - age) / FADE_SECONDS);
            batch.add(sprite, image + step, palette, x, y, z, 1, 0, coverage, dim(light.tintAt(x, z)),
                sprite.h[image] * 0.5 + NEARER + ground.depthBelow(x, y, z) * NEARER_PER_DEPTH, isLeft ? SpriteFlag.FlipX : SpriteFlag.None);
        }
        batch.end();
    }
}
function dim(tint: number): number {
    return ((tint & 255) * SHADE) | ((((tint >> 8) & 255) * SHADE) << 8) | ((((tint >> 16) & 255) * SHADE) << 16);
}
/** Puts somebody with his waist on the edge, bent over it more and more. */
function hang(piece: LoosePiece, { x, y, z, isLeft, age }: Hanging): void {
    const side = isLeft ? 1 : -1, rise = Math.min(1, age / CLIMBING_SECONDS), fall = Math.min(1, Math.max(0, (age - CLIMBING_SECONDS * 0.6) / FALLING_SECONDS));
    const swing = fall === 1 ? SWING * Math.sin(age * 2.1) * Math.exp(-(age - 1) * 0.35) : 0;
    turn.setFromAxisAngle(UP, Math.atan2(-LEFT.z * side, LEFT.x * side)).multiply(bend.setFromAxisAngle(SIDE, -(OVER * fall * fall + swing)));
    foot.set(0, -WAIST * piece.scale, 0).applyQuaternion(turn);
    piece.pose(foot.set(x + foot.x, y + foot.y - BELOW * (1 - rise) ** 2, z + foot.z), turn);
}
