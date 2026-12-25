import { beforeEach, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { UpdateType } from "@/game/action/UpdateQueueAction";
import { ProductionQueue, QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { CombatantUi } from "@/gui/screen/game/CombatantUi";
import { SidebarCard } from "@/gui/screen/game/component/hud/SidebarCard";
import { SidebarItemStatus, SidebarItemTargetType } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import { describeSidebarItem } from "@/gui/screen/game/component/hud/SidebarItemTooltip";
import { RepeatState } from "@/gui/screen/game/production/RepeatState";
const tank = { name: "MTNK", uiName: "Name:MTNK", type: ObjectType.Vehicle, buildLimit: Infinity, cost: 700 };
const hero = { ...tank, name: "TANY", buildLimit: 1 };
const CLICK = { button: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, isTouch: false, touchDuration: undefined as number | undefined };
let queue: ProductionQueue, sent: string[], voices: string[], isEnabled: boolean, ui: any;
beforeEach(() => {
    [queue, sent, voices, isEnabled] = [new ProductionQueue(QueueType.Vehicles, 30, 30), [], [], true];
    const production = { getQueueForObject: () => queue, isAvailableForProduction: () => true, hasFactoryFor: () => true };
    const player = { production, getOwnedObjectsByType: () => [] }, game = { currentTick: 0, status: 1 };
    const actionFactory = { create: () => ({}) };
    const actionQueue = {
        push: ({ updateType, item, quantity }: any) => {
            sent.push([UpdateType[updateType], item?.name, quantity].filter((part) => part !== undefined).join(" "));
            if (updateType === UpdateType.Add) {
                queue.push(item, quantity, item.cost);
            }
            else if (updateType === UpdateType.Cancel) {
                queue.pop(item, quantity);
            }
            else {
                queue.status = updateType === UpdateType.Pause ? QueueStatus.OnHold : QueueStatus.Active;
            }
        },
    };
    ui = new CombatantUi(game, player, true, actionQueue, actionFactory, { updateFromQueue() { } }, ...Array(3).fill({}) as [any, any, any], {}, { play() { } }, { play: (name: string) => voices.push(name) },
        {}, {}, {}, {}, {}, {}, undefined, {}, {}, {}, {});
    ui.worldInteraction = { isEnabled: () => isEnabled, getLastKeyModifiers: () => undefined };
    queue.onUpdate.subscribe(() => ui.repeats.notice(queue));
});
const click = (more: Partial<typeof CLICK> = {}, rules: any = tank) => {
    ui.handleSidebarSlotClick({ ...CLICK, ...more, target: { type: SidebarItemTargetType.Techno, rules } });
    return sent.splice(0);
};
test("Alt and a click switch the repetition on and off, a usual click does not", () => {
    expect(click()).toEqual(["Add MTNK 1"]);
    expect(ui.repeats.isOn(tank)).toBe(false);
    expect(click({ altKey: true })).toEqual(["Add MTNK 1"]);
    expect(ui.repeats.isOn(tank)).toBe(true);
    expect(click({ altKey: true })).toEqual(["Cancel MTNK 1"]);
    expect(ui.repeats.isOn(tank)).toBe(false);
});
test("a finger that stays on the icon does the same, a short one orders one", () => {
    expect(click({ isTouch: true, touchDuration: 700 })).toEqual(["Add MTNK 2"]);
    expect(ui.repeats.isOn(tank)).toBe(true);
    expect(click({ isTouch: true, touchDuration: 120 })).toEqual(["Add MTNK 1"]);
    click({ isTouch: true, touchDuration: 700 });
    expect(ui.repeats.isOn(tank)).toBe(false);
});
test("the right button holds, then cancels both and ends the repetition", () => {
    click({ altKey: true });
    expect(click({ button: 2 })).toEqual(["Pause"]);
    expect(ui.repeats.isOn(tank)).toBe(true);
    expect(click()).toEqual(["Resume"]);
    click({ button: 2 });
    expect(click({ button: 2 })).toEqual(["Cancel MTNK 2"]);
    expect([ui.repeats.isOn(tank), queue.currentSize, voices]).toEqual([false, 0, ["EVA_Canceled"]]);
    expect(click({ button: 2 })).toEqual([]);
    expect(voices.length).toBe(1);
});
test("heroes are ordered once, with a long touch they are held as before", () => {
    expect(click({ altKey: true }, hero)).toEqual(["Add TANY 1"]);
    expect(ui.repeats.isOn(hero)).toBe(false);
    expect(click({ isTouch: true, touchDuration: 700 }, hero)).toEqual(["Pause"]);
});
test("without a repetition the right button and Shift do what they did", () => {
    click({ shiftKey: true });
    expect(queue.currentSize).toBe(5);
    click({ button: 2 });
    expect(click({ button: 2 })).toEqual(["Cancel MTNK 1"]);
    expect(click({ button: 2, shiftKey: true })).toEqual(["Cancel MTNK 4"]);
});
test("nothing happens while the match takes no orders", () => {
    isEnabled = false;
    expect(click({ altKey: true })).toEqual([]);
    expect(ui.repeats.isOn(tank)).toBe(false);
});
test("a dark icon can only be switched on and off", () => {
    const item: any = { disabled: true, target: { rules: tank } }, seen: any[] = [];
    const card = Object.create(SidebarCard.prototype);
    Object.assign(card, {
        props: { slots: 1, zIndex: 0, sidebarModel: { activeTab: { items: [item] } }, onSlotClick: (event: any) => seen.push(event) }, pagingOffset: 0,
    });
    const press = (more: Partial<typeof CLICK>) => {
        const { length } = seen;
        card.clickSlot(0, { ...CLICK, ...more });
        return seen.length > length;
    };
    const answers = (repeat: RepeatState) => {
        item.repeat = repeat;
        return [press({}), press({ altKey: true }), press({ button: 2 }), press({ isTouch: true, touchDuration: 700 })];
    };
    expect(answers(RepeatState.Impossible)).toEqual([false, false, false, false]);
    expect(answers(RepeatState.Off)).toEqual([false, true, false, true]);
    expect(answers(RepeatState.Waiting)).toEqual([false, true, true, true]);
    item.disabled = false;
    expect(answers(RepeatState.Off)).toEqual([true, true, true, true]);
});
test("the tooltip says how to end it", () => {
    const strings = { get: (key: string) => key };
    const describe = (repeat?: RepeatState) => describeSidebarItem({ target: { type: SidebarItemTargetType.Techno, rules: tank }, progress: 0, status: SidebarItemStatus.Idle, repeat }, {}, strings).note?.text;
    expect([undefined, RepeatState.Off, RepeatState.On, RepeatState.Waiting].map(describe)).toEqual([undefined, undefined, "TS:RepeatOn", "TS:RepeatWaiting"]);
});
