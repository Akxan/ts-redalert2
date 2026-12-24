import * as THREE from "three";
import type { Palette } from "@/data/Palette";
import { PictureMapPainter } from "./PictureMap";
import { readPalette } from "./SurfaceKind";
import type { IndexedPicture } from "./SurfaceReader";
import { weathering } from "./weathering";
/** Tells the shader that there is no map. */
export const NOWHERE = -1e6;
/** Has no map either, because stains would not follow the movement. The brightness of the picture has to do. */
const MOVING = -2e6;
const painter = new PictureMapPainter();
interface PicturePlace {
    /** Where the picture is in the texture with the palette indices */
    readonly textureArea: { readonly x: number; readonly y: number };
    /** Where the object's anchor sees its left upper corner */
    readonly offset: { readonly x: number; readonly y: number };
}
/**
 * Adds the way from a pixel of the picture to its place in the wear atlas, and to its place in the pattern. That one
 * is the same for all pictures of an object, so that stains go on from a wall to the machine in front of it.
 * @param image Plants have none, they never rust
 * @param isRoad It shows a piece of a bridge
 */
export function setWearPlace(geometry: THREE.BufferGeometry, { textureArea, offset }: PicturePlace, image: IndexedPicture | undefined, palette: Palette, isRoad: boolean = false): void {
    const x = Math.floor(offset.x), y = Math.floor(offset.y);
    const place = image && weathering.atlas.place(image, image.width, image.height, (target, targetWidth, left, top) =>
        painter.paint(image, readPalette(palette), target, targetWidth, left, top, x, y, isRoad));
    const way = place
        ? [place.x - textureArea.x, place.y - textureArea.y, x - textureArea.x, y - textureArea.y]
        : [NOWHERE, NOWHERE, 0, 0];
    setWay(geometry, way);
}
export function setMovingWearPlace(geometry: THREE.BufferGeometry): void {
    setWay(geometry, [MOVING, MOVING, 0, 0]);
}
function setWay(geometry: THREE.BufferGeometry, way: readonly number[]): void {
    const vertices = geometry.getAttribute("position").count;
    const values = new Float32Array(vertices * way.length);
    for (let i = 0; i < values.length; i++) {
        values[i] = way[i % way.length];
    }
    geometry.setAttribute("wearPlace", new THREE.BufferAttribute(values, way.length));
}
