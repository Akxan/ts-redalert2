import type { LoadedModel } from '@/engine/view3d/model/ModelLibrary';
import type { ModelDef } from '@/engine/view3d/model/ModelPack';
/** Movements of bodies, in the groups in which they are offered. The text key of a movement ends with its name. */
export const CLIP_GROUPS: readonly { readonly title: string; readonly clips: readonly string[] }[] = [
    { title: 'TS:ShowCalm', clips: ['Ready', 'Walk', 'Panic', 'Jump', 'Guard', 'Idle1', 'Idle2', 'Cheer', 'Rise', 'Wake'] },
    { title: 'TS:ShowFight', clips: ['FireUp', 'Down', 'Prone', 'Crawl', 'FireProne', 'Up'] },
    { title: 'TS:ShowDeploy', clips: ['Deploy', 'Deployed', 'DeployedFire', 'DeployedIdle', 'Undeploy'] },
    { title: 'TS:ShowFalling', clips: ['Die1', 'Die1_2', 'Die1_3', 'Die2', 'Die2_2', 'Die3', 'Die4', 'Die5'] },
    { title: 'TS:ShowSwimming', clips: ['Swim', 'Tread', 'WetAttack', 'WetIdle1', 'WetIdle2', 'WetDie1', 'WetDie2'] },
    { title: 'TS:ShowAirborne', clips: ['Fly', 'Hover', 'FireFly', 'Paradrop', 'Tumble', 'AirDeathStart', 'AirDeathFalling', 'AirDeathFinish'] },
];
/** Those that take place in the water, in the air, and behind sandbags. */
export const WATER_CLIP = /^(Swim|Tread|Wet)/;
export const AIR_CLIP = /^(Fly|Hover|FireFly|Paradrop|Tumble|AirDeath(Start|Falling))$/;
export const DEPLOYED_CLIP = /^(Deploy|Undeploy)/;
export const FALLING_CLIP = /Die|Death/;
export const FIRE_CLIP = /Fire|Attack/;
/** What the visitor can switch on and off, or start. */
export type Action = 'drives' | 'aims' | 'fires' | 'works' | 'opens' | 'builds';
/** Parts that turn where the model aims, and those that jump back with a shot. */
export const TURRET = /^turret\d?$/;
export const BARREL = /^barrel\d?$/;
/** Runs only while somebody works with it. */
const WORK = /^(cutter|conveyor|harvest|unload|pour|spark|field|mixer|saw|jib|crane)/;
/** The match opens them, they do not swing by the clock. */
const DOORS = /^((G|N)A(GATE|MISL)|GAWEAP_[23]|NAWEAP_[24]|lift|ramp|bay)/;
/** States that follow from what happens to the thing, in the order in which they are offered. The text key of a state ends with its name. */
export const STATES = ['', 'occupied', 'damaged', 'flooded', 'ruin', 'wreck', 'remains'];
export function isWork(anim: string): boolean {
    return WORK.test(anim);
}
export function isDoor(anim: string): boolean {
    return DOORS.test(anim);
}
export function isBody({ kind }: ModelDef): boolean {
    return kind === 'person' || kind === 'animal';
}
export function isMachine({ kind }: ModelDef): boolean {
    return kind === 'vehicle' || kind === 'ship' || kind === 'aircraft';
}
/** States the visitor can choose for all of them together. Those of single pieces, such as the parts of a bridge, stay with the exhibit. */
export function listStates(models: readonly Pick<LoadedModel, 'def'>[]): string[] {
    return STATES.filter((state) => !state || models.some(({ def }) => def.states?.[state] && !(isBody(def) && state === 'deployed')));
}
/** Movements at least one of them knows, by group. */
export function listClips(models: readonly Pick<LoadedModel, 'def' | 'clip'>[]): { title: string; clips: string[] }[] {
    const moving = models.filter(({ def }) => def.rig || def.clips);
    return CLIP_GROUPS.map(({ title, clips }) => ({ title, clips: clips.filter((name) => moving.some((model) => model.clip(name))) }))
        .filter(({ clips }) => clips.length);
}
export function listActions(models: readonly Pick<LoadedModel, 'def'>[]): Action[] {
    const has = (test: (def: ModelDef) => boolean) => models.some(({ def }) => !isBody(def) && test(def));
    const hasAnim = (test: (name: string) => boolean) => (def: ModelDef) => Object.keys(def.anims ?? {}).some(test);
    const hasPart = (pattern: RegExp) => (def: ModelDef) => def.parts.some(({ name }) => pattern.test(name));
    const actions: [Action, boolean][] = [
        // What moves on legs has its movements to choose from.
        ['drives', has((def) => isMachine(def) && !def.clips)],
        ['aims', has(hasPart(TURRET))],
        ['fires', has((def) => !def.clips && !!def.points?.muzzle)],
        ['works', has(hasAnim(isWork))],
        ['opens', has(hasAnim(isDoor))],
        ['builds', has(({ kind, parts }) => kind === 'building' && parts.some(({ rise }) => rise !== undefined))],
    ];
    return actions.flatMap(([action, isThere]) => isThere ? [action] : []);
}
