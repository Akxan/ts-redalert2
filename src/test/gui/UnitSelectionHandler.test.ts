import { expect, test } from "bun:test";
import * as THREE from "three";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
test("the frame for selecting units is one game pixel wide, whatever the resolution of the screen", () => {
    const container = new THREE.Object3D();
    const worldScene = { viewport: { x: 0, y: 0, width: 800, height: 600 } };
    const handler = new UnitSelectionHandler(worldScene, { get3DObject: () => container }, undefined, { getSelectedUnits: () => [] }, {}, 1);
    handler.startBoxSelect({ x: 40, y: 90 });
    handler.updateBoxSelect({ x: 10, y: 20 });
    const isDrawnAt = ([x, y]: number[]): boolean =>
        new THREE.Raycaster(new THREE.Vector3(x + 0.4, y + 0.6, 10), new THREE.Vector3(0, 0, -1)).intersectObjects(container.children).length > 0;
    expect([[10, 20], [40, 20], [40, 90], [10, 90], [25, 20], [40, 50], [25, 90], [10, 50]].filter(isDrawnAt)).toHaveLength(8);
    expect([[9, 20], [25, 19], [41, 50], [25, 91], [11, 21], [39, 89], [25, 50]].filter(isDrawnAt)).toEqual([]);
});
