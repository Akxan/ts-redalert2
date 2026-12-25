// Everybody who walks, by the image names of the game: how he looks, how he holds things and goes (stances.mjs, powers.mjs), what he can do
// (rigs.mjs). Each has a rig of his own, made for his height and width.
import * as ALLIES from './allies.mjs';
import * as DEAD from './dead.mjs';
import { person } from './figure.mjs';
import { PARACH } from './parachute.mjs';
import * as POWERS from './powers.mjs';
import * as REMAINS from './remains.mjs';
import { CIVIL, DUG_IN, LAND, SKY, WAR, WATER, rigOf } from './rigs.mjs';
import * as WALK from './shamble.mjs';
import * as SOVIETS from './soviets.mjs';
import * as S from './stances.mjs';

const { BOMB, FANATIC, HIP, SNIPER } = POWERS;
// name: [look, stance, families of clips, what differs from the stance, states]
export const PEOPLE = {
    GI: [ALLIES.GI, S.RIFLE, [WAR, WATER, SKY, DUG_IN], { front: 1 }, ['deployed']],
    GGI: [ALLIES.GGI, S.LAUNCHER, [LAND, DUG_IN], { load: 0.8, front: 2 }, ['deployed']], ENGINEER: [ALLIES.ENGINEER, S.CASE, [LAND]], ROCK: [ALLIES.ROCK, S.FLYER, [LAND, SKY]], SNIPE: [ALLIES.SNIPE, SNIPER, [LAND, DUG_IN], { load: 1 }], SPY: [ALLIES.SPY, S.PISTOL, [LAND]],
    TANY: [ALLIES.TANY, S.TWIN, [LAND, WATER]], SEAL: [ALLIES.SEAL, S.SWIMMER, [WAR, WATER]], SEALA: [ALLIES.SEALA, S.SWIMMER, [WAR, WATER]],
    CONS: [SOVIETS.CONS, S.SMG, [WAR]],
    FLAKT: [SOVIETS.FLAKT, S.LAUNCHER, [LAND, DUG_IN]], SHK: [SOVIETS.SHK, S.FISTS, [LAND]],
    IVAN: [SOVIETS.IVAN, BOMB, [LAND, DUG_IN], { size: 1.01, broad: 1.06 }], CIVAN: [SOVIETS.CIVAN, BOMB, [LAND, DUG_IN], { size: 1.01, broad: 1.06 }], TRST: [SOVIETS.TRST, FANATIC, [LAND, DUG_IN], { size: 0.98, broad: 0.96 }],
    BORIS: [SOVIETS.BORIS, S.SMG, [LAND], { size: 1.05, broad: 1.12, load: 1, front: 2, idle: ['flex', 'laugh'] }], DESO: [SOVIETS.DESO, HIP, [LAND, DUG_IN]], VLADIMIR: [SOVIETS.VLADIMIR, S.DUEL, [CIVIL], { size: 1.01, front: 2 }],
    SKELETON: [REMAINS.SKELETON, S.BARE, [CIVIL], {}, ['remains']], CHARRED: [REMAINS.CHARRED, S.BARE, [CIVIL]],
    ZCIVA: [DEAD.ZCIVA, WALK.REACHING, [WALK.GRAVE]], ZCIVB: [DEAD.ZCIVB, WALK.LOPSIDED, [WALK.GRAVE]], ZCIVC: [DEAD.ZCIVC, WALK.DRIFTING, [WALK.GRAVE]], ZCIVD: [DEAD.ZCIVD, WALK.LURCHING, [WALK.GRAVE]],
    ZSOLA: [DEAD.ZSOLA, WALK.LOPSIDED, [WALK.GRAVE], { limp: 0.7 }, ['bare']], ZSOLB: [DEAD.ZSOLB, WALK.REACHING, [WALK.GRAVE], { size: 1.02, broad: 1.08, front: 2 }, ['bare']],
    ZRUN: [DEAD.ZRUN, WALK.SPRINTING, [WALK.GRAVE]], ZSPIT: [DEAD.ZSPIT, WALK.SPITTING, [WALK.GRAVE]], ZBURST: [DEAD.ZBURST, WALK.WADDLING, [WALK.GRAVE]], ZBRUTE: [DEAD.ZBRUTE, WALK.POUNDING, [WALK.GRAVE]], ZBOSS: [DEAD.ZBOSS, WALK.TOWERING, [WALK.GRAVE]],
};
const own = Object.fromEntries(Object.entries(PEOPLE).map(([name, [look, stance, families, more, states]]) => [name, { look, stance: { ...stance, ...more }, families, states }]));
export const rigs = Object.fromEntries(Object.entries(own).map(([name, { stance, families }]) => [name, rigOf(stance, ...families)]));
export const models = { ...Object.fromEntries(Object.entries(own).map(([name, { look, stance: { size = 1, broad = 1 }, states }]) => [name, { kind: 'person', real: true, rig: name, ...(states && { states }), build: person({ ...look, size, broad }) }])), PARACH };
