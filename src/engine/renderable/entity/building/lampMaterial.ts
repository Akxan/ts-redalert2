import * as THREE from "three";
/** Light on the ground around a building. @param isDark It takes light away instead */
export function createLampMaterial(map: THREE.Texture | null, isDark: boolean): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({
        map,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.CustomBlending,
        blendEquation: isDark ? THREE.ReverseSubtractEquation : THREE.AddEquation,
        blendSrc: THREE.DstColorFactor,
        blendDst: THREE.OneFactor,
    });
}
