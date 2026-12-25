import * as THREE from "three";
import { Coords } from "@/game/Coords";
import { Surface } from "../../core/GroundModel";
import { PIXEL_RISE } from "../../core/SpriteBatch";
import type { ViewWindow } from "../../core/ViewWindow";
import { NOISE_TEXEL } from "../../terrain/terrainNoise";
import { PART_CELLS, PART_COLUMNS } from "../../terrain/TileParts";
import { Face } from "../GroundTiles";
import { RIM_COLUMNS } from "../HillRims";
import { BARE, PIT_DEPTH, PUDDLE_BLOCK, PUDDLE_BLOCKS, PUDDLE_CELL_HEIGHT, PUDDLE_CELL_WIDTH, PUDDLE_CELLS, PUDDLE_STEPS, UNTOUCHED } from "../PuddleMap";
import { HEIGHT_RANGE } from "../TileMap";
import { BAYER, MAP_PIXELS, MAP_PLACES, QuadLayer, type LayerOptions } from "./WeatherLayer";
const TILE_WIDTH = Coords.ISO_TILE_SIZE * 2;
const ROW_HEIGHT = Coords.ISO_TILE_SIZE / 2;
/** Pixels towards the viewer: the pictures of the map tiles stand upright, on the back of a hill they reach in front of the ground. */
const NEARER = 3.4;
/** The same below the flat pictures that belong to buildings. */
const BELOW_YARDS = -0.12;
/** Pixels over the edge of a hill that the pictures of its tiles may reach. */
const RIM = 1.3;
const TILE_NOISE = Coords.LEPTONS_PER_TILE / NOISE_TEXEL / 256;
/** Pixels of the 3D view's patterns for one of the classic view's. */
const FINER = 2;
const VERTEX_SHADER = `
uniform vec4 uGrid;
uniform int uSurfaces;
uniform highp sampler2D uCorners;
uniform highp sampler2D uFaces;
uniform highp sampler2D uPartNumbers;
uniform highp sampler2D uRims;
uniform vec2 uRimRange;
in vec2 corner;
out vec2 vMap;
out vec2 vPlace;
out float vOver;
flat out ivec2 vTile;
flat out vec3 vLight;
flat out int vCode;
flat out int vMask;
${MAP_PIXELS}
${MAP_PLACES}
#ifdef ONLY_WET
uniform highp sampler2D uWetBlocks;
/** Whether no puddle reaches into the tile, as the 3D view sees it. */
bool isDry(ivec2 tile) {
    vec2 middle = vec2(tile) + 0.5;
    ivec2 block = ivec2(floor(vec2(middle.x - middle.y, (middle.x + middle.y) * 0.5) * ${Coords.ISO_TILE_SIZE}.0 / vec2(${PUDDLE_CELL_WIDTH * PUDDLE_BLOCK}.0, ${PUDDLE_CELL_HEIGHT * PUDDLE_BLOCK}.0)));
    return uSolid > 0.5 && texelFetch(uWetBlocks, block & ${PUDDLE_BLOCKS - 1}, 0).r == 0.0;
}
#endif
void main() {
    // First the tiles in the view, then the edges of its hills.
    bool isRim = gl_InstanceID >= int(uGrid.w);
    vec2 within = vec2(corner.x, 1.0 - corner.y);
    if (isRim && uSolid > 0.5) {
        // There are no pictures of tiles that could reach over the edge.
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
    if (isRim) {
        int rim = gl_InstanceID - int(uGrid.w) + int(uRimRange.x);
        ivec4 edge = ivec4(texelFetch(uRims, ivec2(rim % ${RIM_COLUMNS}, rim / ${RIM_COLUMNS}), 0) * 255.0 + 0.5);
        vTile = edge.xy + ivec2(edge.z & 3, edge.z >> 2) * 256;
        within = edge.w == 0 ? vec2(0.0, corner.x) : vec2(corner.x, 0.0);
    }
    else {
        float id = float(gl_InstanceID);
        float row = uGrid.y + floor(id / uGrid.z);
        float column = (uGrid.x + mod(id, uGrid.z)) * 2.0 + mod(row, 2.0);
        vTile = ivec2(floor(vec2(row + column, row - column) * 0.5 + 0.25));
    }
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (vTile.x < 0 || vTile.y < 0 || vTile.x >= int(uTileCount.x) || vTile.y >= int(uTileCount.y)) {
        return;
    }
#ifdef ONLY_WET
    if (isDry(vTile)) {
        return;
    }
#endif
    vec4 face = texelFetch(uFaces, vTile, 0);
    vCode = int(face.a * 255.0 + 0.5);
    ivec2 number = ivec2(texelFetch(uPartNumbers, vTile, 0).rg * 255.0 + 0.5);
    vMask = number.x + number.y * 256 - 1;
    if ((vCode & ${Face.Missing}) != 0 || (vMask < 0 && ((uSurfaces >> (vCode & 7)) & 1) == 0)) {
        return;
    }
    vLight = face.rgb * 1.99;
    vec4 heights = texelFetch(uCorners, vTile, 0) * ${HEIGHT_RANGE.toFixed(2)};
    float height = within.y > 0.5 ? (within.x < 0.5 ? heights.r : heights.a) : (within.x < 0.5 ? heights.g : heights.b);
    vPlace = vec2(vTile) + within;
    vec2 at = fromTile(vPlace);
    float nearer = (vCode & ${Face.Yard}) != 0 ? ${BELOW_YARDS} : ${NEARER};
    vOver = isRim ? corner.y * (${RIM} + 0.5 / uPixel) : 0.0;
    gl_Position = vec4(toClip(lift(at, height) - vec2(0.0, vOver)), toDepth(at, height, nearer), 1.0);
    vMap = toMapPixels(gl_Position.xy);
}`;
/**
 * What every layer on the ground needs to know, call \`locate()\` first. Then \`pixel\` is the pixel of
 * the map picture, y down, \`tile\` the place on the ground in tiles, \`surface\` what lies there,
 * \`isBare\` whether shells and tracks have dug it up, \`isPit\` whether one looks into a crater,
 * \`puddle\` the depth of the water that is seen, in world units, and \`shore\` how near a pool in a crater is: 1 at its edge, more in it.
 *
 * The pixels of the 3D view are finer, and they lie on the ground as the classic view sees it: whoever walks around it
 * sees the same drops, stones and cracks at the same places from the other side. Nothing may depend on where the camera is.
 */
const GROUND = `
uniform highp sampler2D uParts;
uniform sampler2D uNoise;
uniform sampler2D uGrain;
uniform sampler2D uPuddles;
uniform int uSurfaces;
uniform vec4 uOrigin;
uniform float uPixel;
uniform float uSolid;
uniform vec4 uToTiles;
uniform float uRise;
in vec2 vMap;
in vec2 vPlace;
in float vOver;
flat in ivec2 vTile;
flat in vec3 vLight;
flat in int vCode;
flat in int vMask;
out vec4 fragColor;
vec2 pixel;
vec2 tile;
int surface;
bool isBare;
bool isPit;
float puddle;
float shore;
${BAYER}
float hash(ivec3 p) {
    uint n = uint(p.x) * 73856093u ^ uint(p.y) * 19349663u ^ uint(p.z) * 83492791u;
    n = (n ^ (n >> 13u)) * 1274126177u;
    return float((n >> 8u) & 0xffffu) / 65535.0;
}
/** Whether there is nothing any more of the picture of the tile, which does not stand on whole pixels of the screen. */
bool isOverRim() {
    vec2 slip = vec2(uOrigin.z - uOrigin.x, uOrigin.y - uOrigin.w) / uPixel;
    vec2 shift = (floor(vMap + slip) + 0.5 - vMap) * uPixel;
    return vOver + dFdx(vOver) * shift.x - dFdy(vOver) * shift.y > 0.6;
}
/** Place in the table of puddles, in cells. */
vec2 toCells(vec2 place) {
    return vec2(place.x - place.y, (place.x + place.y) * 0.5) * ${Coords.ISO_TILE_SIZE}.0 / vec2(${PUDDLE_CELL_WIDTH}.0, ${PUDDLE_CELL_HEIGHT}.0);
}
/** Water, and how the ground is dug up. */
vec2 dugAt(vec2 place) {
    return textureLod(uPuddles, toCells(place) / ${PUDDLE_CELLS}.0, 0.0).rg * 255.0;
}
/** Whether one of the cells that are mixed at a place belongs to a pit. */
bool isByPit(vec2 place) {
    ivec2 cell = ivec2(floor(toCells(place) - 0.5));
    for (int i = 0; i < 4; i++) {
        if (texelFetch(uPuddles, (cell + ivec2(i & 1, i >> 1)) & ${PUDDLE_CELLS - 1}, 0).g * 255.0 < ${BARE - PIT_DEPTH}.0) {
            return true;
        }
    }
    return false;
}
/** Pixels of the pattern for a pixel of the classic view. */
float fineness() {
    return uSolid > 0.5 ? ${FINER}.0 : 1.0;
}
void locate() {
    pixel = floor(vMap);
    tile = vPlace;
    if (uSolid < 0.5) {
        vec2 shift = (pixel + 0.5 - vMap) * uPixel;
        tile += dFdx(vPlace) * shift.x - dFdy(vPlace) * shift.y;
    }
    tile = clamp(tile, vec2(vTile) + 0.002, vec2(vTile) + 0.998);
    vec2 dug = dugAt(tile);
    isPit = dug.g < ${BARE - PIT_DEPTH}.0;
    if (uSolid > 0.5) {
        // This sheet lies on a pit like a lid. What is seen there is further down the line of sight.
        for (int i = 0; i < 4 && isPit; i++) {
            tile = vPlace + uToTiles.yw * uRise * min(0.0, dug.g - ${BARE}.0) / ${PIXEL_RISE.toFixed(5)};
            dug = dugAt(tile);
        }
        pixel = floor(vec2(tile.x - tile.y, (tile.x + tile.y) * 0.5) * ${Coords.ISO_TILE_SIZE * FINER}.0);
    }
    surface = vCode & 7;
    if (vMask >= 0) {
        ivec2 part = ivec2(fract(tile) * ${PART_CELLS}.0) + ivec2(vMask % ${PART_COLUMNS}, vMask / ${PART_COLUMNS}) * ${PART_CELLS};
        surface = int(texelFetch(uParts, part, 0).r * 255.0 + 0.5);
    }
    isBare = dug.g < ${(BARE + 0.25 * (UNTOUCHED - BARE)).toFixed(1)};
    // The table is mixed between a deep pool and its dry bank. The edge runs halfway between the two cells.
    shore = dug.r > 0.0 && (isPit || isByPit(tile)) ? dug.r / 100.0 : 0.0;
    puddle = shore > 0.0 && shore < 1.0 ? 0.0 : dug.r / ${PUDDLE_STEPS}.0;
    surface = surface == ${Surface.Grass} && isBare ? ${Surface.Soil} : surface;
    if (((uSurfaces >> surface) & 1) == 0 || (uSolid < 0.5 && isOverRim())) {
        discard;
    }
}
/** The place seen from straight above in pixels, for broad patterns. */
vec2 level() {
    return vec2(tile.x - tile.y, tile.x + tile.y) * ${Coords.ISO_TILE_SIZE}.0;
}
/** 0 in the deepest hollow of the ground, 1 on top of its bumps. */
float hollow() {
    return 0.62 * textureLod(uGrain, tile * ${TILE_NOISE.toFixed(6)}, 0.0).r + 0.38 * textureLod(uGrain, (tile * ${(256 / 11.3).toFixed(4)} + vec2(71.0, 23.0)) / 256.0, 0.0).r;
}
/** Single grains, another number for every pixel. */
float grain() {
    return texelFetch(uGrain, ivec2(pixel) & 255, 0).a;
}
void lay(vec3 color, float cover) {
    fragColor = vec4(color * cover, 1.0 - cover);
}`;
export interface GroundLayerOptions extends Omit<LayerOptions, "vertexShader"> {
    /** Where the layer is drawn. */
    surfaces: readonly Surface[];
    /** In the 3D view there is nothing of it but on puddles. */
    isOnlyWet?: boolean;
}
/** Something that lies on the ground: one quad per tile of the wanted kinds, below everything that stands on it. */
export class GroundLayer extends QuadLayer {
    constructor(private view: ViewWindow, private highest: number, { surfaces, isOnlyWet, ...options }: GroundLayerOptions) {
        super({
            ...options,
            defines: { ...options.defines, ...isOnlyWet && { ONLY_WET: "" } },
            vertexShader: VERTEX_SHADER,
            fragmentShader: GROUND + options.fragmentShader,
            uniforms: {
                ...options.uniforms,
                uGrid: { value: new THREE.Vector4() },
                uSurfaces: { value: surfaces.reduce((mask, surface) => mask | (1 << surface), 0) },
            },
        });
    }
    protected cover(isShown: boolean): void {
        if (!isShown) {
            this.show(0);
            return;
        }
        const { highest } = this, view = this.view.classicBox;
        const left = Math.floor((view.centerX - view.halfWidth) / TILE_WIDTH);
        const right = Math.ceil((view.centerX + view.halfWidth) / TILE_WIDTH + 0.5);
        const top = Math.floor((view.centerY - view.halfHeight) / ROW_HEIGHT) - 1;
        const bottom = Math.ceil((view.centerY + view.halfHeight + highest) / ROW_HEIGHT);
        const count = (right - left) * (bottom - top);
        this.uniforms.uGrid.value.set(left, top, right - left, count);
        this.show(count + this.uniforms.uRimRange.value.y);
    }
}
