import { beforeEach, expect, test } from "bun:test";
import { getRimDistance, overlap, placeAtEdge, type Rect } from "@/gui/screen/game/alarm/alarmPlaces";
import { FightWatch } from "@/gui/screen/game/alarm/FightWatch";
import { LastRadarEventCmd } from "@/gui/screen/game/worldInteraction/keyboard/command/LastRadarEventCmd";
import { EventType } from "@/game/event/EventType";
import { RadarEventType } from "@/game/rules/general/RadarRules";
const me = { name: "me" }, foe = { name: "foe" };
let hurt: (event: object) => void, game: { speed: { value: number }; events: object }, watch: FightWatch, now: number;
const unit = (rx: number, ry: number, more = {}): any => ({ owner: me, tile: { rx, ry }, rules: {}, isTechno: () => true, ...more });
const hit = (target: any, attacker: any = { player: foe }): void => hurt({ target, attacker });
/** Milliseconds, picture by picture. */
const wait = (time: number): void => {
    for (const end = now + time; now < end;) {
        watch.update(now += 50);
    }
};
beforeEach(() => {
    now = 1000;
    game = { speed: { value: 1 }, events: { subscribe: (_type: EventType, listener: typeof hurt) => (hurt = listener, () => { }) } };
    watch = new FightWatch(game, me);
    watch.init();
    watch.update(now);
});
test("hits near to each other are one fight, others are another one", () => {
    const [tank, dog, miner] = [unit(50, 50), unit(55, 48), unit(90, 20)];
    [tank, dog, miner, tank].forEach((target) => hit(target));
    expect(watch.fights.map(({ victims }) => victims.size)).toEqual([2, 1]);
    expect(watch.fights[0].victim).toBe(tank);
});
test("a fight is over a few seconds after the last hit, but not while the match stands still", () => {
    hit(unit(50, 50));
    wait(4000);
    expect(watch.fights.length).toBe(1);
    expect(watch.getHeat(watch.fights[0])).toBeCloseTo(1 / 3, 1);
    game.speed.value = Number.EPSILON;
    wait(60000);
    expect(watch.fights.length).toBe(1);
    game.speed.value = 1;
    wait(2100);
    expect(watch.fights.length).toBe(0);
});
test("the same place is news again only after a while", () => {
    const again = (): boolean => {
        hit(unit(52, 50));
        return watch.fights[0].isKnown;
    };
    expect(again()).toBe(false);
    wait(7000);
    expect(again()).toBe(true);
    wait(26000);
    expect(again()).toBe(false);
});
test("what the player does himself, the units of others and the planes of a carrier are no alarm", () => {
    hit(unit(1, 1), { player: me });
    hit(unit(1, 1, { owner: foe }));
    hit(unit(1, 1, { rules: { spawned: true } }));
    hit({ isTechno: () => false, owner: me });
    expect(watch.fights).toEqual([]);
});
test("something unknown is told and does no harm", () => {
    const { error } = console, told: any[] = [];
    // Other tests count the calls of the real one.
    console.error = (...args: any[]) => told.push(args);
    try {
        hurt({});
    }
    finally {
        console.error = error;
    }
    expect(told.length).toBe(1);
    expect(watch.fights).toEqual([]);
});
test("the sign goes along with the unit, and after its end with another one that is there", () => {
    const [tank, dog] = [unit(50, 50), unit(53, 50)];
    hit(dog);
    hit(tank);
    tank.tile = { rx: 57, ry: 50 };
    wait(50);
    expect(watch.fights[0].tile.rx).toBe(57);
    tank.isDestroyed = true;
    wait(50);
    expect(watch.fights[0].victim).toBe(dog);
    dog.isDestroyed = true;
    dog.tile = undefined;
    wait(50);
    expect(watch.fights[0].tile.rx).toBe(53);
});
const view: Rect = { x: 0, y: 0, width: 1000, height: 600 }, size = { width: 50, height: 40 };
test("a sign stands at the edge on the way to the place", () => {
    expect(placeAtEdge({ x: 3000, y: 300 }, view, size, [])).toEqual({ x: 950, y: 280 });
    expect(placeAtEdge({ x: 500, y: -900 }, view, size, [])).toEqual({ x: 475, y: 0 });
    const corner = placeAtEdge({ x: -4000, y: 4000 }, view, size, []);
    expect(corner.y).toBe(560);
    expect(corner.x).toBeGreaterThan(0);
});
test("it goes around other parts of the interface and never leaves the view", () => {
    const panel: Rect = { x: 0, y: 420, width: 330, height: 180 }, badge: Rect = { x: 890, y: 60, width: 110, height: 40 };
    for (let angle = 0; angle < 360; angle += 3) {
        const target = { x: 500 + 2000 * Math.cos(angle * Math.PI / 180), y: 300 + 2000 * Math.sin(angle * Math.PI / 180) };
        const sign = { ...placeAtEdge(target, view, size, [panel, badge]), ...size };
        expect([panel, badge].some((other) => overlap(sign, other))).toBe(false);
        expect(sign.x >= 0 && sign.y >= 0 && sign.x <= 950 && sign.y <= 560).toBe(true);
    }
});
test("the rim of a tile in every direction", () => {
    expect(getRimDistance(size, 0)).toBe(25);
    expect(getRimDistance(size, Math.PI / 2)).toBe(20);
    expect(getRimDistance(size, Math.PI)).toBeCloseTo(25, 6);
});
test("the key goes to the newest fight first, then to losses, and to finished units last", () => {
    const went: number[] = [], command = new LastRadarEventCmd(me, watch, { computeCameraPanFromTile: (rx: number) => rx }, { setPan: (rx: number) => went.push(rx) });
    expect(command.execute()).toBe(false);
    const type = (value: boolean) => ({ isUnit: () => value, isProjectile: () => false });
    command.handleGameEvent({ type: EventType.ObjectDestroy, target: { ...unit(10, 10), ...type(true) } });
    command.handleGameEvent({ type: EventType.RadarEvent, target: me, radarEventType: RadarEventType.BaseUnderAttack, tile: { rx: 30, ry: 10 } });
    hit(unit(50, 10));
    wait(100);
    hit(unit(90, 10));
    // It was only just finished, and yet nobody needs to see it before the fights.
    command.handleGameEvent({ type: EventType.FactoryProduceUnit, target: unit(70, 10) });
    command.handleGameEvent({ type: EventType.FactoryProduceUnit, target: unit(71, 10, { owner: foe }) });
    for (let i = 0; i < 6; i++) {
        expect(command.execute()).toBe(true);
    }
    expect(went).toEqual([90, 50, 30, 10, 70, 90]);
});
