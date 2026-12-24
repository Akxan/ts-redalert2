import * as THREE from 'three';
export interface OrderedMaterial extends THREE.Material {
    /** Missing in the type definitions of Three.js. */
    readonly id?: number;
    /** Replaces the id of the material when opaque objects are sorted. */
    drawOrder?: number;
    /** Set on the copies that batches draw with. A copy is only as old as its batch, and that depends on the camera. */
    copyOf?: OrderedMaterial;
}
interface RenderItem {
    id: number;
    material: OrderedMaterial;
    materialVariant: number;
    groupOrder: number;
    renderOrder: number;
    z: number;
}
export function getDrawOrder(material: OrderedMaterial): number {
    const { drawOrder, id } = material.copyOf ?? material;
    return drawOrder ?? id!;
}
/** Puts a material that is used again after a pause behind all others, as if it was new. */
export function renewDrawOrder(material: OrderedMaterial): void {
    material.drawOrder = (new THREE.Material() as OrderedMaterial).id;
}
/**
 * The order of Three.js, except that batches count as their original material. Sprites are planes parallel to the screen
 * and often have exactly the same depth. The kind that appeared last is then on top, wherever the camera was before.
 */
export function compareOpaqueItems(a: RenderItem, b: RenderItem): number {
    return a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder ||
        getDrawOrder(a.material) - getDrawOrder(b.material) || a.material.id! - b.material.id! ||
        a.materialVariant - b.materialVariant || a.z - b.z || a.id - b.id;
}
