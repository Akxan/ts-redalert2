import * as THREE from "three";
import { SUN_DIRECTION } from "@/engine/view3d/light/Sun";
import { BILLOWS } from "../core/cloudShader";
import { getHeaps } from "../core/heaps";
import { viewFrame } from "../core/ViewFrame";
const FLOATS = 16;
/** The drawn square is this much larger than the ball, for its ragged edge. */
const ROOM = 1.22;
/** The shadow of a round thing is longer than the thing itself, by how low the sun stands. */
const LONG = 1 / SUN_DIRECTION.y;
/** World units above the ground up to which something may stand in the shadow. */
const STANDING = 260;
const ATTRIBUTES = `
in vec2 corner;
/** Middle and radius in world units. */
in vec4 aBall;
/** How far it is drawn out along its flight, and how much of it there is, 0..1. */
in vec4 aFlight;
/** Light of the map, and up the screen where it came from with its age behind the point. */
in vec4 aLight;
/** Height of the ground below it, how high it is compared with its width, how much of the cloud is between it and the sun, 0..1, and along the screen where it came from. */
in vec4 aBody;`;
const VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
${ATTRIBUTES}
/** Way from the middle in world units: on the screen, then along the flight and across it as shares of its size. */
out vec4 vAt;
flat out vec4 vBall;
flat out vec4 vLight;
/** Way of the flight on the screen, how flat the ball looks from here, and how deep it is there, in radii. */
flat out vec4 vWay;
flat out float vFrom;
out float vDistance;
void main() {
    vec4 view = modelViewMatrix * vec4(aBall.xyz, 1.0);
    mat3 turn = mat3(modelViewMatrix);
    vec2 flight = (turn * aFlight.xyz).xy;
    float flatness = aBody.y, squash = length(vec2(turn[1].y * flatness, turn[1].z)), far = length(flight);
    vec2 way = far > 0.5 ? flight / far : vec2(1.0, 0.0), size = vec2(aBall.w + far, aBall.w), side = corner * size * ${ROOM.toFixed(2)};
    vec2 out2 = way * side.x + vec2(-way.y, way.x) * side.y;
    out2.y *= squash;
    view.xy += out2;
    gl_Position = projectionMatrix * view;
    vAt = vec4(out2, side / size);
    vBall = vec4(aBall.w, aFlight.w, far, aLight.w);
    vLight = vec4(aLight.rgb, aBody.z);
    vWay = vec4(way, squash, flatness / squash);
    vFrom = aBody.w;
    vDistance = -view.z;
}`;
const FRAGMENT_SHADER = `
precision highp float;
precision highp int;
/** Distance of everything solid, 1 = uFar world units. */
uniform highp sampler2D uSolidDepth;
uniform float uFar;
/** Where the sun is, seen from the viewer: right, up, towards the viewer. */
uniform vec3 uSunSeen;
/** 1 below a clear sky, 0 under thick clouds: then the light comes from everywhere. */
uniform float uSunlit;
/** World units per pixel of the screen. */
uniform float uFine;
in vec4 vAt;
flat in vec4 vBall;
flat in vec4 vLight;
flat in vec4 vWay;
flat in float vFrom;
in float vDistance;
out vec4 fragColor;
${BILLOWS}
void main() {
    float radius = vBall.x, thick = vBall.y, drawn = vBall.z, age = fract(vBall.w) * 40.0;
    vec2 from = vec2(vFrom, floor(vBall.w));
    // What flies fast is drawn out to veils, what hangs in the air is a heap of soft lumps that turn over. Balls that came from one place share their lumps.
    float torn = min(4.0, drawn / radius);
    vec2 along = vWay.xy * dot(vAt.xy, vWay.xy), p = (vAt.xy - along * (1.0 - 1.0 / (1.0 + 1.6 * torn)) + from) / 66.0;
    p += vec2(sin(p.y * 0.8 + age * 0.9) * 0.22, age * 0.16);
    vec2 bend = vec2(billow(p * 0.6 + 3.0), billow(p * 0.6 + 29.0)) - 0.5, q = vAt.zw + bend * 0.66;
    float way = dot(q, q);
    if (way > 1.0) {
        discard;
    }
    vec3 heap = billows(p + bend * 1.3);
    // It gets thinner evenly towards its edge and breaks up into wisps there: snow in the air has no skin.
    float core = 1.0 - way, wisp = smoothstep(0.0, 0.62, core * 1.35 + heap.x * 0.8 - 0.36);
    float deep = sqrt(core), bulge = deep * radius * vWay.w, front = vDistance - bulge;
    // Only what is in front of the ground and of what stands there is seen. That way it lies around things instead of cutting through them.
    float room = clamp((texelFetch(uSolidDepth, ivec2(gl_FragCoord.xy), 0).r * uFar - front) / (2.0 * bulge + 6.0), 0.0, 1.0);
    float body = 1.0 - exp(-2.7 * thick * core * wisp * (0.5 + 1.1 * heap.x) * room);
    if (body < 0.004) {
        discard;
    }
    // The light goes through it and comes out paler on the other side: no part of it is really dark, and lumps are hardly darker than what is around them.
    vec3 normal = normalize(vec3(vAt.xy / (radius * vec2(1.7, 1.7 * vWay.z)) - heap.yz * 0.17, 0.7 * deep + 0.45));
    float light = 0.5 + 0.5 * dot(normal, uSunSeen), covered = clamp(vLight.a * (1.0 - 0.5 * dot(vAt.zw, uSunSeen.xy)), 0.0, 1.0);
    float lit = smoothstep(0.02, 0.98, light + (heap.x - 0.42) * 0.3 + 0.12 * (1.0 - body)) * (1.0 - 0.72 * covered);
    vec3 color = mix(vec3(0.66, 0.745, 0.865), vec3(0.985, 0.98, 0.965), mix(0.66 + 0.2 * lit, lit, uSunlit));
    // Crystals flash in it.
    vec2 at = (vAt.xy + from) / 9.0, cell = floor(at);
    float star = scatterFine(cell);
    if (star > 0.986 && uFine < 6.0) {
        float far = length(at - cell - 0.5);
        color += uSunlit * 0.5 * (1.0 - vLight.a) * smoothstep(0.42, 0.1, far) * smoothstep(0.55, 1.0, sin(age * 7.0 + star * 900.0));
    }
    fragColor = vec4(color * vLight.rgb, 1.0) * body;
}`;
/** The shadow of a ball: a box on the screen around the place where it falls, up to what may stand there. */
const SHADE_VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
uniform vec3 uSun;
${ATTRIBUTES}
flat out vec4 vBall;
flat out vec4 vFlight;
void main() {
    mat3 turn = mat3(modelViewMatrix);
    float high = max(0.0, aBall.y - aBody.x), reach = aBall.w + length(aFlight.xyz);
    vec3 foot = aBall.xyz - uSun * (high / uSun.y), head = foot + uSun * (min(high, ${STANDING.toFixed(1)}) / uSun.y);
    vec4 low = modelViewMatrix * vec4(foot, 1.0), top = modelViewMatrix * vec4(head, 1.0);
    vec2 margin = reach * ${LONG.toFixed(3)} * vec2(1.05, max(0.62, 1.05 * turn[1].z));
    low.xy = mix(min(low.xy, top.xy) - margin, max(low.xy, top.xy) + margin, corner * 0.5 + 0.5);
    gl_Position = projectionMatrix * low;
    vBall = aBall;
    vFlight = vec4(aFlight.xyz, aFlight.w * smoothstep(0.0, 0.5, aBody.y));
}`;
const SHADE_FRAGMENT_SHADER = `
precision highp float;
uniform highp sampler2D uSolidDepth;
/** The camera: its place and how far it sees, its axes, and size of the picture with world units per pixel. */
uniform vec4 uEye;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec3 uBack;
uniform vec3 uFrame;
/** From the ground to the sun. */
uniform vec3 uSun;
uniform float uSunlit;
flat in vec4 vBall;
flat in vec4 vFlight;
out vec4 fragColor;
void main() {
    vec2 at = (gl_FragCoord.xy - uFrame.xy * 0.5) * uFrame.z;
    vec3 place = uEye.xyz + uRight * at.x + uUp * at.y - uBack * (texelFetch(uSolidDepth, ivec2(gl_FragCoord.xy), 0).r * uEye.w);
    vec3 way = vBall.xyz - place;
    float ahead = dot(way, uSun), far = length(vFlight.xyz);
    way -= uSun * ahead;
    if (far > 0.5) {
        vec3 flight = vFlight.xyz / far;
        way -= flight * dot(way, flight) * (far / (far + vBall.w));
    }
    float near = 1.0 - dot(way, way) / (vBall.w * vBall.w);
    if (near <= 0.0) {
        discard;
    }
    float dark = near * near * (3.0 - 2.0 * near) * vFlight.w * smoothstep(-0.2, 0.7, ahead / vBall.w) * uSunlit;
    // Light comes through each of them, and many lie one above the other.
    fragColor = vec4(1.0 - vec3(0.125, 0.1, 0.06) * dark, 1.0);
}`;
/**
 * Draws balls of fine snow. They have no edge against anything solid, lie around it, and are lit by the sun like heaps of smoke.
 * White in front of white is only seen by its shadow, so they throw one on all that is below them.
 */
export class PowderLayer {
    readonly mesh: THREE.Mesh;
    /** Shadows, for good devices only. */
    readonly shade: THREE.Mesh;
    /** Whether they are drawn. */
    hasShade = true;
    count = 0;
    private readonly data: Float32Array;
    private readonly buffer: THREE.InstancedInterleavedBuffer;
    private readonly geometry = new THREE.InstancedBufferGeometry();
    private readonly uniforms: Record<string, THREE.IUniform> = {
        uHeaps: { value: getHeaps() },
        uSolidDepth: { value: null }, uFar: { value: 1 }, uSunSeen: viewFrame.uniforms.uSunSeen, uSunlit: { value: 1 }, uFine: { value: 1 }, uSun: { value: SUN_DIRECTION },
        uEye: { value: null }, uRight: { value: null }, uUp: { value: null }, uBack: { value: null }, uFrame: { value: null },
    };
    constructor(readonly capacity: number, renderOrder: number, shadeOrder: number) {
        this.data = new Float32Array(capacity * FLOATS);
        this.buffer = new THREE.InstancedInterleavedBuffer(this.data, FLOATS);
        this.buffer.setUsage(THREE.DynamicDrawUsage);
        const { geometry, buffer, uniforms } = this;
        geometry.setAttribute("corner", new THREE.BufferAttribute(new Float32Array([-1, 1, -1, -1, 1, 1, 1, -1]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        ["aBall", "aFlight", "aLight", "aBody"].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
        geometry.instanceCount = 0;
        const usual = { glslVersion: THREE.GLSL3, uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending } as const;
        this.mesh = this.createMesh(new THREE.RawShaderMaterial({
            ...usual, vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        }), renderOrder);
        this.shade = this.createMesh(new THREE.RawShaderMaterial({
            ...usual, vertexShader: SHADE_VERTEX_SHADER, fragmentShader: SHADE_FRAGMENT_SHADER, depthTest: false,
            blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        }), shadeOrder);
    }
    /** 1 below a clear sky, 0 under thick clouds. */
    set sunlight(share: number) {
        this.uniforms.uSunlit.value = share;
    }
    begin(): void {
        this.count = 0;
    }
    /**
     * @param drawnX How far it is drawn out along its flight, world units
     * @param thick 0..1
     * @param tint Light of the map as `r | g << 8 | b << 16`, 128 is neutral
     * @param look Where it came from up the screen, a whole number, and its age in steps of 40 s behind the point
     * @param floor Height of the ground below it
     * @param flatness How high it is compared with its width
     * @param shade 0 = nothing between it and the sun .. 1 = in the depth of the cloud
     * @param from Where it came from along the screen
     */
    add(x: number, y: number, z: number, radius: number, drawnX: number, drawnY: number, drawnZ: number, thick: number, tint: number, look: number,
        floor: number, flatness: number, shade: number, from: number): void {
        if (this.count >= this.capacity) {
            return;
        }
        const { data } = this, at = this.count++ * FLOATS;
        data[at] = x;
        data[at + 1] = y;
        data[at + 2] = z;
        data[at + 3] = radius;
        data[at + 4] = drawnX;
        data[at + 5] = drawnY;
        data[at + 6] = drawnZ;
        data[at + 7] = thick;
        data[at + 8] = (tint & 255) / 128;
        data[at + 9] = (tint >> 8 & 255) / 128;
        data[at + 10] = (tint >> 16 & 255) / 128;
        data[at + 11] = look;
        data[at + 12] = floor;
        data[at + 13] = flatness;
        data[at + 14] = shade;
        data[at + 15] = from;
    }
    end(): void {
        const { buffer, count } = this;
        this.geometry.instanceCount = count;
        this.mesh.visible = count > 0;
        this.shade.visible = count > 0 && this.hasShade;
        buffer.clearUpdateRanges();
        if (count) {
            buffer.addUpdateRange(0, count * FLOATS);
            buffer.needsUpdate = true;
        }
    }
    dispose(): void {
        this.geometry.dispose();
        for (const mesh of [this.mesh, this.shade]) {
            mesh.removeFromParent();
            (mesh.material as THREE.Material).dispose();
        }
    }
    private createMesh(material: THREE.RawShaderMaterial, renderOrder: number): THREE.Mesh {
        const mesh = new THREE.Mesh(this.geometry, material);
        mesh.renderOrder = renderOrder;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (_renderer, _scene, camera) => {
            this.updateUniforms(camera as THREE.OrthographicCamera);
            material.uniformsNeedUpdate = true;
        };
        return mesh;
    }
    private updateUniforms(camera: THREE.OrthographicCamera): void {
        const { uniforms } = this, { surfaces } = viewFrame;
        if (surfaces) {
            uniforms.uSolidDepth.value = surfaces.uDepth.value;
            uniforms.uFar.value = surfaces.uEye.value.w;
            for (const name of ["uEye", "uRight", "uUp", "uBack", "uFrame"]) {
                uniforms[name].value = surfaces[name].value;
            }
        }
        uniforms.uFine.value = (camera.right - camera.left) / camera.zoom / 1200;
    }
}
