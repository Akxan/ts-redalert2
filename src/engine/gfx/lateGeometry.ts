import * as THREE from "three";
/** Stands in for a geometry that nobody has asked for. */
export const NO_GEOMETRY = new THREE.BufferGeometry();
/**
 * Puts off making the geometry of a mesh until somebody looks at it. The 3D view hides the models of the classic view, so
 * most of them are never needed.
 */
export function makeGeometryLate(mesh: THREE.Mesh, make: () => THREE.BufferGeometry): void {
    const set = (value: THREE.BufferGeometry) => {
        Object.defineProperty(mesh, "geometry", { value, writable: true, enumerable: true, configurable: true });
    };
    const get = () => {
        set(make());
        return mesh.geometry;
    };
    Object.defineProperty(mesh, "geometry", { get, set, enumerable: true, configurable: true });
}
