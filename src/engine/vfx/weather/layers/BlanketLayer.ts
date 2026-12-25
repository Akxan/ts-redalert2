import * as THREE from "three";
import { Coords } from "@/game/Coords";
import type { ViewWindow } from "../../core/ViewWindow";
import { HEIGHT_RANGE } from "../TileMap";
import { MAP_PIXELS, MAP_PLACES, QuadLayer, type LayerOptions } from "./WeatherLayer";
const TILE_WIDTH = Coords.ISO_TILE_SIZE * 2;
/** Every second row of tiles is shifted by half a tile and reaches halfway into the next one. */
const ROW_HEIGHT = Coords.ISO_TILE_SIZE / 2;
/**
 * A surface some pixels above the terrain that covers the view. The depth test hides it
 * behind everything that sticks out of it: units stand in fog up to their shoulders.
 * It has one quad per tile, split like the tile itself, or hilltops would cut through it.
 * A thick blanket is drawn in slices, so that things fade into it instead of being cut off.
 * Tiles over which there is nothing of it are left out if `isBare` knows them.
 * The fragment shader gets `vMap`, `vTile` and `vGather`, how much fog collects here.
 */
export class BlanketLayer extends QuadLayer {
    private from: number;
    private to: number;
    /** @param rise Pixels above the ground, from the bottom to the top of a thick blanket */
    constructor(private view: ViewWindow, private highest: number, rise: number | readonly [from: number, to: number],
        { isBare, ...options }: Omit<LayerOptions, "vertexShader"> & {
            /** GLSL for the vertex shader, with the function `bool isBare(ivec2 tile)`. */
            isBare?: string;
        }) {
        const [from, to] = typeof rise === "number" ? [rise, rise] : rise;
        super({
            ...options,
            uniforms: { ...options.uniforms, uGrid: { value: new THREE.Vector4() }, uSlices: { value: 1 } },
            vertexShader: `
uniform vec4 uGrid;
uniform float uSlices;
in vec2 corner;
out vec2 vMap;
out vec2 vTile;
out float vGather;
${MAP_PIXELS}
${MAP_PLACES}
${isBare ?? ""}
void main() {
    float slice = floor(float(gl_InstanceID) / uGrid.w);
    float id = float(gl_InstanceID) - slice * uGrid.w;
    float rise = mix(${from.toFixed(1)}, ${to.toFixed(1)}, (slice + 0.5) / uSlices);
    float row = uGrid.y + floor(id / uGrid.z);
    float column = (uGrid.x + mod(id, uGrid.z)) * 2.0 + mod(row, 2.0);
    vec2 first = vec2(row + column, row - column) * 0.5;
${isBare ? `    if (isBare(ivec2(floor(first + 0.25)))) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }
` : ""}    vTile = first + vec2(corner.x, 1.0 - corner.y);
    vec4 map = textureLod(uTiles, vTile / uTileCount, 0.0);
    float height = map.a * ${HEIGHT_RANGE.toFixed(1)} + rise;
    vec2 at = fromTile(vTile);
    gl_Position = vec4(toClip(lift(at, height)), toDepth(at, height, 0.0), 1.0);
    vMap = toMapPixels(gl_Position.xy);
    vGather = map.b;
}`,
        });
        this.from = from;
        this.to = to;
    }
    protected cover(isShown: boolean, slices: number = 1): void {
        if (!isShown) {
            this.show(0);
            return;
        }
        const { from, to, highest } = this, view = this.view.classicBox;
        const left = Math.floor((view.centerX - view.halfWidth) / TILE_WIDTH);
        const right = Math.ceil((view.centerX + view.halfWidth) / TILE_WIDTH + 0.5);
        const top = Math.floor((view.centerY - view.halfHeight + from) / ROW_HEIGHT) - 1;
        const bottom = Math.ceil((view.centerY + view.halfHeight + to + highest) / ROW_HEIGHT);
        const count = (right - left) * (bottom - top);
        this.uniforms.uGrid.value.set(left, top, right - left, count);
        this.uniforms.uSlices.value = slices;
        this.show(count * slices);
    }
}
