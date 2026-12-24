import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { StorageKey } from '@/LocalPrefs';
import { BreachCause } from '@/game/breach/groundTypes';
import { EventType } from '@/game/event/EventType';
import { LandType } from '@/game/type/LandType';
import { Strings } from '@/data/Strings';
import { BreachLesson } from '@/gui/screen/game/BreachLesson';
import { describeRock } from '@/gui/screen/game/worldInteraction/describeRock';
const texts = (name: string) => JSON.parse(readFileSync(new URL(`../../../public/res/locale/${name}.json`, import.meta.url), 'utf8')) as Record<string, string>;
const zh = texts('zh-CN'), en = texts('en-US'), me = { name: 'me' };
const warhead = (wall: boolean) => ({ rules: { wall, wallAbsoluteDestroyer: false, infDeath: 1, cellSpread: 0, name: wall ? 'AP' : 'SA', verses: new Map([[0, 1]]) } });
const armed = (wall: boolean) => ({ owner: me, primaryWeapon: { warhead: warhead(wall), rules: { damage: 90 } } });
function look(state: object | undefined, { tile = {}, things = [] as object[], selected = [] as object[], isShrouded = false } = {}) {
    const game = {
        breachTrait: { describe: () => state }, rules: { combatDamage: { ivanWarhead: 'IvanWH', c4Warhead: 'C4WH' } },
        mapShroudTrait: { getPlayerShroud: () => ({ isShrouded: () => isShrouded }) }, map: { getObjectsOnTile: () => things },
    };
    return describeRock(tile, { game, strings: new Strings(zh), player: me, getSelectedUnits: () => selected });
}
const wall = { kind: 'wall', damage: 0, isHeld: false };
describe('what the pointer tells about rock', () => {
    test('names a cliff and how far it has cracked', () => {
        expect(look(wall)).toMatchObject({ title: '崖壁', health: 1, rows: [{ text: '坦克、火箭和炸弹能炸塌' }] });
        expect(look({ ...wall, damage: 0.604 })).toMatchObject({ rows: [{ text: '已开裂 60%', tone: 'cost' }] });
        expect(look({ ...wall, isHeld: true })).toMatchObject({ rows: [{ text: '被上面的建筑撑住了', tone: 'bad' }] });
        expect(look({ ...wall, isHeld: true, isNeeded: true })).toMatchObject({ rows: [{ text: '上面还有人，这是他们唯一的下山路', tone: 'bad' }] });
    });
    test('counts what is left of a slope, and has nothing more to do on a finished way', () => {
        const slope = { kind: 'slope', damage: 0.5, isHeld: false, stepsLeft: 5 };
        expect(look(slope, { tile: { landType: LandType.Rubble } })).toMatchObject({ title: '碎石坡', health: 0.5, rows: [{ text: '再轰 5 段打通' }] });
        expect(look(slope, { tile: { landType: LandType.Gravel } })).toMatchObject({ title: '砾石坡' });
        expect(look({ ...slope, stepsLeft: 0 })).toEqual({ title: '炸开的路', rows: [] });
    });
    test('knows boulders, barriers and rocky ground', () => {
        const rock = { kind: 'rock', damage: 0, isHeld: false }, thing = (isARock: boolean, isOverlay = true) => ({ isOverlay: () => isOverlay, isTerrain: () => !isOverlay, rules: { isARock } });
        expect(look(rock, { things: [thing(true)] })!.title).toBe('巨石');
        expect(look(rock, { things: [thing(false)] })!.title).toBe('障碍物');
        expect(look(rock, { things: [thing(false, false)] })!.title).toBe('障碍物');
        expect(look(rock)!.title).toBe('岩石地面');
    });
    test('warns those who only have rifles', () => {
        expect(look(wall, { selected: [armed(false)] })!.rows[0]).toMatchObject({ text: '所选部队炸不动它', tone: 'bad' });
        expect(look(wall, { selected: [armed(false), armed(true)] })!.rows[0].tone).toBe('plain');
    });
    test('says nothing about ground that cannot break or is hidden', () => {
        expect(look(undefined)).toBeUndefined();
        expect(look(wall, { isShrouded: true })).toBeUndefined();
    });
    test('has all texts in both languages', () => {
        const keys = Object.keys(zh).filter((key) => /^ts:(rock(?!et)|breakableterrain|hintbreach)/.test(key));
        expect(keys.length).toBe(18);
        for (const key of keys) {
            expect(en[key]).toBeTruthy();
            expect(en[key].match(/%s/g)?.length).toBe(zh[key].match(/%s/g)?.length);
        }
    });
});
describe('the lesson about ways through rock', () => {
    test('comes once, when a cliff falls where the player can see it', () => {
        const kept = new Map<string, string>(), said: string[] = [];
        let listener: ((event: object) => void) | undefined, isShrouded = true;
        const localPrefs = { getBool: (key: string) => kept.get(key) === 'true', setItem: (key: string, value: string) => kept.set(key, value) };
        const game = {
            breachTrait: {}, mapShroudTrait: { getPlayerShroud: () => ({ isShrouded: () => isShrouded }) },
            events: { subscribe: (type: EventType, on: (event: object) => void) => { expect(type).toBe(EventType.TerrainBreach); listener = on; return () => (listener = undefined); } },
        };
        const begin = () => new BreachLesson({ game, player: { isObserver: false }, strings: { get: (key) => key }, messageList: { addUiFeedbackMessage: (text) => said.push(text) }, localPrefs });
        begin();
        listener!({ cause: BreachCause.Collapse, center: {} });
        isShrouded = false;
        listener!({ cause: BreachCause.Rock, center: {} });
        expect(said).toEqual([]);
        listener!({ cause: BreachCause.Collapse, center: {} });
        expect(said).toEqual(['TS:RockLesson']);
        expect(listener).toBeUndefined();
        expect(kept.get(StorageKey.KnowsBreach)).toBe('true');
        begin();
        expect(listener).toBeUndefined();
    });
});
