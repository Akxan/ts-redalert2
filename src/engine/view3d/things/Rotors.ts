import { setLate } from '@/engine/gfx/rehearsal/cues';
import * as THREE from 'three';
import type { LightState } from '../light/LightState';
import { SUN_DIRECTION } from '../light/Sun';
import { SURFACE_INPUT } from '../material/surface.glsl';
import type { Whirl } from '@/engine/vfx/core/ModelPlaces';
import type { Figure } from '../model/Figure';
import { MASTER_COLORS, RAMP_START } from '../model/MasterPalette';
import type { AnimDef, BladesDef, ModelDef } from '../model/ModelPack';
import type { Pose } from '../model/Pose';
import { ease, WorkClock } from './WorkClock';
type SpinDef = Extract<AnimDef, { kind: 'spin' }>;
interface Rotor {
    spin: SpinDef;
    blades: BladesDef;
    /** Share of a full turn. */
    phase: number;
}
/** Time constants in seconds: it is quick to gather speed and takes long to run down. */
const GATHERING = 0.5;
const RUNNING_DOWN = 1.9;
/** Turns per second from which on the eye does not see single blades any more. */
const BLUR_FROM = 1;
/**
 * Share of the way to the next blade that is shown between two pictures. With a quarter of a turn from picture to picture four blades would
 * seem to stand still, and a little less would turn them backwards. The smear of a blade is as wide as its real speed makes it.
 */
const LARGEST_STEP = 1 / 3;
/** Speed of the rotor at which it begins to lift the machine, and at which it carries it. */
const LIFTS_FROM = 0.5;
const CARRIES_FROM = 0.92;
/** The blades of a flying helicopter rise towards their tips by this share of their length. */
const CONE = 0.07;
const MOST_ROTORS = 160;
const FLOATS = 20;
const SEGMENTS = 30;
/** Seconds. With more of them the blades of a fast rotor smear until nothing is left of them, and a helicopter seems to have none. */
const LONGEST_EXPOSURE = 1 / 90;
/** Towards the viewer in the classic view, the same for all highlights. */
const VIEWER = new THREE.Vector3(0.6124, 0.5, 0.6124);
const GOLDEN = 0.618034;
let made = 0;
const center = new THREE.Vector3();
const axis = new THREE.Vector3();
const along = new THREE.Vector3();
const across = new THREE.Vector3();
const lit = new THREE.Vector3();
/** Turns a direction of the part into one of the world. */
function toWorld(matrices: Float32Array, part: number, figure: Figure, target: THREE.Vector3): THREE.Vector3 {
    const at = part * 12, { x, y, z } = target;
    return target.set(
        matrices[at] * x + matrices[at + 1] * y + matrices[at + 2] * z,
        matrices[at + 4] * x + matrices[at + 5] * y + matrices[at + 6] * z,
        matrices[at + 8] * x + matrices[at + 9] * y + matrices[at + 10] * z).applyQuaternion(figure.turn);
}
/** Rotors and propellers of one figure: they gather speed, turn and run down. */
export class RotorDrive {
    private readonly rotors: Rotor[] = [];
    private readonly clock = new WorkClock(0, GATHERING, RUNNING_DOWN);
    constructor(readonly def: ModelDef) {
        for (const spin of Object.values(def.anims ?? {})) {
            if (spin.kind === 'spin' && spin.blades) {
                this.rotors.push({ spin, blades: spin.blades, phase: ++made * GOLDEN % 1 });
            }
        }
    }
    /** Share of its weight that the rotor carries: the blades have to be fast before anything leaves the ground. 1 without a rotor. */
    get lift(): number {
        return this.rotors.length ? ease((this.clock.speed - LIFTS_FROM) / (CARRIES_FROM - LIFTS_FROM)) : 1;
    }
    /**
     * Lets them turn on. In every frame, even if nobody sees it: a machine that comes into the picture has its speed already.
     * @param goal Share of the full speed that the engine asks for
     * @param dt Seconds since the last frame
     */
    run(goal: number, dt: number): void {
        const { clock } = this, before = clock.time;
        if (!this.rotors.length) {
            return;
        }
        clock.run(goal, dt);
        for (const rotor of this.rotors) {
            const most = LARGEST_STEP / rotor.blades.count, step = rotor.spin.turnsPerSecond * (clock.time - before);
            rotor.phase = (rotor.phase + Math.min(most, Math.max(-most, step))) % 1;
        }
    }
    /** Sets the parts. Call it after `pose.animate()`. */
    turn(pose: Pose): void {
        for (const { spin, blades, phase } of this.rotors) {
            pose.turn(spin.part, spin.axis[0], spin.axis[1], spin.axis[2], phase * Math.PI * 2);
            pose.show(blades.part, Math.abs(spin.turnsPerSecond * this.clock.speed) < BLUR_FROM);
        }
    }
    /** Shows blades that are too fast for the model. Call it after `pose.compute()`, with the figure at its place. */
    show(figure: Figure, field: Rotors, groundAt: (x: number, z: number) => number): void {
        const { speed } = this.clock;
        for (const { spin, blades } of this.rotors) {
            const turns = spin.turnsPerSecond * speed;
            if (Math.abs(turns) >= BLUR_FROM) {
                field.add(figure, spin, blades, turns, speed, groundAt);
            }
        }
    }
}
/** The rotors of a model. As long as the model stays the same they are the ones from before. */
export function findRotors(def: ModelDef, known: RotorDrive | undefined): RotorDrive {
    return known?.def === def ? known : new RotorDrive(def);
}
const SWEEP = `
const float TAU = 6.2831853;
const float ROOT = 0.13;
/**
 * Share of the time of one picture in which a blade covers a point.
 * p     point of the disc, seen from the blades, the first one lies along x
 * width half the width of a blade as a share of its length
 * smear angle that the blades move on during one picture, its sign is the way they turn
 */
float sweep(vec2 p, float blades, float width, float smear) {
    float away = length(p);
    if (away > 1.0 || away < ROOT) {
        return 0.0;
    }
    float spacing = TAU / blades;
    float wide = min(width / away, spacing * 0.5);
    float way = min(max(abs(smear), 0.004), spacing * 0.98);
    float behind = mod(-atan(p.y, p.x) * sign(smear), spacing), ahead = behind - spacing;
    float seen = max(min(way, behind + wide) - max(0.0, behind - wide), 0.0) + max(min(way, ahead + wide) - max(0.0, ahead - wide), 0.0);
    return min(seen / way, 1.0);
}`;
const INSTANCE = `
in vec3 position;
/** Middle, length of a blade. */
in vec4 aMiddle;
/** Direction of the first blade, half the width of a blade as a share of its length. */
in vec4 aAlong;
/** A quarter of a turn further, angle that the blades move on during one picture. */
in vec4 aAcross;
/** Number of blades, height of the ground, where the painted tips begin, how far the tips rise. */
in vec4 aShape;
/** Light on the side that is seen, opacity. */
in vec4 aLight;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;`;
const BLADE_VERTEX = `
precision highp float;
${INSTANCE}
out vec2 vDisc;
flat out vec4 vAlong;
flat out vec4 vAcross;
flat out vec4 vShape;
flat out vec4 vLight;
void main() {
    vec3 axis = cross(aAlong.xyz, aAcross.xyz);
    vec3 at = aAlong.xyz * position.x + aAcross.xyz * position.y + axis * (aShape.w * dot(position.xy, position.xy));
    gl_Position = projectionMatrix * viewMatrix * vec4(aMiddle.xyz + at * aMiddle.w, 1.0);
    vDisc = position.xy;
    vAlong = aAlong;
    vAcross = aAcross;
    vShape = aShape;
    vLight = aLight;
}`;
const BLADE_FRAGMENT = `
precision highp float;
uniform vec3 uBlade;
uniform vec3 uTip;
uniform vec3 uHalf;
uniform float uGlint;
in vec2 vDisc;
flat in vec4 vAlong;
flat in vec4 vAcross;
flat in vec4 vShape;
flat in vec4 vLight;
out vec4 outPicture;
${SWEEP}
void main() {
    float cover = sweep(vDisc, vShape.x, vAlong.w, vAcross.w);
    float away = length(vDisc);
    // Bright grass would shine through too much. The rest is what the eye keeps of the blades that were here before.
    cover = max(1.0 - pow(1.0 - cover, 1.5), away < 1.0 ? 0.08 : 0.0);
    if (cover < 0.01) {
        discard;
    }
    vec3 color = (away > vShape.z ? uTip : uBlade) * vLight.rgb;
    // A blade is round from edge to edge: it flashes wherever it stands square to the light and to the eye.
    float slant = dot(normalize(vAlong.xyz * vDisc.x + vAcross.xyz * vDisc.y), uHalf);
    color += vec3(1.0, 0.97, 0.88) * (pow(max(1.0 - slant * slant, 0.0), 70.0) * uGlint);
    outPicture = vec4(color, cover * vLight.a);
}`;
const SHADOW_VERTEX = `
precision highp float;
${INSTANCE}
uniform vec3 uSunDirection;
flat out vec4 vMiddle;
flat out vec4 vAlong;
flat out vec4 vAcross;
flat out vec4 vShape;
flat out float vOpacity;
void main() {
    vec3 axis = cross(aAlong.xyz, aAcross.xyz);
    vec3 below = aMiddle.xyz - uSunDirection * ((aMiddle.y - aShape.y) / uSunDirection.y);
    // Upright rotors throw long shadows. The rest is for ground that is not level.
    float reach = aMiddle.w * mix(1.75, 1.12, abs(axis.y)) + 48.0;
    gl_Position = projectionMatrix * viewMatrix * vec4(below + vec3(position.x, 0.0, position.y) * reach, 1.0);
    vMiddle = aMiddle;
    vAlong = aAlong;
    vAcross = aAcross;
    vShape = aShape;
    vOpacity = aLight.a;
}`;
const SHADOW_FRAGMENT = `
precision highp float;
precision highp sampler2D;
${SURFACE_INPUT}
uniform vec3 uSunDirection;
uniform vec3 uDark;
flat in vec4 vMiddle;
flat in vec4 vAlong;
flat in vec4 vAcross;
flat in vec4 vShape;
flat in float vOpacity;
out vec4 outPicture;
${SWEEP}
void main() {
    vec3 place = placeAt(gl_FragCoord.xy, distanceAt(ivec2(gl_FragCoord.xy)));
    vec3 axis = cross(vAlong.xyz, vAcross.xyz);
    // Follow the light back to the disc.
    float slope = dot(uSunDirection, axis);
    float way = dot(vMiddle.xyz - place, axis) / (abs(slope) < 0.02 ? 0.02 : slope);
    vec3 at = (place + uSunDirection * way - vMiddle.xyz) / vMiddle.w;
    float cover = way < 4.0 ? 0.0 : sweep(vec2(dot(at, vAlong.xyz), dot(at, vAcross.xyz)), vShape.x, vAlong.w, vAcross.w);
    if (cover < 0.01) {
        discard;
    }
    outPicture = vec4(mix(vec3(1.0), uDark, cover * vOpacity), 1.0);
}`;
function createDisc(): THREE.BufferGeometry {
    const rings = [0.12, 0.6, 1 / Math.cos(Math.PI / SEGMENTS)], corners: number[] = [], index: number[] = [];
    rings.forEach((away, ring) => {
        for (let i = 0; i < SEGMENTS; i++) {
            const angle = i / SEGMENTS * Math.PI * 2, next = (i + 1) % SEGMENTS;
            corners.push(Math.cos(angle) * away, Math.sin(angle) * away, 0);
            if (ring) {
                const inner = (ring - 1) * SEGMENTS, outer = ring * SEGMENTS;
                index.push(inner + i, outer + i, outer + next, inner + i, outer + next, inner + next);
            }
        }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    geometry.setIndex(index);
    return geometry;
}
const color = (index: number): THREE.Vector3 => {
    const value = MASTER_COLORS[index];
    return new THREE.Vector3(value >> 16 & 255, value >> 8 & 255, value & 255).divideScalar(255);
};
/**
 * Blades at full speed. What is drawn is what a blade covers while one picture is on the screen: dark near the hub,
 * hardly visible at the tips, and on the ground a shadow that turns with them.
 */
export class Rotors {
    /** To be drawn over the lit picture, before the sprites. */
    readonly group = new THREE.Group();
    private readonly values = new Float32Array(MOST_ROTORS * FLOATS);
    private readonly buffer = new THREE.InstancedInterleavedBuffer(this.values, FLOATS, 1);
    private readonly geometries: THREE.InstancedBufferGeometry[] = [];
    private readonly uniforms = {
        uBlade: { value: color(RAMP_START.gun + 3) },
        uTip: { value: color(RAMP_START.gold + 4) },
        uHalf: { value: new THREE.Vector3().copy(SUN_DIRECTION).add(VIEWER).normalize() },
        uGlint: { value: 0 },
        uSunDirection: { value: SUN_DIRECTION },
        uDark: { value: new THREE.Vector3(1, 1, 1) },
    };
    private readonly materials: THREE.Material[];
    private count = 0;
    /** Seconds of the match that one picture stays on the screen, evened out. */
    private exposure = LONGEST_EXPOSURE;
    private lastTime?: number;
    /** @param surfaces Uniforms of the solid picture, for the shadow */
    constructor(private readonly light: LightState, surfaces: Record<string, THREE.IUniform>) {
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        const { uniforms } = this;
        const blades = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: BLADE_VERTEX, fragmentShader: BLADE_FRAGMENT, uniforms,
            side: THREE.DoubleSide, transparent: true, depthWrite: false,
        });
        const shadow = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: SHADOW_VERTEX, fragmentShader: SHADOW_FRAGMENT, uniforms: { ...surfaces, ...uniforms },
            side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false,
            blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        this.materials = [shadow, blades];
        const disc = createDisc(), square = new THREE.PlaneGeometry(2, 2);
        [square, disc].forEach((shape, i) => {
            const geometry = new THREE.InstancedBufferGeometry();
            geometry.setAttribute('position', shape.getAttribute('position'));
            geometry.setIndex(shape.getIndex());
            ['aMiddle', 'aAlong', 'aAcross', 'aShape', 'aLight'].forEach((name, k) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, k * 4)));
            geometry.instanceCount = 0;
            const mesh = new THREE.Mesh(geometry, this.materials[i]);
            mesh.frustumCulled = false;
            mesh.renderOrder = 40 + i;
            this.geometries.push(geometry);
            this.group.add(mesh);
        });
        setLate(this.group, true);
    }
    /** For the next picture only. */
    add(figure: Figure, { axis: turnsAround, part }: SpinDef, blades: BladesDef, turns: number, speed: number, groundAt: (x: number, z: number) => number): void {
        const { pose: { matrices }, scale } = figure;
        figure.pose.locate(part, [0, 0, 0], center);
        center.multiplyScalar(scale).applyQuaternion(figure.turn).add(figure.place);
        toWorld(matrices, part, figure, axis.set(turnsAround[0], turnsAround[1], turnsAround[2])).normalize();
        toWorld(matrices, part, figure, along.set(blades.from[0], blades.from[1], blades.from[2])).normalize();
        this.whirl({ place: center, axis, along, blades, scale, turns, speed }, figure.opacity, groundAt);
    }
    /** The same for blades that no figure carries, such as those of a wreck. */
    whirl({ place: center, axis, along, blades, scale, turns, speed }: Whirl, opacity: number, groundAt: (x: number, z: number) => number): void {
        if (this.count >= MOST_ROTORS) {
            return;
        }
        const { values, light } = this;
        across.crossVectors(axis, along);
        // The side that is seen from above, or from the front.
        const side = axis.y > 0.2 || (Math.abs(axis.y) <= 0.2 && axis.dot(VIEWER) > 0) ? 1 : -1;
        const facing = Math.max(0, axis.dot(SUN_DIRECTION) * side), share = 1 - (1 - Math.min(1, facing)) ** 1.7;
        lit.copy(light.shade).addScalar(Math.max(0, axis.y * side) * light.sky).lerp(light.sun, share * (1 - light.overcast * 0.6)).addScalar(light.flash * 0.6).multiply(light.tint);
        const at = this.count++ * FLOATS;
        center.toArray(values, at);
        values[at + 3] = blades.radius * scale;
        along.toArray(values, at + 4);
        values[at + 7] = blades.width / blades.radius / 2;
        across.toArray(values, at + 8);
        values[at + 11] = turns * this.exposure * Math.PI * 2;
        values[at + 12] = blades.count;
        values[at + 13] = Math.min(center.y - 1, groundAt(center.x, center.z));
        values[at + 14] = blades.tip;
        values[at + 15] = CONE * speed * speed * axis.y;
        lit.toArray(values, at + 16);
        values[at + 19] = opacity;
    }
    /**
     * Everything has been added.
     * @param time Seconds of the match
     */
    finish(time: number): void {
        const dt = time - (this.lastTime ?? time), { light, uniforms, buffer } = this;
        this.lastTime = time;
        if (dt > 0) {
            this.exposure += (Math.min(dt, LONGEST_EXPOSURE) - this.exposure) * 0.08;
        }
        this.geometries.forEach((geometry) => geometry.instanceCount = this.count);
        this.group.visible = this.count > 0;
        if (this.count) {
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, this.count * FLOATS);
            buffer.needsUpdate = true;
            const sunny = 1 - light.overcast * 0.85, dark = uniforms.uDark.value;
            uniforms.uGlint.value = 0.35 * sunny * Math.min(1, light.tint.y);
            dark.copy(light.shade).addScalar(light.sky).divide(light.sun).multiplyScalar(sunny).addScalar(1 - sunny).clampScalar(0, 1);
        }
        this.count = 0;
    }
    dispose(): void {
        this.geometries.forEach((geometry) => geometry.dispose());
        this.materials.forEach((material) => material.dispose());
    }
}
