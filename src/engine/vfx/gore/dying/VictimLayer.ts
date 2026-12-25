import * as THREE from "three";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import { BatchMode, NEARER_PER_DEPTH, PIXEL_RISE, SpriteBatch, SpriteFlag } from "../../core/SpriteBatch";
import type { VfxContext } from "../../core/VfxContext";
import type { Figure as Model } from "@/engine/view3d/model/Figure";
import type { CanopySource, Hanger } from "../../drop/CanopySource";
import { COLLAPSING } from "../EmptyChutes";
import type { Figure } from "./FigureArt";
import { ASIDE, NEAR, PIXEL_ASIDE, PIXEL_NEAR } from "./screen";
import type { Victim } from "./Victim";
const TURN_STEPS = 16 / (Math.PI * 2);
/** Somebody who falls towards the viewer is never seen shorter than this. */
const SHORTEST = 0.45;
/** Pixels of the shadow of a standing man to the right and up, for every pixel of his height, and its width. */
const SHADOW_LENGTH = 0.9;
const SHADOW_RISE = 0.1;
const SHADOW_WIDTH = 0.45;
/** Pixels to the right and down by which the shadow of a lying body shows. */
const RIM = 1;
/** Whoever fades does it in lumps, a dither pattern would flicker over so small a figure. */
const FADING = SpriteFlag.Snowed;
/** Shadows of the match darken the ground by half. */
const SHADE = 0.5;
/** World units from the origin of the model of a parachute up to his neck and to the place about which its cloth swings. */
const CORDS = 78;
const CLOTH = 94;
/** Share of his swinging that it follows. */
const FOLLOWING = 0.35;
/** How fast it stands upright once he is down, and how high and wide it is when it has fallen together. */
const RIGHTING = 4;
const FLAT = 0.07;
const GATHERED = 0.9;
const UPRIGHT = new THREE.Quaternion();
/** So near to the ground in world units he has come down with his parachute. */
const DOWN = 70;
/** The parachute of somebody who has a figure. */
interface Canopy {
    readonly model: Model;
    readonly version: number;
    /** Seconds since he is down, and how high above the ground its cloth was then. */
    age: number;
    height: number;
}
/** Draws those who die right now, and their shadows. */
export class VictimLayer {
    private bodies: SpriteBatch;
    private shades: SpriteBatch;
    private black: number | undefined;
    private readonly canopies = new Map<Victim, Canopy>();
    /** Those of real cloth. */
    private readonly hangers = new Map<Victim, Hanger>();
    constructor(private ctx: VfxContext, capacity: number) {
        this.bodies = new SpriteBatch(capacity * 3, ctx.sprites, ctx.palette, BatchMode.Solid, 3);
        this.shades = createShades(ctx, capacity);
        this.black = ctx.palette.addGamePalette("gore:shade", () => 0xffffff);
        ctx.root.add(this.shades.mesh, this.bodies.mesh);
    }
    draw(victims: readonly Victim[], dt: number): void {
        const { bodies, shades } = this;
        this.hold(victims, dt);
        if (!victims.length && !bodies.count) {
            return;
        }
        bodies.begin();
        shades.begin();
        for (const victim of victims) {
            if (this.ctx.view.contains(victim.x, victim.y, victim.z, 40)) {
                this.drawBody(victim);
            }
        }
        bodies.end();
        shades.end();
    }
    clear(): void {
        const { canopies, hangers, ctx: { models } } = this;
        canopies.forEach(({ model, version }) => models.remove(model, version));
        canopies.clear();
        hangers.forEach((hanger) => hanger.release(false));
        hangers.clear();
        this.draw([], 0);
    }
    dispose(): void {
        this.clear();
        for (const batch of [this.bodies, this.shades]) {
            this.ctx.root.remove(batch.mesh);
            batch.dispose();
        }
    }
    /** Whoever is a figure hangs on a model, too. */
    private hold(victims: readonly Victim[], dt: number): void {
        const { canopies, hangers, ctx: { models, ground } } = this, { canopies: source } = this.ctx as VfxContext & { canopies?: CanopySource };
        for (const [victim, hanger] of hangers) {
            if (!victim.canopy || !victim.doll || !victims.includes(victim)) {
                const { x, y, z } = victim;
                hangers.delete(victim);
                hanger.release(y - ground.floorY(x, z, y) < DOWN);
            }
        }
        for (const [victim, canopy] of canopies) {
            const isHeld = !!victim.canopy && !!victim.doll && victims.includes(victim), isFalling = !victim.canopy && canopy.age < COLLAPSING;
            if (canopy.version !== models.version || !(isHeld || isFalling)) {
                const { cloth } = victim, { place } = canopy.model;
                if (cloth) {
                    cloth.x = place.x;
                    cloth.z = place.z;
                    cloth.isDown = true;
                }
                models.remove(canopy.model, canopy.version);
                canopies.delete(victim);
            }
            else if (isFalling) {
                this.collapse(canopy, dt);
            }
        }
        for (const victim of victims) {
            const { doll, canopy } = victim;
            if (doll && canopy) {
                const hanger = hangers.get(victim) ?? (canopies.has(victim) ? undefined : source?.adopt(victim.x, victim.y, victim.z));
                if (hanger) {
                    hangers.set(victim, hanger);
                    doll.hangOn(hanger, CORDS, FOLLOWING);
                    continue;
                }
                const known = canopies.get(victim)?.model, model = known ?? models.make("PARACH");
                if (model) {
                    doll.hangOn(model, CORDS * model.scale, FOLLOWING);
                }
                if (model && !known) {
                    canopies.set(victim, { model, version: models.version, age: 0, height: 0 });
                    victim.cloth = { x: victim.x, z: victim.z, isDown: false };
                }
            }
        }
    }
    /** Nobody pulls at its cords any more: the cloth comes down on him until it is flat. */
    private collapse(canopy: Canopy, dt: number): void {
        const { model: { place, turn, scale, pose } } = canopy, cloth = CLOTH * scale, floor = this.ctx.ground.floorY(place.x, place.z, place.y + cloth);
        if (!canopy.age) {
            canopy.height = Math.max(0, place.y + cloth - floor);
        }
        canopy.age += dt;
        const share = Math.min(1, canopy.age / COLLAPSING), rest = 1 - share;
        place.y = floor + canopy.height * rest * rest - cloth;
        turn.slerp(UPRIGHT, 1 - Math.exp(-RIGHTING * dt));
        pose.matrices[0] = pose.matrices[10] = 1 - (1 - GATHERED) * share;
        pose.matrices[5] = 1 - (1 - FLAT) * share * share;
        pose.needsUpload = true;
    }
    private drawBody(victim: Victim): void {
        const { ground, light } = this.ctx;
        const { figure, overlay, stretch, isUpright } = victim;
        const x = victim.x + victim.shakeX * PIXEL_ASIDE;
        const y = victim.y + victim.shakeY * PIXEL_RISE;
        const z = victim.z - victim.shakeX * PIXEL_ASIDE;
        const daylight = light.tintAt(x, z);
        const tint = shine(daylight, victim.glow);
        const overlayTint = overlay?.glows ? NEUTRAL_TINT : daylight;
        const palette = victim.palette ?? figure.palette;
        const nearer = 2 + ground.depthBelow(x, y, z) * NEARER_PER_DEPTH;
        const height = figure.sprite.h[figure.image];
        if (victim.doll) {
            // His figure shows all of him. A picture of the parachute is only there until its model is.
            if (!this.canopies.has(victim) && !this.hangers.has(victim)) {
                this.addTurned(victim.canopy, figure, x, y, z, snap(victim.turn), tint, height / 2 + nearer);
            }
            return;
        }
        this.addPool(victim, daylight, nearer);
        if (!isUpright) {
            const turn = snap(victim.turn);
            this.addTurned(overlay, figure, x, y, z, turn, overlayTint, height / 2 + nearer + 1);
            this.addTurned(victim.canopy, figure, x, y, z, turn, tint, height / 2 + nearer);
            this.bodies.add(figure.sprite, figure.image, palette, x, y, z, 1, turn, victim.coverage, tint, height / 2 + nearer,
                figure.flags | FADING);
            const floor = ground.floorY(x, z, y);
            const aside = (((y - floor) / PIXEL_RISE) * SHADOW_LENGTH * 0.5 + RIM) * PIXEL_ASIDE;
            this.addShade(figure, x + aside, floor - RIM * PIXEL_RISE, z - aside, turn, 1, 1, height / 2 + 1);
            return;
        }
        const sin = Math.sin(victim.tilt);
        const cos = Math.cos(victim.tilt);
        // Where the body points to on the screen, compared to its length when it stands.
        const right = sin * (victim.leanX - victim.leanZ) * ASIDE * PIXEL_RISE;
        const down = sin * (victim.leanX + victim.leanZ) * NEAR * PIXEL_RISE - cos;
        const turn = snap(Math.atan2(right, -down));
        const length = Math.min(1, Math.max(SHORTEST, Math.hypot(right, down))) * stretch;
        const along = -figure.dy * stretch * PIXEL_RISE;
        const aside = figure.dx * Math.cos(turn) * PIXEL_ASIDE;
        const drop = figure.dx * Math.sin(turn) * PIXEL_RISE;
        this.addUpright(victim, figure, x + victim.leanX * sin * along + aside, y + cos * along - drop,
            z + victim.leanZ * sin * along - aside, turn, length, palette, tint, nearer);
        if (overlay) {
            const middle = -overlay.dy * PIXEL_RISE * stretch;
            this.addUpright(victim, overlay, x + victim.leanX * sin * middle, y + cos * middle, z + victim.leanZ * sin * middle, turn, length,
                overlay.palette, overlayTint, nearer + 2);
        }
        const shadeRight = right + cos * SHADOW_LENGTH;
        const shadeDown = down + cos * (1 - SHADOW_RISE);
        const pixels = -figure.dy * stretch;
        this.addShade(figure, x + (shadeRight * PIXEL_ASIDE + shadeDown * PIXEL_NEAR) * pixels, y,
            z + (shadeDown * PIXEL_NEAR - shadeRight * PIXEL_ASIDE) * pixels, Math.atan2(shadeRight, -shadeDown),
            SHADOW_WIDTH + (1 - cos) * 0.4, Math.min(1, Math.hypot(shadeRight, shadeDown)) * stretch, 1);
    }
    /** What sticks to somebody who flies through the air and turns. */
    private addTurned(thing: Figure | undefined, { dx: bodyX, dy: bodyY }: Figure, x: number, y: number, z: number, turn: number, tint: number,
        nearer: number): void {
        if (thing) {
            const dx = thing.dx - bodyX;
            const dy = thing.dy - bodyY;
            const right = dx * Math.cos(turn) - dy * Math.sin(turn);
            const down = dx * Math.sin(turn) + dy * Math.cos(turn);
            this.bodies.add(thing.sprite, thing.image, thing.palette, x + right * PIXEL_ASIDE, y - down * PIXEL_RISE,
                z - right * PIXEL_ASIDE, 1, turn, 1, tint, nearer, thing.flags);
        }
    }
    private addPool({ underlay, x, y, z }: Victim, tint: number, nearer: number): void {
        if (underlay) {
            this.bodies.add(underlay.sprite, underlay.image, underlay.palette, x, y, z, 1, 0, 1, tint, nearer - 1, underlay.flags);
        }
    }
    private addUpright({ coverage }: Victim, { sprite, image, flags }: Figure, x: number, y: number, z: number, turn: number, length: number,
        palette: number, tint: number, nearer: number): void {
        this.bodies.add(sprite, image, palette, x, y, z, 1, turn, coverage, tint, nearer, flags | FADING, 1, length);
    }
    private addShade({ sprite, image, flags }: Figure, x: number, y: number, z: number, turn: number, width: number, length: number,
        nearer: number): void {
        if (this.black !== undefined) {
            const depth = this.ctx.ground.depthBelow(x, y, z) * NEARER_PER_DEPTH;
            this.shades.add(sprite, image, this.black, x, y, z, 1, turn, SHADE, NEUTRAL_TINT, nearer + depth, flags, width, length);
        }
    }
}
/** Takes away light instead of adding it. */
function createShades(ctx: VfxContext, capacity: number): SpriteBatch {
    const batch = new SpriteBatch(capacity, ctx.sprites, ctx.palette, BatchMode.Glow, 2);
    const material = batch.mesh.material as THREE.Material;
    material.blendSrc = THREE.ZeroFactor;
    material.blendDst = THREE.OneMinusSrcColorFactor;
    material.blendSrcAlpha = THREE.ZeroFactor;
    material.blendDstAlpha = THREE.OneFactor;
    return batch;
}
function snap(angle: number): number {
    return Math.round(angle * TURN_STEPS) / TURN_STEPS;
}
function shine(tint: number, glow: readonly [number, number, number]): number {
    let result = 0;
    for (let i = 0; i < 3; i++) {
        result |= Math.min(255, Math.round(((tint >> (i * 8)) & 255) * glow[i])) << (i * 8);
    }
    return result;
}
