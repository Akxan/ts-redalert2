import * as THREE from "three";
import type { Palette } from "@/data/Palette";
import type { Section } from "@/data/vxl/Section";
import { ModelMapPainter, modelMapSize } from "./ModelMap";
import { readPalette } from "./SurfaceKind";
import { weathering } from "./weathering";
import { NOWHERE } from "./picturePlace";
/** Uniforms for all that is drawn with the same geometry. */
interface ModelPlace {
    /** Corner of the map in the atlas, size of the model along y and z in voxels */
    readonly wearModelPlace: THREE.IUniform<THREE.Vector4>;
    /** Corner of the model, and voxels per unit */
    readonly wearModelOrigin: THREE.IUniform<THREE.Vector3>;
    readonly wearModelCells: THREE.IUniform<THREE.Vector3>;
}
const places = new WeakMap<THREE.BufferGeometry, ModelPlace>();
const painter = new ModelMapPainter();
export function modelPlaceOf(geometry: THREE.BufferGeometry): ModelPlace {
    let place = places.get(geometry);
    if (!place) {
        place = {
            wearModelPlace: { value: new THREE.Vector4(NOWHERE, NOWHERE, 0, 0) },
            wearModelOrigin: { value: new THREE.Vector3() },
            wearModelCells: { value: new THREE.Vector3() },
        };
        places.set(geometry, place);
    }
    return place;
}
/** Gives the geometry of a model a wear map. */
export function placeModel(geometry: THREE.BufferGeometry, section: Section, palette: Palette, hasEngine: boolean): void {
    const { width, height } = modelMapSize(section);
    const corner = weathering.atlas.place(section, width, height, (target, targetWidth, left, top) =>
        painter.paint(section, readPalette(palette), hasEngine, target, targetWidth, left, top));
    const { wearModelPlace, wearModelOrigin, wearModelCells } = modelPlaceOf(geometry), { scaleX, scaleY, scaleZ } = section;
    wearModelPlace.value.set(corner?.x ?? NOWHERE, corner?.y ?? NOWHERE, section.sizeY, section.sizeZ);
    wearModelOrigin.value.copy(section.minBounds);
    wearModelCells.value.set(1 / scaleX, 1 / scaleY, 1 / scaleZ);
}
