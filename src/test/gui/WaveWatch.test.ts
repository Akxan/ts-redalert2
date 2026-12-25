import { expect, test } from "bun:test";
import { PixelIcons } from "@/engine/gfx/pixel/PixelIcons";
import { EventType } from "@/game/event/EventType";
import { HordeEvent, HordeNews } from "@/game/event/HordeEvent";
import { HordePhase } from "@/game/horde/HordeTrait";
import { WaveWatch } from "@/gui/screen/game/alarm/WaveWatch";
import { tellWave } from "@/gui/screen/game/component/hud/SuperWeaponTimers";
import { LastRadarEventCmd } from "@/gui/screen/game/worldInteraction/keyboard/command/LastRadarEventCmd";
const strings = { get: (key: string, ...args: unknown[]) => args.length ? `${key}(${args.join(",")})` : key };
const base = { tile: { rx: 50, ry: 50 } }, player = { buildings: new Set([base]), isCombatant: () => true, getOwnedObjects: () => [base] };
const north = { rx: 20, ry: 20 }, east = { rx: 80, ry: 20 };
function begin() {
    const hordeTrait = { phase: HordePhase.Break, wave: 4, places: [] as object[], isComing: false }, game = { hordeTrait, speed: { value: 1 }, getCombatants: () => [player] }, watch = new WaveWatch(game, player, strings);
    let now = 1000;
    const wait = (time: number): number => {
        for (const end = now + time; now < end;) {
            watch.update(now += 100);
        }
        return watch.crowds.length;
    };
    return { hordeTrait, game, watch, wait };
}
test("the places of a wave are shown from the warning until a little after the last one has come out there", () => {
    const { hordeTrait, game, watch, wait } = begin();
    expect(wait(5000)).toBe(0);
    Object.assign(hordeTrait, { places: [north, east], isComing: true });
    expect(wait(60000)).toBe(2);
    expect(watch.crowds.map(({ tile, wave, from }) => [tile, wave, from])).toEqual([[north, 4, "TS:FromSide(TS:Side:0)"], [east, 4, "TS:FromSide(TS:Side:2)"]] as any);
    const [first] = watch.crowds;
    Object.assign(hordeTrait, { phase: HordePhase.Wave });
    wait(1000);
    // The same signs stay, nobody reads the same twice.
    expect(watch.crowds[0]).toBe(first);
    hordeTrait.isComing = false;
    expect(wait(7000)).toBe(2);
    // The time in which the match stands still does not count.
    game.speed.value = Number.EPSILON;
    expect(wait(60000)).toBe(2);
    game.speed.value = 1;
    expect(wait(1500)).toBe(0);
});
test("nothing is left of them when the match is over, and nobody without any place at home hears of a side", () => {
    const { hordeTrait, wait } = begin();
    Object.assign(hordeTrait, { places: [north], isComing: true });
    expect(wait(1000)).toBe(1);
    hordeTrait.phase = HordePhase.Over;
    expect(wait(1000)).toBe(0);
    const { game, hordeTrait: other, wait: waitThere } = begin();
    game.getCombatants = () => [];
    Object.assign(other, { places: [north], isComing: true });
    player.isCombatant = () => false;
    expect(waitThere(1000)).toBe(0);
    player.isCombatant = () => true;
});
test("the key leads to the places before the wave is there", () => {
    const went: number[] = [], command = new LastRadarEventCmd(player, { fights: [] }, { computeCameraPanFromTile: (rx: number) => rx }, { setPan: (rx: number) => went.push(rx) });
    command.handleGameEvent(new HordeEvent(HordeNews.Coming, 4));
    expect(command.execute()).toBe(false);
    const event = new HordeEvent(HordeNews.Near, 4, [north, east] as any);
    expect(event.type).toBe(EventType.Horde);
    command.handleGameEvent(event);
    [1, 2, 3].forEach(() => command.execute());
    expect(went).toEqual([80, 20, 80]);
    command.handleGameEvent(new HordeEvent(HordeNews.Few, 9, [{ rx: 50, ry: 50 }] as any));
    command.execute();
    expect(went[3]).toBe(50);
});
test("the row counts down to a wave and then says how many are left of it", () => {
    const horde = { phase: HordePhase.Break, wave: 5, left: 39, opts: { waves: 15 } } as any;
    expect(tellWave(strings, horde)).toEqual({ label: "TS:ZombieNext(5,15)", text: undefined });
    expect(tellWave(strings, { ...horde, phase: HordePhase.Wave })).toEqual({ label: "TS:ZombieWaveOf(5,15)", text: "TS:ZombieLeft(39)" });
    const endless = { ...horde, opts: { waves: 0 } };
    expect(tellWave(strings, endless).label).toBe("TS:ZombieNextEndless(5)");
    expect(tellWave(strings, { ...endless, phase: HordePhase.Wave }).label).toBe("TS:ZombieWave(5)");
});
test("the skull is as wide in every row", () => {
    expect(new Set(PixelIcons.skull.map((row) => row.length)).size).toBe(1);
});
