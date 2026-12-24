import { describe, expect, test } from "bun:test";
import { ShroudType } from "@/game/map/MapShroud";
import { RadarEventType } from "@/game/rules/general/RadarRules";
import { getPingSize, getPingStyle } from "@/gui/screen/game/component/MinimapPing";
import { getBlipColor, type BlipUnit, type BlipViewer } from "@/gui/screen/game/component/hud/radar/RadarBlips";
import { getSweepPosition } from "@/gui/screen/game/component/hud/radar/RadarSweep";
const owner = (hex: number) => ({ color: { asHex: () => hex } });
const me = owner(0x0000ff);
const enemy = owner(0xff0000);
const unit = (changes: Partial<BlipUnit> = {}): BlipUnit => ({
    name: "TANK",
    owner: enemy,
    tile: { dx: 0, dy: 0 },
    isSpawned: true,
    isInfantry: () => false,
    ...changes,
});
const viewer = (changes: Partial<BlipViewer> = {}): BlipViewer => ({
    player: me,
    alliances: { haveSharedIntel: (one, other) => one === other },
    shroud: { getShroudType: () => ShroudType.Explored },
    paradropPlane: "PDPLANE",
    ...changes,
});
describe("units on the radar", () => {
    test("have the colour of their owner", () => {
        expect(getBlipColor(unit(), viewer())).toBe(0xff0000);
        expect(getBlipColor(unit({ owner: me }), viewer())).toBe(0x0000ff);
    });
    test("nothing leaks out of the shroud, except the paradrop plane everybody hears", () => {
        const shroud = { getShroudType: () => ShroudType.Unexplored };
        expect(getBlipColor(unit(), viewer({ shroud }))).toBeUndefined();
        expect(getBlipColor(unit({ name: "PDPLANE" }), viewer({ shroud }))).toBe(0xff0000);
    });
    test("a cloaked enemy is not shown, an own cloaked unit is", () => {
        const cloakableTrait = { isCloaked: () => true };
        expect(getBlipColor(unit({ cloakableTrait }), viewer())).toBeUndefined();
        expect(getBlipColor(unit({ cloakableTrait, owner: me }), viewer())).toBe(0x0000ff);
        expect(getBlipColor(unit({ cloakableTrait }), viewer({ player: undefined }))).toBe(0xff0000);
    });
    test("a disguised enemy shows the colour it pretends to have", () => {
        const spy = unit({ disguiseTrait: { getDisguise: () => ({ owner: me }) } });
        expect(getBlipColor(spy, viewer())).toBe(0x0000ff);
        const seer = { ...me, sharedDetectDisguiseTrait: { has: (object: BlipUnit) => object === spy } };
        expect(getBlipColor(spy, viewer({ player: seer }))).toBe(0xff0000);
        const tree = unit({ disguiseTrait: { getDisguise: () => ({}) } });
        expect(getBlipColor(tree, viewer())).toBeUndefined();
    });
    test("units that are gone or hidden by the rules are left out", () => {
        expect(getBlipColor(unit({ isSpawned: false }), viewer())).toBeUndefined();
        expect(getBlipColor(unit({ radarInvisible: true }), viewer())).toBeUndefined();
    });
});
describe("sweep line", () => {
    test("crosses the whole radar in whole art pixels and then rests", () => {
        const width = 140;
        let last = -Infinity;
        let time = 0;
        for (; getSweepPosition(time, width) >= 0; time += 16) {
            const position = getSweepPosition(time, width);
            expect(position % 2).toBe(0);
            expect(position).toBeGreaterThanOrEqual(last);
            last = position;
        }
        expect(last).toBeGreaterThanOrEqual(width);
        expect(getSweepPosition(time + 6000, width)).toBe(-1);
        expect(getSweepPosition(time + 7100, width)).toBeGreaterThanOrEqual(0);
    });
});
describe("pings", () => {
    const rules = { eventMinRadius: 8, eventSpeed: 1 };
    test("close in on the place and stop at the size of the rules", () => {
        let last = getPingSize(0, rules);
        expect(last).toBe(15 * 8);
        for (let elapsed = 0; elapsed < 4000; elapsed += 60) {
            const size = getPingSize(elapsed, rules);
            expect(size % 4).toBe(0);
            expect(size).toBeLessThanOrEqual(last);
            last = size;
        }
        expect(last).toBe(8);
        expect(getPingSize(Infinity, rules)).toBe(8);
    });
    test("an attack on the own base stands out, unknown events look like combat", () => {
        expect(getPingStyle(RadarEventType.BaseUnderAttack).urgent).toBe(true);
        expect(getPingStyle(RadarEventType.GenericCombat).urgent).toBe(false);
        expect(getPingStyle(99 as RadarEventType)).toBe(getPingStyle(RadarEventType.GenericCombat));
    });
});
