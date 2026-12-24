import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { Surface } from "../core/GroundModel";
import { ParticleType } from "../core/ParticlePool";
import { PIXEL_RISE } from "../core/SpriteBatch";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import type { Whirl } from "../core/VfxSignals";
import { viewFrame } from "../core/ViewFrame";
import { DUSTS, getAirborne } from "./dusts";
import { FUNNEL_HEIGHT, FunnelLayer } from "./layers/FunnelLayer";
import { SweptLayer } from "./layers/SweptLayer";
import type { Tone } from "./layers/WeatherLayer";
import { WhirlLayer, type WhirlColumn } from "./layers/WhirlLayer";
import { toPlace, type Place } from "./places";
import { getShare, mix } from "./ranges";
import { TornadoDebris, type Funnel } from "./TornadoDebris";
import { MAX_PUFFS, TornadoSkirt } from "./TornadoSkirt";
import { TornadoTrack } from "./TornadoTrack";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { Order, type WeatherStage } from "./WeatherStage";
const TILE = Coords.LEPTONS_PER_TILE;
/** Share of the weather from which on one comes down, and below which it lifts again. */
const BREWING = 0.4;
/** Seconds until the next one, when the player has asked for this weather. */
const PAUSE = [25, 60] as const;
/** Tiles between the middle of the base and the place where it comes down, and tries to find such a place. */
const DISTANCE = 13;
const ATTEMPTS = 24;
/** Tiles in which it pulls at things, as a rope and at full strength. */
const PULL = [2.2, 6.5] as const;
/** Tiles of the trail it leaves. */
const TRAIL = 1.35;
/** Tiles the cloud is ahead of the foot, and how fast the axis follows a turn. */
const LEAN = 2.1;
const LEAN_SECONDS = 4;
/** Turns per second of the funnel. */
const TURNS = 0.62;
/** Drops of water it throws up per second. */
const SPRAY = 60;
/** Seconds in which the dust takes on the colour of new ground, and in which it fades behind the fog of war. */
const DUST_SECONDS = 1.2;
const SHOW_SECONDS = 0.8;
const NEAR = 380;
/** Pixels of the funnel in the 3D view, as a rope and at full strength: its radius at the foot, what it gains evenly, and at the top. */
const RADII = [[4, 17], [9, 30], [26, 62]] as const;
/** Pixels it sways as a rope and at full strength. */
const SWAY = [44, 16] as const;
/** A tornado wanders over the map. It harms nobody: the match does not know about it. */
export class Tornado implements WeatherPart {
    private funnel: FunnelLayer;
    /** The same for the 3D view. */
    private column: WhirlLayer;
    private readonly tones = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    private trail: SweptLayer;
    private debris: TornadoDebris;
    private skirt: TornadoSkirt;
    private spray: ParticleType;
    /** Strings of water that break up into drops, for the 3D view. */
    private jet: ParticleType;
    private track?: TornadoTrack;
    private world?: VfxWorld;
    private readonly whirl: { -readonly [Key in keyof Whirl]: Whirl[Key] } = { x: 0, z: 0, radius: 0, strength: 0 };
    private pause = 0;
    private time = 0;
    private turns = 0;
    private shown = 0;
    private ground = 0;
    private leanX = 0;
    private leanZ = 0;
    private clock = 0;
    private wet = 0;
    /** @param flash 0 to 1, how bright lightning makes the sky */
    constructor(private ctx: VfxContext, private stage: WeatherStage, private getFlash: () => number) {
        const { shared, highest, marks } = stage;
        const { view, root, kit, palette } = ctx;
        this.funnel = new FunnelLayer(shared, Order.Funnel);
        this.trail = new SweptLayer(view, highest, marks.texture, shared, Order.Ground);
        this.column = new WhirlLayer(shared, Order.Funnel);
        root.add(this.funnel.mesh, this.column.mesh, this.trail.mesh);
        this.debris = new TornadoDebris(ctx, stage);
        this.skirt = new TornadoSkirt(ctx.random);
        const water = {
            sprite: kit.sprites.dot, palettes: [palette.row("water")], life: [0.5, 1.1], drag: 0.7, gravity: 380, wind: 0.2, coverage: [1, 1, 0.6], nearer: 4, priority: 0,
        } as const;
        this.spray = new ParticleType(water);
        this.jet = new ParticleType({ ...water, streak: true });
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    update({ dt, air }: WeatherFrame): void {
        const { ctx } = this;
        this.time += dt;
        if (dt > 0) {
            this.pause -= dt;
            if (!this.track && this.pause <= 0 && air.whirl > BREWING) {
                this.comeDown();
            }
            if (this.track) {
                this.wander(this.track, dt, air.whirl);
            }
        }
        ctx.weather.whirl = this.track && this.track.reach > 0.9 ? this.whirl : undefined;
        this.debris.update(dt, this.track && this.describe(this.track));
        this.trail.update(this.stage.marks.isUsed);
        this.draw();
    }
    dispose(): void {
        this.funnel.dispose();
        this.column.dispose();
        this.trail.dispose();
        this.debris.dispose();
    }
    /** At the edge of the view, so that the player sees it, but not above the base. */
    private comeDown(): void {
        const { view, ground, random } = this.ctx;
        const base = this.findBase();
        const middle = toPlace(view.centerX, view.centerY);
        for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
            const x = view.centerX + random.pick([-1, 1]) * random.range(0.45, 1.05) * view.halfWidth;
            const place = toPlace(x, view.centerY + random.range(-0.5, 1) * view.halfHeight);
            const isFree = ground.indexAt(place.x, place.z) >= 0 && (this.world?.isRevealed(place.x, place.z) ?? true) &&
                (!base || Math.hypot(place.x - base.x, place.z - base.z) > DISTANCE * TILE);
            if (isFree) {
                // Past the middle of the view, not through it.
                const heading = Math.atan2(middle.z - place.z, middle.x - place.x) + random.pick([-1, 1]) * random.range(0.35, 0.8);
                const center = { x: (ground.width * TILE) / 2, z: (ground.height * TILE) / 2 };
                this.track = new TornadoTrack(random, { center, contains: (px, pz) => ground.indexAt(px, pz) >= 0 }, place, heading);
                this.ground = ground.mapY(place.x, place.z);
                this.leanX = this.leanZ = this.shown = 0;
                this.paint(DUSTS[this.stage.lookAt(place.x, place.z)], 1);
                return;
            }
        }
        this.pause = 1;
    }
    private wander(track: TornadoTrack, dt: number, weather: number): void {
        const { ctx: { ground }, stage, whirl } = this;
        if (weather < BREWING / 2) {
            track.release();
        }
        track.update(dt, this.findBase());
        const { x, z, strength, reach } = track;
        const follow = 1 - Math.exp(-dt / LEAN_SECONDS);
        const speed = Math.hypot(track.speedX, track.speedZ) || 1;
        this.leanX += ((track.speedX / speed) * LEAN * TILE - this.leanX) * follow;
        this.leanZ += ((track.speedZ / speed) * LEAN * TILE - this.leanZ) * follow;
        this.ground += (ground.mapY(x, z) - this.ground) * (1 - Math.exp(-dt * 5));
        this.turns += TURNS * (1.35 - 0.35 * strength) * dt;
        const isSeen = ground.indexAt(x, z) >= 0 && (this.world?.isRevealed(x, z) ?? true);
        this.shown = Math.min(1, Math.max(0, this.shown + ((isSeen ? 1 : -1) * dt) / SHOW_SECONDS));
        const surface = stage.lookAt(x, z);
        this.paint(DUSTS[surface], 1 - Math.exp(-dt / DUST_SECONDS));
        this.wet += ((surface === Surface.Water ? 1 : 0) - this.wet) * (1 - Math.exp(-dt / DUST_SECONDS));
        Object.assign(whirl, { x, z, radius: (PULL[0] + (PULL[1] - PULL[0]) * strength) * TILE, strength });
        if (reach > 0.9) {
            stage.marks.sweep(x, z, TRAIL * TILE * (0.35 + 0.65 * strength), Math.min(1, 0.3 + strength), track.speedX / speed, track.speedZ / speed);
        }
        if (isSeen) {
            this.splash(track, dt);
        }
        const dust = 0.12 * getShare([0.1, 0.8], reach) + strength * getShare([0.55, 1], reach);
        this.skirt.update(dt, dust, track.speedX, track.speedZ, MAX_PUFFS * this.ctx.quality.weatherDensity);
        if (track.isOver) {
            this.track = undefined;
            this.skirt.clear();
            this.pause = this.ctx.random.range(...PAUSE);
        }
    }
    /** Water flies off around the foot. */
    private splash({ x, z, strength, reach }: TornadoTrack, dt: number): void {
        const { ctx: { view, random, particles, kit, ground, quality }, stage, wet } = this;
        if (wet < 0.1 || !view.contains(x, this.ground, z, NEAR)) {
            return;
        }
        this.clock += SPRAY * wet * (0.15 + strength) * getShare([0.3, 1], reach) * dt * quality.weatherDensity;
        for (; this.clock >= 1; this.clock--) {
            const angle = random.next() * Math.PI * 2;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const away = random.range(0.25, 1.05) * TILE * (0.4 + 0.8 * strength);
            const px = x + cos * away;
            const pz = z + sin * away;
            const speed = random.range(260, 560) * (0.5 + 0.5 * strength);
            if (stage.lookAt(px, pz) === Surface.Water) {
                particles.spawn(viewFrame.isSolid ? this.jet : this.spray, px, ground.groundY(px, pz) + 8, pz, sin * speed - cos * 60, random.range(60, 330), -cos * speed - sin * 60);
            }
        }
        if (wet > 0.5 && random.chance(dt * 5)) {
            particles.spawn(kit.ripple, x + random.spread(TILE), this.ground, z + random.spread(TILE));
        }
    }
    private draw(): void {
        const { ctx: { view, quality }, track, shown, leanX, leanZ, turns } = this, isSeen = !!track && view.contains(track.x, this.ground, track.z, 560);
        this.column.update(track && isSeen && shown > 0.01 && viewFrame.isSolid ? [this.describeColumn(track)] : [], isSeen && viewFrame.isSolid ? this.skirt.list(track!) : []);
        if (!track || !isSeen || viewFrame.isSolid) {
            this.funnel.update(0, 0, 0, 0, { reach: 0, strength: 0, lean: 0, shown: 0, turns: 0, flash: 0, puffCount: [0, 0] }, false);
            return;
        }
        const { x, z, reach, strength } = track;
        const y = view.toScreenY(x, 0, z);
        this.funnel.update(this.time, view.toScreenX(x, z), y, this.ground / PIXEL_RISE,
            { reach, strength, lean: view.toScreenX(leanX, leanZ), shown, turns, flash: this.getFlash(), puffCount: this.skirt.write(this.funnel.puffs, view) },
            quality.fogLayers > 0);
    }
    private describeColumn({ x, z, reach, strength }: TornadoTrack): WhirlColumn {
        const { leanX, leanZ, turns, time, ground, shown, tones, ctx: { quality } } = this, radii = RADII.map((range) => mix(range, strength)) as [number, number, number];
        return {
            x, z, ground: ground / PIXEL_RISE, height: FUNNEL_HEIGHT, radii, turns, seconds: time, sway: mix(SWAY, strength), reach, shown, dust: 0.75 + 0.5 * strength,
            strength: strength * getShare([0.55, 1], reach), flash: this.getFlash(), cloud: quality.fogLayers > 0 ? Math.min(1, reach * 3) : 0, leanX, leanZ, tones,
        };
    }
    private describe({ x, z, strength, reach }: TornadoTrack): Funnel {
        return { x, z, ground: this.ground, leanX: this.leanX, leanZ: this.leanZ, strength: reach > 0.9 ? strength : 0 };
    }
    private paint(tones: readonly Tone[], share: number): void {
        tones.forEach((tone, i) => {
            this.funnel.dust[i].lerp(target.set(...tone), share);
            this.tones[i].lerp(target.set(...getAirborne(tone)), share);
        });
    }
    /** The middle of what the player has built. */
    private findBase(): Place | undefined {
        const { scan, localPlayer } = this.world ?? {};
        let x = 0;
        let z = 0;
        let count = 0;
        for (const building of scan?.buildings ?? []) {
            if (localPlayer && building.owner === localPlayer) {
                x += building.position.worldPosition.x;
                z += building.position.worldPosition.z;
                count++;
            }
        }
        return count ? { x: x / count, z: z / count } : undefined;
    }
}
const target = new THREE.Vector3();
