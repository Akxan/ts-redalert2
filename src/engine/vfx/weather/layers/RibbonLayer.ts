import * as THREE from "three";
import { MAP_PIXELS, QuadLayer, type Uniforms } from "./WeatherLayer";
const VERTEX_SHADER = `
in vec2 corner;
in vec4 aPart;
in vec4 aColor;
in float aWidth;
flat out vec4 vColor;
${MAP_PIXELS}
void main() {
    vec2 way = aPart.zw - aPart.xy;
    vec2 side = vec2(-way.y, way.x) / max(0.001, length(way));
    vColor = aColor;
    gl_Position = vec4(toClip(mix(aPart.xy, aPart.zw, corner.x) + side * (corner.y - 0.5) * aWidth), 0.0, 1.0);
}`;
const FRAGMENT_SHADER = `
uniform vec3 uLight;
flat in vec4 vColor;
out vec4 fragColor;
void main() {
    fragColor = vec4(vColor.rgb * uLight * vColor.a, 1.0 - vColor.a);
}`;
/** Thin curved lines in the air, one instance for each straight part. All places are map pixels. */
export class RibbonLayer extends QuadLayer {
    private readonly parts: Float32Array;
    private readonly colors: Float32Array;
    private readonly widths: Float32Array;
    private filled = 0;
    constructor(private readonly capacity: number, light: THREE.IUniform, renderOrder: number) {
        super({ vertexShader: VERTEX_SHADER, fragmentShader: FRAGMENT_SHADER, uniforms: { uLight: light } satisfies Uniforms, renderOrder, depthTest: false });
        this.parts = new Float32Array(capacity * 4);
        this.colors = new Float32Array(capacity * 4);
        this.widths = new Float32Array(capacity);
        this.geometry.setAttribute("aPart", new THREE.InstancedBufferAttribute(this.parts, 4).setUsage(THREE.DynamicDrawUsage));
        this.geometry.setAttribute("aColor", new THREE.InstancedBufferAttribute(this.colors, 4).setUsage(THREE.DynamicDrawUsage));
        this.geometry.setAttribute("aWidth", new THREE.InstancedBufferAttribute(this.widths, 1).setUsage(THREE.DynamicDrawUsage));
    }
    begin(): void {
        this.filled = 0;
    }
    /** @param cover 0 to 1 */
    add(x0: number, y0: number, x1: number, y1: number, width: number, { r, g, b }: THREE.Color, cover: number): void {
        if (this.filled < this.capacity) {
            this.widths[this.filled] = width;
            this.parts.set([x0, y0, x1, y1], this.filled * 4);
            this.colors.set([r, g, b, cover], this.filled++ * 4);
        }
    }
    end(): void {
        const { aPart, aColor, aWidth } = this.geometry.attributes as Record<string, THREE.InstancedBufferAttribute>;
        aPart.needsUpdate = aColor.needsUpdate = aWidth.needsUpdate = this.filled > 0;
        this.show(this.filled);
    }
}
