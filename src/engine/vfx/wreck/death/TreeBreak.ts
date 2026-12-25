import { PACE, TREE_SCALE } from "@/engine/view3d/things/proportions";
import { Surface } from "../../core/GroundModel";
import type { GroundZero } from "../../core/GroundZeros";
import type { PieceModel } from "../../core/pieces/LoosePiece";
import { viewFrame } from "../../core/ViewFrame";
import { throwLeaves } from "../../flora/throwLeaves";
import type { ObjectLook } from "../art/ArtSource";
import { cutTree } from "../skin/cutTree";
import type { Foliage } from "../sprites/natureSprites";
import { SEEN_MARGIN, type WreckTools } from "../WreckTools";
import { slowDown, throwOut } from "./blastThrow";
/** Of a tree without pictures, in pixels. */
const USUAL_HEIGHT = 45;
const STUMP_SECONDS = 240;
export interface TreeDeath {
    /** Foot of the trunk. */
    x: number;
    y: number;
    z: number;
    look?: ObjectLook;
    /** Unit vector away from what hit it. */
    dirX: number;
    dirZ: number;
    /** Poles of wood, signs and lamps of metal have no leaves. */
    kind: "tree" | "pole" | "sign";
    /** The ground breaks away below it: it goes down with it and leaves no stump. */
    isTorn?: boolean;
}
/** What is left of a tree in the 3D view. */
const STUMPS: readonly PieceModel[] = ["STUMP_1", "STUMP_2"].map((model) => ({ model, size: TREE_SCALE, rust: 0 }));
/** Height at which it was hit, in the units of its model. */
function findBreak({ figure, wounds }: ObjectLook): number | undefined {
    return figure && wounds?.struckAt !== undefined ? wounds.struckAt / figure.scale : undefined;
}
/** Trees fall over, lose their leaves and leave a stump. Poles and signs do the same without leaves. */
export class TreeBreak {
    constructor(private tools: WreckTools) { }
    fell(death: TreeDeath): void {
        const { ctx, art, trees, debris, nature } = this.tools;
        const { random, bodies, decals, palette } = ctx;
        const { x, y, z, look, dirX, dirZ, kind, isTorn } = death;
        if (!ctx.view.contains(x, y, z, SEEN_MARGIN)) {
            return;
        }
        const pictures = look && art.getTree(look);
        const row = look && art.getRow(look);
        const splinter = kind === "sign" ? debris.metal[1] : debris.splinter;
        const { figure, wounds } = look ?? {}, cut = figure && cutTree(figure.model, findBreak(look!)), broken = Math.max(30, (cut?.breaksAt ?? 0) * (figure?.scale ?? 1));
        for (let n = ctx.amount(6); n > 0; n--) {
            bodies.spawn(splinter, x, y + broken, z, dirX * 105 + random.spread(150), random.range(105, 325), dirZ * 105 + random.spread(150));
        }
        // Poles that were hit leave a stump as well.
        if ((kind === "tree" || cut?.breaksAt) && !isTorn) {
            const own = figure && cut?.breaksAt ? [{ model: cut.model, state: "stump", size: figure.scale, rust: 0, soot: figure.soot, isExact: true, cover: figure, scars: wounds?.marks }] : undefined;
            decals.add({
                sprite: nature.stump, image: random.int(0, nature.stump.variants - 1), palette: palette.row("master"), x, y, z, seconds: STUMP_SECONDS,
                models: own ?? STUMPS, turn: own && figure?.angle,
            });
        }
        if (!pictures || row === undefined) {
            if (kind === "tree") {
                this.scatter(x, y + 120, z, "green", 1, look);
            }
            return;
        }
        const foliage = kind === "tree" ? pictures.foliage : undefined;
        if (foliage) {
            this.dropLeaves(x, y, z, pictures.height, foliage, 14, look);
        }
        const seconds = trees.fell({
            art: pictures, row, figure, struckAt: findBreak(look!), scars: wounds?.marks, x, y, z, dirX, dirZ, isTorn, push: PACE * random.range(0.5, 1.1),
            onLanded: (px, py, pz) => {
                debris.hitHard(px, py, pz, 520, kind === "sign" ? "metal" : "wood");
                this.raiseDust(px, py, pz, pictures.width);
                if (foliage) {
                    this.scatter(px, py + 20, pz, foliage, pictures.width / 34, look);
                }
            },
        });
        if (seconds > 0) {
            ctx.signals.downfall.emit({ x, y, z, what: kind, fabric: kind === "sign" ? "steel" : "wood", size: pictures.height / USUAL_HEIGHT, seconds });
        }
    }
    /** One of the strongest explosions tears it out of the ground: burning wood that comes down outside of the hole. */
    tear({ x, y, z }: Pick<TreeDeath, "x" | "y" | "z">, zero: GroundZero): void {
        const { ctx: { random, bodies, view, amount }, debris } = this.tools;
        for (let n = view.contains(x, y, z, SEEN_MARGIN) ? amount(2.5) : 0; n > 0; n--) {
            const { vx, vy, vz } = slowDown(throwOut(zero, { x, z }, random, random.range(40, 900), 1));
            bodies.spawn(random.pick(debris.charred.log), x + random.spread(60), y + random.range(20, 160), z + random.spread(60), vx, vy, vz);
        }
    }
    /** A blast shakes a standing tree. `strength` 1 = a tank blew up beside it. */
    shake({ x, y, z, look }: Pick<TreeDeath, "x" | "y" | "z" | "look">, strength: number): void {
        const pictures = look && this.tools.art.getTree(look);
        this.dropLeaves(x, y, z, pictures?.height ?? USUAL_HEIGHT, pictures?.foliage ?? "green", viewFrame.isSolid ? 0 : 14 * strength, look);
    }
    /** `height` in pixels. */
    private dropLeaves(x: number, y: number, z: number, height: number, foliage: Foliage, count: number, look?: ObjectLook): void {
        const { ctx, debris } = this.tools;
        const { random, particles, weather } = ctx;
        if (viewFrame.isSolid && foliage !== "snowy") {
            throwLeaves(ctx, look?.figure?.model, count * 5, x, y + height * 4.7, z, 120, 170, 120);
        }
        // Wet leaves stick, and snow on them comes down as a cloud.
        for (let n = viewFrame.isSolid ? 0 : ctx.amount(count * (1 - 0.4 * weather.wetness)); n > 0; n--) {
            particles.spawn(debris.leaf[foliage], x + random.spread(110), y + height * random.range(3, 6.4), z + random.spread(110),
                random.spread(150), random.range(-20, 160), random.spread(150));
        }
        if (weather.snow > 0.4 || foliage === "snowy") {
            ctx.kit.burst(ctx.kit.dust, ctx.amount(count * 0.4), x, y + height * 4.5, z, 90, 30, 1, ctx.palette.row("snow"));
        }
    }
    /** The crown presses dust out at its edge. `width` in pixels. */
    private raiseDust(x: number, y: number, z: number, width: number): void {
        const { ctx } = this.tools;
        const { random, particles, kit, ground, weather } = ctx;
        const surface = ground.surfaceAt(x, z, y);
        const reach = width * 2.4;
        for (let n = ctx.amount((surface === Surface.Grass ? 3 : 7) * (1 - weather.wetness)); n > 0; n--) {
            const angle = random.next() * Math.PI * 2;
            const dx = Math.cos(angle);
            const dz = Math.sin(angle);
            particles.spawn(kit.wisp, x + dx * reach, y + 6, z + dz * reach, dx * 170, 30, dz * 170, 1, kit.surfaceRow(surface));
        }
    }
    private scatter(x: number, y: number, z: number, foliage: Foliage, size: number, look?: ObjectLook): void {
        const { ctx, debris } = this.tools;
        const { random, bodies, particles } = ctx;
        for (let n = ctx.amount(5 * size); n > 0; n--) {
            bodies.spawn(debris.tuft[foliage], x + random.spread(100), y + 10, z + random.spread(100),
                random.spread(140), random.range(80, 245), random.spread(140));
        }
        for (let n = ctx.amount(1.4 * size); n > 0; n--) {
            bodies.spawn(debris.log, x + random.spread(60), y + 10, z + random.spread(60),
                random.spread(95), random.range(60, 150), random.spread(95));
        }
        if (viewFrame.isSolid) {
            throwLeaves(ctx, look?.figure?.model, 70 * size, x, y + 40, z, 120, 330, 420);
            return;
        }
        for (let n = ctx.amount(16 * size); n > 0; n--) {
            particles.spawn(debris.leaf[foliage], x + random.spread(120), y + 20, z + random.spread(120),
                random.spread(260), random.range(120, 420), random.spread(260));
        }
    }
}
