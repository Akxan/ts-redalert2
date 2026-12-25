import { Surface } from "../core/GroundModel";
import { BatchMode, SpriteBatch } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { defineLitter, type LitterName } from "./litterArt";
import { LitterModels, type Carried } from "./LitterModels";
import { pickPlace, toPlace, toViewPixels } from "./places";
import { readNoise } from "./weatherNoise";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import type { WeatherStage } from "./WeatherStage";
interface Kind {
    /** How fast it takes on the speed of the air, per second, and how fast it falls. */
    grip: number;
    fall: number;
    /** Units per second a full gust lifts it. */
    lift: number;
    /** Strength of a gust that takes it along. */
    hold: number;
    fps: number;
}
const KINDS = {
    leaf: { grip: 2.6, fall: 120, lift: 330, hold: 0.16, fps: 11 },
    straw: { grip: 2.2, fall: 170, lift: 330, hold: 0.24, fps: 9 },
    paper: { grip: 2.1, fall: 110, lift: 400, hold: 0.3, fps: 8 },
    bag: { grip: 1.5, fall: 60, lift: 360, hold: 0.22, fps: 4 },
    twig: { grip: 1.2, fall: 420, lift: 520, hold: 0.5, fps: 13 },
    clump: { grip: 3, fall: 260, lift: 380, hold: 0.3, fps: 9 },
    bush: { grip: 0.9, fall: 520, lift: 360, hold: 0.2, fps: 9 },
} satisfies Partial<Record<LitterName, Kind>>;
type LooseName = keyof typeof KINDS;
/** What lies about on each `Surface`, more often named is more often found. */
const FOUND: Record<Surface, readonly LooseName[]> = {
    [Surface.Soil]: ["straw", "straw", "leaf", "twig", "paper"],
    [Surface.Grass]: ["leaf", "leaf", "leaf", "straw", "straw", "twig", "paper"],
    [Surface.Hard]: ["paper", "paper", "leaf", "bag", "straw"],
    [Surface.Rock]: ["leaf", "straw", "twig"],
    [Surface.Sand]: ["straw", "straw", "twig", "bush", "bag"],
    [Surface.Snow]: ["clump", "clump", "clump", "twig", "leaf"],
    [Surface.Water]: ["leaf", "straw"],
};
const MAX_PIECES = 360;
/** Pieces for a million pixels of the map in the strongest wind. */
const PIECES = 270;
/** Swarms that a gust lifts off the ground, per second and million pixels: light pieces that whirl around each other. */
const SWARMS = 1.1;
const SWARM = [6, 11] as const;
/** Radians per second they turn, and units from the middle. */
const SPIN = [4.5, 7.5] as const;
const SPIN_RADIUS = [120, 340] as const;
/** Grip of what is light enough, and strength of a gust that can do it. */
const LIGHT = 2;
const LIFTING = 0.42;
/** The air as things are drawn in it, compared to the wind. Close to the speed of the fronts, so that they travel together. */
const HASTE = 2.3;
/** Radians a place turns the wind, tiles until that repeats. This makes the paths long curves. */
const SWERVE = 1.5;
const SWERVE_TILES = 70;
/** Pixels around the view in which pieces still fly. */
const MARGIN = 70;
const ROOF_REACH = 20;
/** The 3D view shows models of them. There are not more than this, and they fly about as fast as the wind really is. Its leaves come from `FloraModule`. */
const MOST_MODELS = 100;
const TRUE_HASTE = 1.15;
const TRUE_LIFT = 0.6;
/** World units per second below which a thing on the ground stands still. */
const STANDING = 10;
/** Seconds that one floats on the water before it sinks, and the share of the wind that drives it. */
const AFLOAT_SECONDS = 4;
const SAILING = 0.12;
/** Share of the pieces that draw a ring on the water they fall into. */
const RINGS = 0.3;
interface Piece extends Carried {
    kind: LooseName;
    /** Time as it passes for its picture. */
    age: number;
    /** It has fallen into water. */
    isAfloat: boolean;
    /** In a swarm: radians per second, units from the middle and the angle there. */
    spin: number;
    away: number;
    angle: number;
}
/** Leaves, straw, paper and plastic bags. They lie about until a gust takes them along, and lie down behind it. */
export class WindLitter implements WeatherPart {
    private pieces: Piece[] = [];
    private sprites = {} as Record<LooseName, SpriteRef>;
    private batch: SpriteBatch;
    private models: LitterModels;
    private world?: VfxWorld;
    private wanted = 0;
    constructor(private ctx: VfxContext, private stage: WeatherStage) {
        for (const name of Object.keys(KINDS) as LooseName[]) {
            this.sprites[name] = defineLitter(ctx.sprites, name);
        }
        this.batch = new SpriteBatch(MAX_PIECES * 2, ctx.sprites, ctx.palette, BatchMode.Solid, 3);
        ctx.root.add(this.batch.mesh);
        this.models = new LitterModels(ctx);
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    get count(): number {
        return this.pieces.length;
    }
    update({ dt, wind }: WeatherFrame): void {
        const { ctx, pieces } = this;
        const { view, weather, quality } = ctx;
        const area = (view.halfWidth * view.halfHeight * 4) / 1e6;
        this.wanted = Math.min(viewFrame.isSolid ? MOST_MODELS : MAX_PIECES, Math.sqrt(weather.gale) * PIECES * area * quality.weatherDensity);
        this.models.refresh(pieces);
        if (dt > 0) {
            if (pieces.length < this.wanted) {
                // At first they lie everywhere, later the wind brings new ones.
                this.add(weather.gale < 0.25 || pieces.length < this.wanted * 0.5);
            }
            if (ctx.random.chance(SWARMS * weather.gale * area * quality.weatherDensity * dt)) {
                this.addSwarm();
            }
            for (const piece of pieces) {
                this.move(piece, dt, wind.steadyX, wind.steadyZ, wind.gusts);
            }
            this.pieces = pieces.filter((piece) => {
                const stays = piece.left > 0 && view.contains(piece.x, piece.y, piece.z, MARGIN * 1.5);
                if (!stays) {
                    this.models.drop(piece);
                }
                return stays;
            });
        }
        this.batch.begin();
        if (viewFrame.isSolid) {
            this.pieces.forEach((piece) => this.models.show(piece, dt));
        }
        else {
            this.draw();
        }
        this.batch.end();
    }
    dispose(): void {
        this.pieces.forEach((piece) => this.models.drop(piece));
        this.batch.dispose();
    }
    private add(anywhere: boolean): void {
        const { ctx: { view, random, ground, wind }, world } = this;
        let mapX = view.centerX + random.spread(view.halfWidth + MARGIN);
        let mapY = view.centerY + random.spread(view.halfHeight + MARGIN);
        if (!anywhere) {
            // Back against the wind to the edge of the view.
            const { x, y } = toViewPixels(wind.x, wind.z);
            const way = Math.min(
                x ? (mapX - view.centerX) / x + (view.halfWidth + MARGIN) / Math.abs(x) : Infinity,
                y ? (mapY - view.centerY) / y + (view.halfHeight + MARGIN) / Math.abs(y) : Infinity);
            mapX -= x * way;
            mapY -= y * way;
        }
        const { x, z } = toPlace(mapX, mapY);
        const height = ground.groundY(x, z);
        const place = toPlace(mapX, mapY + view.toScreenY(0, 0, 0) - view.toScreenY(0, height, 0));
        if (ground.indexAt(place.x, place.z) < 0 || ground.hasRoof(place.x, place.z) || !(world?.isRevealed(place.x, place.z) ?? true)) {
            return;
        }
        const surface = this.stage.lookAt(place.x, place.z), kind = random.pick(FOUND[surface]);
        if (viewFrame.isSolid && (kind === "leaf" || (anywhere && surface === Surface.Water))) {
            return;
        }
        this.pieces.push({
            kind, variant: random.int(0, this.sprites[kind].variants - 1), x: place.x, y: ground.groundY(place.x, place.z) + (anywhere ? 0 : random.range(0, 160)), z: place.z,
            vx: anywhere ? 0 : wind.x, vy: 0, vz: anywhere ? 0 : wind.z, age: random.range(0, 9), phase: random.next() * Math.PI * 2, left: random.range(14, 40),
            spin: 0, away: 0, angle: 0, shown: 0, isAfloat: false,
        });
    }
    private addSwarm(): void {
        const { ctx: { view, random, ground, wind }, stage, world } = this;
        const { x, z } = pickPlace(view, random, 1);
        const surface = stage.lookAt(x, z);
        const found = FOUND[surface].filter((name) => KINDS[name].grip > LIGHT && !(viewFrame.isSolid && name === "leaf"));
        if (stage.front.at(x, z) < LIFTING || surface === Surface.Water || ground.indexAt(x, z) < 0 || ground.hasRoof(x, z) || !(world?.isRevealed(x, z) ?? true)) {
            return;
        }
        const count = Math.min(random.int(...SWARM), MAX_PIECES - this.pieces.length);
        const spin = random.range(...SPIN) * random.sign();
        for (let i = 0; i < count; i++) {
            const kind = random.pick(found);
            const angle = (i / count) * Math.PI * 2 + random.spread(0.5);
            const away = random.range(...SPIN_RADIUS);
            const px = x + Math.cos(angle) * away * 0.4;
            const pz = z + Math.sin(angle) * away * 0.4;
            this.pieces.push({
                kind, variant: random.int(0, this.sprites[kind].variants - 1), x: px, y: ground.groundY(px, pz) + random.range(4, 90), z: pz,
                vx: wind.x * 0.5, vy: KINDS[kind].lift * random.range(0.4, 0.9), vz: wind.z * 0.5, age: random.range(0, 9), phase: random.next() * Math.PI * 2,
                left: random.range(9, 22), spin: spin * random.range(0.85, 1.15), away, angle, shown: 0, isAfloat: false,
            });
        }
    }
    private move(piece: Piece, dt: number, windX: number, windZ: number, gusts: number): void {
        const { ctx: { ground, random, particles, kit, weather }, stage: { front, noise } } = this;
        const { grip, fall, lift, hold } = KINDS[piece.kind];
        const { x, z } = piece;
        const gust = front.at(x, z);
        const floor = ground.floorY(x, z, piece.y);
        const isLying = piece.y <= floor + 1;
        const isSolid = viewFrame.isSolid;
        piece.shown += dt;
        piece.left -= dt * (weather.gale > 0.05 ? 1 : 3);
        if (piece.isAfloat) {
            piece.x += windX * SAILING * dt;
            piece.z += windZ * SAILING * dt;
            return;
        }
        if (isSolid && !isLying) {
            // Nothing disappears in the air.
            piece.left = Math.max(piece.left, 1);
        }
        const isCalm = isLying && gust < hold;
        if (isCalm && !(isSolid && Math.hypot(piece.vx, piece.vz) > STANDING)) {
            // The wind only plays with it.
            piece.vx = piece.vz = piece.vy = 0;
            piece.age += gust * dt;
            return;
        }
        piece.age += dt;
        const turn = (readNoise(noise, x / 256 / SWERVE_TILES, z / 256 / SWERVE_TILES) - 0.5) * SWERVE + Math.sin(piece.age * 1.7 + piece.phase) * 0.3;
        const force = (1 + gusts * (gust - 0.2)) * (isSolid ? TRUE_HASTE : HASTE) * (isLying ? 0.55 : 1);
        piece.angle += piece.spin * dt;
        const whirl = piece.spin * piece.away * Math.min(1, gust * 1.6);
        const airX = (windX * Math.cos(turn) - windZ * Math.sin(turn)) * force - Math.sin(piece.angle) * whirl;
        const airZ = (windX * Math.sin(turn) + windZ * Math.cos(turn)) * force + Math.cos(piece.angle) * whirl;
        // In the 3D view it rolls out when the gust has passed.
        const share = isCalm ? 0 : 1 - Math.exp(-grip * dt);
        piece.vx += (airX - piece.vx) * share;
        piece.vz += (airZ - piece.vz) * share;
        const rise = lift * gust * (0.62 + 0.5 * Math.sin(piece.age * 3.1 + piece.phase * 2)) - fall;
        piece.vy += (rise - piece.vy) * (1 - Math.exp(-grip * 1.6 * dt));
        if (isLying && !isCalm) {
            piece.vy = Math.max(piece.vy, random.range(0.2, 1) * lift * gust * (isSolid ? TRUE_LIFT : 1));
        }
        const nextX = x + piece.vx * dt;
        const nextZ = z + piece.vz * dt;
        const nextY = piece.y + piece.vy * dt;
        if (ground.roofY(nextX, nextZ) > nextY + ROOF_REACH) {
            // Pressed against the wall, it slides down.
            piece.vx = piece.vz = 0;
            piece.y = Math.max(floor, piece.y - fall * dt * 0.5);
            piece.left -= dt * 6;
            return;
        }
        piece.x = nextX;
        piece.z = nextZ;
        const ahead = ground.floorY(nextX, nextZ, nextY);
        piece.y = Math.max(ahead, nextY);
        if (nextY <= ahead) {
            if (ground.isWater(nextX, nextZ, ahead)) {
                if (random.chance(RINGS)) {
                    particles.spawn(kit.ripple, nextX, ahead, nextZ);
                }
                piece.isAfloat = isSolid;
                piece.left = isSolid ? AFLOAT_SECONDS : 0;
                piece.vx = piece.vy = piece.vz = 0;
            }
            const drag = Math.exp(-(isSolid && piece.kind === "bush" ? 1 : 5) * dt);
            piece.vx *= drag;
            piece.vz *= drag;
        }
    }
    private draw(): void {
        const { batch, sprites, pieces, ctx: { light, palette, ground, kit, quality } } = this;
        const row = palette.row("master");
        const hasShadows = quality.fogLayers > 1;
        for (const { kind, variant, x, y, z, age, left, vx, vz } of pieces) {
            const sprite = sprites[kind];
            const frame = Math.floor(age * KINDS[kind].fps) % sprite.frames;
            const tint = light.tintAt(x, z);
            const coverage = Math.min(1, left * 1.5);
            batch.add(sprite, variant * sprite.frames + frame, row, x, y, z, 1, kind === "bush" ? age * Math.sign(toViewPixels(vx, vz).x) * 6 : 0, coverage, tint, 5 + sprite.h[0] / 2);
            const floor = ground.groundY(x, z);
            if (hasShadows && y > floor + 24) {
                batch.add(kit.shadow, 0, row, x, floor, z, 1, 0, coverage * 0.5, tint, 2, 2, 0.35, 0.35);
            }
        }
    }
}
