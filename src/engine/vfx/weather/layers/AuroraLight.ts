import * as THREE from "three";
import { CURTAINS } from "./auroraCurtains";
import { MAP_GROUND, MAP_PLACES, ScreenLayer, type Uniforms } from "./WeatherLayer";
/** What the curtains do to the blue light of the night at most, for each colour. */
const GREEN = [-0.15, 0.75, -0.05] as const;
const VIOLET = [0.45, -0.05, 0.3] as const;
const STEPS = 28;
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform float uTime;
uniform float uStrength;
uniform float uSolid;
in vec2 vMap;
out vec4 fragColor;
${MAP_PLACES}
${MAP_GROUND}
${CURTAINS}
void main() {
    vec2 glow = uSolid > 0.5 ? glowBelow(toGround(vMap)) * uStrength * 0.62 : curtains(toTile((floor(vMap * 0.5) + 0.5) * 2.0), 0.5) * uStrength;
    glow = uSolid > 0.5 ? glow : floor(glow * ${STEPS}.0 + 0.5) / ${STEPS}.0;
    vec3 light = clamp(glow.x * vec3(${GREEN.join(", ")}) + glow.y * vec3(${VIOLET.join(", ")}), -0.4, 1.0);
    // The blending doubles it.
    fragColor = vec4((1.0 + light) * 0.5, 1.0);
}`;
/** Light of the aurora on everything below it: snow takes its colours, dark things keep theirs. */
export class AuroraLight extends ScreenLayer {
    constructor({ uNoise, uTiles, uTileCount }: Uniforms, renderOrder: number) {
        super({
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { uNoise, uTiles, uTileCount, uTime: { value: 0 }, uStrength: { value: 0 } },
            renderOrder,
            blendSrc: THREE.DstColorFactor,
            blendDst: THREE.SrcColorFactor,
        });
    }
    /** @param strength 0 to 1 */
    update(time: number, strength: number): void {
        this.uniforms.uTime.value = time;
        this.uniforms.uStrength.value = strength;
        this.show(strength > 0.03 ? 1 : 0);
    }
}
