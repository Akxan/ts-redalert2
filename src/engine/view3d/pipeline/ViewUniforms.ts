import * as THREE from 'three';
/** Values that all shaders of the 3D view share. A material takes the objects as they are, so that one change reaches all. */
export interface ViewUniforms {
    [name: string]: THREE.IUniform;
    /** Seconds, starts again at 2048. Stands still while the match is paused. */
    uTime: THREE.IUniform<number>;
    /** Direction on the ground (x, z), strength 0..1, gust 0..1. */
    uWind: THREE.IUniform<THREE.Vector4>;
    /** World units per art pixel along the screen and into the depth of the ground. */
    uPixel3: THREE.IUniform<THREE.Vector2>;
    /** Direction on the ground away from the camera. */
    uView: THREE.IUniform<THREE.Vector2>;
    /** Way on the ground that something of height 1 covers behind it. */
    uReach: THREE.IUniform<number>;
    /** Depth by which something of height 1 is nearer than the ground behind it. */
    uNearer: THREE.IUniform<number>;
    /** Snow cover, wetness, falling rain, falling snow, all 0..1. */
    uClimate: THREE.IUniform<THREE.Vector4>;
    /** Ice and sand on everything that has always stood there, 0..1. */
    uFrost: THREE.IUniform<THREE.Vector2>;
    /** What of the land is known from the last frame, and which part of the rest is painted now, see `LandPicture`. */
    uKnown: THREE.IUniform<THREE.Vector4>;
    uTurn: THREE.IUniform<THREE.Vector4>;
}
export function createViewUniforms(): ViewUniforms {
    return {
        uTime: { value: 0 },
        uWind: { value: new THREE.Vector4(1, 0, 0.3, 0) },
        uPixel3: { value: new THREE.Vector2(6.034, 12.068) },
        uView: { value: new THREE.Vector2(-Math.SQRT1_2, -Math.SQRT1_2) },
        uReach: { value: Math.sqrt(3) },
        uNearer: { value: 0 },
        uClimate: { value: new THREE.Vector4() },
        uFrost: { value: new THREE.Vector2() },
        uKnown: { value: new THREE.Vector4(1, 1, 0, 0) },
        uTurn: { value: new THREE.Vector4() },
    };
}
