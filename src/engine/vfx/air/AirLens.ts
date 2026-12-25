import * as THREE from "three";
import { EffectsQuality, type QualityProfile } from "@/performance/quality/VisualQuality";
import type { Lens } from "@/engine/view3d/pipeline/ViewPipeline";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import type { VfxContext } from "../core/VfxContext";
import { AirKind, airField, type AirSource, type Flow } from "./AirField";
import { FENCE_FRAGMENT, FENCE_VERTEX, FRONT_FRAGMENT, FRONT_VERTEX, HOT_FRAGMENT, HOT_ROWS, HOT_VERTEX, MOST_BEND, VAPOUR_FRAGMENT } from "./lensShader";
/** Hot places and fronts that are drawn at once, and those that are kept in mind. */
const MOST_HOT = 128;
const MOST_FRONTS = 20;
const MOST_KEPT = 220;
const MOST_BALLS = 40;
/** Seconds without a word from its source after which a column of hot air dies down, how long that takes, and until it stands there. */
const SILENCE = 0.25;
const FADE_SECONDS = 0.5;
const GROW_SECONDS = 0.12;
/** Seconds until the wind has pushed it aside or let it stand up again. */
const LEAN_SECONDS = 0.35;
/** Of what the wind does to it, and the most that the top is carried along, in lengths of the column. */
const GRIP = 0.8;
const MOST_LEAN = 3;
/** World units per second at which hot air rises, for each root of its radius. */
const BUOYANCY = 26;
/** Seconds between two questions for the air at a hot place. */
const ASK_SECONDS = 0.1;
/** Bend of a front in pixels at zoom 1, by the radius of the fireball. */
const FRONT_BEND = 0.2;
const FRONT_GROWTH = 0.58;
const MOST_FRONT = 14;
/** World units up to which a fire is felt above itself, for each root of its radius, and its strength in pixels where the air rises with 1000 units per second. */
const HEAT_HEIGHT = 24;
const HEAT_POWER = [1.1, 0.13] as const;
/** Radii of its nozzle up to which the gas of an engine shimmers, how much of that turns upwards, and its strength for the root of that radius. */
const JET_WAY = 26;
const JET_RISE = 0.4;
const JET_POWER = [0.45, 0.32] as const;
/** Speed from which on gas is as hot as it gets. A wider nozzle than this belongs to a propeller, whose air is cold. */
const JET_SPEED = 3000;
const PROPELLER = 26;
/** A front that hardly pulls back is air pressed out from below a falling house: neither hot nor sudden, so it bends nothing. */
export const PRESSED_OUT = 0.5;
/** Before the first thing of the display and after the last effect. */
const FENCE_ORDER = 999990;
/** Shimmer of the smallest places is not worth its price on a weak device. World units. */
const LEAST_RADIUS = 60;
interface HotAir {
    /** Foot. */
    x: number; y: number; z: number;
    /** From there to the top, in still air. */
    wayX: number; wayY: number; wayZ: number;
    /** Half the width at the foot and at the top. */
    radius: number; spread: number;
    /** Strength in pixels at zoom 1: what the source asks for and what it is now. */
    goal: number; power: number;
    /** Speed of the gas along its way. */
    speed: number;
    /** How far the wind carries the top aside, now and in the end, and what it presses down. */
    leanX: number; leanZ: number; goalX: number; goalZ: number; press: number; goalPress: number;
    phase: number; silence: number; ask: number;
    /** World units above its middle where it asks for the wind: the gas of an engine must not hear itself. */
    ear: number;
    /** Only a ball has them: it lives on its own, rises and drifts away. */
    age: number; seconds: number; vx: number; vy: number; vz: number; growth: number;
}
const createHotAir = (): HotAir => ({
    x: 0, y: 0, z: 0, wayX: 0, wayY: 1, wayZ: 0, radius: 1, spread: 1, goal: 0, power: 0, speed: 0, leanX: 0, leanZ: 0, goalX: 0, goalZ: 0, press: 1, goalPress: 1,
    phase: 0, silence: 0, ask: 0, ear: 0, age: 0, seconds: 0, vx: 0, vy: 0, vz: 0, growth: 0,
});
const flow: Flow = { x: 0, y: 0, z: 0 };
/** What the lens needs of the 3D view: the pictures of the solid things, and a place for what is no lens but a veil. */
interface LensUser {
    readonly surfaceUniforms: Readonly<Record<string, THREE.IUniform>>;
    readonly late: THREE.Scene;
    lens?: Lens;
}
/** Bend of a front in pixels at zoom 1. @param radius Of the fireball in world units */
export function getFrontBend(radius: number, strength: number): number {
    return Math.min(MOST_FRONT, FRONT_BEND * radius ** FRONT_GROWTH) * Math.sqrt(Math.max(0, strength));
}
function createInstances(rows: readonly number[], numbers: Record<string, [size: number, most: number]>): [THREE.InstancedBufferGeometry, Record<string, THREE.InstancedBufferAttribute>] {
    const geometry = new THREE.InstancedBufferGeometry(), index: number[] = [], attributes: Record<string, THREE.InstancedBufferAttribute> = {};
    geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array(rows.flatMap((row) => [-1, row, 1, row])), 2));
    for (let i = 0; i < rows.length - 1; i++) {
        index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    geometry.setIndex(index);
    for (const [name, [size, most]] of Object.entries(numbers)) {
        const attribute = attributes[name] = new THREE.InstancedBufferAttribute(new Float32Array(size * most), size);
        attribute.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute(name, attribute);
    }
    geometry.instanceCount = 0;
    return [geometry, attributes];
}
function createMesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
    mesh.raycast = () => { };
    return mesh;
}
/**
 * Air that bends the light: hot air above fires, engines, muzzles and barrels, and the front of pressed air that an explosion
 * sends out. In the 3D view nothing of the picture is copied for that. All of it leaves by how much it bends in a small
 * picture, the lens, and the last step of the pipeline looks through that at the battlefield. Without anything hot it is not drawn.
 */
export class AirLens implements Lens {
    readonly reach = MOST_BEND;
    /** Everything that bends. The pipeline draws it into the lens. Others may add meshes that write the same four lanes. */
    readonly scene = new THREE.Scene();
    private readonly uGrain = { value: 4 };
    private readonly columns = new Map<object, HotAir>();
    private readonly balls: HotAir[] = [];
    private readonly spare: HotAir[] = [];
    private ctx?: VfxContext;
    private surfaces?: Readonly<Record<string, THREE.IUniform>>;
    private hot?: THREE.Mesh;
    private fronts?: THREE.Mesh;
    /** White vapour behind a front, belongs into the picture. */
    vapour?: THREE.Mesh;
    private hotNumbers!: Record<string, THREE.InstancedBufferAttribute>;
    private frontNumbers!: Record<string, THREE.InstancedBufferAttribute>;
    private readonly fence = createMesh(new THREE.BufferGeometry(), new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: FENCE_VERTEX, fragmentShader: FENCE_FRAGMENT, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
    }));
    private readonly tone = new THREE.Color(1, 1, 1);
    /** 0 = nothing, 1 = only big things, 2 = everything, 3 = and finer. */
    private level = 0;
    private isGentle = false;
    private moisture = 0;
    private frontCount = 0;
    private mostVapour = 0;
    constructor() {
        this.scene.matrixWorldAutoUpdate = false;
        this.fence.geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
        this.fence.geometry.setIndex([0, 1, 2]);
        this.fence.renderOrder = FENCE_ORDER;
    }
    /** Whether hot air is shown here. The classic view has its own ways that copy the picture. */
    get isOn(): boolean {
        return this.level > 0 && !!this.surfaces;
    }
    /** Whether small places are shown too: engines, barrels, burning grass. */
    get isFine(): boolean {
        return this.level > 1 && !this.isGentle && !!this.surfaces;
    }
    /** Nothing bends the picture right now. */
    get isEmpty(): boolean {
        return !this.level || !this.scene.children.some(({ visible }) => visible);
    }
    /** Pixels of the 3D view per pixel of the lens. */
    get grain(): number {
        return this.uGrain.value;
    }
    // ---- sources
    /**
     * A column of hot air above a fire or anything else that is hot. Call it as long as it is, every few frames are enough.
     * @param source Who makes the heat
     * @param radius Half the width at the foot, world units
     * @param power Strength in pixels at zoom 1: 0.7 = a warm engine, 1.5 = a burning tank
     */
    warm(source: object, x: number, y: number, z: number, radius: number, height: number, power: number): void {
        this.tell(source, x, y, z, 0, height, 0, radius, radius * 1.25 + height * 0.08, power, BUOYANCY * Math.sqrt(radius));
    }
    /** Hot gas that leaves an exhaust or a nozzle. (dirX, dirY, dirZ) has the length 1. */
    blow(source: object, x: number, y: number, z: number, dirX: number, dirY: number, dirZ: number, length: number, radius: number, power: number, speed = length * 3): void {
        this.tell(source, x, y, z, dirX * length, dirY * length, dirZ * length, radius, radius + length * 0.2, power, speed, 20 + radius * 4);
    }
    /**
     * Hot gas that is left alone: it rises, grows, drifts with the wind and cools down.
     * @param seconds Until nothing is left of it
     * @param rise World units per second at the start, by its size if it is not given
     */
    puff(x: number, y: number, z: number, radius: number, seconds: number, power: number, rise = BUOYANCY * Math.sqrt(radius)): void {
        const { balls } = this;
        if (!this.ctx || this.level < (radius < LEAST_RADIUS ? 2 : 1) || this.isGentle || power <= 0) {
            return;
        }
        const ball = balls.length < MOST_BALLS ? this.spare.pop() ?? createHotAir() : balls.shift()!;
        Object.assign(ball, {
            x, y, z, wayX: 0, wayY: radius * 0.9, wayZ: 0, radius, spread: radius * 1.05, goal: power, power: 0, speed: rise * 1.6, leanX: 0, leanZ: 0, goalX: 0, goalZ: 0, press: 1, goalPress: 1,
            phase: (x * 0.37 + z * 0.61) % 4096, silence: 0, ask: 0, age: 0, seconds, vx: 0, vy: rise, vz: 0, growth: rise * 0.22,
        });
        balls.push(ball);
    }
    // ---- life
    open(ctx: VfxContext): void {
        this.ctx = ctx;
        ctx.root.add(this.fence);
    }
    setQuality({ tier, isCareful }: QualityProfile): void {
        this.level = tier <= EffectsQuality.Minimal ? 0 : tier === EffectsQuality.Low || isCareful ? 1 : tier === EffectsQuality.Medium ? 2 : 3;
        this.uGrain.value = this.level > 2 ? 2 : 4;
    }
    /** @param pipeline Of the 3D view that looks through the lens from now on */
    attach(pipeline: LensUser): void {
        this.detach();
        const surfaces = this.surfaces = pipeline.surfaceUniforms;
        pipeline.lens = this;
        const lanes = { glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
        const uniforms = { ...surfaces, uGrain: this.uGrain };
        const [hot, hotNumbers] = createInstances(HOT_ROWS, { aFoot: [4, MOST_HOT], aWay: [4, MOST_HOT], aLean: [4, MOST_HOT] });
        const [front, frontNumbers] = createInstances([-1, 1], { aFront: [4, MOST_FRONTS], aForce: [4, MOST_FRONTS] });
        this.hotNumbers = hotNumbers;
        this.frontNumbers = frontNumbers;
        this.hot = createMesh(hot, new THREE.RawShaderMaterial({ ...lanes, vertexShader: HOT_VERTEX, fragmentShader: HOT_FRAGMENT, uniforms }));
        this.fronts = createMesh(front, new THREE.RawShaderMaterial({ ...lanes, vertexShader: FRONT_VERTEX, fragmentShader: FRONT_FRAGMENT, uniforms }));
        this.vapour = createMesh(front, new THREE.RawShaderMaterial({
            ...lanes, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
            vertexShader: FRONT_VERTEX, fragmentShader: VAPOUR_FRAGMENT, uniforms: { ...uniforms, uTone: { value: this.tone } },
        }));
        this.scene.add(this.hot, this.fronts);
        pipeline.late.add(this.vapour);
    }
    detach(): void {
        for (const mesh of [this.hot, this.fronts, this.vapour]) {
            mesh?.removeFromParent();
            mesh?.geometry.dispose();
            (mesh?.material as THREE.Material | undefined)?.dispose();
        }
        this.hot = this.fronts = this.vapour = this.surfaces = undefined;
        this.fence.visible = false;
    }
    /**
     * @param dt Seconds at match speed
     * @param isGentle The player wants little motion: nothing shimmers
     */
    update(dt: number, isGentle: boolean): void {
        const { ctx, hot, columns, balls } = this;
        this.isGentle = isGentle;
        if (!ctx || !hot) {
            return;
        }
        airField.forEachOf(AirKind.Heat, this.showHeat);
        airField.forEachOf(AirKind.Jet, this.showJet);
        let count = 0;
        for (const [source, one] of columns) {
            one.silence += dt;
            const goal = one.silence > SILENCE || !this.isFine && one.radius < LEAST_RADIUS ? 0 : one.goal;
            one.power += (goal - one.power) * (1 - Math.exp(-dt / (goal > one.power ? GROW_SECONDS : FADE_SECONDS)));
            if (goal || one.power > 0.02) {
                this.lean(one, dt);
                count = this.show(one, one.power, count);
            }
            else if (one.silence > SILENCE) {
                columns.delete(source);
                this.spare.push(one);
            }
        }
        for (let i = balls.length - 1; i >= 0; i--) {
            const ball = balls[i];
            ball.age += dt;
            if (ball.age >= ball.seconds) {
                this.spare.push(...balls.splice(i, 1));
                continue;
            }
            this.drift(ball, dt);
            count = this.show(ball, ball.goal * Math.min(1, ball.age / 0.06) * (1 - ball.age / ball.seconds) ** 1.3, count);
        }
        this.finish(hot, this.hotNumbers, count);
        this.showFronts();
        this.fence.visible = !this.isEmpty;
    }
    close(): void {
        this.fence.removeFromParent();
        this.columns.clear();
        this.balls.length = this.spare.length = 0;
        this.ctx = undefined;
    }
    private tell(source: object, x: number, y: number, z: number, wayX: number, wayY: number, wayZ: number, radius: number, spread: number, goal: number, speed: number, ear = 0): void {
        const { columns } = this;
        if (!this.isOn || !this.ctx || !this.isFine && radius < LEAST_RADIUS) {
            return;
        }
        let one = columns.get(source);
        if (!one) {
            if (columns.size >= MOST_KEPT) {
                return;
            }
            one = this.spare.pop() ?? createHotAir();
            one.power = one.leanX = one.leanZ = one.goalX = one.goalZ = one.age = one.seconds = 0;
            one.press = one.goalPress = 1;
            // Neighbours neither waver nor ask for the wind at the same time.
            one.phase = (x * 0.37 + z * 0.61) % 4096;
            one.ask = -(columns.size % 4) * ASK_SECONDS / 4;
            columns.set(source, one);
        }
        one.x = x; one.y = y; one.z = z;
        one.wayX = wayX; one.wayY = wayY; one.wayZ = wayZ;
        one.radius = radius; one.spread = spread; one.goal = goal; one.speed = speed; one.ear = ear;
        one.silence = 0;
    }
    /** The wind lays it over, a rotor presses it down. */
    private lean(one: HotAir, dt: number): void {
        one.phase = (one.phase + one.speed * dt) % 1e6;
        one.ask -= dt;
        if (one.ask <= 0) {
            one.ask += ASK_SECONDS;
            const length = Math.hypot(one.wayX, one.wayY, one.wayZ);
            airField.at(one.x + one.wayX * 0.5, one.y + Math.abs(one.wayY) * 0.5 + one.ear, one.z + one.wayZ * 0.5, flow);
            // It is carried along as long as it needs from the foot to the top.
            const carried = GRIP * length / Math.max(60, one.speed), far = Math.hypot(flow.x, flow.z) * carried, most = MOST_LEAN * length;
            const share = far > most ? most / far : 1;
            one.goalX = flow.x * carried * share;
            one.goalZ = flow.z * carried * share;
            one.goalPress = Math.max(0.12, 1 + Math.min(0, flow.y) / Math.max(200, one.speed));
        }
        const step = 1 - Math.exp(-dt / LEAN_SECONDS);
        one.leanX += (one.goalX - one.leanX) * step;
        one.leanZ += (one.goalZ - one.leanZ) * step;
        one.press += (one.goalPress - one.press) * step;
    }
    /** A ball of hot gas gets slower and wider on its way up. */
    private drift(ball: HotAir, dt: number): void {
        airField.at(ball.x, ball.y, ball.z, flow);
        const step = 1 - Math.exp(-dt / 0.6);
        ball.vx += (flow.x - ball.vx) * step;
        ball.vz += (flow.z - ball.vz) * step;
        ball.vy += (Math.min(400, Math.max(-600, flow.y)) - ball.vy) * (1 - Math.exp(-dt / 2.2));
        ball.x += ball.vx * dt;
        ball.z += ball.vz * dt;
        ball.y = Math.max(ball.y + ball.vy * dt, ball.radius * 0.2 + (this.ctx!.ground.groundY(ball.x, ball.z)));
        ball.radius += ball.growth * dt;
        ball.growth *= Math.exp(-dt / 1.6);
        ball.wayY = ball.radius * 0.9;
        ball.spread = ball.radius * 1.05;
        ball.phase = (ball.phase + ball.speed * dt) % 1e6;
        ball.speed *= Math.exp(-dt / 3);
    }
    private show(one: HotAir, power: number, count: number): number {
        const { x, y, z, wayX, wayY, wayZ, radius, spread, leanX, leanZ, press } = one, length = Math.hypot(wayX, wayY, wayZ);
        const reach = (length + spread + Math.hypot(leanX, leanZ)) / PIXEL_IN_WORLD;
        if (count >= MOST_HOT || power < 0.03 || !this.ctx!.view.contains(x, y + wayY * 0.5, z, reach)) {
            return count;
        }
        // It gets no longer when it is laid over.
        const upright = length / Math.hypot(length, leanX, leanZ), { aFoot, aWay, aLean } = this.hotNumbers;
        aFoot.setXYZW(count, x, y, z, radius);
        aWay.setXYZW(count, wayX * upright, wayY * upright * (wayY > 0 ? press : 1), wayZ * upright, spread * (1 + 0.35 * (1 - Math.min(1, press))));
        aLean.setXYZW(count, leanX * upright, leanZ * upright, power, one.phase);
        return count + 1;
    }
    /** The fronts of all explosions, as the field of air moves them on. */
    private showFronts(): void {
        this.frontCount = this.mostVapour = 0;
        airField.forEachOf(AirKind.Blast, this.showFront);
        this.finish(this.fronts!, this.frontNumbers, this.frontCount);
        this.vapour!.visible = this.mostVapour > 0.02;
    }
    private readonly showFront = ({ x, y, z, front, radius, strength, pull }: Readonly<AirSource>): void => {
        const { frontNumbers: { aFront, aForce }, frontCount: count } = this, bend = getFrontBend(radius, strength) * (this.isGentle ? 0.4 : 1);
        if (count < MOST_FRONTS && pull >= PRESSED_OUT && bend > 0.15 && this.ctx!.view.contains(x, y, z, front / PIXEL_IN_WORLD)) {
            const vapour = this.moisture * Math.min(1, radius / 220) * Math.min(1, (1 - strength) * 5) * strength ** 1.5;
            this.mostVapour = Math.max(this.mostVapour, vapour);
            aFront.setXYZW(count, x, y, z, front);
            aForce.setXYZW(count, bend, 16 + 0.09 * front, vapour, (x * 0.013 + z * 0.029) % 1);
            this.frontCount++;
        }
    };
    /** Whatever burns heats the air. */
    private readonly showHeat = (source: Readonly<AirSource>): void => {
        const { x, y, z, radius, speed, strength } = source, root = Math.sqrt(radius);
        this.warm(source, x, y, z, radius, HEAT_HEIGHT * root, (strength * speed / 1000) * (HEAT_POWER[0] + HEAT_POWER[1] * root));
    };
    /** Gas that leaves an engine, a rocket or a muzzle. It is lighter than air and turns up as soon as it gets slower. */
    private readonly showJet = (source: Readonly<AirSource>): void => {
        const { x, y, z, dirX, dirY, dirZ, radius, speed, strength } = source;
        if (radius < PROPELLER) {
            const haste = Math.min(1, speed / JET_SPEED), length = JET_WAY * radius * (0.45 + 0.55 * haste), wide = 4 + radius * 1.5;
            this.tell(source, x, y, z, dirX * length, (dirY + JET_RISE * (1 - 0.7 * haste)) * length, dirZ * length, wide, wide + length * 0.2,
                strength * (0.5 + 0.5 * haste) * (JET_POWER[0] + JET_POWER[1] * Math.sqrt(radius)), 150 + speed * 0.22, 20 + radius * 5);
        }
    };
    /** How much vapour the air holds, 0..1, and the light on it. */
    setMoisture(moisture: number, tone: THREE.Color): void {
        this.moisture = moisture;
        this.tone.copy(tone);
    }
    private finish(mesh: THREE.Mesh, numbers: Record<string, THREE.InstancedBufferAttribute>, count: number): void {
        const geometry = mesh.geometry as THREE.InstancedBufferGeometry;
        geometry.instanceCount = count;
        mesh.visible = count > 0;
        if (count) {
            for (const name in numbers) {
                numbers[name].needsUpdate = true;
            }
        }
    }
}
/** One battlefield at a time, so one lens. `HazeModule` moves it on, the pipeline of the 3D view draws it. */
export const airLens = new AirLens();
