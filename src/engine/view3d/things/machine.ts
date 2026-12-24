import type { AnimDef, ModelDef } from '../model/ModelPack';
/** What lets an animation of a vehicle run, one bit each. */
export enum Drive {
    Always = 1,
    Digging = 2,
    Pouring = 4,
    /** Screws of ships stand still while the ship does. */
    Moving = 8,
}
/** The same for a building. */
export enum Work {
    /** Flags, wind wheels and smoke: only a ruin has none. */
    Free = 1,
    Powered = 2,
    Working = 4,
}
/** What pushes a part of a building along its way. */
export type Pusher = 'door' | 'lid' | 'gate';
const TURRET = /^turret\d?$/;
/** Runs while a miner digs, and while it unloads. */
const DIGGING = /^(cutter|conveyor|harvest)/;
const POURING = /^(pour|unload|conveyor)/;
const SCREW = /^screw/;
/** Shows the turret that is in use, not one after the other. */
const CHOICE = 'turretNo';
/** Moves only while the building works. */
const WORK = /^(cutter|conveyor|pour|spark|field|mixer|saw)/;
/** Moves without power as well. */
const FREE = /^(flag|cups|exhaust)/;
/** Doors open for what comes out, lids for what flies out. Gates are opened by nobody in this game. */
const PUSHERS: readonly (readonly [RegExp, Pusher])[] = [[/^(GAWEAP|NAWEAP)_/, 'door'], [/^NAMISL_/, 'lid'], [/^(G|N)AGATE/, 'gate']];
/** What can move on a model. The names of its parts and animations are read once. */
interface Machine {
    /** What lets it run, by the name of the animation. Nothing for what somebody else moves. */
    readonly drives: ReadonlyMap<string, number>;
    /** The same of everything together that moves on with the time. */
    readonly timed: number;
    /** Parts that aim. */
    readonly turrets: readonly number[];
}
export interface VehicleMachine extends Machine {
    /** Has it tracks or wheels? */
    readonly isDriven: boolean;
    readonly slides: readonly string[];
    readonly hasGear: boolean;
    readonly hasLoad: boolean;
    readonly hasTurretNumber: boolean;
}
export interface BuildingMachine extends Machine {
    readonly doors: ReadonlyMap<string, Pusher>;
}
const vehicles = new WeakMap<ModelDef, VehicleMachine>();
const buildings = new WeakMap<ModelDef, BuildingMachine>();
export function findVehicleMachine(def: ModelDef): VehicleMachine {
    return find(vehicles, def, () => {
        const list = listAnims(def), slides = list.filter(([, { kind }]) => kind === 'slide').map(([name]) => name);
        const drives = new Map(list.map(([name, anim]) => {
            const drive = (DIGGING.test(name) ? Drive.Digging : 0) | (POURING.test(name) ? Drive.Pouring : 0);
            return [name, drive || (isRotor(anim) ? 0 : SCREW.test(name) ? Drive.Moving : Drive.Always)];
        }));
        // What slides is pushed, whatever the time is, and of several turrets one is chosen.
        return {
            drives, slides, timed: addUp(drives, list.filter(([name, { kind }]) => kind !== 'slide' && !(kind === 'frames' && name === CHOICE))), turrets: findTurrets(def),
            isDriven: list.some(([, anim]) => isRolling(anim)), hasGear: slides.includes('gear'), hasLoad: slides.includes('load'),
            hasTurretNumber: def.anims?.[CHOICE]?.kind === 'frames',
        };
    });
}
export function findBuildingMachine(def: ModelDef): BuildingMachine {
    return find(buildings, def, () => {
        const list = listAnims(def), doors = new Map<string, Pusher>();
        for (const [name, { kind }] of list) {
            const pusher = kind === 'slide' && PUSHERS.find(([pattern]) => pattern.test(name));
            if (pusher) {
                doors.set(name, pusher[1]);
            }
        }
        const drives = new Map(list.map(([name]) => [name, FREE.test(name) ? Work.Free : WORK.test(name) ? Work.Working : Work.Powered]));
        return { drives, doors, timed: addUp(drives, list.filter(([name]) => !doors.has(name))), turrets: findTurrets(def) };
    });
}
function find<T>(known: WeakMap<ModelDef, T>, def: ModelDef, read: () => T): T {
    let machine = known.get(def);
    if (!machine) {
        machine = read();
        known.set(def, machine);
    }
    return machine;
}
const listAnims = ({ anims = {} }: ModelDef): [string, AnimDef][] => Object.entries(anims);
const findTurrets = ({ parts }: ModelDef): number[] => parts.flatMap(({ name }, part) => TURRET.test(name) ? [part] : []);
/** The blades of helicopters are turned by `RotorDrive`. */
const isRotor = (anim: AnimDef): boolean => anim.kind === 'spin' && !!anim.blades;
const isRolling = ({ kind }: AnimDef): boolean => kind === 'tread' || kind === 'belt' || kind === 'wheel';
/** Everything that lets one of these animations move on with the time. */
const addUp = (drives: ReadonlyMap<string, number>, list: [string, AnimDef][]): number =>
    list.reduce((sum, [name, anim]) => isRolling(anim) ? sum : sum | drives.get(name)!, 0);
/** What runs on the model that is posed right now. */
let current: ReadonlyMap<string, number> = new Map();
let running = 0;
const isRunning = (name: string): boolean => (current.get(name)! & running) !== 0;
/** For `Pose.animate()`. Only until somebody else asks. */
export function runs({ drives }: Machine, now: number): (name: string) => boolean {
    current = drives;
    running = now;
    return isRunning;
}
