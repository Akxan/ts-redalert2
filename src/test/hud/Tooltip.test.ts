import { describe, expect, test } from "bun:test";
import { NotifyTick } from "@/game/trait/interface/NotifyTick";
import { ProductionQueue, QueueStatus, QueueType } from "@/game/player/production/ProductionQueue";
import { ProductionTrait } from "@/game/trait/ProductionTrait";
import { describeSidebarItem, estimateBuildSeconds } from "@/gui/screen/game/component/hud/SidebarItemTooltip";
import { SidebarItemStatus, SidebarItemTargetType } from "@/gui/screen/game/component/hud/viewmodel/SidebarModel";
import { isWrittenInPixels, placeTooltip } from "@/gui/screen/game/worldInteraction/Tooltip";
const general = { buildSpeed: 0.7, multipleFactory: 0.8, wallBuildSpeedCoefficient: 0.5 };
const strings = { get: (key: string): string => key.replace("Name:", "") };
interface Buildable {
    uiName: string;
    cost: number;
    power?: number;
    wall?: boolean;
    buildTimeMultiplier: number;
}
const createProduction = (factoryCount: number, buildSpeedModifier: number) => ({
    buildSpeedModifier,
    getQueueTypeForObject: () => QueueType.Vehicles,
    getFactoryTypeForQueueType: () => 1,
    getFactoryCount: () => factoryCount,
});
/** Lets the simulation build the object and counts the ticks. */
function countBuildTicks(rules: Buildable, factoryCount: number, buildSpeedModifier: number): number {
    const lists = { buildingRules: new Map(), infantryRules: new Map(), vehicleRules: new Map(), aircraftRules: new Map() };
    const trait = new ProductionTrait({ general, ...lists }, { value: false });
    const tick = trait[NotifyTick.onTick] as (this: ProductionTrait, game: object) => void;
    const queue = new ProductionQueue(QueueType.Vehicles, 10, 10);
    queue.push(rules, 1, rules.cost);
    const player = { credits: 100000, production: { ...createProduction(factoryCount, buildSpeedModifier), getAllQueues: () => [queue] } };
    const game = { getCombatants: () => [player], events: { dispatch: (): void => { } } };
    let ticks = 0;
    while (queue.status !== QueueStatus.Ready && ticks < 20000) {
        tick.call(trait, game);
        ticks++;
    }
    return ticks;
}
describe("build time in the tooltip", () => {
    const cases: [Partial<Buildable>, number, number][] = [
        [{ cost: 700 }, 1, 1],
        [{ cost: 1750 }, 1, 1],
        [{ cost: 1750 }, 3, 1],
        [{ cost: 1200 }, 2, 0.5],
        [{ cost: 100, wall: true }, 1, 1],
        [{ cost: 3000, buildTimeMultiplier: 1.5 }, 1, 0.75],
        [{ cost: 50 }, 1, 1],
    ];
    test("is the time the simulation really needs", () => {
        for (const [changes, factoryCount, speed] of cases) {
            const rules: Buildable = { uiName: "Name:X", cost: 0, buildTimeMultiplier: 1, ...changes };
            const seconds = estimateBuildSeconds(rules, rules.cost, createProduction(factoryCount, speed), general);
            expect(Math.abs(seconds * 15 - countBuildTicks(rules, factoryCount, speed))).toBeLessThanOrEqual(1);
        }
    });
    test("is left out when it cannot be told", () => {
        const rules: Buildable = { uiName: "Name:X", cost: 700, buildTimeMultiplier: 1 };
        expect(estimateBuildSeconds(rules, 700, createProduction(1, 0), general)).toBe(0);
    });
});
describe("details of a build icon", () => {
    const tank: Buildable = { uiName: "Name:MTNK", cost: 700, buildTimeMultiplier: 1 };
    const model = { player: { production: createProduction(1, 1) }, game: { rules: { general } }, computePurchaseCost: () => 630 };
    const item = (status: SidebarItemStatus, progress: number, rules: Partial<Buildable> = tank, type = SidebarItemTargetType.Techno) =>
        ({ target: { type, rules: rules as Buildable }, status, progress });
    const texts = (...args: Parameters<typeof item>): string[] => describeSidebarItem(item(...args), model, strings).rows.map(({ text }) => text);
    test("name, price after discounts and time", () => {
        const details = describeSidebarItem(item(SidebarItemStatus.Idle, 0), model, strings);
        expect(details.title).toBe("MTNK");
        expect(details.rows[0]).toMatchObject({ text: "$630", tone: "cost" });
        expect(details.rows).toHaveLength(2);
    });
    test("the time runs down while the item is in the works and is gone when it is ready", () => {
        const [, full] = texts(SidebarItemStatus.Idle, 0);
        const [, half] = texts(SidebarItemStatus.Started, 0.5);
        const read = (time: string): number => time.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
        expect(Math.abs(read(full) / 2 - read(half))).toBeLessThanOrEqual(1);
        expect(texts(SidebarItemStatus.Ready, 1)).toEqual(["$630"]);
    });
    test("power is good or bad news", () => {
        const rows = (power: number) => describeSidebarItem(item(SidebarItemStatus.Ready, 1, { ...tank, power }), model, strings).rows;
        expect(rows(200)[1]).toMatchObject({ text: "+200", tone: "good" });
        expect(rows(-50)[1]).toMatchObject({ text: "-50", tone: "bad" });
        expect(rows(0)).toHaveLength(1);
    });
    test("a super weapon has a recharge time and no price", () => {
        const nuke = { uiName: "Name:NUKE", rechargeTime: 10 };
        expect(texts(SidebarItemStatus.Started, 0.5, nuke, SidebarItemTargetType.Special)).toEqual(["05:00"]);
    });
    test("an observer sees what is known without a player", () => {
        const details = describeSidebarItem(item(SidebarItemStatus.Idle, 0), {}, strings);
        expect(details.rows.map(({ text }) => text)).toEqual(["$700"]);
    });
});
describe("place of a tooltip", () => {
    const viewport = { x: 100, y: 50, width: 800, height: 600 };
    const size = { width: 160, height: 40 };
    test("beside the pointer, on the other side at the edge", () => {
        expect(placeTooltip({ x: 300, y: 200 }, viewport, size)).toEqual({ x: 320, y: 220 });
        expect(placeTooltip({ x: 890, y: 640 }, viewport, size)).toEqual({ x: 710, y: 580 });
        expect(placeTooltip({ x: 300, y: 600 }, viewport, size, 500)).toEqual({ x: 320, y: 500 - size.height });
    });
    test("never leaves the viewport", () => {
        for (let x = 0; x <= 1000; x += 50) {
            for (let y = 0; y <= 800; y += 50) {
                const place = placeTooltip({ x, y }, viewport, size);
                expect(place.x >= 100 && place.x + 160 <= 900 && place.y >= 50 && place.y + 40 <= 650).toBe(true);
            }
        }
    });
});
describe("letters of the lines below the name", () => {
    test("figures stand in pixel digits, words of every language in the font of the interface", () => {
        expect(["$2000", "01:23", "-50", "+200"].every(isWrittenInPixels)).toBe(true);
        expect(["Click: select one", "Double-click: select all 6", "Clic: seleccionar una", "单击：选中一个"].some(isWrittenInPixels)).toBe(false);
    });
});
