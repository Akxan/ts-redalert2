import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { airLens } from "../../air/AirLens";
import { flameWind } from "../../air/FlameWind";
import { MOST_BEND } from "../../air/lensShader";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { landPoison } from "../../terrain/paint/LandPoison";
import { Face } from "../GroundTiles";
import { HEIGHT_RANGE } from "../TileMap";
import { MAP_PIXELS, MAP_PLACES, QuadLayer, type Uniforms } from "./WeatherLayer";
const TILE_WIDTH = Coords.ISO_TILE_SIZE * 2;
const ROW_HEIGHT = Coords.ISO_TILE_SIZE / 2;
/** Pixels the hot air stands above the ground. */
const RISE = 12;
/** Share of the wind that its waves go along with. */
const DRIFT = 0.5;
const VERTEX_SHADER = `
uniform vec4 uGrid;
uniform highp sampler2D uFaces;
uniform sampler2D uPoison;
uniform float uPoisoned;
uniform float uHeat;
in vec2 corner;
out vec2 vMap;
flat out float vHeat;
#ifdef LENS
/** Middle and half the size of what is seen, in pixels at zoom 1 counted from the origin of the world, as the camera has turned. */
uniform vec4 uSeen;
out vec2 vSeen;
#endif
/** How hot soil, grass, roads, rock, sand, snow and water get in the sun. Roofs are the hottest. */
const float HOT[7] = float[7](0.7, 0.42, 1.0, 0.85, 1.0, 0.0, 0.0);
${MAP_PIXELS}
${MAP_PLACES}
void main() {
    float id = float(gl_InstanceID);
    float row = uGrid.y + floor(id / uGrid.z);
    float column = (uGrid.x + mod(id, uGrid.z)) * 2.0 + mod(row, 2.0);
    ivec2 tile = ivec2(floor(vec2(row + column, row - column) * 0.5 + 0.25));
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (tile.x < 0 || tile.y < 0 || tile.x >= int(uTileCount.x) || tile.y >= int(uTileCount.y)) {
        return;
    }
    int code = int(texelFetch(uFaces, tile, 0).a * 255.0 + 0.5);
    bool isRoof = (code & ${Face.Built}) != 0;
    vHeat = uHeat * (isRoof ? 1.0 : HOT[min(6, code & 7)]);
    if (uPoisoned > 0.5) {
        // What radiates heats the air as well.
        vHeat = max(vHeat, 0.85 * smoothstep(0.3, 0.9, texelFetch(uPoison, tile, 0).r));
    }
    if (vHeat < 0.05 || (code & ${Face.Missing}) != 0) {
        return;
    }
    vec2 place = vec2(tile) + vec2(corner.x, 1.0 - corner.y);
    vec4 map = isRoof ? texelFetch(uTiles, tile, 0) : textureLod(uTiles, place / uTileCount, 0.0);
    float height = (isRoof ? map.r : map.a) * ${HEIGHT_RANGE.toFixed(1)} + ${RISE}.0;
    vec2 at = fromTile(place);
    gl_Position = vec4(toClip(lift(at, height)), toDepth(at, height, 20.0), 1.0);
    vMap = toMapPixels(gl_Position.xy);
#ifdef LENS
    vSeen = uSeen.xy + gl_Position.xy * vec2(uSeen.z, -uSeen.w);
#endif
}`;
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform highp sampler2D uPicture;
uniform vec2 uCorner;
uniform float uPixel;
uniform float uSolid;
uniform float uTime;
in vec2 vMap;
flat in float vHeat;
out vec4 fragColor;
#ifdef LENS
uniform highp sampler2D uDepth;
uniform float uGrain;
/** How far the wind has carried the hot air, in pixels. */
uniform vec2 uDrift;
in vec2 vSeen;
#endif
void main() {
    bool isSolid = uSolid > 0.5;
#ifdef LENS
    // It rises on the screen, wherever the camera has turned to.
    vec2 pixel = vSeen - uDrift;
#else
    vec2 pixel = isSolid ? vMap : floor(vMap);
#endif
    // Tongues of hot air that rise and lean to one side and the other. They are wide: a wave that changes
    // as fast as the picture goes on shows one column several times, and edges turn into combs.
    float lean = textureLod(uNoise, vec2(pixel.x / 2200.0, (pixel.y + uTime * 26.0) / 1500.0), 0.0).r;
    float wave = sin(pixel.y * 0.5 + uTime * 9.0 + lean * 30.0) * 0.6 + sin(pixel.y * 0.23 + uTime * 5.0 + lean * 44.0) * 0.6;
    float strength = vHeat * smoothstep(0.3, 0.62, textureLod(uNoise, vec2(pixel.x / 900.0 + uTime * 0.004, (pixel.y + uTime * 9.0) / 700.0), 0.0).r);
#ifdef LENS
    // Only what lies behind that air wavers: not the roofs and people that stand before it.
    float bend = wave * strength * 1.7 * sqrt(uPixel * uGrain) * step(gl_FragCoord.z - 0.0004, texelFetch(uDepth, ivec2(gl_FragCoord.xy * uGrain), 0).r);
    fragColor = vec4(max(bend, 0.0), max(-bend, 0.0), 0.0, 0.0) / ${MOST_BEND}.0;
    return;
#endif
    // Models are as fine as the screen: whole pixels of the map would tear their edges when the camera is near.
    float shift = isSolid ? floor(wave * strength * 1.6 * sqrt(uPixel) + 0.5) : floor(wave * strength * 2.1 + 0.5) * max(1.0, floor(uPixel + 0.5));
    if (shift == 0.0) {
        discard;
    }
    vec2 at = gl_FragCoord.xy - uCorner + vec2(shift, 0.0);
    ivec2 size = textureSize(uPicture, 0);
    fragColor = vec4(texelFetch(uPicture, clamp(ivec2(at), ivec2(0), size - 1), 0).rgb, 0.0);
}`;
const viewport = new THREE.Vector4();
/** Hot air above roads, sand and roofs, and above land that radiates: what is behind it wobbles by whole pixels, in the 3D view by those of the screen. Copies the picture once per frame. */
export class ShimmerLayer extends QuadLayer {
    private picture?: THREE.FramebufferTexture;
    private corner = new THREE.Vector2();
    private time = 0;
    /** The same air for the 3D view: it goes into the lens and needs no copy of the picture. */
    private readonly bent: QuadLayer;
    private readonly seen = new THREE.Vector4();
    private readonly drift = new THREE.Vector2();
    constructor(private view: ViewWindow, private highest: number, shared: Uniforms, renderOrder: number) {
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: {
                ...shared, uGrid: { value: new THREE.Vector4() }, uPicture: { value: null }, uCorner: { value: null },
                uHeat: { value: 0 }, uTime: { value: 0 }, uPoison: landPoison.uniforms.uPoison, uPoisoned: landPoison.uniforms.uPoisoned,
            },
            renderOrder,
        });
        this.uniforms.uCorner.value = this.corner;
        const prepare = this.mesh.onBeforeRender;
        this.mesh.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
            prepare(renderer, scene, camera, geometry, material, group);
            this.copy(renderer);
        };
        const uDepth = { value: null as THREE.Texture | null };
        const bent = (this.bent = new QuadLayer({
            vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, defines: { LENS: 1 }, uniforms: { ...this.uniforms, uDepth, uGrain: { value: 1 }, uSeen: { value: this.seen }, uDrift: { value: this.drift } },
            renderOrder, blendDst: THREE.OneFactor, depthTest: false,
        }));
        const place = bent.mesh.onBeforeRender;
        bent.mesh.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
            uDepth.value = viewFrame.surfaces?.uDepth.value ?? null;
            (material as THREE.RawShaderMaterial).uniforms.uGrain.value = airLens.grain;
            place(renderer, scene, camera, geometry, material, group);
        };
        airLens.scene.add(bent.mesh);
    }
    show(instances: number): void {
        super.show(airLens.isOn ? 0 : instances);
        this.bent?.show(airLens.isOn ? instances : 0);
    }
    /** @param heat 0 to 1 @param isRadiant Something on the map radiates */
    update(seconds: number, heat: number, isRadiant = false): void {
        const { highest, uniforms, seen, drift } = this, view = this.view.classicBox, { wind } = flameWind;
        this.time = (this.time + seconds) % 512;
        uniforms.uHeat.value = heat < 0.05 ? 0 : heat;
        uniforms.uTime.value = this.time;
        if (heat < 0.05 && !isRadiant) {
            this.show(0);
            return;
        }
        seen.set(this.view.centerX, this.view.centerY, this.view.halfWidth, this.view.halfHeight);
        drift.x += viewFrame.toScreenX(wind.x, wind.z) * DRIFT * seconds;
        drift.y += viewFrame.toScreenY(wind.x, 0, wind.z) * DRIFT * seconds;
        const left = Math.floor((view.centerX - view.halfWidth) / TILE_WIDTH);
        const right = Math.ceil((view.centerX + view.halfWidth) / TILE_WIDTH + 0.5);
        const top = Math.floor((view.centerY - view.halfHeight) / ROW_HEIGHT) - 1;
        const bottom = Math.ceil((view.centerY + view.halfHeight + highest + RISE) / ROW_HEIGHT);
        const count = (right - left) * (bottom - top);
        uniforms.uGrid.value.set(left, top, right - left, count);
        this.show(count);
    }
    dispose(): void {
        super.dispose();
        this.bent.mesh.removeFromParent();
        this.bent.dispose();
        this.picture?.dispose();
    }
    private copy(renderer: THREE.WebGLRenderer): void {
        renderer.getCurrentViewport(viewport);
        const width = Math.floor(viewport.z);
        const height = Math.floor(viewport.w);
        // The 3D view draws into a picture of its own. A copy has to be of the same kind, or the graphics card refuses it.
        const colorSpace = renderer.getRenderTarget()?.texture.colorSpace ?? THREE.NoColorSpace;
        if (!this.picture || this.picture.image.width !== width || this.picture.image.height !== height || this.picture.colorSpace !== colorSpace) {
            this.picture?.dispose();
            this.picture = new THREE.FramebufferTexture(width, height);
            this.picture.minFilter = this.picture.magFilter = THREE.NearestFilter;
            this.picture.generateMipmaps = false;
            this.picture.colorSpace = colorSpace;
            this.uniforms.uPicture.value = this.picture;
        }
        this.corner.set(viewport.x, viewport.y);
        if (this.count) {
            renderer.copyFramebufferToTexture(this.picture, this.corner);
        }
    }
}
