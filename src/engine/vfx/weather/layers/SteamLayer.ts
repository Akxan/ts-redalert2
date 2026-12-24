import { AIR_SHADER, airShade } from "../../air/airShader";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import { Surface } from "../../core/GroundModel";
import { viewFrame } from "../../core/ViewFrame";
import type { ViewWindow } from "../../core/ViewWindow";
import { Face } from "../GroundTiles";
import { HEIGHT_RANGE } from "../TileMap";
import { CELLS, CellTable } from "./CellTable";
import { MAP_PIXELS, MAP_PLACES, QuadLayer, type Uniforms } from "./WeatherLayer";
/** Seconds a wisp lives. */
const PERIOD = 4.6;
const CYCLES = 512;
/** Places a wisp looks at to find a road. */
const TRIES = 4;
/** Pixels of the quad around a wisp. */
const WIDTH = 46;
const HEIGHT = 58;
/** Tiles along the edge of a cell. */
const CELL = 4;
/** The 3D view: height in world units at which a wisp feels the air, seconds it follows it, pixels it leans at most, and speeds at which it is torn. */
const FEELS = 90;
const FOLLOWS = 0.35;
const MOST_LEAN = 34;
const TORN = [260, 760] as const;
const VERTEX_SHADER = `
uniform float uTime;
uniform float uLean;
uniform highp sampler2D uFaces;
in vec2 corner;
out vec2 vAt;
/** Age from 0 to 1, a number for each. */
flat out vec2 vWisp;
/** Pixels that its top hangs over to the side, and how much the air has left of it. */
flat out vec2 vBlown;
${MAP_PIXELS}
${MAP_PLACES}
${CELLS}
${AIR_SHADER}
uvec3 scatter(uvec3 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
    return v;
}
void main() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (!enterCell(gl_InstanceID)) {
        return;
    }
    float clock = uTime + float(scatter(uvec3(own, 5u, 37u)).x >> 12u) / 1048576.0;
    uvec3 dice = uvec3(own, uint(mod(floor(clock), ${CYCLES}.0)), 41u);
    for (int i = 0; i < ${TRIES}; i++) {
        dice = scatter(dice);
        vec3 chance = vec3(dice >> 12u) / 1048576.0;
        vec2 place = cell.xy + chance.xy * uCrowd.z;
        vec2 at = fromTile(place);
        ivec2 tile = ivec2(floor(place));
        if (tile.x < 0 || tile.y < 0 || tile.x >= int(uTileCount.x) || tile.y >= int(uTileCount.y) ||
            (int(texelFetch(uFaces, tile, 0).a * 255.0 + 0.5) & ${7 | Face.Built | Face.Missing}) != ${Surface.Hard}) {
            continue;
        }
        float height = texelFetch(uTiles, tile, 0).a * ${HEIGHT_RANGE.toFixed(1)};
        vAt = vec2(corner.x - 0.5, corner.y) * vec2(${WIDTH}.0, ${HEIGHT}.0);
        vWisp = vec2(fract(clock), chance.z);
        vBlown = vec2(uLean, 1.0);
        if (uSolid > 0.5) {
            // It goes with the wind of its place, below a rotor and in the front of an explosion nothing is left of it.
            vec2 ground = place * 256.0, air = airAround(vec3(ground.x, height * ${PIXEL_RISE.toFixed(5)} + ${FEELS}.0, ground.y)).xz;
            vec2 wind = air + (uAirStep > 0.0 ? windOver(ground, ${FEELS}.0) : vec2(0.0));
            vBlown.x = clamp((fromTile(place + wind * ${(FOLLOWS / 256).toFixed(6)}) - at).x, -${MOST_LEAN}.0, ${MOST_LEAN}.0);
            vBlown.y = 1.0 - smoothstep(${TORN[0]}.0, ${TORN[1]}.0, length(wind));
        }
        gl_Position = vec4(toClip(toGrid(lift(at, height)) + vec2(vAt.x, -vAt.y)), toDepth(at, height, 5.0), 1.0);
        return;
    }
}`;
const FRAGMENT_SHADER = `
uniform sampler2D uNoise;
uniform vec3 uLight;
uniform float uTime;
uniform float uCover;
uniform float uSolid;
in vec2 vAt;
flat in vec2 vWisp;
flat in vec2 vBlown;
out vec4 fragColor;
void main() {
    vec2 at = uSolid > 0.5 ? vAt : floor(vAt) + 0.5;
    float up = at.y / ${HEIGHT}.0;
    float seconds = uTime * ${PERIOD.toFixed(1)};
    float curl = sin(at.y * 0.13 - seconds * 1.9 + vWisp.y * 40.0) * 5.0 + sin(at.y * 0.31 - seconds * 2.7 + vWisp.y * 90.0) * 1.8;
    float across = (at.x - curl * up - vBlown.x * up * up) / (3.0 + 9.0 * up);
    // It leaves the road, grows upwards and comes apart.
    float head = smoothstep(0.0, 0.22, vWisp.x * 1.5 - up);
    float foot = smoothstep(-0.25, 0.1, up - (vWisp.x - 0.45) * 1.4);
    float smoke = textureLod(uNoise, vec2(at.x / 110.0 + vWisp.y * 7.0, (at.y - seconds * 19.0) / 150.0 + vWisp.y * 3.0), 0.0).r;
    float thick = vBlown.y * (1.0 - across * across) * (0.35 + 0.9 * smoke) * (1.0 - up * 0.75) * head * foot * smoothstep(1.0, 0.7, vWisp.x);
    if (thick < 0.16) {
        discard;
    }
    float cover = (uSolid > 0.5 ? 0.38 * smoothstep(0.16, 0.7, thick) : thick > 0.52 ? 0.36 : thick > 0.32 ? 0.24 : 0.12) * uCover;
    fragColor = vec4(vec3(0.95, 0.97, 0.98) * uLight * cover, 1.0 - cover);
}`;
/** Steam that curls up from warm wet roads. */
export class SteamLayer extends QuadLayer {
    private cells: CellTable;
    private time = 0;
    constructor(private view: ViewWindow, private highest: number, shared: Uniforms, renderOrder: number) {
        const cells = new CellTable(shared.uTileCount, CELL);
        super({
            vertexShader: VERTEX_SHADER,
            fragmentShader: FRAGMENT_SHADER,
            uniforms: { ...shared, ...cells.uniforms, uTime: { value: 0 }, uLean: { value: 0 }, uCover: { value: 0 }, ...airShade.use() },
            renderOrder,
        });
        this.cells = cells;
    }
    /**
     * @param wisps Number of wisps for a million pixels of road
     * @param cover 0 to 1
     * @param lean Pixels the wind moves the top of a wisp to the side
     */
    update(seconds: number, wisps: number, cover: number, lean: number): void {
        const { view, uniforms, cells } = this;
        this.time = (this.time + seconds / PERIOD) % CYCLES;
        if (cover <= 0.02 || wisps <= 0) {
            this.show(0);
            return;
        }
        uniforms.uTime.value = this.time;
        uniforms.uLean.value = lean;
        uniforms.uCover.value = cover;
        cells.begin();
        cells.add({
            left: view.centerX - view.halfWidth - WIDTH,
            right: view.centerX + view.halfWidth + WIDTH,
            top: view.centerY - view.halfHeight - HEIGHT,
            bottom: view.centerY + view.halfHeight + HEIGHT + this.highest * viewFrame.uniforms.uRise.value,
        });
        this.show(cells.end(wisps));
    }
    dispose(): void {
        super.dispose();
        this.cells.dispose();
    }
}
