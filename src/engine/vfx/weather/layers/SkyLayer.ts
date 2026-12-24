import * as THREE from "three";
import { viewFrame } from "../../core/ViewFrame";
import { MAP_GROUND, MAP_PLACES, ScreenLayer, type Uniforms } from "./WeatherLayer";
/** Steps between sun and shadow: shadows of clouds have soft edges. The 3D view has none of them. */
const SOFT_STEPS = 12;
/** Pixels until the big and the small shapes of the clouds repeat. */
const BIG = 2700;
const SMALL = 1100;
/** The same for low clouds that a gale tears apart, along the wind and across it, and how much faster these are. */
const RAGS = [2300, 640] as const;
const SHREDS = [900, 260] as const;
const RACE = 1.5;
const FRAGMENT_SHADER = `
uniform vec3 uShade;
#ifdef CLOUDS
uniform sampler2D uNoise;
uniform vec3 uSun;
uniform float uCover;
uniform float uTorn;
uniform vec4 uDrift;
uniform vec2 uAxis;
uniform vec2 uRace;
uniform float uSolid;
${MAP_PLACES}
${MAP_GROUND}
#endif
in vec2 vMap;
out vec4 fragColor;
void main() {
    vec3 light = uShade;
#ifdef CLOUDS
    // In the 3D view the shadow lies on the ground with its hills, and stays there when the camera turns.
    vec2 tile = uSolid > 0.5 ? toGround(vMap) : toTile(floor(vMap * 0.5) * 2.0);
    vec2 at = vec2(tile.x - tile.y, tile.x + tile.y) * 30.0;
    float cloud = texture(uNoise, at / ${BIG}.0 + uDrift.xy).r * 0.7 + texture(uNoise, at / ${SMALL}.0 + uDrift.zw).r * 0.3;
    float hardness = 3.2;
    if (uTorn > 0.0) {
        vec2 along = vec2(dot(at, uAxis), dot(at, vec2(-uAxis.y, uAxis.x)));
        float rag = texture(uNoise, along / vec2(${RAGS.map((size) => `${size}.0`).join(", ")}) - vec2(uRace.x, 0.0)).r * 0.66 + texture(uNoise, along / vec2(${SHREDS.map((size) => `${size}.0`).join(", ")}) - vec2(uRace.y, 0.4)).g * 0.34;
        cloud = mix(cloud, rag, uTorn);
        hardness += uTorn * 2.4;
    }
    // Seen with real hills and houses a shadow has a wide seam, also that of a torn cloud.
    hardness = uSolid > 0.5 ? 2.1 + uTorn * 0.5 : hardness;
    float depth = smoothstep(0.0, 1.0, (cloud - 1.0 + uCover) * hardness);
    light = mix(uSun, uShade, uSolid > 0.5 ? depth : floor(depth * ${SOFT_STEPS}.0 + 0.5) / ${SOFT_STEPS}.0);
#endif
    // The blending doubles it, so that the light can also go up.
    fragColor = vec4(light * 0.5, 1.0);
}`;
/** Multiplies the finished battlefield with the light of the sky. */
class LightLayer extends ScreenLayer {
    constructor(uniforms: Uniforms, renderOrder: number, defines?: Record<string, string>) {
        super({
            fragmentShader: FRAGMENT_SHADER, uniforms, defines, renderOrder,
            blendSrc: THREE.DstColorFactor,
            blendDst: THREE.SrcColorFactor,
        });
    }
}
/** The light changes in visible steps, like the colours of an old game. */
const STEPS = 48;
/** Light of the sky: tint, cloud shadows, sun breaks and lightning in one pass. */
export class SkyLayer {
    /** Light where the sun gets through and below a cloud, 1 = unchanged, up to 2. */
    readonly sun = new THREE.Vector3(1, 1, 1);
    readonly shade = new THREE.Vector3(1, 1, 1);
    private drift = new THREE.Vector4();
    private cover = { value: 0 };
    private torn = { value: 0 };
    private race = new THREE.Vector2();
    private even: LightLayer;
    private patchy: LightLayer;
    /** @param axis Direction of the wind, seen from straight above */
    constructor(parent: THREE.Object3D, private axis: THREE.Vector2, shared: Uniforms, renderOrder: number) {
        this.even = new LightLayer({ uShade: { value: this.shade } }, renderOrder);
        this.patchy = new LightLayer({
            uNoise: shared.uNoise, uTiles: shared.uTiles, uTileCount: shared.uTileCount, uShade: { value: this.shade }, uSun: { value: this.sun }, uCover: this.cover, uDrift: { value: this.drift },
            uTorn: this.torn, uAxis: { value: axis }, uRace: { value: this.race },
        }, renderOrder, { CLOUDS: "" });
        parent.add(this.even.mesh, this.patchy.mesh);
    }
    /**
     * Draws `sun` and `shade`.
     * @param cover Share of the map that lies in the shadow of clouds. Above 1 there is no gap left.
     * @param torn 0 to 1, how much the wind tears them into low rags that race over the ground
     * @param driftX How far the clouds have moved, in pixels seen from straight above
     * @param patches False draws one even light
     */
    update(cover: number, torn: number, driftX: number, driftY: number, patches: boolean): void {
        const { sun, shade, axis } = this;
        toSteps(sun);
        toSteps(shade);
        const isPatchy = patches && cover > 0.02 && cover < 1 && !sun.equals(shade);
        if (!isPatchy) {
            shade.lerpVectors(sun, shade, Math.min(1, cover));
            toSteps(shade);
        }
        const isNeutral = shade.x === 1 && shade.y === 1 && shade.z === 1;
        this.cover.value = cover;
        this.torn.value = torn;
        const far = (driftX * axis.x + driftY * axis.y) * RACE;
        this.race.set((far / RAGS[0]) % 1, ((far * 1.2) / SHREDS[0]) % 1);
        this.drift.set((-driftX / BIG) % 1, (-driftY / BIG) % 1, ((-driftX * 1.35) / SMALL) % 1, ((-driftY * 1.35) / SMALL) % 1);
        this.patchy.show(isPatchy ? 1 : 0);
        this.even.show(!isPatchy && !isNeutral ? 1 : 0);
    }
    dispose(): void {
        this.even.dispose();
        this.patchy.dispose();
    }
}
function toSteps(light: THREE.Vector3): void {
    if (viewFrame.isSolid) {
        return;
    }
    light.set(Math.round(light.x * STEPS) / STEPS, Math.round(light.y * STEPS) / STEPS, Math.round(light.z * STEPS) / STEPS);
}
