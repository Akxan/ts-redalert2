import * as THREE from 'three';
/** What the light of the battlefield is like right now. All colours as factors on the colours of the screen. */
export class LightState {
    /** On faces turned to the sun. */
    readonly sun = new THREE.Vector3(1.12, 1.07, 0.96);
    /** In shadow: bluish, brighter from above. */
    readonly shade = new THREE.Vector3(0.5, 0.52, 0.72);
    /** Added to upright faces in shadow by the sky. */
    sky = 0.07;
    /** Tint of the map and the time of day. */
    readonly tint = new THREE.Vector3(1, 1, 1);
    /** 0 = clear sky with hard shadows, 1 = grey sky without any. */
    overcast = 0;
    /** What a storm of the match takes of the light, on top of the weather: 0..1. */
    gloom = 0;
    /** Lightning, explosions of nuclear size: 0..1. */
    flash = 0;
}
