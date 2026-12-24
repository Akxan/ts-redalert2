import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { LineMark, LineStyle, PixelLines } from "@/engine/gfx/pixel/PixelLines";
import { QuadInstances } from "@/engine/gfx/pixel/QuadInstances";
describe("quads in one draw call", () => {
    test("grow without losing what was written", () => {
        const items = new QuadInstances(2, [["place", 2], ["tone", 1]]);
        let released = 0;
        items.geometry.addEventListener("dispose", () => released++);
        items.begin();
        for (let i = 0; i < 5; i++) {
            const offset = items.next();
            items.data.set([i, i + 0.5, -i], offset);
        }
        items.end();
        expect(items.itemCount).toBe(5);
        expect(items.geometry.instanceCount).toBe(5);
        expect([...items.data.slice(0, 15)]).toEqual([0, 0.5, -0, 1, 1.5, -1, 2, 2.5, -2, 3, 3.5, -3, 4, 4.5, -4]);
        expect(released).toBe(2);
        const tone = items.geometry.getAttribute("tone") as THREE.InterleavedBufferAttribute;
        expect(tone.getX(4)).toBe(-4);
    });
    test("a second round starts from the beginning and keeps its memory", () => {
        const items = new QuadInstances(4, [["place", 2]]);
        const { data } = items;
        for (const count of [4, 1, 0]) {
            items.begin();
            for (let i = 0; i < count; i++) {
                items.next();
            }
            items.end();
            expect(items.geometry.instanceCount).toBe(count);
        }
        expect(items.data).toBe(data);
    });
});
describe("pixel lines", () => {
    const from = new THREE.Vector3(1, 2, 3);
    const to = new THREE.Vector3(4, 5, 6);
    const color = new THREE.Color(1, 0, 0);
    test("are invisible until something has been added", () => {
        const lines = new PixelLines(1);
        lines.begin();
        lines.end();
        expect(lines.mesh.visible).toBe(false);
        lines.begin();
        lines.addLine(from, to, color, LineStyle.Solid);
        lines.addMark(to, LineMark.Diamond, 5, color);
        lines.end();
        expect(lines.mesh.visible).toBe(true);
        expect(lines.itemCount).toBe(2);
        lines.dispose();
    });
    test("march as far with every picture and stand still without motion", () => {
        const lines = new PixelLines(1, { dash: 8, gap: 8 });
        const { march } = lines.mesh.material.uniforms;
        let previous = 0;
        for (let now = 16; now < 2000; now += 16) {
            lines.animate(now, true);
            expect((march.value - previous + 16) % 16).toBeCloseTo(16 / 35, 6);
            previous = march.value;
        }
        lines.animate(1234, false);
        expect(march.value).toBe(0);
        lines.dispose();
    });
    test("keep their size when the battlefield is drawn with more pixels", () => {
        const { mesh } = new PixelLines(1);
        const camera = new THREE.OrthographicCamera();
        const draw = () => mesh.onBeforeRender({ getCurrentViewport() { } } as any, undefined!, camera, mesh.geometry, mesh.material, undefined!);
        draw();
        expect(mesh.material.uniforms.pixelScale.value).toBe(1);
        camera.userData.pixelScale = 2;
        draw();
        expect(mesh.material.uniforms.pixelScale.value).toBe(2);
    });
});
