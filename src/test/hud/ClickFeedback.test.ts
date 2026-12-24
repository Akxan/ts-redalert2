import { describe, expect, test } from "bun:test";
import { PointerType } from "@/engine/type/PointerType";
import { noteSelection, hasSelectedSince } from "@/engine/renderable/entity/pip/selectionClock";
import { getLateAnswer, isAnsweredAtOnce, type Click } from "@/gui/ClickFeedback";
import { ClickMarkKind, getClickMarkKind, getClickMarkRadius, paintClickMark } from "@/gui/ClickMark";
import { getTouchCell, paintTouchSwitch } from "@/gui/MobileTouchControls";
import { PixelRamps } from "@/engine/gfx/pixel/PixelRamps";
import { RectRecorder } from "./RectRecorder";
const mouse = (type: PointerType, isLeft = true): Click => ({ type, isLeft, isTouch: false, isLong: false });
const finger = (isLong = false): Click => ({ type: PointerType.Default, isLeft: true, isTouch: true, isLong });
const pointerTypes = Object.values(PointerType).filter((type): type is PointerType => typeof type === "number");
describe("click marks", () => {
    test("say what the pointer promised", () => {
        expect(getClickMarkKind(PointerType.Move)).toBe(ClickMarkKind.Order);
        expect(getClickMarkKind(PointerType.Occupy)).toBe(ClickMarkKind.Order);
        expect(getClickMarkKind(PointerType.AttackRange)).toBe(ClickMarkKind.Attack);
        expect(getClickMarkKind(PointerType.Nuke)).toBe(ClickMarkKind.Attack);
        expect(getClickMarkKind(PointerType.NoAction)).toBe(ClickMarkKind.Refused);
        expect(getClickMarkKind(PointerType.Select)).toBe(ClickMarkKind.Select);
    });
    test("a blocked place is not a refusal: the units go as near as they can", () => {
        expect(getClickMarkKind(PointerType.NoMove)).toBe(ClickMarkKind.Nearby);
    });
    test("nothing happens where a click has no meaning", () => {
        for (const type of [PointerType.Default, PointerType.Mini, PointerType.Scroll, PointerType.Pan]) {
            expect(getClickMarkKind(type)).toBeUndefined();
        }
    });
    test("fit on their canvas in every frame", () => {
        for (const kind of [ClickMarkKind.Select, ClickMarkKind.Order, ClickMarkKind.Attack, ClickMarkKind.Refused, ClickMarkKind.Nearby]) {
            for (let frame = 0; frame < 5; frame++) {
                const ctx = new RectRecorder();
                paintClickMark(ctx, kind, frame);
                expect(Math.min(ctx.left, ctx.top)).toBeGreaterThanOrEqual(0);
                expect(Math.max(ctx.right, ctx.bottom)).toBeLessThanOrEqual(52);
            }
        }
        expect(getClickMarkRadius(ClickMarkKind.Order, 0)).toBeGreaterThan(getClickMarkRadius(ClickMarkKind.Order, 2));
        expect(getClickMarkRadius(ClickMarkKind.Select, 0)).toBeLessThan(getClickMarkRadius(ClickMarkKind.Select, 2));
    });
});
describe("answer to a mouse click", () => {
    test("comes at once where the pointer decides alone", () => {
        expect(isAnsweredAtOnce(mouse(PointerType.Select))).toBe(true);
        expect(isAnsweredAtOnce(mouse(PointerType.Sell))).toBe(true);
        expect(isAnsweredAtOnce(mouse(PointerType.Nuke))).toBe(true);
        expect(isAnsweredAtOnce(mouse(PointerType.Move))).toBe(false);
        expect(isAnsweredAtOnce(mouse(PointerType.Sell, false))).toBe(false);
    });
    test("an order is confirmed while the units are still selected", () => {
        expect(getLateAnswer(mouse(PointerType.Move), PointerType.Move)).toBe(ClickMarkKind.Order);
        expect(getLateAnswer(mouse(PointerType.AttackRange), PointerType.AttackNoRange)).toBe(ClickMarkKind.Attack);
    });
    test("a click that only dropped the selection stays silent", () => {
        expect(getLateAnswer(mouse(PointerType.Move, false), PointerType.Default)).toBeUndefined();
        expect(getLateAnswer(mouse(PointerType.Move, false), PointerType.Select)).toBeUndefined();
    });
    test("a right click never picks an object", () => {
        expect(getLateAnswer(mouse(PointerType.Select, false), PointerType.Select)).toBeUndefined();
    });
});
describe("answer to a finger", () => {
    test("uses the pointer after the touch, there is none before", () => {
        expect(isAnsweredAtOnce(finger())).toBe(false);
        expect(getLateAnswer(finger(), PointerType.Move)).toBe(ClickMarkKind.Order);
        expect(getLateAnswer(finger(), PointerType.Select)).toBeUndefined();
        expect(getLateAnswer(finger(), PointerType.Default)).toBeUndefined();
    });
    test("a long touch only confirms attacks", () => {
        expect(getLateAnswer(finger(true), PointerType.AttackRange)).toBe(ClickMarkKind.Attack);
        expect(getLateAnswer(finger(true), PointerType.Move)).toBeUndefined();
    });
    test("a mode that is still on shows what comes next, not what just happened", () => {
        expect(getLateAnswer(finger(), PointerType.Sell)).toBeUndefined();
        expect(getLateAnswer(finger(), PointerType.Chrono)).toBeUndefined();
    });
    test("a fresh selection is known to other feedback", () => {
        noteSelection(5000);
        expect(hasSelectedSince(4990)).toBe(true);
        expect(hasSelectedSince(5001)).toBe(false);
    });
});
test("every pointer has a defined answer", () => {
    expect(pointerTypes.length).toBeGreaterThan(20);
    for (const type of pointerTypes) {
        for (const click of [mouse(type), mouse(type, false), finger(), finger(true)]) {
            expect(() => getLateAnswer(click, type)).not.toThrow();
        }
    }
});
describe("touch switch", () => {
    test("both halves are big enough for a finger on every scale of the app", () => {
        for (const scale of [0.4, 0.5, 0.75, 1, 1.5, 2, 3]) {
            const cell = getTouchCell(scale);
            expect(Number.isInteger(cell)).toBe(true);
            expect(cell).toBeGreaterThanOrEqual(2);
            expect(28 * cell * scale).toBeGreaterThanOrEqual(44);
        }
        expect(getTouchCell(0)).toBe(2);
    });
    test("the lamp sits on the chosen half", () => {
        const lamp = PixelRamps.amber[4];
        for (const isRight of [false, true]) {
            const ctx = new RectRecorder();
            paintTouchSwitch(ctx, isRight, { accent: PixelRamps.blue });
            const columns = [...ctx.pixels].filter(([, color]) => color === lamp).map(([key]) => Number(key.split(",")[0]));
            expect(columns.length).toBeGreaterThan(0);
            expect(columns.every((column) => column > 27 === isRight)).toBe(true);
            expect([ctx.left, ctx.top, ctx.right, ctx.bottom]).toEqual([0, 0, 55, 28]);
        }
    });
});
