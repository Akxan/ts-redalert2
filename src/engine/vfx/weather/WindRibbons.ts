import * as THREE from "three";
import { Surface } from "../core/GroundModel";
import type { VfxContext, VfxWorld } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { RibbonLayer } from "./layers/RibbonLayer";
import { pickPlace } from "./places";
import type { WeatherFrame, WeatherPart } from "./WeatherPart";
import { Order, type WeatherStage } from "./WeatherStage";
import { readNoise } from "./weatherNoise";
const MAX_RIBBONS = 110;
/** Sheaves per second for a million pixels of the map in the strongest wind, and strands of each. */
const SHEAVES = 26;
const STRANDS = [2, 4] as const;
/** Below this strength a gust draws none, and the ones there are fade early. */
const WEAKEST = 0.2;
/** How much of its strength counts as chance to draw one. */
const EAGERNESS = 1.4;
/** Places a strand remembers behind its head, and seconds between them. */
const POINTS = 22;
const POINT_SECONDS = 0.025;
const LIFE = [0.7, 1.5] as const;
/** Speed compared to the wind. */
const HASTE = [1.7, 2.6] as const;
/** Radians a place turns them, and tiles until that repeats: long curves, the same for all that pass there. */
const SWERVE = 1.9;
const SWERVE_TILES = 58;
/** Share of the sheaves whose first strand makes a loop on its way, and its seconds. */
const LOOPS = 0.45;
const LOOP_SECONDS = 0.42;
const COVER = 0.7;
/** Pixels, of the first strand of a sheaf and of the others. */
const WIDTH = [2.2, 1.3] as const;
const FADE_SECONDS = 0.22;
const COLOR_SECONDS = 0.35;
/** What the wind lifts from each `Surface`, and what it is on wet ground. */
const TONES: Record<Surface, THREE.Color> = {
    [Surface.Soil]: new THREE.Color(0.84, 0.72, 0.52),
    [Surface.Grass]: new THREE.Color(0.85, 0.85, 0.64),
    [Surface.Hard]: new THREE.Color(0.84, 0.82, 0.76),
    [Surface.Rock]: new THREE.Color(0.82, 0.78, 0.71),
    [Surface.Sand]: new THREE.Color(0.96, 0.86, 0.63),
    [Surface.Snow]: new THREE.Color(1, 1, 1),
    [Surface.Water]: new THREE.Color(0.84, 0.94, 0.98),
};
const WET = new THREE.Color(0.8, 0.88, 0.93);
interface Ribbon {
    x: number;
    z: number;
    /** Units above the ground. */
    height: number;
    rise: number;
    age: number;
    life: number;
    haste: number;
    turn: number;
    /** Second in which the loop begins, and its direction. 0 = no loop. */
    loopAt: number;
    loop: number;
    width: number;
    color: THREE.Color;
    /** World units, x, y and z in turn, the head first. */
    trail: Float32Array;
    filled: number;
}
/**
 * Dust that a gust draws out to long curved threads: they show the way of the wind, and where it is about to be. Drawn
 * lines, for the classic view only: in the 3D view the dust itself, the grass and the sea tell it.
 */
export class WindRibbons implements WeatherPart {
    private ribbons: Ribbon[] = [];
    private layer: RibbonLayer;
    private world?: VfxWorld;
    private wanted = 0;
    private clock = 0;
    constructor(private ctx: VfxContext, private stage: WeatherStage) {
        this.layer = new RibbonLayer(MAX_RIBBONS * (POINTS - 1), stage.shared.uLight, Order.Motes);
        ctx.root.add(this.layer.mesh);
    }
    get count(): number {
        return this.ribbons.length;
    }
    connect(world: VfxWorld): void {
        this.world = world;
    }
    update({ dt, wind }: WeatherFrame): void {
        const { ctx, ribbons } = this;
        const { view, weather, quality } = ctx;
        if (viewFrame.isSolid) {
            ribbons.length = 0;
        }
        else if (dt > 0) {
            const area = (view.halfWidth * view.halfHeight * 4) / 1e6;
            this.wanted += quality.fogLayers > 0 ? SHEAVES * weather.gale * area * quality.weatherDensity * dt : 0;
            for (; this.wanted >= 1; this.wanted--) {
                this.addSheaf();
            }
            this.clock += dt;
            const steps = Math.floor(this.clock / POINT_SECONDS);
            this.clock -= steps * POINT_SECONDS;
            for (const ribbon of ribbons) {
                this.move(ribbon, dt, wind.steadyX, wind.steadyZ, steps > 0);
            }
            this.ribbons = ribbons.filter(({ age, life }) => age < life);
        }
        this.draw();
    }
    dispose(): void {
        this.layer.dispose();
    }
    /** Some strands that fly side by side and part slowly. */
    private addSheaf(): void {
        const { ctx: { view, random, ground, weather }, stage, world } = this;
        const { x, z } = pickPlace(view, random, 1.15);
        const gust = stage.front.at(x, z);
        if (gust < WEAKEST || !random.chance(gust * EAGERNESS) || ground.indexAt(x, z) < 0 || ground.hasRoof(x, z) || !(world?.isRevealed(x, z) ?? true)) {
            return;
        }
        const life = random.range(...LIFE);
        const haste = random.range(...HASTE);
        const height = random.range(20, 190);
        const turn = random.spread(0.25);
        const color = weather.wetness > 0.2 ? WET : TONES[stage.lookAt(x, z)];
        for (let strand = random.int(...STRANDS); strand > 0 && this.ribbons.length < MAX_RIBBONS; strand--) {
            const isFirst = strand === 1;
            this.ribbons.push({
                x: x + random.spread(150), z: z + random.spread(150), height: height + random.spread(26), rise: random.range(-10, 60), age: random.range(0, 0.15),
                life: life * random.range(0.7, 1), haste: haste * random.range(0.94, 1.06), turn: turn + random.spread(0.12), loopAt: isFirst && random.chance(LOOPS) ? random.range(0.2, 0.55) : 0, loop: random.sign(), width: isFirst ? WIDTH[0] : WIDTH[1],
                color: color.clone(), trail: new Float32Array(POINTS * 3), filled: 0,
            });
        }
    }
    private move(ribbon: Ribbon, dt: number, windX: number, windZ: number, isStep: boolean): void {
        const { ctx: { ground, weather }, stage } = this;
        const { x, z, haste, trail } = ribbon;
        const gust = stage.front.at(x, z);
        ribbon.age += dt * (gust < WEAKEST ? 3 : 1);
        const looping = ribbon.age - ribbon.loopAt;
        const loop = ribbon.loopAt && looping > 0 ? ribbon.loop * Math.PI * 2 * smooth(Math.min(1, looping / LOOP_SECONDS)) : 0;
        const angle = Math.atan2(windZ, windX) + ribbon.turn + loop + (readNoise(stage.noise, x / 256 / SWERVE_TILES, z / 256 / SWERVE_TILES) - 0.5) * SWERVE;
        const speed = Math.hypot(windX, windZ) * haste * (0.7 + 0.5 * gust);
        ribbon.x += Math.cos(angle) * speed * dt;
        ribbon.z += Math.sin(angle) * speed * dt;
        ribbon.height += ribbon.rise * dt;
        ribbon.color.lerp(weather.wetness > 0.2 ? WET : TONES[stage.lookAt(ribbon.x, ribbon.z)], 1 - Math.exp(-dt / COLOR_SECONDS));
        if (isStep || !ribbon.filled) {
            trail.copyWithin(3, 0);
            ribbon.filled = Math.min(POINTS, ribbon.filled + 1);
        }
        trail[0] = ribbon.x;
        trail[1] = Math.max(ground.floorY(ribbon.x, ribbon.z, Infinity), ground.groundY(ribbon.x, ribbon.z)) + ribbon.height;
        trail[2] = ribbon.z;
    }
    private draw(): void {
        const { layer, ribbons, ctx: { view } } = this;
        layer.begin();
        for (const { trail, filled, age, life, width, color } of ribbons) {
            const shown = COVER * Math.min(1, age / FADE_SECONDS, (life - age) / FADE_SECONDS);
            let x = view.toScreenX(trail[0], trail[2]);
            let y = view.toScreenY(trail[0], trail[1], trail[2]);
            for (let i = 0; i < filled - 1; i++) {
                const at = i * 3 + 3;
                const nextX = view.toScreenX(trail[at], trail[at + 2]);
                const nextY = view.toScreenY(trail[at], trail[at + 1], trail[at + 2]);
                // Brightest a little behind the head.
                const along = i / (POINTS - 1);
                const cover = shown * Math.min(1, 0.35 + along * 5) * (1 - along);
                layer.add(x, y, nextX, nextY, along < 0.5 ? width : WIDTH[1], color, Math.round(cover * 24) / 24);
                x = nextX;
                y = nextY;
            }
        }
        layer.end();
    }
}
function smooth(t: number): number {
    return t * t * (3 - 2 * t);
}
