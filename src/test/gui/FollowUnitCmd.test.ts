import { beforeEach, expect, test } from "bun:test";
import { FollowUnitCmd } from "@/gui/screen/game/worldInteraction/keyboard/command/FollowUnitCmd";
import { CameraPan } from "@/engine/renderable/CameraPan";
import { IsoCoords } from "@/engine/IsoCoords";
let position: { x: number; y: number; z: number }, zoom: number, selected: object[], cameraPan: CameraPan, command: FollowUnitCmd, deselect: () => void, listeners: Set<(time: number) => void>, time: number;
const tank = {};
beforeEach(() => {
    IsoCoords.init({ x: 0, y: 0 });
    position = { x: 2000, y: 0, z: 2000 };
    zoom = 1;
    time = 0;
    selected = [tank];
    listeners = new Set();
    cameraPan = new CameraPan({ value: false } as any);
    cameraPan.setPanLimits({ x: -5000, y: -5000, width: 10000, height: 10000 });
    const selection = { getSelectedUnits: () => selected, onUserSelectionUpdate: { subscribe: (listener: any) => (deselect = listener), unsubscribe() { } } };
    const renderables = { getRenderableByGameObject: () => ({ getPosition: () => position, getUiName: () => "Name:TANK" }) };
    const scene = { cameraPan, cameraZoom: { getZoom: () => zoom }, onBeforeCameraUpdate: { subscribe: (listener: any) => listeners.add(listener), unsubscribe: (listener: any) => listeners.delete(listener) } };
    command = new FollowUnitCmd(selection, renderables, { getScreenPanOrigin: () => ({ x: 0, y: 0 }) }, scene);
    command.init();
});
/** Every picture the tank drives on. */
const drive = (pictures: number, step = 4): number[] => Array.from({ length: pictures }, () => {
    const before = cameraPan.getPan();
    position = { ...position, x: position.x + step };
    listeners.forEach((listener) => listener(time += 16));
    const { x, y } = cameraPan.getPan();
    return Math.hypot(x - before.x, y - before.y);
});
test("the view goes to the unit without a jump, and then along with it as evenly as it drives", () => {
    command.execute();
    const [way, end] = [drive(60), drive(30)];
    expect(command.uiName).toBe("Name:TANK");
    // From the second picture on, the first one only looks at the clock.
    expect(Math.max(...way)).toBeLessThan(way.reduce((sum, step) => sum + step) / 5);
    way.slice(2).forEach((step, i) => expect(step).toBeLessThanOrEqual(way[i + 1] + 0.01));
    expect(Math.max(...end) - Math.min(...end)).toBeLessThan(0.05);
    expect(end[0]).toBeGreaterThan(0.1);
});
test("whoever moves the view is free, coming nearer is not moving", () => {
    command.execute();
    drive(5);
    zoom = 1.2;
    cameraPan.setPan({ x: 77, y: 77 });
    drive(1);
    expect(command.uiName).toBeDefined();
    cameraPan.setPan({ x: 5, y: 5 });
    drive(1);
    expect(command.uiName).toBeUndefined();
    expect(cameraPan.getPan()).toEqual({ x: 5, y: 5 });
    expect(listeners.size).toBe(0);
});
test("it ends with the key, with another selection and with the unit, and there has to be one", () => {
    expect(command.execute()).toBe(true);
    expect(command.execute()).toBe(true);
    expect(listeners.size).toBe(0);
    command.execute();
    deselect();
    expect(listeners.size).toBe(0);
    command.execute();
    selected = [];
    drive(1);
    expect(listeners.size).toBe(0);
    expect(command.execute()).toBe(false);
});
