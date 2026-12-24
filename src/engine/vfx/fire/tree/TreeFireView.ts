import { readLean } from "@/engine/gfx/sway/sway";
import { flameWind } from "../../air/FlameWind";
import { CloudKind } from "../../core/cloudShader";
import type { VfxContext } from "../../core/VfxContext";
import { NEUTRAL_TINT } from "../../core/LightGrid";
import type { ParticleType } from "../../core/ParticlePool";
import { createCloudLook, PIXEL_RISE } from "../../core/SpriteBatch";
import { viewFrame } from "../../core/ViewFrame";
import { toPlace, type Place } from "../../weather/places";
import { liftOverMap } from "../../wreck/pieces/motion";
import { TreePose } from "../../wreck/pieces/TreePose";
import { FLAME_FRAMES } from "../sprites/flameSprites";
import type { FireKit } from "../FireKit";
import type { FireStage } from "../FireStage";
import type { BurningTree } from "./BurningTree";
import { encodeBurn } from "./burnPainter";
import type { FlameSpot } from "./charMap";
import type { TreeFigure } from "./TreeFires";
import type { TreeModels } from "./TreeModels";
/** Pixels around the screen in which a tree is still drawn. */
const MARGIN = 90;
const FPS = 11;
/** Shares of the burning time in which a flame grows, burns and dies down. */
const GROWN = 0.03;
const FULL = 0.27;
const SMALL = 0.4;
/** Every so many flames go on until the end. */
const LASTING = 4;
/** Per tree and second. */
const SMOKE_RATE = 2.6;
const EMBER_RATE = 5;
const LEAF_RATE = 5;
/** Clouds of steam from the snow around a tree. */
const MELTING = 0.9;
/** Trees that smoke as much as they like. More than these share it, so that a forest fire does not hide the fight. */
const FREE_SMOKERS = 4;
/** For trees whose pictures are missing. */
const PLAIN_SPOTS: readonly FlameSpot[] = Array.from({ length: 8 }, (_, i) =>
    ({ x: (i * 11) % 23 - 11, y: 4 + i * 5, from: 0.04 + i * 0.06, size: i > 3 ? 1 : 0, isBehind: i % 3 === 0 }));
/** Seconds after which the noise in a flame begins anew. */
const LONGEST_TIME = 30;
const look = createCloudLook(CloudKind.Flame);
/** Flames climb a tree from the foot to the crown, its leaves go up in balls of fire, black smoke leans in the wind. */
export class TreeFireView {
    private pose = new TreePose();
    private point = { x: 0, y: 0, z: 0 };
    private readonly lean = { right: 0, down: 0 };
    private readonly top: Place = { x: 0, z: 0 };
    private flicker = 0;
    private lamp = 0;
    private tilt = 0;
    /** Of the last frame and of this one. */
    private burning = 0;
    private counted = 0;
    constructor(private ctx: VfxContext, private kit: FireKit, private stage: FireStage, private models: TreeModels) { }
    /**
     * Call it once per frame before the trees.
     * @param dt 0 while the match is paused
     * @param tilt Of the flames in the wind, in radians
     */
    begin(dt: number, tilt: number): void {
        this.tilt = tilt;
        this.flicker -= dt;
        if (this.flicker <= 0) {
            this.flicker = 0.09;
            this.lamp = this.ctx.random.int(0, 3);
        }
        this.burning = this.counted;
        this.counted = 0;
    }
    draw(figure: TreeFigure, dt: number, time: number): void {
        const { tree } = figure;
        if (tree.isStump || !this.ctx.view.contains(tree.x, tree.y + tree.height * PIXEL_RISE * 0.5, tree.z, MARGIN)) {
            return;
        }
        const { ctx: { ground }, pose } = this;
        const nearer = tree.height * 0.5 * Math.cos(tree.lean) + 3 + liftOverMap(ground, tree.x, tree.y, tree.z);
        if (tree.lean) {
            pose.set(tree.fallX, tree.fallZ, tree.lean);
        }
        else {
            this.bend(tree);
        }
        if (!this.models.has(figure)) {
            this.drawPicture(figure, nearer);
        }
        if (tree.burning > 0) {
            this.counted++;
            this.drawFlames(figure, nearer, time);
            this.shine(figure);
            if (dt > 0) {
                this.emit(figure, dt);
                this.flare(figure);
            }
        }
    }
    /** It gives way to the wind like the trees that do not burn. */
    private bend({ x, z }: BurningTree): void {
        const { pose, lean, top } = this;
        readLean(x, z, lean);
        toPlace(lean.right, lean.down, top);
        const length = Math.hypot(top.x, top.z);
        pose.set(length && top.x / length, length && top.z / length, Math.asin(Math.min(0.5, length / PIXEL_RISE)));
    }
    private drawPicture({ tree, picture }: TreeFigure, nearer: number): void {
        const { ctx, stage, pose, point } = this;
        if (picture) {
            pose.place(picture.centerX, picture.centerY, point);
            stage.trees.add(picture.image, 0, picture.row, tree.x + point.x, tree.y + point.y, tree.z + point.z, 1, pose.rotation,
                encodeBurn(tree.burnt, tree.crumbled), ctx.light.tintAt(tree.x, tree.z), nearer, 0, 1, pose.squash);
        }
    }
    private drawFlames({ tree, picture, phase }: TreeFigure, nearer: number, time: number): void {
        const { ctx, stage, kit, pose, point } = this;
        const spots = picture?.spots ?? PLAIN_SPOTS;
        const isWet = ctx.weather.rain > 0.4;
        for (let i = 0; i < spots.length; i++) {
            const spot = spots[i];
            const size = getFlameSize(tree.burnt - spot.from, spot.size, i % LASTING === 0) - (isWet && i % 2 ? 1 : 0);
            if (size < 0) {
                continue;
            }
            const sprite = kit.flames.tree[size];
            pose.place(spot.x, spot.y - 2 - size * 2, point);
            look.seed = (i * 31) & 255;
            look.time = (time + phase * 3 + i * 0.7) % LONGEST_TIME;
            let x = tree.x + point.x, y = tree.y + point.y, z = tree.z + point.z, turn = this.tilt;
            look.length = 1;
            if (viewFrame.isSolid) {
                const flame = flameWind.lean(x, y, z, sprite.lift * PIXEL_RISE, look.seed);
                x += flame.x;
                y += flame.y;
                z += flame.z;
                turn = flame.turn;
                look.length = flame.length;
            }
            stage.flames.addCloud(sprite, ((i * 7) % sprite.variants) * FLAME_FRAMES, time * FPS + (phase + i * 0.37) * FLAME_FRAMES, true, kit.fireRow,
                x, y, z, 1, turn, 1, NEUTRAL_TINT, nearer + (spot.isBehind ? -8 : 2 + size * 2), look);
        }
    }
    /** Warm light on the ground, it flickers in steps. */
    private shine({ tree, phase }: TreeFigure): void {
        const { ctx, stage, kit } = this;
        // Snow is so bright already that more light would only wash it out.
        const glare = ctx.ground.isSnowy || ctx.weather.snow > 0.4 ? 0.55 : 1;
        const strength = tree.burning * (this.lamp === Math.floor(phase * 4) ? 0.35 : 0.5) * glare;
        if (strength >= 0.2) {
            stage.lights.add(ctx.kit.sprites.pool[1], 0, kit.emberRow, tree.x, tree.y + 10, tree.z, 1, 0, Math.round(strength * 8) / 8, NEUTRAL_TINT, 0);
        }
    }
    private emit({ tree, picture }: TreeFigure, dt: number): void {
        const { ctx, kit } = this;
        const { random, weather } = ctx;
        const strength = tree.burning * (1 - 0.5 * weather.rain);
        const width = picture?.width ?? 30;
        // The fire has not reached the leaves above this yet.
        const front = Math.min(1, tree.burnt / 0.5);
        const share = Math.min(1, FREE_SMOKERS / Math.max(1, this.burning));
        for (let n = ctx.amount(SMOKE_RATE * strength * share * dt); n > 0; n--) {
            this.spawn(tree, kit.smoke, random.spread(width * 0.22), tree.height * (0.35 + 0.65 * front) + 6, 24, random.range(110, 180));
        }
        for (let n = ctx.amount(EMBER_RATE * strength * dt); n > 0; n--) {
            this.spawn(tree, ctx.kit.ember, random.spread(width * 0.4), tree.height * random.next() * front, 60, random.range(60, 260));
        }
        for (let n = ctx.amount(LEAF_RATE * strength * dt * (tree.burnt < 0.75 ? 1 : 0)); n > 0; n--) {
            const { x, y } = random.pick(picture?.spots ?? PLAIN_SPOTS);
            this.spawn(tree, kit.leaf, x, y, 90, random.range(40, 220));
        }
        const wet = weather.rain * 4 + (ctx.ground.isSnowy ? 1 : weather.snow) * MELTING;
        for (let n = ctx.amount(wet * strength * dt); n > 0; n--) {
            this.spawn(tree, ctx.kit.steam, random.spread(width * 0.4), tree.height * random.next(), 20, 90);
        }
    }
    /** Leaves blaze up when the fire gets to them. */
    private flare(figure: TreeFigure): void {
        const { tree } = figure;
        const spots = figure.picture?.spots ?? PLAIN_SPOTS;
        while (figure.flared < spots.length && spots[figure.flared].from < tree.burnt) {
            const { x, y, size } = spots[figure.flared++];
            if (size > 0 && this.ctx.random.chance(0.45)) {
                this.spawn(tree, this.kit.ball, x, y, 30, 60);
            }
        }
    }
    /** @param aside, up Place in the picture, in pixels from the foot */
    private spawn(tree: BurningTree, type: ParticleType, aside: number, up: number, speed: number, rise: number): void {
        const { ctx: { particles, random, wind }, pose, point } = this;
        pose.place(aside, up, point);
        particles.spawn(type, tree.x + point.x, tree.y + point.y, tree.z + point.z, wind.x * 0.1 + random.spread(speed), rise, wind.z * 0.1 + random.spread(speed));
    }
}
/** @param age Share of the burning time since the fire got there. @returns -1 for no flame */
function getFlameSize(age: number, size: number, isLasting: boolean): number {
    return age < 0 ? -1 : age < GROWN ? 0 : age < FULL ? size : age < SMALL ? size - 1 : isLasting ? 0 : -1;
}
