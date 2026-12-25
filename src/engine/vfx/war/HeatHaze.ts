import * as THREE from "three";
import { airLens } from "../air/AirLens";
import type { VfxContext } from "../core/VfxContext";
import { viewFrame } from "../core/ViewFrame";
import { MAP_PIXELS, QuadLayer } from "../weather/layers/WeatherLayer";
/** Above the smoke, below the rain. */
const RENDER_ORDER = 5.17;
/** Side of the part of the picture that is redrawn, in game pixels for each quality tier. */
const SIZES = [0, 0, 0, 0, 768, 1024];
const MAX_SPOTS = 8;
const MAX_BARRELS = 12;
const LOOK_SECONDS = 0.4;
/** Half the width and the height of the hot air above a burning tank, in pixels. */
const HALF_WIDTH = 30;
const HEIGHT = 84;
/** World units from the fire to the lower end of it. */
const FOOT = 60;
/** Seconds that a heavy gun stays hot, its size as a fire, and the height of its barrel. */
const BARREL_SECONDS = 2.4;
const BARREL_SIZE = 0.35;
const BARREL_HEIGHT = 70;
const VERTEX_SHADER = `
uniform vec4 uSpots[${MAX_SPOTS}];
in vec2 corner;
out vec2 vMap;
flat out vec4 vSpot;
${MAP_PIXELS}
void main() {
    vSpot = uSpots[gl_InstanceID];
    vMap = vSpot.xy + vec2((corner.x * 2.0 - 1.0) * vSpot.z, -corner.y * vSpot.w);
    gl_Position = vec4(toClip(vMap), 0.0, 1.0);
}`;
/** Whole pixels move, and only to the side: that is how hot air looks in this style. */
const FRAGMENT_SHADER = `
uniform sampler2D uPicture;
uniform vec3 uPart;
uniform float uTime;
uniform float uPixel;
uniform float uSolid;
in vec2 vMap;
flat in vec4 vSpot;
out vec4 fragColor;
void main() {
    vec2 cell = uSolid > 0.5 ? vMap : floor(vMap) + 0.5;
    float aside = (cell.x - vSpot.x) / vSpot.z;
    float up = (vSpot.y - cell.y) / vSpot.w;
    float row = cell.y + uTime * 30.0;
    float wave = sin(row * 0.6 + 2.0 * sin(row * 0.13 + vSpot.x) + cell.x * 0.13);
    float shift = 1.25 * wave * (1.0 - aside * aside) * smoothstep(0.0, 0.15, up) * (1.0 - up * up);
    shift = uSolid > 0.5 ? floor(shift * uPixel + 0.5) / uPixel : floor(shift + 0.5);
    vec2 at = gl_FragCoord.xy - uPart.xy + vec2(shift * uPixel, 0.0);
    if (shift == 0.0 || min(at.x, at.y) < 0.0 || max(at.x, at.y) >= uPart.z) {
        discard;
    }
    fragColor = vec4(texelFetch(uPicture, ivec2(at), 0).rgb, 0.0);
}`;
interface Heat {
    x: number;
    y: number;
    z: number;
    /** 1 = a burning tank. */
    size: number;
    seconds: number;
}
const viewport = new THREE.Vector4();
const corner = new THREE.Vector2();
/** The air shimmers over the place on the screen where most fires burn, and over the barrels of heavy guns there. For the classic view, see `AirLens` for the other. */
export class HeatHaze {
    private layer: QuadLayer;
    private picture?: THREE.FramebufferTexture;
    private spots = Array.from({ length: MAX_SPOTS }, () => new THREE.Vector4());
    /** Lower left corner of the redrawn part in the drawing buffer, and its side. */
    private part = new THREE.Vector3();
    private uniforms = { uSpots: { value: this.spots }, uPicture: { value: null as THREE.Texture | null }, uPart: { value: this.part }, uTime: { value: 0 } };
    private barrels: Heat[] = [];
    private shown: Heat[] = [];
    private middle = { x: 0, y: 0 };
    private clock = 0;
    constructor(private ctx: VfxContext) {
        this.layer = new QuadLayer({ vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, uniforms: this.uniforms, renderOrder: RENDER_ORDER, depthTest: false });
        const { mesh } = this.layer;
        const prepare = mesh.onBeforeRender;
        mesh.onBeforeRender = (renderer, scene, camera, ...rest) => {
            prepare.call(mesh, renderer, scene, camera, ...rest);
            this.copy(renderer);
        };
        ctx.root.add(mesh);
    }
    get count(): number {
        return this.layer.count;
    }
    /** A heavy gun has fired. */
    heat(x: number, y: number, z: number): void {
        if (this.barrels.length < MAX_BARRELS && SIZES[this.ctx.quality.tier]) {
            this.barrels.push({ x, y: y + BARREL_HEIGHT - FOOT, z, size: BARREL_SIZE, seconds: BARREL_SECONDS });
        }
    }
    update(dt: number, time: number, realDt: number, fires: readonly Heat[]): void {
        const { barrels, spots, ctx } = this;
        if (airLens.isOn) {
            // The 3D view bends the picture without a copy of it.
            barrels.length = this.shown.length = 0;
            this.layer.show(0);
            return;
        }
        for (let i = barrels.length - 1; i >= 0; i--) {
            barrels[i].seconds -= dt;
            if (barrels[i].seconds <= 0) {
                barrels.splice(i, 1);
            }
        }
        this.uniforms.uTime.value = time;
        this.clock += realDt;
        if (this.clock >= LOOK_SECONDS) {
            this.clock = 0;
            this.look(fires);
        }
        let count = 0;
        for (const { x, y, z, size, seconds } of this.shown) {
            if (seconds > 0) {
                const width = HALF_WIDTH * Math.sqrt(size);
                const seenX = ctx.view.toScreenX(x, z), seenY = ctx.view.toScreenY(x, y + FOOT, z);
                spots[count++].set(viewFrame.isSolid ? seenX : Math.round(seenX), viewFrame.isSolid ? seenY : Math.round(seenY), width, HEIGHT * Math.sqrt(size));
            }
        }
        this.layer.show(count);
    }
    dispose(): void {
        this.layer.dispose();
        this.picture?.dispose();
    }
    /** Finds the part of the view with the most fires in it. */
    private look(fires: readonly Heat[]): void {
        const { ctx: { view, quality }, middle, shown } = this;
        shown.length = 0;
        const reach = SIZES[quality.tier] / 2 / view.zoom - HALF_WIDTH;
        if (reach <= 0) {
            return;
        }
        const seen = [...fires, ...this.barrels].filter(({ x, y, z }) => view.contains(x, y, z, 0));
        const near = (a: Heat, b: Heat) => Math.abs(view.toScreenX(a.x, a.z) - view.toScreenX(b.x, b.z)) < reach &&
            Math.abs(view.toScreenY(a.x, a.y, a.z) - view.toScreenY(b.x, b.y, b.z)) < reach - HEIGHT / 2;
        let most = 0;
        let best: Heat | undefined;
        for (const heat of seen) {
            const sum = seen.reduce((total, other) => total + (near(heat, other) ? other.size : 0), 0);
            if (sum > most) {
                most = sum;
                best = heat;
            }
        }
        if (best) {
            shown.push(...seen.filter((other) => near(best, other)).sort((a, b) => b.size - a.size).slice(0, MAX_SPOTS));
            middle.x = view.toScreenX(best.x, best.z);
            middle.y = view.toScreenY(best.x, best.y, best.z) - HEIGHT / 2;
        }
    }
    /** Takes the picture as it is before the air is drawn. */
    private copy(renderer: THREE.WebGLRenderer): void {
        const { view, quality } = this.ctx;
        renderer.getCurrentViewport(viewport);
        const pixel = viewport.z / (view.halfWidth * 2);
        const size = Math.round((SIZES[quality.tier] * pixel) / view.zoom);
        if (!this.layer.count || !size) {
            return;
        }
        // The 3D view draws into a picture of its own. A copy has to be of the same kind, or the graphics card refuses it.
        const colorSpace = renderer.getRenderTarget()?.texture.colorSpace ?? THREE.NoColorSpace;
        if (this.picture?.image.width !== size || this.picture.colorSpace !== colorSpace) {
            this.picture?.dispose();
            this.picture = new THREE.FramebufferTexture(size, size);
            this.picture.minFilter = this.picture.magFilter = THREE.NearestFilter;
            this.picture.generateMipmaps = false;
            this.picture.colorSpace = colorSpace;
            this.uniforms.uPicture.value = this.picture;
        }
        corner.set(Math.round(viewport.x + viewport.z / 2 + (this.middle.x - view.centerX) * pixel - size / 2),
            Math.round(viewport.y + viewport.w / 2 - (this.middle.y - view.centerY) * pixel - size / 2));
        renderer.copyFramebufferToTexture(this.picture, corner);
        this.part.set(corner.x, corner.y, size);
    }
}
