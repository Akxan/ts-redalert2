import * as THREE from 'three';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import type { Rolling } from '@/engine/vfx/core/Underfoot';
import type { Blast } from '@/engine/vfx/core/VfxSignals';
import { RiverFlow } from '@/engine/vfx/terrain/water/RiverFlow';
import { shoreAt, softnessAt, type ShoreBox } from '@/engine/vfx/terrain/water/ShoreField';
import type { WaterLayer } from '@/engine/vfx/terrain/water/WaterLayer';
import { findTiles } from '@/engine/vfx/terrain/water/waterMesh';
import { WeatherKind } from '@/engine/vfx/WeatherInfo';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../../camera/ViewArea';
import { createSolidMesh, SolidMaterial } from '../../material/SolidMaterial';
import type { ViewPipeline } from '../../pipeline/ViewPipeline';
import { waterDrop, type NearBank } from '../groundMesh';
import { WATER_DROP } from '../waterShader';
import { BankGrowth } from './BankGrowth';
import { BankLife } from './BankLife';
import { BankSpray } from './BankSpray';
import { traceBanks, type BankLine } from './bankLines';
import { BankTraits, ramp, type Trait } from './BankTraits';
import { BankWakes, planWakes } from './BankWakes';
import { LEVEL_AT, LEVEL_FROM } from './beachShader';
import { BedPits } from './BedPits';
import { createEdgeGeometry } from './edgeMesh';
import { EDGE_FRAGMENT_SHADER, EDGE_VERTEX_SHADER } from './edgeShader';
import { DWELLER_VALUES, planGrowth } from './growthPlan';
import { Shallows } from './Shallows';
import { Surges } from './Surges';
import { WaterMirror } from './WaterMirror';
/** World units that the water rises in a long rain and falls in a drought. */
const RISE = 15, FALL = 13;
/** Seconds until a rain has filled the river, until it has run off, and until the earth in it has settled. */
const FILLING = 40, EMPTYING = 170, CLEARING = 120;
/** Seconds in which the water on the land begins and ceases to run down the banks. */
const RUNNING = 14;
/** Weather under which the sun does not get down to the bottom. */
const DARK: ReadonlySet<WeatherKind> = new Set([WeatherKind.Rain, WeatherKind.Storm, WeatherKind.Fog, WeatherKind.Hail, WeatherKind.Blizzard, WeatherKind.FreezingRain, WeatherKind.Tornado, WeatherKind.Snow]);
/** See BEACH_DETAIL. */
const DETAILS: Record<QualityTier, number> = {
    [EffectsQuality.Minimal]: 0, [EffectsQuality.Low]: 0, [EffectsQuality.Medium]: 1, [EffectsQuality.High]: 3, [EffectsQuality.Ultra]: 3,
};
/** World units by which the water lies lower in front of an edge and of a wall. */
const BELOW_EDGE = 6, BELOW_WALL = 15;
/** World units from the bank in which a hole in the bottom is seen, and from the water up to an explosion that still digs one. */
const SHALLOW = 330, NEAR = 70;
const trait: Trait = { edge: 0, gravel: 0, green: 0, town: 0 };
/** Seconds between two rings around legs and tracks in the shallows, however many there are. */
const RING_PAUSE = 0.11;
/** World units from the bank from which on a ship floats, and from which its waves still get there. Seconds between two of them. */
const HULL = 60, WAVES_REACH = 640, WAVE_PAUSE = 0.55;
/** The banks of rivers, lakes and seas as the 3D view shows them: what they are like, and what weather and wind do to them. */
export class Shore3D {
    readonly traits: BankTraits;
    /** What people and vehicles stand on. */
    readonly shallows: Shallows;
    /** For the land and the water, see BEACH. */
    readonly uniforms: Record<string, THREE.IUniform>;
    private readonly flow: Pick<RiverFlow, 'ways' | 'isStill' | 'at'>;
    private lines: BankLine[];
    /** Walls and edges. */
    private edges?: THREE.Mesh;
    private growth?: BankGrowth;
    private life?: BankLife;
    private wakes?: BankWakes;
    private spray?: BankSpray;
    private readonly mirror: WaterMirror;
    private readonly tide = new THREE.Vector4();
    private readonly blow = new THREE.Vector3(1, 0, 0);
    private readonly pits = new BedPits();
    private readonly surges = new Surges();
    /** Of every ship that has gone by: seconds of the clock at which it has sent its last wave. */
    private readonly sent = new Map<number, number>();
    private clock = 0;
    /** The effects stay when the player changes to another view. */
    private readonly stops: (() => void)[];
    private ringPause = 0;
    /** Rain in the river, and earth that it has washed in, 0..1. */
    private filled = 0;
    private murky = 0;
    constructor(private readonly ctx: VfxContext, private readonly layer: WaterLayer, private readonly pipeline: ViewPipeline) {
        const { field, uniforms: { uNoise } } = layer, { uTime, uPixel3, uClimate } = pipeline.uniforms, flow = this.flow = ctx.water.current ?? new RiverFlow(field);
        this.traits = new BankTraits(field, ctx.ground, flow);
        this.uniforms = {
            uField: layer.uniforms.uField, uBeach: { value: this.traits.picture }, uFlow: { value: this.traits.water },
            uTide: { value: this.tide }, uBlow: { value: this.blow }, uBedPits: { value: this.pits.values }, uSurges: { value: this.surges.values },
        };
        const line = this.traits.field;
        this.shallows = new Shallows(ctx.terrain, line, this.bankAt);
        const { blast, step, roll } = ctx.signals;
        this.stops = [blast.on(this.dig), step.on(({ x, z, weight }) => this.stir(x, z, 18 + 6 * weight, 5 + 2 * weight)), roll.on(this.pass)];
        this.lines = traceBanks(line);
        const edges = createEdgeGeometry(this.lines, this.traits, ctx.ground);
        if (edges) {
            const material = new SolidMaterial({ vertex: EDGE_VERTEX_SHADER, fragment: EDGE_FRAGMENT_SHADER, uniforms: { uNoise, uTime, uPixel3, uClimate, uTide: this.uniforms.uTide } });
            this.edges = createSolidMesh(edges, material, false);
            pipeline.land.add(this.edges);
        }
        this.mirror = new WaterMirror(pipeline, { ...layer.uniforms, ...pipeline.uniforms, ...this.uniforms }, ctx.ground.isSnowy);
    }
    /** Numbers of the tiles that show water. */
    get tiles(): readonly number[] {
        return findTiles(this.ctx.ground, this.traits.field, { land: 0, water: 0 }).water;
    }
    /** Something flows on this map. */
    get isRiver(): boolean {
        return !this.flow.isStill;
    }
    /** @param land Uniforms of the land: what has happened to the ground, and the wind */
    plant(land: Record<string, THREE.IUniform>): void {
        const { ctx, ctx: { ground }, layer, lines, traits, pipeline } = this, uniforms = { ...layer.uniforms, ...land, ...this.uniforms };
        const plan = planGrowth(lines, traits, ground), { dwellers } = plan, levelAt = (x: number, z: number) => ground.mapY(x, z) - waterDrop(this.bankAt(x, z), WATER_DROP);
        this.growth = new BankGrowth(ground, plan, uniforms, levelAt);
        pipeline.solids.add(this.growth.group);
        for (let i = 0; i < dwellers.length; i += DWELLER_VALUES) {
            dwellers[i + 1] = levelAt(dwellers[i], dwellers[i + 2]);
        }
        this.life = new BankLife(ctx, pipeline, dwellers, uniforms);
        this.spray = ground.isSnowy ? undefined : new BankSpray(ctx, traits, lines, plan.finds, levelAt);
        // Along the banks of snowy maps there is ice where the water would foam and turn.
        this.wakes = new BankWakes(pipeline, ground.isSnowy ? [] : planWakes(lines, plan.finds, traits.field, this.flow, levelAt), uniforms);
    }
    /** @param geometry A piece of the water, stays with the caller */
    addWater(geometry: THREE.BufferGeometry): void {
        this.mirror.add(geometry);
    }
    swapWater(old: THREE.BufferGeometry, geometry: THREE.BufferGeometry): void {
        this.mirror.swap(old, geometry);
    }
    /** Broken rock lies in some cells that were water until now. What grows there goes below it. */
    reshape(box: ShoreBox): void {
        const { traits, edges, ctx: { ground } } = this;
        traits.reshape(box);
        this.lines = traceBanks(traits.field);
        if (edges) {
            const geometry = createEdgeGeometry(this.lines, traits, ground);
            edges.geometry.dispose();
            edges.visible = !!geometry;
            edges.geometry = geometry ?? new THREE.BufferGeometry();
        }
    }
    static detailOf(tier: QualityTier): number {
        return DETAILS[tier];
    }
    setQuality(tier: QualityTier): void {
        this.growth?.setQuality(tier);
        this.life?.setQuality(tier);
        this.wakes?.setQuality(tier);
        this.spray?.setQuality(tier);
        this.mirror.setQuality(tier);
    }
    readonly bankAt = (x: number, z: number): NearBank => {
        const { traits, traits: { field } } = this, { edge, town } = traits.at(x, z, trait), distance = shoreAt(field, x, z);
        const near = 1 - ramp(distance, LEVEL_FROM, LEVEL_AT);
        return { distance, softness: softnessAt(field, x, z) * (1 - edge), below: (BELOW_EDGE + (BELOW_WALL - BELOW_EDGE) * ramp(town, 0.4, 0.6)) * ramp(edge, 0.3, 0.7) * near };
    };
    private readonly dig = ({ x, y, z, power }: Blast): void => {
        const { traits: { field }, ctx: { ground } } = this, way = shoreAt(field, x, z);
        if (way > 0 && way < WAVES_REACH && y - ground.mapY(x, z) < NEAR) {
            this.surges.add(x, z, 20 + 13 * Math.min(4, power));
            if (way < SHALLOW) {
                this.pits.dig(x, z, power);
            }
        }
    };
    /** A vehicle in the shallows sends out rings, a ship sends its waves onto the bank. */
    private readonly pass = ({ id, x, z, on, heft, speed }: Rolling): void => {
        const { traits: { field }, sent, clock } = this, way = on !== 'water' ? 0 : shoreAt(field, x, z);
        if (way > 0 && way < SHALLOW) {
            this.stir(x, z, 34 + 12 * heft, Math.min(14, speed * 0.05));
        }
        if (way > HULL && way < WAVES_REACH && clock - (sent.get(id) ?? -1) > WAVE_PAUSE) {
            sent.set(id, clock);
            this.surges.add(x, z, 50 * Math.min(1, speed / 260) * (0.55 + 0.45 * Math.min(1, heft)));
        }
    };
    /** Somebody wades: rings run away from his legs. */
    private stir(x: number, z: number, radius: number, height: number): void {
        const { traits: { field }, ctx: { signals } } = this, way = this.ringPause > 0 ? 0 : shoreAt(field, x, z);
        if (way > 4 && way < SHALLOW) {
            this.ringPause = RING_PAUSE;
            signals.ripple.emit({ x, z, radius, height });
        }
    }
    update(area: ViewArea, dt: number): void {
        this.ringPause -= dt;
        this.clock += dt;
        this.surges.update(dt);
        const { ctx: { weather, wind }, layer: { uniforms: { uSea, uAmbient } }, tide, blow } = this, ambient = uAmbient.value;
        this.growth?.update(area);
        this.life?.update(area, dt);
        this.mirror.update(this.pipeline.lightState.overcast);
        this.wakes?.update(this.pipeline.lightState.overcast);
        this.pits.update(dt);
        this.spray?.update(area, dt, uSea.value.x);
        this.filled += (weather.rain - this.filled) * Math.min(1, dt * weather.rain / FILLING);
        this.filled -= this.filled * Math.min(1, dt * (1 - weather.rain) / EMPTYING);
        this.murky += (Math.min(1, weather.rain * 1.3) - this.murky) * Math.min(1, dt * weather.rain / FILLING);
        this.murky -= this.murky * Math.min(1, dt * (1 - weather.rain) / CLEARING);
        const sunny = DARK.has(weather.kind) ? 1 - 0.85 * weather.intensity : 1, day = ramp(ambient.x * 0.3 + ambient.y * 0.59 + ambient.z * 0.11, 0.55, 0.85);
        tide.set(RISE * this.filled - FALL * weather.parched * (1 - this.filled), this.murky, uSea.value.x, uSea.value.y * sunny * day);
        const force = Math.hypot(wind.x, wind.z);
        if (force > 1) {
            blow.x = wind.x / force;
            blow.y = wind.z / force;
        }
        blow.z += (Math.min(1, weather.rain * 1.8) - blow.z) * Math.min(1, dt / RUNNING);
    }
    dispose(): void {
        this.stops.forEach((stop) => stop());
        this.traits.dispose();
        this.growth?.dispose();
        this.life?.dispose();
        this.wakes?.dispose();
        this.mirror.dispose();
        if (this.edges) {
            this.edges.removeFromParent();
            this.edges.geometry.dispose();
            (this.edges.userData.solid as SolidMaterial).dispose();
        }
    }
}
