import * as THREE from 'three';
import type { SolidMaterial } from '../material/SolidMaterial';
import type { ViewRig } from '../camera/ViewRig';
import { beginTarget, forget } from '../pipeline/Targets';
/** From the ground to the sun: high up on the left of the classic view, a little towards the viewer. */
export const SUN_DIRECTION = new THREE.Vector3(-87.012, 204.338, 195.409).normalize();
/** Heights between which lies what one sees. Something higher gets no shadow on it, but throws one if it is not above the highest caster. */
const LOWEST_GROUND = -300;
const HIGHEST_THING = 900;
const HIGHEST_CASTER = 2600;
/** Sizes per doubling of the view that the map can have, so that its texels stay where they are while the view zooms a little. */
const SIZES = 4;
/** World units by which something has to be nearer to the sun to throw a shadow. */
const BIAS = 0.8;
/** Texels of the map per pixel of the picture along its longer side, which are enough for smooth edges, and the steps in which its size grows. */
const TEXELS_PER_PIXEL = 1.3, SIZE_STEP = 256;
/** By how much the ground that a picture shows is deeper than the picture is high. */
const DEPTH = 1.6;
/**
 * The shadow map of the sun. Every ray of the sun has one place in it: that where it would meet level ground, seen along the edges of
 * the picture. So it covers just what the picture shows, whichever way the view is turned, and follows it in whole texels.
 */
export class Sun {
    readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    /** World to texture coordinates and depth of the shadow map. */
    readonly matrix = new THREE.Matrix4();
    target?: THREE.WebGLRenderTarget;
    /** World units per texel. */
    texel = 1;
    /** The largest edge of the map that is allowed, that which the picture needs, and what it is. */
    private most = 0;
    private wanted = Infinity;
    private size = 0;
    /** The place in the map grows by one along these for each world unit: to the right, and away from the viewer. */
    private readonly across = new THREE.Vector3();
    private readonly ahead = new THREE.Vector3();
    private readonly corner = new THREE.Vector3();
    /** What the map shows: its middle and half its size along the two directions, the direction of the view, and when it was drawn. */
    private readonly drawn = { x: 0, y: 0, wide: 0, deep: 0, version: -1, time: -Infinity };
    constructor() {
        this.camera.matrixAutoUpdate = false;
        this.camera.matrixWorldAutoUpdate = false;
    }
    /** @param most Largest edge in texels, 0 = no shadows */
    setSize(most: number): void {
        this.most = most;
        this.resize();
    }
    /** A coarse picture shows no more of the shadows than a small map holds. @param width Pixels of the picture, as the height */
    suit(width: number, height: number): void {
        this.wanted = Math.ceil(Math.max(width, height * DEPTH) * TEXELS_PER_PIXEL / SIZE_STEP) * SIZE_STEP;
        this.resize();
    }
    /**
     * Points the camera of the sun at what the view shows.
     * @param focus Middle of the view on the ground
     * @param halfWidth Half the width of the view in world units
     * @param halfHeight Half its height on the plane of the screen
     * @param now Milliseconds of a clock
     * @param interval Milliseconds for which the last map will do if it still covers what is seen
     * @returns whether the map has to be drawn again
     */
    fit({ right, up, back, version }: ViewRig, focus: THREE.Vector3, halfWidth: number, halfHeight: number, now = 0, interval = 0): boolean {
        const { across, ahead, corner, camera, drawn } = this, size = Math.max(1, this.size);
        const eastward = SUN_DIRECTION.dot(right), northward = SUN_DIRECTION.dot(ahead.set(-back.x, 0, -back.z).normalize());
        across.copy(right).setY(-eastward / SUN_DIRECTION.y);
        ahead.setY(-northward / SUN_DIRECTION.y);
        let left = Infinity, most = -Infinity, near = Infinity, far = -Infinity;
        for (let i = 0; i < 8; i++) {
            const height = (i & 4 ? HIGHEST_THING : LOWEST_GROUND) - focus.y;
            corner.copy(right).multiplyScalar(i & 1 ? halfWidth : -halfWidth).addScaledVector(up, i & 2 ? halfHeight : -halfHeight);
            corner.addScaledVector(back, (height - corner.y) / back.y);
            const x = corner.dot(across), y = corner.dot(ahead);
            left = Math.min(left, x);
            most = Math.max(most, x);
            near = Math.min(near, y);
            far = Math.max(far, y);
        }
        const middle = focus.dot(across) + (left + most) / 2, depth = focus.dot(ahead) + (near + far) / 2, age = now - drawn.time;
        if (age >= 0 && age < interval && drawn.version === version
            && Math.abs(middle - drawn.x) + (most - left) / 2 <= drawn.wide && Math.abs(depth - drawn.y) + (far - near) / 2 <= drawn.deep) {
            return false;
        }
        const wide = grow((most - left) / 2), deep = grow((far - near) / 2);
        const x = snap(middle, wide * 2 / size), y = snap(depth, deep * 2 / size);
        drawn.x = x;
        drawn.y = y;
        drawn.wide = wide;
        drawn.deep = deep;
        drawn.time = now;
        drawn.version = version;
        const reach = (wide + Math.abs(left + most) / 2) * Math.abs(eastward) + (deep + Math.abs(near + far) / 2) * Math.abs(northward)
            + (Math.max(HIGHEST_CASTER - focus.y, focus.y - LOWEST_GROUND)) / SUN_DIRECTION.y;
        this.texel = Math.max(wide, deep) * 2 / size;
        camera.left = -(camera.right = wide);
        camera.bottom = -(camera.top = deep);
        camera.near = 0;
        camera.far = reach * 2;
        camera.updateProjectionMatrix();
        camera.matrixWorldInverse.set(
            across.x, across.y, across.z, -x,
            ahead.x, ahead.y, ahead.z, -y,
            SUN_DIRECTION.x, SUN_DIRECTION.y, SUN_DIRECTION.z, -focus.dot(SUN_DIRECTION) - reach,
            0, 0, 0, 1);
        camera.matrixWorld.copy(camera.matrixWorldInverse).invert();
        this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5 - BIAS / camera.far, 0, 0, 0, 1)
            .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
        return true;
    }
    /** @returns What asks for the shaders for the shadows of all scenes, one after the other */
    listShaders(renderer: THREE.WebGLRenderer, ...scenes: THREE.Scene[]): (() => void)[] {
        if (!this.target) {
            return [];
        }
        const shadows = new Set<THREE.Material>();
        scenes.forEach((scene) => scene.traverse(({ castShadow, userData: { solid } }) => {
            if (castShadow && solid) {
                const { shadow, closed } = solid as SolidMaterial;
                shadows.add(shadow);
                closed && shadows.add(closed);
            }
        }));
        return [...shadows].map((shadow) => () => void renderer.compile(new THREE.Mesh(undefined, shadow), this.camera));
    }
    /** The map is not what it was drawn as any more. */
    forget(): void {
        this.drawn.time = -Infinity;
    }
    /** Draws the shadows of everything solid. */
    render(renderer: THREE.WebGLRenderer, ...scenes: THREE.Scene[]): void {
        if (!this.target) {
            return;
        }
        const swapped: THREE.Mesh[] = [];
        scenes.forEach((scene) => scene.traverseVisible((object) => {
            const solid = object.userData.solid as SolidMaterial | undefined;
            if (solid) {
                (object as THREE.Mesh).material = object.userData.isClosed && solid.closed || solid.shadow;
                swapped.push(object as THREE.Mesh);
            }
        }));
        const hidden = swapped.filter((mesh) => !mesh.castShadow);
        hidden.forEach((mesh) => mesh.visible = false);
        beginTarget(renderer, this.target);
        scenes.forEach((scene) => renderer.render(scene, this.camera));
        forget(renderer, 'color');
        hidden.forEach((mesh) => mesh.visible = true);
        swapped.forEach((mesh) => mesh.material = (mesh.userData.solid as SolidMaterial).surface);
    }
    dispose(): void {
        this.setSize(0);
    }
    private resize(): void {
        const size = Math.min(this.most, this.wanted);
        if (size === this.size) {
            return;
        }
        this.size = size;
        this.forget();
        this.target?.dispose();
        this.target = undefined;
        if (size) {
            const depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
            // The card compares four texels at a time and mixes the answers: that makes the edges of shadows smooth.
            depthTexture.compareFunction = THREE.LessEqualCompare;
            depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
            this.target = new THREE.WebGLRenderTarget(size, size, {
                format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthTexture,
            });
        }
    }
}
/** The next of the sizes that the map can have. */
function grow(half: number): number {
    return Math.pow(2, Math.ceil(Math.log2(half) * SIZES) / SIZES);
}
function snap(place: number, step: number): number {
    return Math.round(place / step) * step;
}
