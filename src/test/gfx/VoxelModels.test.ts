import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { Palette } from "@/data/Palette";
import type { VxlFile } from "@/data/VxlFile";
import { Section } from "@/data/vxl/Section";
import { VxlBatchedBuilder } from "@/engine/renderable/builder/VxlBatchedBuilder";
import { VxlGeometryMonotoneBuilder } from "@/engine/renderable/builder/vxlGeometry/VxlGeometryMonotoneBuilder";
import { measureVoxels } from "@/engine/renderable/builder/vxlGeometry/measureVoxels";
const palette = new Palette(new Array(768).fill(9));
/** A lump of voxels that does not fill its box. */
function createSection(name: string, seed: number): Section {
    let state = seed;
    const next = (most: number) => (state = state * 48271 % 2147483647) % most;
    const section = new Section();
    Object.assign(section, { name, sizeX: 14, sizeY: 9, sizeZ: 7, normalsMode: 4 });
    section.minBounds.set(-7.3, -4.1, -0.7);
    section.maxBounds.set(8.9, 5.2, 7.7);
    section.spans = Array.from({ length: 60 }, () => {
        const x = 2 + next(9), y = 1 + next(6), voxels = Array.from({ length: 3 }, () => ({ x, y, z: 1 + next(5), colorIndex: next(4), normalIndex: next(3) }));
        return { voxels, startIndex: 0, endIndex: 0 };
    });
    return section;
}
function createBuilder(isSeen: boolean) {
    const sections = [createSection("BODY", 11), createSection("WHEELS", 12)], built: string[] = [];
    const pool = {
        get: (section: Section) => {
            built.push(section.name);
            return new VxlGeometryMonotoneBuilder().build(section as any);
        },
    };
    return { sections, built, builder: new VxlBatchedBuilder({ sections } as unknown as VxlFile, undefined, [palette], palette, pool, new THREE.Object3D(), () => isSeen) };
}
describe("Voxel models", () => {
    test("the box is known without building the model", () => {
        for (let seed = 1; seed < 20; seed++) {
            const section = createSection("BODY", seed);
            expect(measureVoxels(section)).toEqual(new VxlGeometryMonotoneBuilder().build(section as any).boundingBox!);
        }
    });
    test("what the 3D view hides is not built", () => {
        const hidden = createBuilder(false), shown = createBuilder(true);
        for (const { builder } of [hidden, shown]) {
            builder.build();
            builder.setWear(new THREE.Vector4(), true);
            builder.setDirt(0.7, 1);
        }
        expect(hidden.built).toEqual([]);
        expect(shown.built).toEqual(["BODY", "WHEELS"]);
        expect(hidden.builder.getLocalBoundingBox()).toEqual(shown.builder.getLocalBoundingBox());
        const dirt = ({ builder }: typeof hidden) => (builder.getSection("BODY") as any).dirt;
        expect(dirt(hidden)).toEqual(dirt(shown));
    });
    test("it is built once when somebody looks at it", () => {
        const { builder, built } = createBuilder(false);
        builder.build();
        const mesh = builder.getSection("WHEELS")!, { geometry } = mesh;
        expect(geometry.getAttribute("position").count).toBeGreaterThan(20);
        expect(mesh.geometry).toBe(geometry);
        expect(built).toEqual(["WHEELS"]);
    });
});
