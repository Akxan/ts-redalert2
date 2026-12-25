import { beforeEach, describe, expect, test } from "bun:test";
import { ArrowScrollHandler } from "@/gui/screen/game/worldInteraction/ArrowScrollHandler";
import { WorldInteraction } from "@/gui/screen/game/worldInteraction/WorldInteraction";
import { attackMoveOrder } from "@/gui/screen/game/worldInteraction/ArmedOrder";
/** Stands for everything that does not matter here. */
const anything: any = new Proxy(() => anything, { get: () => anything });
/** Notes every call of the given methods. */
const listen = (name: string, methods: readonly string[], others: object = {}): any => ({
    ...others, ...Object.fromEntries(methods.map((method) => [method, () => void calls.push(`${name}.${method}`)])),
});
const player = {};
/** What the pointer finds on the battlefield, and all units of its kind on the screen. */
let hover: any, sameOnScreen: any[], selection: any[];
let changeSelection: () => void, clickMinimap: (button?: number, way?: number, isTouch?: boolean) => void;
const keyListeners = new Map<string, (event: object) => void>(), windowListeners = new Map<string, (event: object) => void>();
/** @param held The keys that are down after that */
const press = (type: "keydown" | "keyup", held: object): void => keyListeners.get(type)!({ key: "Shift", shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...held });
let calls: string[], interaction: WorldInteraction, send: (type: string, x: number, button?: number, time?: number, keys?: object) => void, showFrame: () => void;
/** Where the view goes because of a key. */
let way: number[] | undefined;
/** Where the pointer was when the edges were asked. */
let edges: number[];
/** The classic view cannot be turned, there the right button may move the view. */
const viewTurn: any = { canTurn: false, isHeld: false, isTurning: false, init: () => {}, dispose: () => {}, release: () => {}, begin: () => void (viewTurn.isHeld = true), reset: () => void calls.push("view.reset"),
    finish: () => { const was = viewTurn.isTurning; viewTurn.isHeld = viewTurn.isTurning = false; return was; } };
/** The second finger comes: may it zoom? */
let letGo: (x: number) => boolean;
const rightClickMove = { value: false }, rightClickScroll = { value: false };
beforeEach(() => {
    calls = [];
    hover = {};
    sameOnScreen = [];
    selection = [];
    rightClickMove.value = rightClickScroll.value = false;
    viewTurn.canTurn = viewTurn.isHeld = viewTurn.isTurning = false;
    const listeners = new Map<string, (event: object) => void>(), frames: ((time: number) => void)[] = [];
    const pointerEvents: any = { addEventListener: (_: string, type: string, listener: any) => listeners.set(type, listener), intersectionsEnabled: true };
    const mapHoverHandler = listen("map", ["update", "finish"], { onHoverChange: anything, getCurrentHover: () => hover, setShroud: anything });
    const unitSelectionHandler = listen("selection", ["deselectAll", "startBoxSelect", "updateBoxSelect", "finishBoxSelect"], { player, getSameOnScreen: () => sameOnScreen,
        selectMultipleUnits: (units: any[], _: object, isAlone: boolean) => void calls.push(`selection.${isAlone ? "select" : "add"} ${units.length}`), onUserSelectionChange: { subscribe: (listener: any) => (changeSelection = listener) }, getHash: () => 1,
        selectQuietly: (units: any[]) => void calls.push(`selection.again ${units.map(({ name }) => name)}`), getSelectedUnits: () => selection, cancelBoxSelect: anything });
    let pressMinimap: (press: any) => void, endClick: (click: any) => void;
    const minimapHandler = { minimap: { onPress: { subscribe: (listener: any) => (pressMinimap = listener) }, onClick: { subscribe: (listener: any) => (endClick = listener) }, onMouseOver: anything, onMouseMove: anything, onMouseOut: anything, covers: () => true },
        getHover: (tile: any) => tile, panToTile: () => void calls.push("minimap.pan"), follow: () => void calls.push("minimap.follow") };
    clickMinimap = (button = 0, way = 0, isTouch = false) => {
        const press = { tile: {}, button, isTouch, pointer: { x: 900, y: 300 } };
        pressMinimap(press);
        send("mousedown", 900, button);
        send("mousemove", 900 + way, button);
        showFrame();
        send("mouseup", 900 + way, button);
        endClick(press);
    };
    const defaultActionHandler = listen("orders", [], { update: anything, getPointerType: () => 0,
        execute: (...order: any[]) => void calls.push(["orders.execute", ...Object.keys(order[5] ?? {}).filter((key) => order[5][key] === true)].join(" ")) });
    way = undefined;
    edges = [];
    const mapScrollHandler = { isScrolling: () => false, cancel: () => (way = undefined), cancelForceScroll: () => (way = undefined), requestForceScroll: ({ x, y }: any) => (way = [x, y]), update: ({ x }: any) => void edges.push(x) };
    const arrowScrollHandler = new ArrowScrollHandler(mapScrollHandler);
    const renderer = { onFrame: { subscribe: (listener: any) => void frames.push(listener) } };
    const viewport = { x: 0, y: 0, width: 800, height: 600 };
    interaction = new WorldInteraction({ viewport, add: anything }, { getPosition: () => ({ x: 0, y: 0 }), setPointerType: anything }, pointerEvents, anything, mapScrollHandler, mapHoverHandler, anything,
        anything, unitSelectionHandler, defaultActionHandler, anything, arrowScrollHandler, anything, minimapHandler, anything, { addEventListener: (type: string, listener: any) => keyListeners.set(type, listener), defaultView: { addEventListener: (type: string, listener: any) => windowListeners.set(type, listener) } } as any, renderer, anything, rightClickMove, rightClickScroll, undefined, viewTurn, anything);
    interaction.init();
    interaction.isCovered = ({ x }) => x < 200;
    send = (type, x, button = 0, timeStamp = 0, keys = {}) => listeners.get(type)!({ pointer: { x, y: 300 }, button, timeStamp, ...keys });
    letGo = (x) => pointerEvents.letGo({ x, y: 300 });
    showFrame = () => frames.forEach((listener) => listener(0));
});
describe("parts of the interface on the battlefield", () => {
    test("a click on them gives no orders and selects nothing, whatever the button", () => {
        for (const button of [0, 2]) {
            send("mousedown", 100, button);
            send("mouseup", 100, button);
        }
        send("mousedown", 100);
        send("mouseup", 400);
        expect(calls).toEqual([]);
        send("mousedown", 400);
        send("mouseup", 400);
        expect(calls).toEqual(["map.update", "orders.execute"]);
    });
    test("the pointer sees nothing below them", () => {
        send("mousemove", 100);
        showFrame();
        expect(calls).toEqual(["map.finish"]);
        send("mousemove", 400);
        showFrame();
        expect(calls).toEqual(["map.finish", "map.update"]);
    });
    test("a frame around units may begin on the battlefield and end there", () => {
        send("mousedown", 400);
        for (const x of [300, 100]) {
            send("mousemove", x);
            showFrame();
        }
        send("mouseup", 100);
        expect(calls.filter((call) => call.startsWith("selection"))).toEqual(["selection.startBoxSelect", "selection.updateBoxSelect", "selection.updateBoxSelect", "selection.finishBoxSelect"]);
    });
});
describe("a hand that is not quite still", () => {
    /** Presses a button, moves the mouse and lets go. */
    const drag = (to: number, button = 0, time = 100): string[] => {
        send("mousedown", 400, button);
        send("mousemove", to, button);
        showFrame();
        calls = [];
        send("mouseup", to, button, time);
        return calls.filter((call) => /execute|deselect/.test(call));
    };
    test("a frame with nothing in it gives no order, a small slip is still a click", () => {
        expect(drag(424)).toEqual(["orders.execute"]);
        expect(drag(376)).toEqual(["orders.execute"]);
        expect(drag(425)).toEqual([]);
        expect(drag(700)).toEqual([]);
    });
    test("a button that is released while another window has the focus does not stay pressed", () => {
        send("mousedown", 300);
        windowListeners.get("blur")!({});
        calls = [];
        send("mousemove", 700);
        showFrame();
        send("mousedown", 700);
        send("mouseup", 700);
        expect(calls.filter((call) => /Box|execute/.test(call))).toEqual(["orders.execute"]);
    });
    test("the right button moves the view, but a short press is a click", () => {
        rightClickMove.value = rightClickScroll.value = true;
        expect(drag(424, 2)).toEqual(["orders.execute"]);
        expect(drag(425, 2)).toEqual([]);
        expect(drag(424, 2, 200)).toEqual([]);
        expect(drag(407, 2, 5000)).toEqual(["orders.execute"]);
        rightClickMove.value = false;
        expect(drag(420, 2)).toEqual(["selection.deselectAll"]);
    });
    test("in the 3D view the right button turns, and is a click only if it has not turned anything", () => {
        viewTurn.canTurn = rightClickScroll.value = true;
        send("mousedown", 400, 2);
        viewTurn.isTurning = true;
        send("mousemove", 500, 2);
        showFrame();
        calls = [];
        send("mouseup", 500, 2, 900);
        expect(calls.filter((call) => !call.startsWith("map"))).toEqual([]);
        expect(drag(412, 2, 900)).toEqual(["selection.deselectAll"]);
    });
    test("a click with the wheel leads back to the usual view, a drag with it does not", () => {
        drag(402, 1);
        expect(calls).toContain("view.reset");
        drag(440, 1);
        expect(calls).not.toContain("view.reset");
    });
});
describe("an arrow key that is held", () => {
    beforeEach(() => press("keydown", { key: "ArrowLeft", preventDefault() { }, stopPropagation() { } }));
    test("waits for a click, so that it hits what the player sees, and then moves the view on", () => {
        for (const button of [0, 1, 2]) {
            expect(way).toEqual([-1, 0]);
            send("mousedown", 400, button);
            expect(way).toBeUndefined();
            send("mouseup", 400, button);
        }
        expect(way).toEqual([-1, 0]);
        clickMinimap();
        expect(way).toEqual([-1, 0]);
        send("mousedown", 400, 2);
        viewTurn.isTurning = true;
        windowListeners.get("mouseup")!({ button: 2 });
        expect(way).toEqual([-1, 0]);
    });
    test("and so does the edge below the pointer, but not below a finger", () => {
        send("mousedown", 799);
        expect(edges).toEqual([]);
        send("mouseup", 799);
        expect(edges).toEqual([799]);
        send("mousedown", 798, 0, 0, { isTouch: true });
        send("mouseup", 798, 0, 0, { isTouch: true });
        expect(edges).toEqual([799]);
    });
    test("does nothing any more if it was released during the click", () => {
        send("mousedown", 400);
        press("keyup", { key: "ArrowLeft", preventDefault() { }, stopPropagation() { } });
        send("mouseup", 400);
        expect(way).toBeUndefined();
    });
});
describe("two fingers", () => {
    const touch = { isTouch: true };
    const decide = () => calls.filter((call) => /execute|deselect|Box/.test(call));
    beforeEach(() => {
        selection = [{ isUnit: () => true, owner: player }];
    });
    test("that zoom give no order and select nothing, whenever the second one came and whichever button the first one stands for", () => {
        for (const isMove of [false, true]) {
            for (const [button, time] of [[0, 100], [0, 900], [2, 100], [2, 900]]) {
                rightClickMove.value = isMove;
                send("mousedown", 400, button, 0, touch);
                expect(letGo(403)).toBe(true);
                for (const x of [430, 600]) {
                    send("mousemove", x, button, 0, touch);
                    showFrame();
                }
                send("mouseup", 600, button, time, touch);
                // Both at once stand for the right button.
                send("mousedown", 400, 2, 0, touch);
                send("wheel", 400, 0, 50, { ...touch, wheelDeltaY: -40 });
                send("mouseup", 401, 2, 100, touch);
            }
        }
        expect(decide()).toEqual([]);
        send("mousedown", 400, 0, 0, touch);
        send("mouseup", 400, 0, 100, touch);
        expect(decide()).toEqual(["selection.deselectAll", "orders.execute isTouch"]);
    });
    test("leave a tool and an armed order as they are", () => {
        let isDone = false;
        interaction.setMode({ enter() { }, hover() { }, cancel() { }, execute: () => (isDone = true) });
        send("mousedown", 400, 0, 0, touch);
        letGo(400);
        send("mouseup", 400, 0, 100, touch);
        expect([isDone, !!interaction.getMode()]).toEqual([false, true]);
        interaction.setMode(undefined);
        interaction.armOrder(attackMoveOrder);
        calls = [];
        send("mousedown", 400, 0, 0, touch);
        letGo(400);
        send("mouseup", 400, 0, 100, touch);
        expect([decide(), interaction.getArmedOrder()]).toEqual([[], attackMoveOrder]);
    });
    test("do not break off a frame, and zoom nowhere but on the battlefield", () => {
        expect(letGo(400)).toBe(false);
        send("mousedown", 100, 0, 0, touch);
        expect(letGo(100)).toBe(false);
        send("mouseup", 100, 0, 0, touch);
        send("mousedown", 400, 0, 0, touch);
        // It has gone too far already, although no picture has been drawn since.
        expect(letGo(420)).toBe(false);
        send("mousemove", 600, 0, 0, touch);
        showFrame();
        expect(letGo(600)).toBe(false);
        send("mouseup", 600, 0, 100, touch);
        expect(decide()).toEqual(["selection.startBoxSelect", "selection.updateBoxSelect", "selection.finishBoxSelect"]);
    });
    test("that only tap are still a click with the right button", () => {
        send("mousedown", 400, 2, 0, touch);
        expect(decide()).toEqual([]);
        send("mouseup", 403, 2, 100, touch);
        expect(decide()).toEqual(["selection.deselectAll"]);
    });
});
describe("a double click on a unit", () => {
    const unit = { isUnit: () => true, owner: player };
    const click = (keys?: object): string[] => {
        calls = [];
        send("mousedown", 400);
        send("mouseup", 400, 0, 0, keys);
        return calls.filter((call) => !call.startsWith("map"));
    };
    test("selects all of its kind on the screen, whichever button gives the orders", () => {
        hover = { gameObject: unit };
        sameOnScreen = [unit, {}, {}];
        for (const value of [false, true]) {
            rightClickMove.value = value;
            click();
            expect(click()).toEqual(["selection.select 3"]);
        }
        click({ shiftKey: true });
        expect(click({ shiftKey: true })).toEqual(["selection.add 3"]);
    });
    test("does the usual if there is only one, if a key is held or if it is not the player's", () => {
        hover = { gameObject: unit };
        sameOnScreen = [unit];
        click();
        expect(click()).toEqual(["orders.execute"]);
        sameOnScreen = [unit, {}];
        click({ ctrlKey: true });
        expect(click({ ctrlKey: true })).toEqual(["orders.execute ctrlKey"]);
        hover = { gameObject: { ...unit, owner: {} } };
        click();
        expect(click()).toEqual(["orders.execute"]);
    });
});
describe("an order that waits for a click", () => {
    const tank = { owner: player, isUnit: () => true };
    const orders = (): string[] => calls.splice(0).filter((call) => /execute|deselect|pan|Box/.test(call));
    const click = (x: number, button = 0, to = x): void => {
        send("mousedown", x, button);
        send("mousemove", to, button);
        showFrame();
        send("mouseup", to, button, 50);
    };
    beforeEach(() => {
        selection = [tank];
    });
    test("is given by the next left click in both mouse modes, wherever the hand goes meanwhile", () => {
        for (const isRight of [false, true]) {
            rightClickMove.value = isRight;
            expect(interaction.armOrder(attackMoveOrder)).toBe(true);
            click(400, 0, 700);
            expect(orders()).toEqual(["orders.execute ctrlKey shiftKey"]);
            expect(interaction.getArmedOrder()).toBeUndefined();
        }
        click(400, 2);
        expect(orders()).toEqual(["orders.execute"]);
    });
    test("goes on waiting while Shift is held, and every click is one more order", () => {
        interaction.armOrder(attackMoveOrder);
        press("keydown", { shiftKey: true });
        for (const x of [400, 500]) {
            send("mousedown", x, 0, 0, { shiftKey: true });
            send("mouseup", x, 0, 0, { shiftKey: true });
            expect(interaction.getArmedOrder()).toBe(attackMoveOrder);
        }
        expect(orders()).toEqual(["orders.execute ctrlKey shiftKey isQueued", "orders.execute ctrlKey shiftKey isQueued"]);
        press("keyup", { shiftKey: false });
        expect(interaction.getArmedOrder()).toBeUndefined();
    });
    test("does not end with Shift before it was used", () => {
        press("keydown", { shiftKey: true });
        interaction.armOrder(attackMoveOrder);
        press("keyup", { shiftKey: false });
        expect(interaction.getArmedOrder()).toBe(attackMoveOrder);
    });
    test("is also given on the minimap", () => {
        rightClickMove.value = true;
        interaction.armOrder(attackMoveOrder);
        clickMinimap();
        expect(orders()).toEqual(["orders.execute ctrlKey shiftKey"]);
        clickMinimap();
        expect(orders()).toEqual(["minimap.pan"]);
    });
    test("is forgotten after a right click, Esc and another selection, and the units stay selected", () => {
        const cancels = [() => click(400, 2), () => expect(interaction.cancelAim()).toBe(true), () => changeSelection()];
        for (const cancel of cancels) {
            interaction.armOrder(attackMoveOrder);
            cancel();
            expect(interaction.getArmedOrder()).toBeUndefined();
            expect(orders()).toEqual([]);
        }
        expect(interaction.cancelAim()).toBe(false);
    });
    test("needs somebody to do it", () => {
        for (const nobody of [[], [{ owner: {}, isUnit: () => true }], [{ owner: player, isUnit: () => false }]]) {
            selection = nobody;
            expect(interaction.armOrder(attackMoveOrder)).toBe(false);
            expect(interaction.getArmedOrder()).toBeUndefined();
        }
        selection = [tank];
        interaction.armOrder(attackMoveOrder);
        selection = [];
        showFrame();
        send("mousemove", 400);
        showFrame();
        expect(interaction.getArmedOrder()).toBeUndefined();
    });
    test("does not end a frame that the player is drawing", () => {
        send("mousedown", 400);
        send("mousemove", 600);
        showFrame();
        interaction.armOrder(attackMoveOrder);
        send("mouseup", 600);
        expect(orders()).toEqual(["selection.startBoxSelect", "selection.updateBoxSelect", "selection.finishBoxSelect"]);
    });
});
describe("the minimap", () => {
    const seen = (): string[] => calls.splice(0).filter((call) => /execute|deselect|minimap|mode|Box/.test(call));
    test("shows a place as soon as a button goes down, unless a click gives an order there", () => {
        for (const isRight of [false, true]) {
            rightClickMove.value = isRight;
            selection = [];
            for (const button of [0, 2]) {
                clickMinimap(button);
                expect(seen()).toEqual(["minimap.pan"]);
            }
            selection = [{ owner: player }];
            clickMinimap(isRight ? 2 : 0);
            // Nobody has taken the order here, so the view goes there at last.
            expect(seen()).toEqual(["orders.execute", "minimap.pan"]);
            clickMinimap(isRight ? 0 : 2);
            expect(seen()).toEqual(["minimap.pan"]);
        }
    });
    test("leads the view while a button is held, and then it never gives an order", () => {
        for (const button of [0, 2]) {
            selection = [{ owner: player }];
            clickMinimap(button, 40);
            expect(seen().filter((call) => call !== "minimap.pan")).toEqual(["minimap.follow"]);
        }
    });
    test("belongs to the left button while a tool waits for a click, the right one puts the tool away", () => {
        for (const isRight of [false, true]) {
            rightClickMove.value = isRight;
            const weapon = listen("mode", ["enter", "cancel", "execute"], { hover: () => { } });
            interaction.setMode(weapon);
            seen();
            clickMinimap(0);
            expect(seen()).toEqual(["mode.execute"]);
            interaction.setMode(weapon);
            seen();
            clickMinimap(2);
            expect(seen()).toEqual(["mode.cancel"]);
            expect(interaction.getMode()).toBeUndefined();
        }
    });
});

describe("a tool in the hand of the player", () => {
    const tank = (name: string, more: object = {}) => ({ name, isUnit: () => true, isSpawned: true, owner: player, ...more });
    const tool = (isDone: boolean): any => listen("tool", ["enter", "hover", "cancel"], { execute: () => isDone });
    const again = (): string[] => calls.splice(0).filter((call) => /again|deselect/.test(call));
    beforeEach(() => {
        selection = [tank("a"), tank("b"), { name: "yard", isUnit: () => false, isSpawned: true, owner: player }];
    });
    test("the units from before are back in the end, whatever ends it, but not the yard, which would pack up", () => {
        const ends: (() => void)[] = [
            () => interaction.setMode(undefined),
            () => interaction.cancelAim(),
            () => { send("mousedown", 400, 2); send("mouseup", 400, 2); },
            () => { send("mousedown", 400); send("mouseup", 400); },
            () => clickMinimap(),
        ];
        for (const end of ends) {
            interaction.setMode(tool(true));
            expect(again()).toEqual(["selection.deselectAll"]);
            end();
            expect(interaction.getMode()).toBeUndefined();
            expect(again().filter((call) => call !== "selection.deselectAll")).toEqual(["selection.again a,b"]);
        }
    });
    test("nobody who is gone or belongs to somebody else by now comes back", () => {
        const units = [tank("lost"), tank("taken"), tank("inside"), tank("d")] as any[];
        selection = units;
        interaction.setMode(tool(true));
        Object.assign(units[0], { isDestroyed: true });
        Object.assign(units[1], { owner: {} });
        Object.assign(units[2], { isSpawned: false });
        interaction.setMode(undefined);
        expect(again()).toEqual(["selection.deselectAll", "selection.again d"]);
    });
    test("from one tool to the next they are remembered, and whoever selects others keeps those", () => {
        const [sell, repair] = [tool(false), tool(false)];
        interaction.setMode(sell);
        selection = [];
        interaction.setMode(repair);
        send("mousedown", 400);
        send("mouseup", 400);
        expect(interaction.getMode()).toBe(repair);
        interaction.setMode(undefined);
        expect(again().at(-1)).toBe("selection.again a,b");
        selection = [tank("a")];
        interaction.setMode(sell);
        again();
        selection = [tank("c")];
        changeSelection();
        expect(interaction.getMode()).toBeUndefined();
        expect(again()).toEqual([]);
    });
});
