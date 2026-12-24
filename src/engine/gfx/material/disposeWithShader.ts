import type { Material } from 'three';
/**
 * For materials that bring their own shader without being a `ShaderMaterial`.
 * The renderer lists them all the same, but takes only a `ShaderMaterial` off its list again. Any other one would stay for good, with its pictures.
 */
export function disposeWithShader(material: Material, dispose: () => void): void {
    const kind = material as { isShaderMaterial?: boolean };
    kind.isShaderMaterial = true;
    dispose.call(material);
    delete kind.isShaderMaterial;
}
