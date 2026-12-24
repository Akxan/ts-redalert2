import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as THREE from "three";
import { MergedSpriteMesh } from "@/engine/gfx/batch/MergedSpriteMesh";
import { PictureSheet, type SheetPicture } from "@/engine/gfx/pixel/PictureSheet";
const { document } = globalThis;
let calls: string[];
beforeEach(() => {
    calls = [];
    const createContext = (canvas: object) => new Proxy({ canvas } as Record<string, unknown>, {
        get: (target, name: string) => name in target ? target[name] : (...values: unknown[]) => void calls.push(`${name} ${values.filter((value) => typeof value === "number").join(" ")}`.trim()),
    });
    globalThis.document = {
        createElement: () => {
            const canvas = { width: 0, height: 0, getContext: () => createContext(canvas) };
            return canvas;
        },
    } as unknown as Document;
});
afterEach(() => {
    globalThis.document = document;
});
const getMap = ({ mesh }: SheetPicture): THREE.Texture => (mesh.material as THREE.MeshBasicMaterial).map!;
/** The part of the canvas that a picture shows, as left, top, right, bottom in points of the canvas. */
function getShownArea(picture: SheetPicture): number[] {
    const { image, repeat } = getMap(picture), { width, height } = image as HTMLCanvasElement;
    const { uv, position } = picture.mesh.geometry.attributes;
    const at = (index: number) => [uv.getX(index) * repeat.x * width, uv.getY(index) * repeat.y * height];
    const corners = Array.from({ length: position.count }, (_, index) => index);
    const topLeft = corners.find((index) => position.getX(index) === 0 && position.getY(index) === 0)!;
    const bottomRight = corners.find((index) => position.getX(index) === picture.width && position.getY(index) === picture.height)!;
    return [...at(topLeft), ...at(bottomRight)].map(Math.round);
}
describe("PictureSheet", () => {
    test("puts pictures side by side, row by row", () => {
        const sheet = new PictureSheet(120, 100);
        const pictures = [sheet.add(60, 48), sheet.add(60, 30), sheet.add(60, 48)];
        expect(pictures.map(({ x, y }) => [x, y])).toEqual([[0, 0], [60, 0], [0, 48]]);
        expect(pictures.map(getShownArea)).toEqual([[0, 0, 60, 48], [60, 0, 120, 30], [0, 48, 60, 96]]);
        expect(new Set(pictures.map(({ mesh }) => mesh.material)).size).toBe(1);
    });
    test("grows when it is full, without moving what is there", () => {
        const sheet = new PictureSheet(120, 48);
        const first = sheet.add(120, 48);
        const map = getMap(first);
        let released = 0;
        map.addEventListener("dispose", () => released++);
        const second = sheet.add(120, 48);
        expect(getMap(second)).toBe(map);
        expect(released).toBe(1);
        expect(calls).toContain("drawImage 0 0 120 48");
        expect([first, second].map(getShownArea)).toEqual([[0, 0, 120, 48], [0, 48, 120, 96]]);
    });
    test("a painter starts at its own corner and cannot reach the neighbours", () => {
        const sheet = new PictureSheet(120, 48);
        sheet.add(60, 48);
        const picture = sheet.add(60, 48), { version } = getMap(picture);
        calls = [];
        picture.paint((ctx) => ctx.fillRect(1, 2, 3, 4));
        expect(calls).toEqual(["save", "translate 60 0", "clearRect 0 0 60 48", "beginPath", "rect 0 0 60 48", "clip", "fillRect 1 2 3 4", "restore"]);
        expect(getMap(picture).version).toBeGreaterThan(version);
    });
    test("all pictures go into one mesh, each with its own light", () => {
        const sheet = new PictureSheet(120, 48);
        const pictures = [sheet.add(60, 48), sheet.add(60, 48)];
        pictures[1].setLight(0);
        pictures.forEach(({ mesh }, index) => mesh.matrixWorld.makeTranslation(100 * index, 0, 0));
        const { mesh } = pictures[0];
        const merged = new MergedSpriteMesh(mesh.geometry, mesh.material as THREE.Material, 4);
        merged.updateFromMeshes(pictures.map((picture) => picture.mesh), 0, 2);
        const colors = merged.geometry.getAttribute("color");
        expect(colors.itemSize).toBe(4);
        expect([colors.getX(0), colors.getW(0), colors.getX(4), colors.getW(4)]).toEqual([1, 1, 0, 1]);
        expect(merged.geometry.getAttribute("position").getX(4)).toBe(100);
        expect(merged.geometry.getAttribute("vertexColorMult")).toBeUndefined();
    });
});
