import * as THREE from "three";
import { PIXEL_IN_WORLD } from "../core/SpriteBatch";
import type { TerrainPicture } from "./TerrainPicture";
import { OVERLAP, TOWARDS_VIEWER } from "./terrainShader";
/** Pixels of the map around the view, so that it can move on for a moment without painting again. */
const MARGIN = 32;
/** The canvas grows in steps of this size. */
const GROWTH = 128;
/** Half the way along a line of sight from one level of the map to the next, in world units. */
const HALF_LEVEL = 100;
const VERTEX_SHADER = `
precision highp float;
uniform mat4 projectionMatrix;
uniform mat4 modelViewMatrix;
in vec3 position;
in vec2 aTile;
out float vRim;
void main() {
    // Above 0 where the mesh goes on past the edge of a plateau, for the blades that stand out over it.
    vec2 beyond = aTile * 256.0 - position.xz;
    vRim = step(${OVERLAP + 1}.0, max(beyond.x, beyond.y));
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    view.z += ${TOWARDS_VIEWER.toFixed(1)};
    gl_Position = projectionMatrix * view;
}`;
const FRAGMENT_SHADER = `
precision highp float;
precision highp int;
uniform highp sampler2D uCanvas;
uniform highp sampler2D uDepth;
uniform float uHalfLevel;
/** First pixel of the canvas, counted from the origin of the map. */
uniform vec2 uCorner;
/** Where that origin is on the screen, and how large a pixel of the map is there. */
uniform vec3 uGrid;
in float vRim;
out vec4 fragColor;
void main() {
    ivec2 pixel = ivec2(floor((gl_FragCoord.xy - uGrid.xy) / uGrid.z) - uCorner);
    // Between the blades there is the ground far behind them, or nothing.
    if (vRim > 0.0 && abs(texelFetch(uDepth, pixel, 0).r - gl_FragCoord.z) > uHalfLevel) {
        discard;
    }
    fragColor = texelFetch(uCanvas, pixel, 0);
}`;
const viewport = new THREE.Vector4();
const origin = new THREE.Vector3();
const view = new THREE.Box2();
/**
 * The ground in view, painted once per pixel of the map and only some times per second. A fine screen would have every
 * pixel of the map painted several times over in every frame. On the battlefield `cover` just looks the colours up.
 */
export class GroundCanvas {
    readonly cover: THREE.Object3D;
    /** Seconds since the last painting. */
    private age = Infinity;
    /** What is on the canvas, in pixels counted from the origin of the map, and their size in the world. */
    private area = new THREE.Box2();
    private unit = 0;
    private target?: THREE.WebGLRenderTarget;
    private eye = new THREE.OrthographicCamera();
    private material: THREE.RawShaderMaterial;
    /** @param ground Everything that is painted, with the picture of the land in it */
    constructor(private ground: THREE.Object3D, private picture: TerrainPicture) {
        this.material = new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3,
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                uCanvas: { value: null },
                uDepth: { value: null },
                uHalfLevel: { value: 0 },
                uCorner: { value: this.area.min },
                uGrid: { value: new THREE.Vector3() },
            },
            side: THREE.DoubleSide,
            depthWrite: false,
            transparent: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
        });
        this.cover = picture.createCover(this.material);
        this.cover.visible = false;
        this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false;
    }
    /** Between two frames. */
    advance(seconds: number): void {
        this.age += seconds;
    }
    /** Has the ground painted anew for the next frame, as after a change of the light. */
    expire(): void {
        this.age = Infinity;
    }
    /**
     * Call right before the battlefield is drawn.
     * @param camera What the battlefield is seen with. Without one the ground is drawn there directly.
     * @param maxAge Seconds that a painting may be shown
     */
    prepare(renderer: THREE.WebGLRenderer, camera: THREE.OrthographicCamera | undefined, maxAge: number): void {
        this.picture.setAlone(!!camera);
        this.ground.visible = true;
        this.cover.visible = !!camera;
        if (!camera) {
            this.release();
            return;
        }
        const unit = this.findView(renderer, camera);
        if (unit !== this.unit || this.age >= maxAge || !this.area.containsBox(view)) {
            this.unit = unit;
            this.age = 0;
            this.area.copy(view).expandByScalar(MARGIN);
            this.paint(renderer, camera);
        }
        this.ground.visible = false;
    }
    /** Gives the memory back until it is needed again. */
    release(): void {
        this.target?.dispose();
        this.target = undefined;
        this.expire();
    }
    dispose(): void {
        this.release();
        this.material.dispose();
    }
    /** @returns Size of a painted pixel in the world: one of the map, or one of the screen where that is larger */
    private findView(renderer: THREE.WebGLRenderer, camera: THREE.OrthographicCamera): number {
        const { elements } = camera.projectionMatrix;
        renderer.getCurrentViewport(viewport);
        const pixel = (viewport.z * elements[0] * PIXEL_IN_WORLD) / 2;
        const unit = PIXEL_IN_WORLD / Math.min(1, pixel);
        origin.setFromMatrixPosition(this.ground.matrixWorld).project(camera);
        this.material.uniforms.uGrid.value.set(
            viewport.x + Math.round((origin.x * 0.5 + 0.5) * viewport.z), viewport.y + Math.round((origin.y * 0.5 + 0.5) * viewport.w), Math.max(1, pixel));
        view.min.set((-1 - origin.x) / elements[0] / unit, (-1 - origin.y) / elements[5] / unit).floor();
        view.max.set((1 - origin.x) / elements[0] / unit, (1 - origin.y) / elements[5] / unit).ceil();
        return unit;
    }
    private paint(renderer: THREE.WebGLRenderer, camera: THREE.OrthographicCamera): void {
        const { eye, area: { min, max }, unit } = this;
        const target = this.getTarget(max.x - min.x, max.y - min.y);
        origin.setFromMatrixPosition(this.ground.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        eye.left = origin.x + min.x * unit;
        eye.right = origin.x + max.x * unit;
        eye.bottom = origin.y + min.y * unit;
        eye.top = origin.y + max.y * unit;
        eye.near = camera.near;
        eye.far = camera.far;
        eye.layers.mask = camera.layers.mask;
        eye.updateProjectionMatrix();
        eye.matrixWorld.copy(camera.matrixWorld);
        eye.matrixWorldInverse.copy(camera.matrixWorldInverse);
        this.material.uniforms.uHalfLevel.value = HALF_LEVEL / (eye.far - eye.near);
        const before = renderer.getRenderTarget();
        const alpha = renderer.getClearAlpha();
        try {
            renderer.setRenderTarget(target);
            renderer.setClearAlpha(0);
            renderer.clear();
            renderer.render(this.ground, eye);
        }
        finally {
            renderer.setClearAlpha(alpha);
            renderer.setRenderTarget(before);
        }
    }
    /** Its lower left corner is used, so that not every step of the zoom needs a new one. */
    private getTarget(width: number, height: number): THREE.WebGLRenderTarget {
        if (!this.target || this.target.width < width || this.target.height < height) {
            this.target?.dispose();
            const [columns, rows] = [width, height].map((size) => Math.ceil(size / GROWTH) * GROWTH);
            this.target = new THREE.WebGLRenderTarget(columns, rows, {
                magFilter: THREE.NearestFilter,
                minFilter: THREE.NearestFilter,
                depthTexture: new THREE.DepthTexture(columns, rows),
            });
            this.material.uniforms.uCanvas.value = this.target.texture;
            this.material.uniforms.uDepth.value = this.target.depthTexture;
        }
        this.target.viewport.set(0, 0, width, height);
        return this.target;
    }
}
