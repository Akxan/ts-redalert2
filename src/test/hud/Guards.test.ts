import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from "bun:test";
import * as THREE from "three";
import { reportFailure } from "@/engine/gfx/pixel/reportFailure";
import { PipMarks, type PipMarkSource } from "@/engine/renderable/entity/pip/PipMarks";
import { PipOverlay } from "@/engine/renderable/entity/PipOverlay";
import { TargetLines } from "@/engine/renderable/entity/TargetLines";
import { WaypointLine } from "@/engine/renderable/entity/WaypointLine";
import { RallyPointFx } from "@/engine/renderable/fx/RallyPointFx";
import { DetectionLineFx } from "@/engine/renderable/fx/DetectionLineFx";
import { MindControlLinkFx } from "@/engine/renderable/fx/MindControlLinkFx";
import { HudPart } from "@/gui/screen/game/component/hud/HudPart";
import { TooltipHandler } from "@/gui/screen/game/worldInteraction/TooltipHandler";
let log: Mock<typeof console.error>;
beforeEach(() => {
    log = spyOn(console, "error").mockImplementation(() => { });
});
afterEach(() => {
    log.mockRestore();
});
describe("a problem in the decoration never ends a match", () => {
    test("and is only logged once", () => {
        for (let i = 0; i < 3; i++) {
            reportFailure("Part A", new Error("same"));
        }
        reportFailure("Part A", new Error("other"));
        reportFailure("Part B", new Error("same"));
        expect(log).toHaveBeenCalledTimes(3);
    });
    test("a broken line disappears", () => {
        const from = new THREE.Vector3();
        const color = new THREE.Color();
        const broken = undefined as unknown as THREE.Vector3;
        const effects = [
            new RallyPointFx(from, broken, color),
            new DetectionLineFx(undefined, from, broken, color, 1),
            new MindControlLinkFx(from, broken, color, 2),
            new WaypointLine({ color: 0, bgColor: 0, verticesNeedUpdate: true, vertices: [{ enabled: true, position: from }, { enabled: true, position: broken }] }, undefined),
        ];
        for (const effect of effects) {
            effect.create3DObject();
            effect.update(0);
            effect.update(100);
            expect(effect.get3DObject()!.visible).toBe(false);
            effect.dispose();
        }
        expect(log).toHaveBeenCalledTimes(effects.length);
    });
    test("broken marks of one unit leave the scene drawable", () => {
        const scene = new THREE.Scene();
        const unit = new THREE.Object3D();
        scene.add(unit);
        const marks = PipMarks.acquire(unit)!;
        const source: PipMarkSource = {
            paintMarks: () => {
                throw new Error("broken unit");
            },
        };
        marks.request(source, 1);
        scene.updateMatrixWorld();
        marks.request(source, 2);
        scene.updateMatrixWorld();
        expect(log).toHaveBeenCalledTimes(1);
        expect(scene.getObjectByName("pip_marks")!.visible).toBe(false);
        marks.release(source);
        expect(scene.children).toEqual([unit]);
    });
    test("tooltips are switched off when one cannot be built", () => {
        let now = 1000;
        const clock = spyOn(performance, "now").mockImplementation(() => now);
        let drawFrame = (): void => { };
        const listeners = new Map<string, (event: object) => void>();
        const pointer = {
            pointerEvents: {
                addEventListener: (_target: unknown, type: string, listener: (event: object) => void) => {
                    listeners.set(type, listener);
                    return () => listeners.delete(type);
                },
            },
        };
        let attempts = 0;
        const button = {
            userData: {
                tooltip: "Button",
                tooltipDetails: () => {
                    attempts++;
                    throw new Error("no details");
                },
            },
        };
        const renderer = { onFrame: { subscribe: (listener: () => void) => (drawFrame = listener), unsubscribe: () => { } } };
        const handler = new TooltipHandler({ getCurrentHover: () => undefined }, "#ffffff", pointer, { get3DObject: () => undefined }, renderer, {}, { value: false });
        handler.init();
        listeners.get("mousemove")!({ intersection: { object: button } });
        for (let i = 0; i < 20; i++) {
            now += 100;
            drawFrame();
        }
        handler.dispose();
        clock.mockRestore();
        expect(attempts).toBe(1);
        expect(log).toHaveBeenCalledTimes(1);
    });
    test("a unit overlay that cannot be updated is hidden", () => {
        const overlay = Object.create(PipOverlay.prototype) as { rootObj: THREE.Object3D; gameObject: object; update(now: number): void };
        overlay.rootObj = new THREE.Object3D();
        overlay.gameObject = { isDestroyed: false, isCrashing: false };
        overlay.update(1);
        overlay.update(2);
        expect(overlay.rootObj.visible).toBe(false);
        expect(log).toHaveBeenCalledTimes(1);
    });
    test("target lines switch themselves off", () => {
        const selection = {
            getHash: () => {
                throw new Error("no selection");
            },
        };
        const lines = new TargetLines(undefined, selection, undefined, { value: false }, { value: true });
        lines.create3DObject();
        lines.update(1);
        lines.update(2);
        expect(lines.get3DObject()!.visible).toBe(false);
        expect(log).toHaveBeenCalledTimes(1);
        lines.dispose();
    });
    test("a HUD part stands still", () => {
        let calls = 0;
        class BrokenPart extends HudPart {
            override createUiObject(): never {
                throw new Error("not needed here");
            }
            protected animate(): void {
                calls++;
                throw new Error("broken part");
            }
        }
        const part = Object.create(BrokenPart.prototype) as BrokenPart;
        part.onFrame(1);
        part.onFrame(2);
        expect(calls).toBe(1);
        expect(log).toHaveBeenCalledTimes(1);
    });
    test("a HUD part goes on without its decoration", () => {
        const calls = { animate: 0, decorate: 0, clearDecoration: 0 };
        class PlainPart extends HudPart {
            override createUiObject(): never {
                throw new Error("not needed here");
            }
            protected animate(): void {
                calls.animate++;
            }
            protected override decorate(): void {
                calls.decorate++;
                throw new Error("broken decoration");
            }
            protected override clearDecoration(): void {
                calls.clearDecoration++;
            }
        }
        const part = Object.create(PlainPart.prototype) as PlainPart;
        part.onFrame(1);
        part.onFrame(2);
        part.onFrame(3);
        expect(calls).toEqual({ animate: 3, decorate: 1, clearDecoration: 1 });
        expect(log).toHaveBeenCalledTimes(1);
    });
});
describe("marks of units", () => {
    test("one draw call per scene, gone with the last unit", () => {
        const scene = new THREE.Scene();
        const first = new THREE.Object3D();
        const second = new THREE.Object3D();
        scene.add(first, second);
        const marks = PipMarks.acquire(first)!;
        expect(PipMarks.acquire(second)).toBe(marks);
        const color = new THREE.Color();
        const source = (count: number): PipMarkSource => ({
            paintMarks: (target) => {
                for (let i = 0; i < count; i++) {
                    target.addRect(first.position, 0, 0, 2, 2, color);
                }
                return count > 0;
            },
        });
        const one = source(3);
        const two = source(4);
        marks.request(one, 1);
        marks.request(two, 1);
        scene.updateMatrixWorld();
        const mesh = scene.getObjectByName("pip_marks") as THREE.Mesh<THREE.InstancedBufferGeometry>;
        expect(mesh.visible).toBe(true);
        expect(mesh.geometry.instanceCount).toBe(7);
        marks.release(one);
        marks.request(two, 2);
        scene.updateMatrixWorld();
        expect(mesh.geometry.instanceCount).toBe(4);
        marks.release(two);
        expect(mesh.parent).toBeNull();
        expect(PipMarks.acquire(first)).not.toBe(marks);
    });
    test("belong to no scene while the unit is not shown", () => {
        expect(PipMarks.acquire(new THREE.Object3D())).toBeUndefined();
    });
});
