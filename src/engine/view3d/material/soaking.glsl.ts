import { RAMP_START } from '../model/MasterPalette';
import { SURFACE_NUMBER } from './surfacePicture';
const { tread, canvas, rubber, glass, cloth, leather, skin, fur, plate, cast, sheet } = SURFACE_NUMBER;
/** Stands for the surface of whatever is below a layer of mud. */
const EARTH = 31;
/**
 * Earth and water on a surface, by what it is made of. Needs `lumps`, `toneOf` and `uPixel3`.
 * own    place on the part it belongs to, for patterns
 * height above the lowest point of the thing
 * order  15 = the weather gets there first
 */
export const SOAKING = `
/** Mud up to a height, splashes above that. Wet it is dark and shines, dry it is a pale crust that crumbles. Returns what the surface is now. */
int soil(inout vec3 color, inout float gloss, inout float glow, float much, float wet, float bright, float height, float order, vec3 own, int fabric) {
    if (height > much * 84.0 + 18.0) {
        return fabric;
    }
    float fine = lumps(own / 5.0 + 23.0), damp = smoothstep(0.04, 0.4, wet);
    float mud = much * 46.0 - height + (lumps(own / 14.0) * 0.6 + fine * 0.4 - 0.5) * (22.0 + 16.0 * max(much - 1.0, 0.0)) + (order - 8.0) * 0.8;
    // Dry crusts come off in flakes.
    mud -= (1.0 - damp) * smoothstep(0.5, 0.8, lumps(own / 4.0 + 71.0)) * 13.0;
    float flung = min((much * 84.0 - height) * 0.012, 0.3), drops = lumps(own / 3.4 + 57.0) * 0.72 + lumps(own / 1.8 + 5.0) * 0.28;
    mud = drops > 1.0 - flung ? max(mud, 10.0) : mud;
    if (mud <= 0.0) {
        return fabric;
    }
    vec3 pale = mix(toneOf(${RAMP_START.wood}, 4.2 + bright * 1.6 + fine), toneOf(${RAMP_START.sand}, 2.6 + bright * 1.8 + fine), 0.55);
    vec3 earth = mix(pale, toneOf(${RAMP_START.wood}, 2.4 + bright * 1.6), damp);
    color = mix(color, earth, smoothstep(0.0, 9.0, mud) * 0.62 + (mud > 9.0 ? 0.36 : 0.0));
    gloss *= 0.2;
    glow *= mud > 9.0 ? 0.1 : 1.0;
    return mud > 5.0 ? ${EARTH} : fabric;
}
/**
 * Water: cloth and fur soak it up and turn dark, paint and glass let it bead, run and shine, skin, leather and rubber do a little of
 * both, and everything else darkens evenly. White stays light even when it is soaked. It comes in patches that grow together and
 * dries in patches.
 */
void soak(inout vec3 color, inout float gloss, float wet, int kind, int fabric, vec3 normal, vec3 own, float glow) {
    float pale = smoothstep(0.42, 0.85, dot(color, vec3(0.3, 0.59, 0.11)));
    bool isUp = normal.y > 0.5, isSoft = fabric == ${leather} || fabric == ${rubber} || fabric == ${tread} || fabric == ${EARTH};
    if (fabric == ${cloth} || fabric == ${canvas} || fabric == ${fur}) {
        float full = smoothstep(0.0, 0.5, wet * 1.5 - lumps(own / 9.0 + 13.0) * 0.5);
        // Fur hangs down in strands.
        float strands = fabric == ${fur} ? (lumps(vec3(own.x / 2.2, own.y / 11.0, own.z / 2.2)) - 0.4) * 0.34 : 0.0;
        color *= mix(vec3(1.0), mix(vec3(0.47, 0.49, 0.54), vec3(0.73, 0.74, 0.77), pale) + strands, full * (1.0 - glow));
        gloss = max(gloss, full * (fabric == ${fur} ? 0.42 : 0.2));
        return;
    }
    if (!isSoft && (kind == 1 || kind == 5 || fabric == ${glass} || fabric == ${plate} || fabric == ${cast} || fabric == ${sheet})) {
        float film = smoothstep(0.0, 0.5, wet * 1.5 - lumps(own / 17.0 + 7.0) * 0.5), near = smoothstep(2.5, 1.4, uPixel3.x);
        float runs = isUp ? 0.0 : smoothstep(0.52, 0.74, lumps(vec3(own.x / 3.4, own.y / 52.0, own.z / 3.4) + 19.0));
        color *= mix(vec3(1.0), mix(vec3(0.72, 0.75, 0.81), vec3(0.85, 0.87, 0.91), pale) * (1.0 - 0.2 * runs), film * (1.0 - glow));
        gloss = max(gloss, film * (isUp ? 0.95 : 0.6 + 0.35 * runs));
        if (near > 0.0) {
            // Drops stand on the paint, each of them a small lens.
            color += smoothstep(0.7, 0.86, lumps(own * 0.36 + 43.0)) * film * near * vec3(0.10, 0.11, 0.13) * (1.0 - glow);
        }
        return;
    }
    bool isSkin = fabric == ${skin};
    color *= mix(vec3(1.0), isSkin ? vec3(0.85, 0.86, 0.88) : isSoft ? vec3(0.62, 0.64, 0.69) : mix(vec3(0.66, 0.69, 0.76), vec3(0.79, 0.81, 0.86), pale), wet * (1.0 - glow));
    gloss = max(gloss, wet * (isSkin ? 0.62 : isSoft ? 0.55 : isUp ? 0.9 : 0.5));
}
`;
