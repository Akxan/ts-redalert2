import { setLate } from '@/engine/gfx/rehearsal/cues';
import * as THREE from 'three';
import type { VfxContext } from '@/engine/vfx/core/VfxContext';
import type { Blast } from '@/engine/vfx/core/VfxSignals';
import { readMood } from '@/engine/vfx/life/nature/Mood';
import { EffectsQuality, type QualityTier } from '@/performance/quality/VisualQuality';
import type { ViewArea } from '../../camera/ViewArea';
import { createSolidMesh, skipMeasuring, SolidMaterial } from '../../material/SolidMaterial';
import type { ViewPipeline } from '../../pipeline/ViewPipeline';
import { chanceAt } from './BankTraits';
import { Dweller, DWELLER_VALUES } from './growthPlan';
import { FISH_FRAGMENT_SHADER, FISH_VERTEX_SHADER, FLY_FRAGMENT_SHADER, FLY_VERTEX_SHADER } from './lifeShader';
/** Fish in a school, and world units that they keep to its middle. */
const SCHOOL = 13, SPREAD = 30;
/** Seconds until animals dare to come back after a fright, and until as many are there as before. */
const HIDING = 11, COMING = 9;
/** World units from an explosion in which they are frightened, and what every step of power adds. */
const FRIGHT = 900, FRIGHT_MORE = 500;
/** Seconds between two frogs that jump into the water somewhere in the picture. */
const JUMPS: readonly [number, number] = [7, 22];
/** Steps nearer than this, in world units, make a frog jump. */
const SHY = 170;
/** At a zoom with more world units per pixel nobody sees a dragonfly. */
const FARTHEST = 9;
const place = new THREE.Vector3();
/** What lives at a quiet bank: dragonflies above the reeds and small fish in the shallows, moved by their shaders alone, and frogs of which one sees the rings. */
export class BankLife {
    private readonly flies?: THREE.Mesh;
    private readonly fish?: THREE.Mesh;
    private readonly frogs: THREE.Vector3[] = [];
    private readonly lively: THREE.IUniform<number> = { value: 0 };
    private hiding = 0;
    private pause = 5;
    private moodClock = 0;
    private isCalm = false;
    private gloom = 0;
    private isShown = false;
    /** The effects stay when the player changes to another view. */
    private readonly stops: (() => void)[];
    /**
     * @param dwellers See `DWELLER_VALUES`
     * @param uniforms Of the water and the view
     */
    constructor(private readonly ctx: VfxContext, private readonly pipeline: ViewPipeline, dwellers: readonly number[], uniforms: Record<string, THREE.IUniform>) {
        const flies: number[] = [], schools: number[] = [], values = { ...uniforms, uLively: this.lively };
        for (let i = 0; i < dwellers.length; i += DWELLER_VALUES) {
            const [x, y, z, kind, alongX, alongZ, seed] = dwellers.slice(i, i + DWELLER_VALUES);
            if (kind === Dweller.Dragonfly) {
                flies.push(x, y, z, seed);
            }
            else if (kind === Dweller.Frog) {
                this.frogs.push(new THREE.Vector3(x, y, z));
            }
            else {
                for (let k = 0; k < SCHOOL; k++) {
                    schools.push(x, y, z, seed, alongX, alongZ, k, SPREAD * Math.sqrt(chanceAt(i, k, 5)));
                }
            }
        }
        if (flies.length) {
            const geometry = createFly();
            geometry.setAttribute('aSpot', new THREE.InstancedBufferAttribute(new Float32Array(flies), 4));
            geometry.instanceCount = flies.length / 4;
            this.flies = createSolidMesh(geometry, new SolidMaterial({ vertex: FLY_VERTEX_SHADER, fragment: FLY_FRAGMENT_SHADER, uniforms: values, side: THREE.DoubleSide }), false);
            pipeline.solids.add(this.flies);
        }
        if (schools.length) {
            const geometry = new THREE.InstancedBufferGeometry(), buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(schools), 8, 1);
            geometry.setAttribute('position', new THREE.Float32BufferAttribute([-7, -1.8, 5.2, -1.8, 5.2, 1.8, -7, 1.8], 2));
            geometry.setIndex([0, 1, 2, 0, 2, 3]);
            geometry.setAttribute('aSpot', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
            geometry.setAttribute('aFish', new THREE.InterleavedBufferAttribute(buffer, 4, 4));
            geometry.instanceCount = schools.length / 8;
            this.fish = new THREE.Mesh(skipMeasuring(geometry), new THREE.RawShaderMaterial({
                glslVersion: THREE.GLSL3, vertexShader: FISH_VERTEX_SHADER, fragmentShader: FISH_FRAGMENT_SHADER,
                uniforms: { ...values, ...pipeline.surfaceUniforms, uTint: { value: pipeline.lightState.tint } }, side: THREE.DoubleSide,
                transparent: true, depthTest: false, depthWrite: false,
                blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
            }));
            this.fish.frustumCulled = false;
            this.fish.matrixAutoUpdate = false;
            this.fish.renderOrder = -12;
            this.fish.raycast = () => { };
            setLate(this.fish, true);
            pipeline.water.add(this.fish);
        }
        this.stops = [ctx.signals.blast.on(this.frighten), ctx.signals.step.on(({ x, z }) => this.disturb(x, z))];
    }
    setQuality(tier: QualityTier): void {
        this.isShown = tier >= EffectsQuality.Medium;
    }
    update(area: ViewArea, dt: number): void {
        const { ctx, lively, flies, fish } = this;
        this.moodClock -= dt;
        if (this.moodClock <= 0) {
            this.moodClock = 0.7;
            const { gloom, isCalm } = readMood(ctx, area.focus.x, area.focus.z);
            this.gloom = gloom;
            this.isCalm = isCalm;
        }
        this.hiding = Math.max(0, this.hiding - dt);
        const isWelcome = this.isCalm && this.gloom < 0.4 && !this.hiding;
        lively.value = Math.min(1, Math.max(0, lively.value + (isWelcome ? dt / COMING : -dt / 1.5)));
        const isNear = this.pipeline.uniforms.uPixel3.value.x < FARTHEST && this.isShown && lively.value > 0;
        if (flies) {
            flies.visible = isNear;
        }
        if (fish) {
            fish.visible = isNear;
        }
        this.pause -= dt;
        if (this.pause <= 0 && this.isShown && this.isCalm && this.frogs.length) {
            this.pause = ctx.random.range(...JUMPS);
            // One try is enough: where there are many of them in the picture one hears more.
            const frog = ctx.random.pick(this.frogs);
            area.isNear(frog, -20) && this.jump(frog);
        }
    }
    dispose(): void {
        this.stops.forEach((stop) => stop());
        for (const mesh of [this.flies, this.fish]) {
            mesh?.removeFromParent();
            mesh?.geometry.dispose();
        }
        (this.flies?.userData.solid as SolidMaterial | undefined)?.dispose();
        (this.fish?.material as THREE.Material | undefined)?.dispose();
    }
    private readonly frighten = ({ x, z, power }: Blast): void => {
        const { focus } = this.pipeline.area;
        if (Math.hypot(x - focus.x, z - focus.z) < FRIGHT + FRIGHT_MORE * power + this.pipeline.area.halfWidth) {
            this.hiding = HIDING;
        }
    };
    /** Somebody comes near: a frog saves itself. */
    private disturb(x: number, z: number): void {
        if (!this.isShown || this.pause > JUMPS[0] || !this.isCalm) {
            return;
        }
        for (const frog of this.frogs) {
            if (Math.abs(frog.x - x) < SHY && Math.abs(frog.z - z) < SHY) {
                this.pause = JUMPS[0] + 0.7;
                this.jump(frog);
                return;
            }
        }
    }
    private jump(frog: THREE.Vector3): void {
        const { random, kit, signals } = this.ctx;
        place.set(frog.x + random.spread(26), frog.y, frog.z + random.spread(26));
        kit.splash(place.x, place.y, place.z, 0.3);
        signals.splash.emit({ x: place.x, y: place.y, z: place.z, size: 0.25 });
    }
}
/** A body like a needle and two pairs of wings, eleven world units long: a little more than life. */
function createFly(): THREE.InstancedBufferGeometry {
    const corners: number[] = [], parts: number[] = [], index: number[] = [];
    const face = (part: number, ...points: number[][]) => {
        const first = parts.length;
        points.forEach((point) => {
            corners.push(...point);
            parts.push(part);
        });
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    // Flat and upright, so that it is seen from everywhere.
    face(0, [-6.5, 0, -0.6], [4.5, 0, -0.95], [4.5, 0, 0.95], [-6.5, 0, 0.6]);
    face(0, [-6.5, -0.5, 0], [4.5, -0.9, 0], [4.5, 1, 0], [-6.5, 0.5, 0]);
    for (const [at, side] of [[2.6, 1], [2.6, -1], [0.9, 1], [0.9, -1]]) {
        face(1, [at - 0.5, 0.5, 0], [at + 0.7, 0.5, 0], [at + 0.9, 0.5, side * 6.4], [at - 0.9, 0.5, side * 6]);
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(parts, 1));
    geometry.setIndex(index);
    return geometry;
}
