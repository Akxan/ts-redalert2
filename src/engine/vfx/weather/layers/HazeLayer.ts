import * as THREE from "three";
import { ScreenLayer } from "./WeatherLayer";
/** Less than that is not worth a pass over the whole screen. */
const THINNEST = 0.07;
/** One even veil over everything, all that is left of fog and dust on weak devices. */
export class HazeLayer extends ScreenLayer {
    private color = new THREE.Vector3();
    constructor(renderOrder: number) {
        super({
            fragmentShader: `
uniform vec3 uColor;
uniform float uCover;
out vec4 fragColor;
void main() {
    fragColor = vec4(uColor, 1.0 - uCover);
}`,
            uniforms: { uColor: { value: new THREE.Vector3() }, uCover: { value: 0 } },
            renderOrder,
        });
        this.uniforms.uColor.value = this.color;
    }
    update(tone: readonly [number, number, number], light: THREE.Vector3, cover: number): void {
        this.color.set(...tone).multiply(light).multiplyScalar(cover);
        this.uniforms.uCover.value = cover;
        this.show(cover > THINNEST ? 1 : 0);
    }
}
