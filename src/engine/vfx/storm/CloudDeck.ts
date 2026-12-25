import { setHelper } from "@/engine/gfx/rehearsal/cues";
import * as THREE from "three";
import { skipMeasuring } from "@/engine/view3d/material/SolidMaterial";
import { FullScreen } from "@/engine/view3d/pipeline/FullScreen";
import type { viewFrame } from "../core/ViewFrame";
import { CLOUD_SHADER, GLOWS, HANG_FRAGMENT, HANG_VERTEX } from "./cloudShader";
/** After beams and bolts, which come out of it, before what bends the light. */
const RENDER_ORDER = 55;
type Stage = NonNullable<typeof viewFrame.stage>;
type Surfaces = NonNullable<typeof viewFrame.surfaces>;
/** How finely a deck is painted. */
export interface CloudDetail {
    /** How often a line of sight looks for vapour. */
    steps: number;
    width: number;
    height: number;
    /** World units that one of its pixels covers, if there is room for so many. */
    pixel: number;
}
const way = new THREE.Vector3();
/**
 * A deck of thunder clouds in the world, that one can see into: what glows in it lights it up from within. It is painted small, in pixels
 * of its own, so that it costs as much on a large screen as on a small one, and then hung up in its place.
 */
export class CloudDeck {
    private readonly mesh: THREE.Mesh;
    private readonly geometry = skipMeasuring(new THREE.BufferGeometry());
    private readonly material: THREE.RawShaderMaterial;
    private readonly painter: FullScreen;
    private readonly canvas: THREE.WebGLRenderTarget;
    private readonly deck = new THREE.Vector4();
    private readonly state = new THREE.Vector4();
    /** Middle of the canvas, and pixels of the picture per pixel of it. */
    private readonly grid = new THREE.Vector3();
    /** Pixel of the picture on which its middle lies, and how far that is from the camera. */
    private readonly middle = new THREE.Vector3();
    private readonly glows = Array.from({ length: GLOWS }, () => new THREE.Vector4());
    private readonly pixel: number;
    private used = 0;
    /** @param noise See `growCloudNoise` */
    constructor({ late }: Stage, private readonly surfaces: Surfaces, noise: THREE.Data3DTexture, { steps, width, height, pixel }: CloudDetail) {
        const { geometry, deck, state, grid, glows, middle } = this;
        this.pixel = pixel;
        this.canvas = new THREE.WebGLRenderTarget(width, height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false });
        this.painter = new FullScreen(CLOUD_SHADER, { ...surfaces, uNoise: { value: noise }, uDeck: { value: deck }, uState: { value: state }, uGrid: { value: grid }, uGlows: { value: glows }, uDay: { value: 1 } }, { defines: { STEPS: steps } });
        geometry.setAttribute("aCorner", new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
        geometry.setIndex([0, 1, 2, 2, 1, 3]);
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, vertexShader: HANG_VERTEX, fragmentShader: HANG_FRAGMENT,
            uniforms: { ...surfaces, uDeck: { value: deck }, uState: { value: state }, uGrid: { value: grid }, uMiddle: { value: middle }, uCanvas: { value: this.canvas.texture } },
            depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
            blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
            blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
        });
        const mesh = this.mesh = new THREE.Mesh(geometry, this.material);
        mesh.renderOrder = RENDER_ORDER;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.visible = false;
        mesh.raycast = () => { };
        mesh.onBeforeRender = (renderer) => this.paint(renderer);
        setHelper(mesh, (renderer) => this.painter.requestShader(renderer));
        late.add(mesh);
    }
    /**
     * @param y Middle of its height @param half Half of its height
     * @param strength 0..1, how much of it is there @param turn In radians @param day Light of the sky, 0..1
     */
    show(x: number, y: number, z: number, radius: number, half: number, strength: number, turn: number, seconds: number, day: number): void {
        this.mesh.visible = strength > 0.01;
        this.deck.set(x, y, z, radius);
        this.state.set(half, strength, turn, seconds);
        this.painter.uniforms.uDay.value = day;
        this.glows.forEach((glow) => glow.set(0, 0, 0, 0));
        this.used = 0;
    }
    /** Something glows in it, for this frame. Of too many the brightest ones win. */
    glow(x: number, y: number, z: number, power: number): void {
        const { glows, deck } = this;
        let to = this.used;
        if (to === GLOWS) {
            to = 0;
            for (let i = 1; i < GLOWS; i++) {
                to = glows[i].w < glows[to].w ? i : to;
            }
            if (glows[to].w >= power) {
                return;
            }
        }
        else {
            this.used++;
        }
        glows[to].set(x - deck.x, y - deck.y, z - deck.z, power);
    }
    hide(): void {
        this.mesh.visible = false;
    }
    dispose(): void {
        this.mesh.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
        this.painter.dispose();
        this.canvas.dispose();
    }
    private paint(renderer: THREE.WebGLRenderer): void {
        const { surfaces, deck, state, canvas, grid, middle, material } = this, frame = surfaces.uFrame.value as THREE.Vector3, eye = surfaces.uEye.value as THREE.Vector4;
        const up = surfaces.uUp.value as THREE.Vector3, tall = deck.w * Math.hypot(up.x, up.z) + state.x * Math.abs(up.y);
        const units = Math.max(this.pixel, deck.w * 2 / (canvas.width - 2), tall * 2 / (canvas.height - 2));
        way.set(deck.x - eye.x, deck.y - eye.y, deck.z - eye.z);
        grid.set(canvas.width / 2, canvas.height / 2, Math.max(1, Math.ceil(units / frame.z - 0.001)));
        // Its pixels go with it when the camera moves.
        middle.set(Math.floor(way.dot(surfaces.uRight.value) / frame.z + frame.x / 2), Math.floor(way.dot(up) / frame.z + frame.y / 2), -way.dot(surfaces.uBack.value));
        const target = renderer.getRenderTarget();
        this.painter.render(renderer, canvas);
        renderer.setRenderTarget(target);
        material.uniformsNeedUpdate = true;
    }
}
