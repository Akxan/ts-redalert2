import { Coords } from "@/game/Coords";
import * as THREE from "three";
import { Surface } from "../core/GroundModel";
import { ditherTone, bayer, type IndexedCanvas } from "../core/IndexedCanvas";
import { BatchMode, PIXEL_RISE, SpriteBatch } from "../core/SpriteBatch";
import type { SpriteRef } from "../core/SpriteBank";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { DUSTS, getAirborne } from "./dusts";
import { WhirlLayer, type WhirlColumn } from "./layers/WhirlLayer";
import { pickPlace } from "./places";
import { Order, type WeatherStage } from "./WeatherStage";
const MAX_DEVILS = 2;
/** Seconds of match time between two of them, in the calm heat and in blowing sand. */
const PAUSE = [22, 60] as const;
const STORM_PAUSE = [8, 22] as const;
const LIFE = [9, 18] as const;
const RISE_SECONDS = 1.2;
const WIDTH = 38;
const HEIGHT = 68;
const FRAMES = 8;
const FPS = 15;
/** Units per second on their own, and share of the wind that carries them. */
const SPEED = 130;
const WIND_SHARE = 0.45;
/** A step in the ground that ends them. */
const CLIFF = Coords.tileHeightToWorld(1);
const DUST_PER_SECOND = 7;
/** In the 3D view, in pixels: the tallest one, radius at the foot and what it gains evenly and at the top. Turns per second, how much of it is seen, and how it leans before the wind. */
const TALL = [80, 130] as const;
const RADII = [3.4, 5, 13] as const;
const TURNS = 1.15;
const COVER = 0.62;
const LEAN_SECONDS = 0.5;
/** World units up to which it is felt, and units per second in its wall: 12 m/s as in life. */
const REACH = 230;
const WHIRL = 620;
interface Devil {
    x: number;
    y: number;
    z: number;
    heading: number;
    age: number;
    life: number;
    dust: number;
    /** Pixels, and turns it begins with. */
    height: number;
    turns: number;
    tones: readonly THREE.Vector3[];
}
/** Small whirlwinds that wander over sand and dry soil. */
export class DustDevils {
    private devils: Devil[] = [];
    private sprite: SpriteRef;
    private batch: SpriteBatch;
    private columns: WhirlLayer;
    private world?: VfxWorld;
    private pause: number;
    constructor(private ctx: VfxContext, stage: WeatherStage) {
        this.sprite = ctx.sprites.define("weather.devil", { width: WIDTH, height: HEIGHT, frames: FRAMES, variants: 2, lift: HEIGHT / 2 - 2 }, drawDevil);
        this.batch = new SpriteBatch(MAX_DEVILS, ctx.sprites, ctx.palette, BatchMode.Solid, 3);
        this.pause = ctx.random.range(...STORM_PAUSE);
        this.columns = new WhirlLayer(stage.shared, Order.Funnel);
        ctx.root.add(this.batch.mesh, this.columns.mesh);
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    /**
     * @param sand 0 to 1, how much sand is in the air
     * @param isDry No rain and no wet ground
     */
    update(seconds: number, sand: number, isDry: boolean): void {
        const { random, quality } = this.ctx;
        if (isDry && quality.fogLayers > 0) {
            this.pause -= seconds;
            if (this.pause <= 0) {
                const [shortest, longest] = sand > 0.05 ? STORM_PAUSE : PAUSE;
                this.pause = random.range(shortest, longest);
                this.raise();
            }
        }
        for (const devil of this.devils) {
            this.move(devil, seconds, isDry);
        }
        this.devils = this.devils.filter(({ age, life }) => age < life);
        this.draw();
    }
    /** Lets one rise at this place. */
    spawn(x: number, z: number): void {
        const { random, ground } = this.ctx;
        if (this.devils.length < MAX_DEVILS) {
            this.devils.push({
                x, z, y: ground.groundY(x, z), heading: random.next() * Math.PI * 2, age: 0, life: random.range(...LIFE), dust: 0,
                height: random.range(...TALL), turns: random.next(), tones: DUSTS[ground.surfaceAt(x, z)].map((tone) => new THREE.Vector3(...getAirborne(tone))),
            });
        }
    }
    dispose(): void {
        this.batch.dispose();
        this.columns.dispose();
    }
    private raise(): void {
        const { view, random } = this.ctx;
        for (let attempt = 0; attempt < 8; attempt++) {
            const { x, z } = pickPlace(view, random, 1);
            if (this.canStand(x, z)) {
                this.spawn(x, z);
                return;
            }
        }
    }
    private canStand(x: number, z: number): boolean {
        const { ground, terrain } = this.ctx;
        const surface = ground.surfaceAt(x, z);
        return ground.indexAt(x, z) >= 0 && (surface === Surface.Sand || surface === Surface.Soil) && !ground.hasRoof(x, z) &&
            terrain.waterAt(x, z) < 2 && (this.world?.isRevealed(x, z) ?? true);
    }
    private move(devil: Devil, seconds: number, isDry: boolean): void {
        const { random, ground, wind, particles, kit } = this.ctx;
        devil.age += seconds;
        devil.heading += random.spread(5) * seconds;
        const x = devil.x + (Math.cos(devil.heading) * SPEED + wind.x * WIND_SHARE) * seconds;
        const z = devil.z + (Math.sin(devil.heading) * SPEED + wind.z * WIND_SHARE) * seconds;
        const y = ground.groundY(x, z);
        if (!isDry || !this.canStand(x, z) || Math.abs(y - devil.y) > CLIFF) {
            devil.life = Math.min(devil.life, devil.age + RISE_SECONDS);
            return;
        }
        devil.x = x;
        devil.y = y;
        devil.z = z;
        this.ctx.air.whirl(devil, x, y, z, REACH, WHIRL);
        devil.dust += DUST_PER_SECOND * seconds * (devil.age < devil.life - RISE_SECONDS ? 1 : 0);
        for (; devil.dust >= 1; devil.dust--) {
            const angle = random.next() * Math.PI * 2;
            const dx = Math.cos(angle);
            const dz = Math.sin(angle);
            particles.spawn(random.chance(0.6) ? kit.dust : kit.chip, x + dx * 60, y + 6, z + dz * 60,
                dz * 190 + dx * 50, random.range(30, 130), -dx * 190 + dz * 50, 1, kit.surfaceRow(ground.surfaceAt(x, z)), 0.6);
        }
    }
    private draw(): void {
        const { batch, sprite, ctx: { palette, light } } = this;
        this.columns.update(viewFrame.isSolid ? this.devils.map((devil) => this.describe(devil)) : []);
        batch.begin();
        (viewFrame.isSolid ? [] : this.devils).forEach(({ x, y, z, age, life }, i) => {
            const image = (i % 2) * FRAMES + (Math.floor(age * FPS) % FRAMES);
            batch.add(sprite, image, palette.row("sand"), x, y, z, 1, 0, Math.min(1, age / RISE_SECONDS, (life - age) / RISE_SECONDS) * 0.92,
                light.tintAt(x, z), HEIGHT / 2);
        });
        batch.end();
    }
    /** It grows out of the ground and comes apart from the bottom, always a little ahead of its foot. */
    private describe({ x, y, z, age, life, height, turns, tones }: Devil): WhirlColumn {
        const { wind } = this.ctx, grown = Math.min(1, age / (RISE_SECONDS * 2)), left = Math.min(1, (life - age) / RISE_SECONDS);
        return {
            x, z, ground: y / PIXEL_RISE, height: height * (0.4 + 0.6 * grown), radii: RADII, turns: turns + age * TURNS, seconds: age + turns * 40, sway: 7, reach: 1,
            shown: COVER * grown * left, dust: 2.6, strength: 0.8, flash: 0, cloud: 0, leanX: wind.x * LEAN_SECONDS * 0.5, leanZ: wind.z * LEAN_SECONDS * 0.5, tones,
        };
    }
}
/** A hollow column that gets wider towards the top, with a bright band that winds around it. The picture of the classic view. */
function drawDevil(canvas: IndexedCanvas, frame: number, variant: number): void {
    const phase = (frame / FRAMES) * Math.PI * 2;
    canvas.paint((x, y) => {
        const rise = (HEIGHT - 1 - y) / HEIGHT;
        const half = 2.6 + 12 * Math.pow(rise, 1.5) + Math.max(0, 0.08 - rise) * 70;
        const middle = WIDTH / 2 + Math.sin(rise * 5 + variant * 2.4 + phase) * 1.7 * (0.4 + rise);
        const across = (x + 0.5 - middle) / half;
        if (Math.abs(across) > 1) {
            return 0;
        }
        const angle = Math.asin(across);
        const band = Math.pow(0.5 + 0.5 * Math.sin(angle + phase - rise * 15), 1.6);
        const thread = 0.5 + 0.5 * Math.sin(2 * angle + phase * 2 - rise * 34 + variant);
        const wall = Math.abs(across);
        const density = 0.5 + band * 0.55 + thread * 0.2 + wall * wall * 0.3 - Math.pow(rise, 2.2) * 1.05;
        return density > bayer(x, y) * 0.9 + 0.08 ? ditherTone(1.1 + band * 5 + thread * 0.9 - across * 1.3, 8, x, y) : 0;
    });
}
