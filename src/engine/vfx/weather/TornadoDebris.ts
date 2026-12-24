import { Coords } from "@/game/Coords";
import type { Flow } from "../air/AirField";
import { Surface } from "../core/GroundModel";
import { BatchMode, PIXEL_RISE, SpriteBatch } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext } from "../core/VfxContext";
import { GRAVITY as TRUE_GRAVITY } from "@/engine/view3d/things/proportions";
import { viewFrame } from "../core/ViewFrame";
import { FUNNEL_HEIGHT } from "./layers/FunnelLayer";
import { defineLitter, type LitterName } from "./litterArt";
import { LitterModels, type Carried } from "./LitterModels";
import type { Place } from "./places";
import type { WeatherStage } from "./WeatherStage";
const TILE = Coords.LEPTONS_PER_TILE;
const TOP = FUNNEL_HEIGHT * PIXEL_RISE;
/** Pieces in the air and on the ground on a good device. */
const MAX_PIECES = 130;
/** The 3D view shows models of them, and not as many. */
const MOST_MODELS = 80;
/** Pieces it picks up per second at full strength. */
const PER_SECOND = 17;
/** Radians per second around the axis at the top and at the foot, about as fast as the air of `airField` turns there, and units per second upwards. */
const TURNING = [3.2, 5.6] as const;
const CLIMB = [90, 330] as const;
const GRAVITY = 900;
/** Slows down what flies free: heavy boards less than leaves. */
const DRAG: Record<LitterName, number> = { leaf: 2.6, straw: 2.2, paper: 2.4, bag: 2.8, twig: 0.9, clump: 1.4, bush: 0.8, plank: 0.5, sheet: 0.7 };
/** Air that takes a lying piece along, compared with the speed at which it falls, how often per second it tries, and how fast the piece hops up. */
const TAKEN = 1.2;
const GRASPS = 2.5;
const HOP = [40, 120] as const;
const flow: Flow = { x: 0, y: 0, z: 0 };
/** Seconds a piece stays on the ground, so that one can see where the tornado has been. */
const LITTER_SECONDS = [45, 90] as const;
const FPS = 10;
const FOUND: Record<Surface, readonly LitterName[]> = {
    [Surface.Soil]: ["straw", "straw", "twig", "leaf", "plank"],
    [Surface.Grass]: ["leaf", "leaf", "straw", "straw", "twig", "twig", "bush", "plank"],
    [Surface.Hard]: ["paper", "paper", "sheet", "plank", "bag", "plank"],
    [Surface.Rock]: ["twig", "straw", "leaf"],
    [Surface.Sand]: ["straw", "bush", "plank", "twig"],
    [Surface.Snow]: ["clump", "clump", "clump", "twig", "plank"],
    [Surface.Water]: [],
};
interface Piece extends Carried {
    age: number;
    /** In the funnel: angle and distance from the axis, height where it is thrown out. */
    angle: number;
    away: number;
    exit: number;
    state: "caught" | "flying" | "lying";
}
export interface Funnel extends Place {
    /** Height of the ground at its foot, and how the axis leans, in units on the ground from the foot to the top. */
    ground: number;
    leanX: number;
    leanZ: number;
    strength: number;
}
/** What the tornado tears off and carries around: boards, iron sheets, twigs and leaves. It throws them out and leaves them behind. */
export class TornadoDebris {
    private pieces: Piece[] = [];
    private sprites = {} as Record<LitterName, SpriteRef>;
    private batch: SpriteBatch;
    private models: LitterModels;
    private clock = 0;
    constructor(private ctx: VfxContext, private stage: WeatherStage) {
        for (const name of Object.keys(DRAG) as LitterName[]) {
            this.sprites[name] = defineLitter(ctx.sprites, name);
        }
        this.batch = new SpriteBatch(MAX_PIECES, ctx.sprites, ctx.palette, BatchMode.Solid, 3);
        ctx.root.add(this.batch.mesh);
        this.models = new LitterModels(ctx);
    }
    get count(): number {
        return this.pieces.length;
    }
    /** @param funnel Undefined after it has gone, its litter stays for a while */
    update(seconds: number, funnel: Funnel | undefined): void {
        const { models } = this;
        models.refresh(this.pieces);
        if (seconds > 0) {
            if (funnel) {
                this.pickUp(seconds, funnel);
            }
            for (const piece of this.pieces) {
                this.move(piece, seconds, funnel);
            }
            this.pieces.forEach((piece) => piece.left <= 0 && models.drop(piece));
            this.pieces = this.pieces.filter(({ left }) => left > 0);
        }
        if (viewFrame.isSolid) {
            this.pieces.forEach((piece) => models.show(piece, seconds));
        }
        this.draw();
    }
    dispose(): void {
        this.pieces.forEach((piece) => this.models.drop(piece));
        this.batch.dispose();
    }
    private pickUp(seconds: number, { x, z, ground, strength }: Funnel): void {
        const { random, quality } = this.ctx;
        const most = viewFrame.isSolid ? MOST_MODELS : MAX_PIECES, limit = Math.min(most, most * quality.weatherDensity);
        this.clock += PER_SECOND * strength * quality.weatherDensity * seconds;
        for (; this.clock >= 1; this.clock--) {
            const angle = random.next() * Math.PI * 2;
            const away = random.range(0.4, 1.7) * TILE;
            const found = FOUND[this.stage.lookAt(x + Math.cos(angle) * away, z + Math.sin(angle) * away)];
            if (this.pieces.length < limit && found.length) {
                const kind = random.pick(found), age = random.range(0, 9);
                this.pieces.push({
                    kind, variant: random.int(0, this.sprites[kind].variants - 1), phase: age * 0.69, shown: 0, x, y: ground + 4, z, vx: 0, vy: random.range(...CLIMB), vz: 0,
                    age, angle, away, exit: random.range(0.25, 0.95) * TOP, state: "caught", left: random.range(...LITTER_SECONDS),
                });
            }
        }
    }
    private move(piece: Piece, seconds: number, funnel: Funnel | undefined): void {
        const { ground } = this.ctx, pull = viewFrame.isSolid ? TRUE_GRAVITY : GRAVITY;
        piece.shown += seconds;
        if (piece.state === "lying") {
            piece.left -= seconds;
            if (this.isTaken(piece, pull, seconds)) {
                piece.state = "flying";
                piece.vy = this.ctx.random.range(...HOP);
            }
            return;
        }
        piece.age += seconds;
        if (piece.state === "caught") {
            if (funnel && funnel.strength > 0.2 && piece.y - funnel.ground < piece.exit) {
                this.whirl(piece, seconds, funnel);
                return;
            }
            piece.state = "flying";
        }
        const slower = Math.exp(-DRAG[piece.kind] * seconds), { x, y, z } = this.ctx.air.at(piece.x, piece.y + 10, piece.z, flow);
        piece.vx = x + (piece.vx - x) * slower;
        piece.vz = z + (piece.vz - z) * slower;
        piece.vy = Math.max(y - pull / DRAG[piece.kind], piece.vy - pull * seconds + Math.max(0, y) * (1 - slower));
        piece.x += piece.vx * seconds;
        piece.y += piece.vy * seconds;
        piece.z += piece.vz * seconds;
        const floor = ground.groundY(piece.x, piece.z);
        if (piece.y <= floor) {
            piece.y = floor;
            piece.vx = piece.vy = piece.vz = 0;
            piece.state = "lying";
            const { kit, particles } = this.ctx;
            if (ground.isWater(piece.x, piece.z) || ground.indexAt(piece.x, piece.z) < 0 || ground.hasRoof(piece.x, piece.z)) {
                piece.left = 0;
                particles.spawn(kit.ripple, piece.x, floor, piece.z);
            }
            else if (piece.kind === "plank" || piece.kind === "sheet") {
                kit.burst(kit.dust, 2, piece.x, floor + 6, piece.z, 60, 40, 1, kit.surfaceRow(this.stage.lookAt(piece.x, piece.z)));
            }
        }
    }
    /** Whether a gust, a rotor or an explosion throws up again what lies there. */
    private isTaken({ kind, x, y, z, left }: Piece, pull: number, seconds: number): boolean {
        const { air, random } = this.ctx;
        if (air.isStill || left < 1 || !random.chance(GRASPS * seconds)) {
            return false;
        }
        air.at(x, y + 10, z, flow);
        return Math.hypot(flow.x, flow.z) > (TAKEN * pull) / DRAG[kind];
    }
    /** Around the axis and up, faster where the funnel is narrow. */
    private whirl(piece: Piece, seconds: number, { x, z, ground, leanX, leanZ, strength }: Funnel): void {
        const rise = Math.min(1, (piece.y - ground) / TOP);
        const [slow, fast] = TURNING;
        // A knot in the air: it is drawn in at the foot and drifts outwards further up.
        const wanted = (0.42 + 1.5 * rise) * TILE * (0.5 + 0.5 * strength) * (0.75 + 0.5 * ((piece.exit * 7) % 1));
        piece.away += (wanted - piece.away) * (1 - Math.exp(-2.4 * seconds));
        const speed = -(fast + (slow - fast) * rise);
        piece.angle += speed * seconds;
        piece.y += piece.vy * (0.5 + 0.5 * strength) * seconds;
        const cos = Math.cos(piece.angle);
        const sin = Math.sin(piece.angle);
        piece.x = x + leanX * Math.pow(rise, 1.25) + cos * piece.away;
        piece.z = z + leanZ * Math.pow(rise, 1.25) + sin * piece.away;
        piece.vx = -sin * piece.away * speed * 0.7;
        piece.vz = cos * piece.away * speed * 0.7;
    }
    private draw(): void {
        const { batch, sprites, pieces, ctx: { light, palette, view } } = this;
        const row = palette.row("master");
        batch.begin();
        for (const { kind, variant, x, y, z, age, left, state } of viewFrame.isSolid ? [] : pieces) {
            if (view.contains(x, y, z, 20)) {
                const sprite = sprites[kind];
                const frame = Math.floor(age * FPS) % sprite.frames;
                batch.add(sprite, variant * sprite.frames + frame, row, x, y, z, 1, 0, state === "lying" ? Math.min(1, left / 6) : 1, light.tintAt(x, z), 4 + sprite.h[0] / 2);
            }
        }
        batch.end();
    }
}
