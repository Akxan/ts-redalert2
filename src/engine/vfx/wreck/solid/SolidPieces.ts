import type { QualityProfile } from "@/performance/quality/VisualQuality";
import { PACE } from "@/engine/view3d/things/proportions";
import { BatchMode, NEARER_PER_DEPTH, PIXEL_RISE, SpriteBatch, SpriteFlag } from "../../core/SpriteBatch";
import { getMuddy } from "../../core/pieces/mire";
import type { SpriteBank } from "../../core/SpriteBank";
import type { VfxContext } from "../../core/VfxContext";
import type { VfxPalette } from "../../core/VfxPalette";
import { viewFrame } from "../../core/ViewFrame";
import type { GroundFires } from "../fire/GroundFires";
import type { DebrisTypes } from "../pieces/DebrisTypes";
import type { PieceGroup } from "../pieces/LargePieces";
import { floorBelow, hitsWall, liftOverMap } from "../pieces/motion";
import { SkinFigures, type SkinPlace } from "../skin/SkinFigures";
import type { SkinnedSolid } from "../skin/SkinModel";
import { VOXEL } from "../units";
import { drawPiece } from "./drawPiece";
import { MAX_PICTURE } from "./drawSolid";
import { SolidPalette } from "./paints";
import { Piece, type PieceOptions } from "./Piece";
import { PoseAtlas, type Slot } from "./PoseAtlas";
import { Shoving } from "./Shoving";
import { Sinking } from "./Sinking";
import type { Part } from "./Solid";
import { multiply, turnVector } from "./rotation";
import { DOWN, project, RIGHT } from "./view";
import { WreckWind } from "./WreckWind";
const CAPACITY = 200;
/** Below everything that stands or drives, so that nobody disappears behind a wreck. */
const HEAP_ORDER = -0.46;
const LYING_ORDER = -0.45;
const FLYING_ORDER = 3;
/** Pixels around a picture for its outline. */
const MARGIN = 3;
/** The points a piece can lie on are not quite the outermost ones. */
const SLACK = 1.04;
/** Radians after which a turning piece needs another picture. */
const TURN_STEP = 0.11;
/** Shortest time between two pictures of the same piece: motion in steps like in old games, and cheap. */
const PICTURE_SECONDS = 1 / 16;
/** The same for whatever flies, it turns faster and everybody looks at it. */
const ALOFT_PICTURE_SECONDS = 1 / 24;
/** The fire blackens the skin of a thing by so much before it eats it. */
const SCORCHED = 60;
/** Slower contacts make neither dust nor noise. */
const LOUD_SPEED = 170 * PACE;
/** From this speed on something heavy leaves a dent in the ground. */
const DENT_SPEED = 420 * PACE;
/** Pieces with fewer voxels raise less dust when they hit the ground. */
const HEAVY_VOXELS = 600;
/** Seconds after which a thing that lies there looks whether it still has ground below it, and how far that can sink before it follows. */
const LOOK_SECONDS = 0.3;
const LOST = 6;
/** Nothing is held for longer. */
const MAX_HOLD = 12;
const CRUMBLE_SECONDS = 5;
/** Hot things cool so many times faster in heavy rain. */
const RAIN_COOLING = 2.5;
/** World units a wreck sinks into the ground when it crumbles. */
const SINK_DEPTH = 34;
/** A model does not crumble, it sinks in as a whole, and then a little further. That takes longer. */
const SKIN_SINK_SECONDS = 11;
const SKIN_SINK_MORE = 8;
/** The fire has blackened a thing by this much at the most, 0..1. Its colours still show a little. */
const MOST_SOOT = 0.8;
/** Snow on something that lies there: more than 1 hides it. World units per second at which it loses all of it when it hits the ground. */
const MOST_SNOW = 1.4;
const SHAKEN = 420;
/** What is this hot or burns lets no snow lie on it. */
const GLOWING = 0.12;
/** Seconds after which the grass below something is bent down again, and pixels from its centre to its end for that. */
const PRESS_SECONDS = 1.3;
/** Points of a large thing whose ground is looked at. */
const MOST_FEET = 8;
const PRESS_REACH = 4;
/** Skinned pieces have no picture. */
const NO_SLOT: Slot = { width: 0, height: 0, x: [0, 0], y: [0, 0] } as unknown as Slot;
/** So many old pieces may go at once when there is no room for the picture of a new one. */
const MAX_EVICTIONS = 8;
/** Share of the light a shadow takes, as a pattern of black pixels. */
const SHADOW_COVERAGE = 0.42;
const BLACK = 0;
/** Where the light of the match throws the shadow of something, in world units for each unit of its height. */
const SHADOW_X = 0.426;
const SHADOW_Z = -0.956;
/** Average height of a heap in the middle, compared to its highest stones above and below. */
const MOUND_SHARE = 0.9;
/** Seconds in which a mound goes down in the end. */
const LEVEL_SECONDS = 6;
/** Rubble that is a model of the ground: loose things fall on it. All in world units and seconds. */
export interface Mound {
    /** Its middle. */
    x: number;
    z: number;
    halfX: number;
    halfZ: number;
    height: number;
    /** In which it grows, and how long it stays. */
    seconds: number;
    keep: number;
}
interface Limits {
    pieces: number;
    /** Voxels that can be drawn per frame, about ten nanoseconds each. */
    voxels: number;
}
/** For each quality tier. */
const LIMITS: readonly Limits[] = [
    { pieces: 0, voxels: 0 }, { pieces: 0, voxels: 0 }, { pieces: 18, voxels: 6000 }, { pieces: 60, voxels: 16000 }, { pieces: 130, voxels: 36000 },
    { pieces: 200, voxels: 70000 },
];
/** Rubble of buildings, in addition to the pieces. */
const MAX_HEAPS = 24;
/** Buildings are only taken to pieces where there is room for so many. */
const BUILDING_PIECES = 40;
/** Pieces of machines and buildings that fall, tip over, roll and lie on the ground until they crumble. */
export class SolidPieces implements PieceGroup {
    readonly palette = new SolidPalette();
    private atlas = new PoseAtlas(1024, 1024);
    /** Rubble is large and hardly ever changes. Whatever flies neither takes its room nor sends it to the graphics card again. */
    private heapAtlas = new PoseAtlas(1024, 768);
    private flying: SpriteBatch;
    private lying: SpriteBatch;
    private heaps: SpriteBatch;
    private sinking: Sinking;
    private shoving: Shoving;
    private wind: WreckWind;
    /** The 3D view shows models instead of the pictures. */
    private figures: SkinFigures;
    private version: number;
    private pieces: Piece[] = [];
    /** What lies on the ground, the farthest first. */
    private landed: Piece[] = [];
    private mounds: (Mound & { age: number })[] = [];
    /** All rubble that things can fall on, gathered once per frame: middle, half its size, height, and how much of that has sunk in, six numbers each. */
    private readonly hills: number[] = [];
    private limits: Limits;
    private time = 0;
    /** Seconds of the last frame. */
    private step = 0;
    /** Piece that is the next to get a new picture when there are too many at once. */
    private turnOf = 0;
    /** Things fall on the rubble, not through it. */
    private floorAt = (x: number, y: number, z: number): number => floorBelow(this.ctx.ground, x, y, z) + this.getMound(x, z);
    constructor(private ctx: VfxContext, private debris: DebrisTypes, private fires: GroundFires) {
        this.limits = LIMITS[ctx.quality.tier];
        // The batches read nothing but the textures of the two.
        const createBatch = (capacity: number, atlas: PoseAtlas, order: number, depthWrite: boolean) =>
            new SpriteBatch(capacity, atlas as unknown as SpriteBank, this.palette as unknown as VfxPalette, BatchMode.Solid, order, { depthWrite });
        this.flying = createBatch(CAPACITY * 2, this.atlas, FLYING_ORDER, true);
        this.lying = createBatch(CAPACITY, this.atlas, LYING_ORDER, false);
        this.heaps = createBatch(MAX_HEAPS, this.heapAtlas, HEAP_ORDER, false);
        this.sinking = new Sinking(ctx, debris, fires);
        this.shoving = new Shoving(ctx, debris, () => this.landed, () => this.step);
        ctx.bodies.heavies.add(this.shoving);
        this.wind = new WreckWind(ctx, (...slide) => this.shoving.scratch(...slide));
        this.figures = new SkinFigures(ctx.models);
        this.version = ctx.models.version;
        ctx.root.add(this.flying.mesh, this.lying.mesh, this.heaps.mesh);
    }
    get count(): number {
        return this.pieces.length;
    }
    /** Pieces that can still be added without removing others. Heaps do not count, they never move and have a limit of their own. */
    get room(): number {
        return this.limits.pieces - this.pieces.filter(({ isFixed }) => !isFixed).length;
    }
    /** Pieces that can be added at once, if the old remains go for them. */
    get space(): number {
        return this.limits.pieces - this.pieces.filter(({ isFixed, isLanded }) => !isFixed && !isLanded).length;
    }
    /** The same for what lies on the ground from the start. */
    get yardRoom(): number {
        return MAX_HEAPS - this.pieces.filter(({ isFixed }) => isFixed).length;
    }
    /** Whether the next machine can be taken to pieces. Old remains make room for it. */
    get canShowMachines(): boolean {
        return this.limits.pieces > 0 && this.room >= 0;
    }
    get canShowBuildings(): boolean {
        return this.limits.pieces >= BUILDING_PIECES;
    }
    /** Height of whatever a falling thing would meet below this place in the world. */
    getFloor({ x, y, z }: { x: number; y: number; z: number }): number {
        return this.floorAt(x, y, z);
    }
    /** What lies within a radius. */
    around(x: number, z: number, radius: number): Piece[] {
        return this.landed.filter(({ body }) => Math.hypot(body.x - x, body.z - z) < radius);
    }
    /** Takes the rubble away that has its middle within a radius. Loose things on it fall. */
    level(x: number, z: number, radius: number): void {
        for (const mound of this.mounds) {
            mound.keep = Math.hypot(mound.x - x, mound.z - z) < radius ? Math.min(mound.keep, mound.age) : mound.keep;
        }
    }
    raiseMound(mound: Mound): void {
        this.mounds.push({ ...mound, seconds: Math.max(0.01, mound.seconds), age: 0 });
    }
    setQuality({ tier }: QualityProfile): void {
        this.limits = LIMITS[tier];
        this.makeRoom(0);
    }
    /** Lets the oldest remains crumble at once if there is no room for so many new pieces. */
    makeRoom(count: number): void {
        const loose = this.pieces.filter((piece) => !piece.isFixed && !isCrumbling(piece));
        const missing = loose.length + count - this.limits.pieces;
        if (missing > 0) {
            loose.filter(({ isLanded }) => isLanded).slice(0, missing).forEach((piece) => piece.keep = 0);
        }
    }
    /** Undefined when there is no room. The row of the palette is given back in any case. */
    add(options: PieceOptions): Piece | undefined {
        const piece = new Piece(options);
        piece.slot = this.findRoom(piece);
        if (!piece.slot) {
            this.palette.release(options.row);
            return undefined;
        }
        this.pieces.push(piece);
        if (piece.isSkinned) {
            piece.cover = this.ctx.models.expose(MOST_SNOW);
            options.cover && piece.cover?.take(options.cover);
        }
        if (piece.isLanded) {
            this.lay(piece);
        }
        return piece;
    }
    /**
     * Puts the parts of a broken piece in its place.
     * @param getOptions What is different from the whole piece
     */
    divide(piece: Piece, parts: readonly Part[], getOptions: (part: Part) => Partial<PieceOptions>): Piece[] {
        this.makeRoom(parts.length);
        const { row, wear, body: { rotation, vx, vy, vz }, material, floor, keep, isHeld } = piece;
        const pieces: Piece[] = [];
        // The parts can have the room of the whole piece.
        this.palette.share(row);
        this.remove(piece);
        for (const part of parts) {
            this.palette.share(row);
            const added = this.add({
                members: [{ solid: part.solid, x: 0, y: 0, z: 0 }], row, rotation: rotation.slice(), ...piece.locate(part.center.x, part.center.y, part.center.z),
                vx, vy, vz, soot: wear.soot / 255, heat: wear.heat / 255, material, floor, keep, isHeld, ...getOptions(part),
            });
            if (added) {
                added.inherit(piece);
                pieces.push(added);
            }
        }
        this.palette.release(row);
        return pieces;
    }
    remove(piece: Piece): void {
        const index = this.pieces.indexOf(piece);
        if (index >= 0) {
            this.pieces.splice(index, 1);
            this.discard(piece);
        }
    }
    update(dt: number): void {
        this.time += dt;
        this.step = dt;
        if (this.version !== this.ctx.models.version) {
            // What was cut for one view cannot be shown in the other.
            this.version = this.ctx.models.version;
            this.clear();
        }
        this.mounds.forEach((mound) => {
            mound.age += dt;
            this.clearMound(mound);
        });
        this.mounds = this.mounds.filter(({ age, keep }) => age < keep + LEVEL_SECONDS);
        this.gatherHills();
        const { motion } = this.ctx.ground, isMoving = motion.touched.length > 0;
        this.wind.update(dt, this.landed);
        for (let i = this.pieces.length - 1; i >= 0; i--) {
            const piece = this.pieces[i], passed = piece.wake(dt, isMoving && motion.stepAt(piece.body.x, piece.body.z) !== 0);
            if (passed && !this.advance(piece, passed)) {
                this.pieces.splice(i, 1);
                this.discard(piece);
            }
        }
    }
    draw(): void {
        this.renew();
        const { flying, lying, heaps, ctx: { ground } } = this;
        lying.begin();
        heaps.begin();
        for (const piece of this.landed) {
            if (piece.isSkinned) {
                continue;
            }
            const { x, y, z } = piece.body;
            this.show(piece.isFixed ? heaps : lying, piece, piece.lowest + 2 + liftOverMap(ground, x, y, z));
        }
        lying.end();
        heaps.end();
        flying.begin();
        for (const piece of this.pieces) {
            if (piece.isLanded || piece.drawnAt < 0 || piece.isSkinned) {
                continue;
            }
            const { x, y, z, radius } = piece.body;
            const floor = this.floorAt(x, y, z);
            const height = Math.max(0, y - floor);
            const lift = liftOverMap(ground, x, Math.min(y, floor), z);
            const isFree = !piece.isHeld || piece.isAloft;
            if (isFree && height > radius * 0.7) {
                this.throwShadow(piece, height);
            }
            // Whatever flies is in front of the things below it. What stands is as near as its foot, or its picture would cover those in front of it.
            const nearer = isFree ? Math.min(26, height / PIXEL_RISE) : viewFrame.isSolid ? 0 : -Math.min(height, -piece.body.bottom) * NEARER_PER_DEPTH;
            this.show(flying, piece, piece.lowest + 2 - piece.behind + nearer + lift);
        }
        flying.end();
        this.showModels();
    }
    clear(): void {
        this.pieces.splice(0).forEach((piece) => this.discard(piece));
        this.mounds.length = this.hills.length = 0;
        this.figures.clear();
    }
    dispose(): void {
        this.clear();
        this.ctx.bodies.heavies.delete(this.shoving);
        for (const batch of [this.flying, this.lying, this.heaps]) {
            this.ctx.root.remove(batch.mesh);
            batch.dispose();
        }
        this.atlas.dispose();
        this.heapAtlas.dispose();
        this.palette.dispose();
    }
    /** Old remains go if there is no other room for a new piece. */
    private findRoom(piece: Piece): Slot | undefined {
        const most = piece.isFixed ? MAX_HEAPS : this.limits.pieces;
        for (let n = 0; n <= MAX_EVICTIONS; n++) {
            const rivals = this.pieces.filter(({ isFixed }) => isFixed === piece.isFixed);
            const slot = rivals.length < most ? this.takeSlot(piece) : undefined;
            const oldest = slot ? undefined : this.findOldest(rivals);
            if (!oldest) {
                return slot;
            }
            this.remove(oldest);
        }
        return undefined;
    }
    /** Which one goes first: nobody misses what is not on the screen or half in the ground already. */
    private findOldest(pieces: readonly Piece[]): Piece | undefined {
        const lying = pieces.filter(({ isLanded }) => isLanded), { view } = this.ctx;
        return lying.find(({ body: { x, y, z }, reach }) => !view.contains(x, y, z, reach + 20)) ?? lying.find(isCrumbling) ?? lying[0];
    }
    /** Every solid that has the skin of a model, wherever its piece is now. */
    private showModels(): void {
        const { figures } = this;
        figures.begin();
        for (const piece of this.pieces) {
            if (piece.isResting || !piece.isSkinned) {
                continue;
            }
            const { body: { x, y, z, rotation }, wear, row, sunk, shiftX, shiftY, shade, height, rust, mud } = piece;
            // What melts goes down into the ground, a model cannot be pressed flat.
            const lost = height < 1 ? (1 - height) * piece.tallness : 0;
            const look: Omit<SkinPlace, "x" | "y" | "z" | "rotation" | "soot"> = {
                color: this.palette.getOwner(row), rust, mud, heat: wear.heat / 255, eaten: wear.gone / 255, hasPower: shade >= 1,
                cover: piece.cover,
            };
            for (const { solid, x: front, y: left, z: up, turn, blur, soot = 0 } of piece.members) {
                const offset = turnVector(rotation, front, left, up);
                const place: SkinPlace = {
                    ...look, soot: Math.min(MOST_SOOT, wear.soot / 255 + soot), x: x + shiftX + offset.x * VOXEL, y: y - sunk - lost + shiftY + offset.y * VOXEL, z: z + offset.z * VOXEL,
                    rotation: turn ? multiply(rotation, turn) : rotation,
                };
                if (blur) {
                    figures.whirl(solid as SkinnedSolid, place, blur);
                }
                else {
                    figures.show(solid as SkinnedSolid, place, piece);
                }
            }
        }
        figures.end();
    }
    private getAtlas({ isFixed }: Piece): PoseAtlas {
        return isFixed ? this.heapAtlas : this.atlas;
    }
    private gatherHills(): void {
        const { hills } = this;
        hills.length = 0;
        for (const { isFixed, body, members: [{ solid: { half } }], sunk } of this.landed) {
            if (!isFixed) {
                // Heaps come first.
                break;
            }
            hills.push(body.x, body.z, half[1] * VOXEL, half[0] * VOXEL, half[2] * MOUND_SHARE * VOXEL, sunk);
        }
        for (const { x, z, halfX, halfZ, height, seconds, keep, age } of this.mounds) {
            hills.push(x, z, halfX, halfZ, height * Math.min(1, age / seconds, (keep + LEVEL_SECONDS - age) / LEVEL_SECONDS), 0);
        }
    }
    /** Height of the rubble at a place. */
    private getMound(x: number, z: number): number {
        const { hills } = this;
        let height = 0;
        for (let i = 0; i < hills.length; i += 6) {
            const away = Math.max(Math.abs(x - hills[i]) / hills[i + 2], Math.abs(z - hills[i + 1]) / hills[i + 3]);
            if (away < 1) {
                height = Math.max(height, (1 - away * away) * hills[i + 4] - hills[i + 5]);
            }
        }
        return height;
    }
    /** Room for its picture as it is now. Gives back the slot it had if that has another size. */
    private takeSlot(piece: Piece): Slot | undefined {
        if (piece.isSkinned) {
            return NO_SLOT;
        }
        const atlas = this.getAtlas(piece);
        const { slot } = piece;
        const size = measurePicture(piece);
        const width = atlas.fit(Math.min(MAX_PICTURE, size.width + MARGIN * 2));
        const height = atlas.fit(Math.min(MAX_PICTURE, size.height + MARGIN * 2));
        if (slot?.width === width && slot.height === height) {
            return slot;
        }
        const next = atlas.take(width, height);
        if (next && slot) {
            atlas.free(slot);
        }
        return next ?? slot;
    }
    private show(batch: SpriteBatch, { slot, row, body: { x, y, z }, shiftX, shiftY, sunk, shade }: Piece, nearer: number): void {
        batch.add(slot!, 0, row, x + shiftX, y - sunk + shiftY, z, 1, 0, 1, dim(this.ctx.light.tintAt(x, z), shade), nearer);
    }
    private throwShadow({ slot, row, body: { x, y, z } }: Piece, height: number): void {
        const { ground } = this.ctx;
        const atX = x + height * SHADOW_X;
        const atZ = z + height * SHADOW_Z;
        const floor = this.floorAt(atX, y, atZ);
        this.flying.add(slot!, 0, row, atX, floor, atZ, 1, 0, SHADOW_COVERAGE, BLACK, 2 + liftOverMap(ground, atX, floor, atZ), SpriteFlag.None, 1, 0.5);
    }
    private lay(piece: Piece): void {
        const { landed } = this;
        const next = landed.findIndex((other) => getRow(other) > getRow(piece));
        landed.splice(next < 0 ? landed.length : next, 0, piece);
    }
    private discard(piece: Piece): void {
        piece.isGone = true;
        piece.isResting = false;
        const index = this.landed.indexOf(piece);
        if (index >= 0) {
            this.landed.splice(index, 1);
        }
        if (piece.slot !== NO_SLOT) {
            this.getAtlas(piece).free(piece.slot!);
        }
        this.palette.release(piece.row);
    }
    /** False when nothing is left of it. */
    private advance(piece: Piece, dt: number): boolean {
        const { ctx } = this;
        const { body, wear } = piece;
        piece.age += dt;
        piece.slump(dt);
        if (piece.isHeld && piece.age > MAX_HOLD) {
            piece.release();
        }
        this.wearDown(piece, dt);
        this.expose(piece, dt);
        if (piece.descent) {
            this.trailFire(piece, dt);
            return this.sinking.advance(piece, piece.descent, dt);
        }
        if (body.isAsleep && ctx.ground.motion.stepAt(body.x, body.z)) {
            this.ride(piece);
        }
        if (!piece.isHeld && !body.isAsleep) {
            piece.base = undefined;
            const { x, z } = body;
            if (hitsWall(ctx.ground, x + body.vx * dt, body.y, z + body.vz * dt)) {
                body.vx *= -0.3;
                body.vz *= -0.3;
            }
            body.move(dt, this.floorAt);
            piece.turned += Math.hypot(body.wx, body.wy, body.wz) * dt;
            if (body.impact > 0) {
                const level = this.floorAt(body.x, body.y, body.z);
                if (ctx.ground.isWater(body.x, body.z, level)) {
                    return this.sinking.begin(piece, level);
                }
                if (body.impact > LOUD_SPEED) {
                    this.hitGround(piece, level);
                    piece.strike(body.impact / PACE);
                }
            }
        }
        this.trailFire(piece, dt);
        if (body.isAsleep) {
            piece.restedFor += dt;
            if (!piece.isLanded) {
                piece.isLanded = true;
                this.lay(piece);
                piece.onRest?.(piece);
            }
            this.keepUp(piece, dt);
            this.clearSite(piece);
            this.keepUp(piece, dt);
        }
        if (piece.isSkinned && !piece.isAloft && piece.reach > PRESS_REACH && Math.floor(piece.age / PRESS_SECONDS) !== Math.floor((piece.age - dt) / PRESS_SECONDS)) {
            this.pressGrass(piece);
        }
        if (isCrumbling(piece) && piece.isSkinned) {
            const share = (piece.restedFor - piece.keep) / SKIN_SINK_SECONDS;
            piece.sinkTo(share * share * (piece.tallness + SKIN_SINK_MORE));
            return share < 1;
        }
        if (isCrumbling(piece)) {
            const share = (piece.restedFor - piece.keep) / CRUMBLE_SECONDS;
            // The voxels of a plate that lies flat must not vanish all at once.
            piece.floor ??= this.floorAt(body.x, body.y, body.z) - VOXEL;
            piece.sinkTo(share * SINK_DEPTH);
            setWear(piece, "gone", Math.max(wear.gone, share * 255));
            return share < 1;
        }
        return wear.gone < 255;
    }
    /** What has lost the ground below it falls: a hole was torn there, or the rubble that it lay on is gone. */
    private keepUp(piece: Piece, dt: number): void {
        const { body, body: { x, y, z, rotation: r, support }, restedFor, isFixed, isSkinned } = piece;
        if (isFixed || isCrumbling(piece) || (piece.base && Math.floor(restedFor / LOOK_SECONDS) === Math.floor((restedFor - dt) / LOOK_SECONDS))) {
            return;
        }
        // A large one lies on its ends: the ground can sink below one of them and stay in the middle.
        const step = isSkinned ? Math.max(3, Math.ceil(support.length / 3 / MOST_FEET) * 3) : Infinity, floors = [this.floorAt(x, y, z)];
        for (let i = 0; i < support.length && step < Infinity; i += step) {
            const rise = r[3] * support[i] + r[4] * support[i + 1] + r[5] * support[i + 2];
            floors.push(this.floorAt(x + r[0] * support[i] + r[1] * support[i + 1] + r[2] * support[i + 2], y + rise, z + r[6] * support[i] + r[7] * support[i + 1] + r[8] * support[i + 2]));
        }
        const { base } = piece;
        if (base && floors.some((floor, i) => floor < base[i] - LOST)) {
            body.wake();
        }
        piece.base ??= floors;
    }
    /** The ground below it breaks. Heaps go down with it, everything else falls and slides by itself. */
    private ride(piece: Piece): void {
        const { body, isFixed, floor } = piece, { ground } = this.ctx, before = body.y;
        if (!isFixed) {
            body.wake();
        }
        else if (ground.carry(body, Infinity) && floor !== undefined) {
            piece.floor = floor + body.y - before;
        }
    }
    /** Things bend down the grass that they lie on. It would rise again in between. */
    private pressGrass({ body: { x, y, z, rotation: r, support }, reach }: Piece): void {
        const { ground, models } = this.ctx;
        if (y - reach * VOXEL > ground.groundY(x, z)) {
            return;
        }
        // The direction in which it is longest on the ground.
        let longest = 0;
        let angle = 0;
        for (let i = 0; i < support.length; i += 3) {
            const dx = r[0] * support[i] + r[1] * support[i + 1] + r[2] * support[i + 2];
            const dz = r[6] * support[i] + r[7] * support[i + 1] + r[8] * support[i + 2];
            const length = Math.hypot(dx, dz);
            if (length > longest) {
                longest = length;
                angle = Math.atan2(-dz, dx);
            }
        }
        let width = 0;
        for (let i = 0; i < support.length; i += 3) {
            const dx = r[0] * support[i] + r[1] * support[i + 1] + r[2] * support[i + 2];
            const dz = r[6] * support[i] + r[7] * support[i + 1] + r[8] * support[i + 2];
            width = Math.max(width, Math.abs(dx * Math.sin(angle) + dz * Math.cos(angle)));
        }
        models.flatten(x, z, angle, longest * 0.9, Math.max(width, longest * 0.35) * 0.9);
    }
    /** Nothing sticks out of a building that was built over it. What lies on a heap goes with it. */
    private clearSite({ body: { x, y, z, radius }, isFixed }: Piece): void {
        if (!hitsWall(this.ctx.ground, x, y, z)) {
            return;
        }
        for (const piece of this.landed) {
            if (Math.hypot(piece.body.x - x, piece.body.z - z) <= (isFixed ? radius : 0)) {
                piece.keep = Math.min(piece.keep, piece.restedFor);
            }
        }
    }
    /** The same for rubble that is a model. */
    private clearMound(mound: Mound & { age: number }): void {
        const { x, z, halfX, halfZ, keep, age } = mound, { ground } = this.ctx;
        if (age >= keep || (!hitsWall(ground, x, ground.groundY(x, z) + 1, z) && !ground.breaksAt(x, z))) {
            return;
        }
        mound.keep = age;
        for (const piece of this.landed) {
            if (Math.hypot((piece.body.x - x) / halfX, (piece.body.z - z) / halfZ) <= 1) {
                piece.keep = Math.min(piece.keep, piece.restedFor);
            }
        }
    }
    private wearDown(piece: Piece, dt: number): void {
        const { wear } = piece;
        if (piece.sooting && wear.soot < piece.sootLimit) {
            setWear(piece, "soot", Math.min(piece.sootLimit, wear.soot + piece.sooting * dt));
        }
        if (wear.heat > 0) {
            const { rain, wetness } = this.ctx.weather;
            const wet = Math.max(rain, wetness * 0.4);
            const heat = wear.heat * Math.pow(piece.cooling, dt * (1 + wet * RAIN_COOLING));
            setWear(piece, "heat", heat < 8 ? 0 : heat);
            if (wet && piece.isLanded) {
                this.steam(piece, wet * Math.min(1, heat / 90) * dt);
            }
        }
        const eaten = piece.getEaten(dt);
        if (eaten > wear.gone) {
            setWear(piece, "gone", eaten);
            setWear(piece, "soot", Math.min(255, Math.max(wear.soot, eaten + SCORCHED)));
        }
        const { snowfall } = this.ctx.weather;
        if (snowfall && piece.isLanded && wear.heat < 30 && wear.snow < 235) {
            setWear(piece, "snow", wear.snow + snowfall * 9 * dt);
        }
    }
    /** The rain hisses on what is still hot. */
    private steam(piece: Piece, strength: number): void {
        const { random, amount, particles, kit } = this.ctx;
        for (let n = amount(Math.min(5, piece.reach / 9) * strength); n > 0; n--) {
            const { x, y, z } = pickPlace(piece, random.next());
            particles.spawn(kit.steam, x, y + 6, z, 0, random.range(60, 110), 0);
        }
    }
    /** Snow, ice, water and dust gather on a model. What burns or glows dries at once. */
    private expose(piece: Piece, dt: number): void {
        const { cover, wear, burn, descent } = piece;
        if (cover) {
            if (piece.isLanded && !descent) {
                piece.mud = getMuddy(piece.mud, this.ctx.terrain.mudAt(piece.body.x, piece.body.z), dt);
            }
            const warmth = Math.max(wear.heat / 255, burn > 0 ? 0.7 : 0);
            cover.update(dt, { warmth, isInWater: !!descent });
            if (warmth > GLOWING) {
                cover.shake(Math.min(1, warmth * dt));
                cover.wet *= 1 - Math.min(1, warmth * dt);
            }
        }
    }
    private hitGround({ body: { x, z, vx, vz, impact }, reach, material, voxels, cover }: Piece, floor: number): void {
        const { ctx: { terrain, kit, ground }, debris } = this;
        const size = reach / 14;
        const weight = Math.min(1, voxels / HEAVY_VOXELS);
        debris.hitHard(x, floor, z, impact / PACE, material, 3 * weight);
        cover?.shake(Math.min(0.9, impact / SHAKEN));
        if (impact > DENT_SPEED && size > 0.6 && weight > 0.3) {
            const speed = Math.hypot(vx, vz) || 1;
            terrain.press(x, z, vx / speed, vz / speed, 40 * size, 34 * size, Math.min(1, impact / (900 * PACE)));
            debris.puff(x, floor, z, 14 * size, material === "stone" ? -1 : kit.surfaceRow(ground.surfaceAt(x, z, floor)));
        }
    }
    /** Flames and smoke that start somewhere on the piece and stay behind when it flies. */
    private trailFire(piece: Piece, dt: number): void {
        const { ctx, debris } = this;
        const { random, particles, kit } = ctx;
        const { body, descent, isHeld } = piece;
        if (piece.burn <= 0) {
            return;
        }
        piece.burn -= dt;
        if (piece.isLanded) {
            return;
        }
        const size = Math.min(1.6, piece.reach / 16);
        const speed = Math.hypot(body.vx, body.vy, body.vz);
        // Upright flames would stand in the air like candles behind something that flies.
        const flames = isHeld || descent ? 0.4 : 0;
        for (let n = random.round(ctx.amount(dt * (14 + speed / 24) * size)); n > 0; n--) {
            const { x, y, z } = pickPlace(piece, random.next());
            if (descent && y < descent.level) {
                continue;
            }
            const type = random.chance(flames) ? kit.flame : random.chance(0.2 * size) ? kit.blackSmoke : debris.fireTrail;
            // Somewhere along its way since the last frame, or the puffs would hang there like pearls.
            const back = random.next() * dt;
            particles.spawn(type, x - body.vx * back, y + 4 - body.vy * back, z - body.vz * back, body.vx * 0.35, body.vy * 0.35 + 30, body.vz * 0.35);
        }
        if (piece.burn <= 0 || !body.isAsleep) {
            return;
        }
        this.fires.add({ x: body.x, y: body.y, z: body.z, size: 0.3 * size, seconds: piece.burn, isOily: true });
    }
    /** Draws new pictures of the pieces that look different by now, not too many at once. */
    private renew(): void {
        const { pieces, ctx } = this;
        const count = pieces.length;
        let voxels = this.limits.voxels;
        for (let n = 0; n < count; n++) {
            const piece = pieces[(this.turnOf + n) % count];
            const needsPicture = !piece.isSkinned && (piece.isStale || piece.turned > TURN_STEP);
            const isNew = piece.drawnAt < 0;
            const rest = piece.isAloft ? ALOFT_PICTURE_SECONDS : PICTURE_SECONDS;
            if (!needsPicture || (!isNew && this.time - piece.drawnAt < rest)) {
                continue;
            }
            const { x, y, z } = piece.body;
            if (!isNew && !ctx.view.contains(x, y, z, piece.reach + 20)) {
                continue;
            }
            if (voxels <= 0 && !isNew) {
                this.turnOf = (this.turnOf + n) % count;
                break;
            }
            voxels -= piece.voxels;
            this.drawPicture(piece);
        }
    }
    private drawPicture(piece: Piece): void {
        const atlas = this.getAtlas(piece);
        const { width, height, x, y } = (piece.slot = this.takeSlot(piece)!);
        drawPiece(piece, width, height, atlas.data, x[0] + y[0] * atlas.width, atlas.width);
        atlas.texture.needsUpdate = true;
        piece.isStale = false;
        piece.turned = 0;
        piece.drawnAt = this.time;
    }
}
/** Farther ones come first. Heaps are below everything that fell on them. */
function getRow({ body: { x, z }, isFixed }: Piece): number {
    return x + z - (isFixed ? 1e6 : 0);
}
function isCrumbling({ restedFor, keep, isLanded }: Piece): boolean {
    return isLanded && restedFor > keep;
}
/** A small change is not worth a new picture. */
function setWear(piece: Piece, kind: "soot" | "heat" | "snow" | "gone", value: number): void {
    const { wear } = piece;
    piece.isStale ||= Math.floor(wear[kind] / 14) !== Math.floor(value / 14);
    wear[kind] = value;
}
/** Some place on the piece. */
function pickPlace(piece: Piece, share: number): { x: number; y: number; z: number } {
    const { solid, x, y, z } = piece.members[0];
    const voxel = Math.floor(share * solid.count) * 3;
    return piece.locate(x + solid.places[voxel], y + solid.places[voxel + 1], z + solid.places[voxel + 2]);
}
/** Pixels its picture needs around its centre. While it flies it may turn in any direction. */
function measurePicture({ body: { support, rotation, isAsleep }, isHeld, isAloft, reach }: Piece): { width: number; height: number } {
    if ((!isHeld || isAloft) && !isAsleep) {
        return { width: reach * 2, height: reach * 2 };
    }
    let width = 0;
    let height = 0;
    for (let i = 0; i < support.length; i += 3) {
        width = Math.max(width, Math.abs(project(rotation, RIGHT, support[i], support[i + 1], support[i + 2])));
        height = Math.max(height, Math.abs(project(rotation, DOWN, support[i], support[i + 1], support[i + 2])));
    }
    return { width: (width * 2 * SLACK) / VOXEL, height: (height * 2 * SLACK) / VOXEL };
}
/** Takes away light, 1 leaves it as it is. */
function dim(tint: number, share: number): number {
    return share === 1 ? tint : ((tint & 255) * share) | ((((tint >> 8) & 255) * share) << 8) | ((((tint >> 16) & 255) * share) << 16);
}
