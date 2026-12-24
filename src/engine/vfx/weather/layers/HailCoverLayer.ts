import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { landCovers } from "../../terrain/paint/LandCovers";
import { Face } from "../GroundTiles";
import { GroundLayer } from "./GroundLayer";
import type { Uniforms } from "./WeatherLayer";
const FRAGMENT_SHADER = `
uniform highp sampler2D uFaces;
uniform float uHail;
/** How well stones stay on soil, in grass, on roads, rock, sand and snow. */
const float KEEPS[7] = float[7](0.8, 1.0, 0.42, 0.4, 0.8, 0.5, 0.0);
bool isBuilt(ivec2 at) {
    return (int(texelFetch(uFaces, at, 0).a * 255.0 + 0.5) & ${Face.Built}) != 0;
}
void main() {
    locate();
    // They roll together in the hollows, between these only some lie about.
    float low = 1.0 - hollow();
    float share = 0.05 + 1.15 * smoothstep(0.46, 0.74, low);
    if ((vCode & ${Face.Sheltered}) != 0) {
        // They roll off the roof and come to rest in front of the wall.
        vec2 within = fract(tile);
        float wall = 1.0;
        wall = isBuilt(vTile + ivec2(-1, 0)) ? min(wall, within.x) : wall;
        wall = isBuilt(vTile + ivec2(0, -1)) ? min(wall, within.y) : wall;
        wall = isBuilt(vTile + ivec2(1, 0)) ? min(wall, 1.0 - within.x) : wall;
        wall = isBuilt(vTile + ivec2(0, 1)) ? min(wall, 1.0 - within.y) : wall;
        share += (0.1 + 1.1 * smoothstep(0.34, 0.66, low)) * (1.0 - smoothstep(0.0, 0.46, wall + (grain() - 0.5) * 0.16));
    }
    // Down the wall of a crater they roll to its bottom, and most of them melt in its water.
    share = isPit ? (puddle > 0.0 ? 0.14 : 0.62) : share;
    share *= uHail * KEEPS[min(surface, 6)];
    // Rows that are shifted against each other, so that the stones form no grid.
    float row = floor(pixel.y / 3.0);
    vec2 place = vec2(pixel.x + floor(hash(ivec3(int(row), 8, 0)) * 4.0), pixel.y);
    ivec2 cell = ivec2(floor(place.x / 4.0), row);
    vec2 spot = floor(vec2(hash(ivec3(cell, 6)), hash(ivec3(cell, 7))) * vec2(2.99, 1.99));
    vec2 at = place - vec2(cell) * vec2(4.0, 3.0) - spot;
    float chance = hash(ivec3(cell, 5));
    bool isBig = chance < share * 0.75;
    if (isBig && at.x >= 0.0 && at.x < 2.0 && at.y >= 0.0 && at.y < 2.0) {
        float light = at.y < 0.5 ? (at.x < 0.5 ? 1.0 : 0.93) : (at.x < 0.5 ? 0.84 : 0.66);
        light *= 0.8 + 0.2 * fract(chance * 531.0);
        lay(mix(vec3(0.5, 0.6, 0.72), vec3(1.0), light * light) * vLight, 1.0);
        return;
    }
    float small = hash(ivec3(pixel, 9));
    if (small < share * 0.3) {
        lay(vec3(0.9, 0.95, 0.98) * vLight, 0.92);
    }
    else if (isBig && at.y == 2.0 && at.x > -0.5 && at.x < 2.5) {
        lay(vec3(0.02, 0.04, 0.06), 0.34);
    }
    else if (share > 0.62) {
        // So many that the ground between them is hardly seen.
        lay(vec3(0.68, 0.77, 0.84) * vLight, min(0.62, (share - 0.62) * 1.6));
    }
    else {
        discard;
    }
}`;
/** Hailstones that have come to rest, thick in hollows, in the grass and along walls. The land of the 3D view draws them itself. */
export class HailCoverLayer extends GroundLayer {
    constructor(view: ViewWindow, highest: number, shared: Uniforms, renderOrder: number) {
        super(view, highest, {
            surfaces: [Surface.Soil, Surface.Grass, Surface.Hard, Surface.Rock, Surface.Sand, Surface.Snow],
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, uHail: { value: 0 } },
            renderOrder,
        });
    }
    /** @param amount 0 to 1 */
    update(amount: number): void {
        landCovers.hail = this.uniforms.uHail.value = amount;
        this.cover(amount > 0.01 && !viewFrame.isSolid);
    }
}
