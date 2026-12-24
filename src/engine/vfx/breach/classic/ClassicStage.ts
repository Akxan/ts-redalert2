import { Group, type Object3D, Vector3 } from 'three';
import { SUN_DIRECTION } from '@/engine/view3d/light/Sun';
import type { SolidMaterial } from '@/engine/view3d/material/SolidMaterial';
import { SURFACE_OUTPUT } from '@/engine/view3d/material/surface.glsl';
import { createViewUniforms } from '@/engine/view3d/pipeline/ViewUniforms';
import type { SolidStage } from '@/engine/view3d/things/StoneField';
/** The classic view has no light that comes afterwards: a stone is lit while it is drawn. */
const LIT_OUTPUT = `
out vec4 outColor;
uniform vec3 uLit;
const vec3 SUN = vec3(${SUN_DIRECTION.toArray().map((part) => part.toFixed(4)).join(', ')});
void writeSurface(vec3 color, vec3 normal, float gloss, float glow, int id) {
    float sun = max(0.0, dot(normal, SUN));
    outColor = vec4(min(vec3(1.0), color * uLit * (0.46 + 0.1 * normal.y + 0.62 * sun)), 1.0);
}
`;
/** A place for solid stones among the pictures of the classic view. */
export class ClassicStage implements SolidStage {
    readonly group = new Group();
    readonly uniforms = createViewUniforms();
    private readonly lit = { value: new Vector3(1, 1, 1) };
    constructor(root: Object3D) {
        root.add(this.group);
    }
    /** Has a material draw what one sees at once. */
    readonly finish = ({ surface }: SolidMaterial): void => {
        surface.fragmentShader = surface.fragmentShader.replace(SURFACE_OUTPUT, LIT_OUTPUT);
        surface.uniforms = { ...surface.uniforms, uLit: this.lit };
    };
    /** @param tint Light of the map where the stones are, as the light grid has it: 128 is neutral */
    shine(tint: number): void {
        this.lit.value.set(tint & 255, (tint >> 8) & 255, (tint >> 16) & 255).divideScalar(128);
    }
    dispose(): void {
        this.group.removeFromParent();
    }
}
