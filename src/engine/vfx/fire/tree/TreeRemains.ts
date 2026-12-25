import { TREE_SCALE } from "@/engine/view3d/things/proportions";
import { PIXEL_RISE, SpriteFlag } from "../../core/SpriteBatch";
import type { PieceModel } from "../../core/pieces/LoosePiece";
import type { VfxContext } from "../../core/VfxContext";
import type { BurntGround } from "../BurntGround";
import type { FireKit } from "../FireKit";
import type { GlowSpots } from "../GlowSpots";
import type { GrassField } from "../grass/GrassField";
import type { TreeFigure } from "./TreeFires";
import type { TreeModels } from "./TreeModels";
/** Seconds that stumps, charcoal and ash stay. */
const STAY = [170, 240] as const;
/** World units per second with which the trunk hits the ground. */
const IMPACT = 520;
/** Of a usual tree, in pixels of its picture. */
const USUAL_HEIGHT = 45;
/** Shares of the burning time after which the ground around the foot gets blacker, how far and with how many patches. */
const RINGS = [[0.08, 0, 1], [0.24, 55, 3], [0.44, 95, 5]] as const;
/** What is left of one in the 3D view: its foot, and what the fire has not eaten. */
const STUMPS: readonly PieceModel[] = [{ model: "STUMP_BURNT", size: TREE_SCALE, rust: 0 }];
const CHARCOAL: readonly PieceModel[] = [{ model: "PC_LOG_BURNT", size: 0.6 }, { model: "PC_BEAM_BURNT", size: 0.5 }, { model: "PC_SPLINTER", soot: 0.95 }, { model: "PC_LOG_BURNT", size: 0.35 }];
/** What burning trees do to their surroundings: scorched ground, sparks when they break, a black stump, charcoal and ash. */
export class TreeRemains {
    constructor(private ctx: VfxContext, private kit: FireKit, private glow: GlowSpots, private burnt: BurntGround, private field: GrassField,
        private models: TreeModels) { }
    /** Leaves fall burning and singe the ground around the foot. */
    singe(figure: TreeFigure): void {
        const { tree } = figure;
        const { random } = this.ctx;
        while (figure.rings < RINGS.length && tree.burnt > RINGS[figure.rings][0]) {
            const [, distance, patches] = RINGS[figure.rings++];
            const turn = random.next() * Math.PI * 2;
            for (let i = 0; i < patches; i++) {
                const angle = turn + ((i + random.spread(0.25)) / patches) * Math.PI * 2;
                this.blacken(tree.x + Math.cos(angle) * distance, tree.z + Math.sin(angle) * distance);
            }
        }
    }
    /** The trunk gives way close to the ground. */
    breakOff(figure: TreeFigure): void {
        const { ctx, kit } = this, { tree } = figure, foot = this.models.findStump(figure);
        const { random, decals } = ctx;
        const { x, y, z } = tree;
        const { stump } = kit.remains;
        this.ctx.terrain.scorch(x, z, 120, 0.3);
        ctx.signals.downfall.emit({ x, y, z, what: "tree", fabric: "wood", size: tree.height / USUAL_HEIGHT, seconds: tree.secondsLeft });
        decals.add({ sprite: stump, image: random.int(0, stump.variants - 1), palette: kit.masterRow, x, y, z, seconds: random.range(...STAY), models: foot ? [foot.look] : STUMPS, turn: foot?.angle });
        ctx.kit.burst(ctx.kit.spark, ctx.amount(12), x, y + 30, z, 260, 420);
        ctx.kit.burst(kit.leaf, ctx.amount(8), x, y + 40, z, 160, 260);
        for (let n = ctx.amount(7); n > 0; n--) {
            this.glow.add(x + random.spread(34), y + random.range(2, 60), z + random.spread(34), random.range(12, 26));
        }
    }
    /** The trunk hits the ground and bursts into glowing pieces. */
    crash({ tree, picture }: TreeFigure): void {
        const { ctx, kit } = this;
        const { random, particles, decals, ground } = ctx;
        const { fallX, fallZ } = tree;
        const length = tree.height * PIXEL_RISE;
        const width = (picture?.width ?? 24) * 3.4;
        const isWet = ctx.weather.wetness > 0.4;
        /** A place along the lying trunk, `share` 0 = foot, 1 = top. */
        const at = (share: number) => {
            const aside = random.spread(width * (0.15 + 0.35 * share));
            const x = tree.x + fallX * length * share - fallZ * aside;
            const z = tree.z + fallZ * length * share + fallX * aside;
            return { x, y: ground.floorY(x, z, tree.y), z };
        };
        const middle = at(0.6);
        ctx.signals.clatter.emit({ ...middle, speed: IMPACT, material: "wood", surface: ground.surfaceAt(middle.x, middle.z, middle.y), size: 3 });
        const { charcoal, ash } = kit.remains;
        for (let n = ctx.amount(tree.height / 13); n > 0; n--) {
            const { x, y, z } = at(random.range(0.15, 1));
            decals.add({
                sprite: charcoal, image: random.int(0, charcoal.variants * charcoal.frames - 1), palette: kit.masterRow, x, y, z,
                rotation: random.spread(0.6), seconds: random.range(...STAY), models: CHARCOAL, isFallen: true,
            });
        }
        for (let share = 0.2; share < 1; share += 0.16) {
            const { x, z } = at(share);
            this.blacken(x, z);
        }
        for (const share of [0.45, 0.8]) {
            decals.add({ sprite: ash, image: random.int(0, ash.variants - 1), palette: kit.masterRow, ...at(share), flags: SpriteFlag.Ground, seconds: random.range(...STAY) });
        }
        for (let n = ctx.amount(isWet ? 12 : 26); n > 0; n--) {
            const { x, y, z } = at(random.range(0.1, 1));
            const speed = random.range(80, 330);
            const angle = random.next() * Math.PI * 2;
            particles.spawn(random.chance(0.6) ? ctx.kit.spark : ctx.kit.ember, x, y + 10, z, Math.cos(angle) * speed, random.range(240, 540), Math.sin(angle) * speed);
        }
        for (let n = ctx.amount(7); n > 0; n--) {
            const { x, y, z } = at(random.range(0.2, 1));
            particles.spawn(isWet ? ctx.kit.steam : kit.grassSmoke, x, y + 12, z, random.spread(90), random.range(40, 110), random.spread(90));
        }
        for (let n = ctx.amount(16); n > 0; n--) {
            const { x, y, z } = at(random.next());
            this.glow.add(x, y + 2, z, random.range(9, 26));
        }
    }
    private blacken(x: number, z: number): void {
        const seconds = this.ctx.random.range(...STAY);
        this.burnt.add(x, z, seconds);
        this.field.scorch(x, z, seconds);
    }
    /** Thin smoke and a few sparks rise from what lies there. */
    smoulder({ tree }: TreeFigure, dt: number): void {
        const { ctx, kit } = this;
        const { random, particles, weather } = ctx;
        const strength = tree.glow * (1 - 0.6 * weather.rain);
        for (let n = ctx.amount(2.2 * strength * dt); n > 0; n--) {
            const way = tree.height * PIXEL_RISE * random.range(0, 0.8) * tree.fall;
            particles.spawn(kit.wisp, tree.x + tree.fallX * way, tree.y + 20, tree.z + tree.fallZ * way, random.spread(16), random.range(70, 120), random.spread(16));
        }
        for (let n = ctx.amount(0.8 * strength * dt); n > 0; n--) {
            particles.spawn(ctx.kit.ember, tree.x + random.spread(40), tree.y + 30, tree.z + random.spread(40), random.spread(40), random.range(60, 170), random.spread(40));
        }
    }
}
