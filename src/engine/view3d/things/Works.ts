import { AnimationType } from '@/engine/renderable/entity/building/AnimationType';
import { FactoryStatus } from '@/game/gameobject/trait/FactoryTrait';
import { HarvesterStatus } from '@/game/gameobject/trait/HarvesterTrait';
import { PowerLevel } from '@/game/player/trait/PowerTrait';
import { hash } from './hash';
import { WorkClock } from './WorkClock';
/** What lets an animation of a building run. */
export enum Duty {
    /** The wind, and what goes on without power. */
    Free,
    Powered,
    /** Something new is set up or leaves the yard. */
    Delivering,
    /** Something is repaired or unloaded, or a coil fires. */
    Working,
    /** The great weapon is nearly ready. */
    Charging,
}
/** By the names of the classic view, that is how the parts of the models are called too. Everything else needs nothing but power. */
const DUTIES: readonly (readonly [RegExp, Duty])[] = [
    [/^(flag|cups|exhaust|vane|clock|GAPILE_A|(GA|NA)YARD_[AC])/, Duty.Free],
    [/^((GA|NA)CNST_B|(GA|NA)YARD_D)/, Duty.Delivering],
    [/^(GADEPT_[ABC]|NADEPT_C|(GA|NA)YARD_S|(GA|NA)REFNOR|GAPRIS_A|NATSLA_B|cutter|conveyor|pour|spark|field|mixer|saw)/, Duty.Working],
    [/^(NAIRON|GACSPH|GAWETH)_[FG]/, Duty.Charging],
];
/** Time constants in seconds until it runs, and until it stands still: a dish without power turns on for a while. */
const SPEEDS: readonly (readonly [gathering: number, stopping: number])[] = [[0.8, 0.8], [0.9, 2.2], [0.7, 0.9], [0.35, 0.6], [0.8, 0.8]];
/** Clocks show the same time all over the map. */
const CLOCK = /^clock/;
/** Rod and crank of the oil pump: seconds that they are behind its beam, and how much slower they go than it does. */
const BEHIND: Readonly<Record<string, readonly [seconds: number, slowness: number]>> = { CAOILD_A1: [0.8, 1], CAOILD_A2: [0.4, 0.3125 / 0.313] };
/** Seconds between equal buildings at most, so that they do not keep step. */
const APART = 60;
const known = new Map<string, Duty>();
export function findDuty(name: string): Duty {
    let duty = known.get(name);
    if (duty === undefined) {
        duty = DUTIES.find(([pattern]) => pattern.test(name))?.[1] ?? Duty.Powered;
        known.set(name, duty);
    }
    return duty;
}
/** What goes on in a building, for everything on it that turns, swings and slides by itself. */
export class Works {
    private readonly clocks: readonly WorkClock[];
    private readonly goals: number[] = SPEEDS.map(() => 0);
    private now = 0;
    /** @param unit Building of the match, only read, @param drawn its renderable */
    constructor(private readonly unit: any, private readonly drawn: any) {
        const { rx, ry } = unit.tile, phase = hash(rx, ry, 9) * APART;
        // Arms and cranes hang where they were built until somebody needs them.
        this.clocks = SPEEDS.map(([gathering, stopping], duty) => new WorkClock(duty <= Duty.Powered ? phase : 0, gathering, stopping));
    }
    /** Seconds that an animation has run. */
    readonly timeOf = (name: string): number => {
        const { time } = this.clocks[findDuty(name)], behind = BEHIND[name];
        return behind ? time * behind[1] + behind[0] : CLOCK.test(name) ? this.now : time;
    };
    /** Is there a reason for it to run right now? */
    readonly runs = (name: string): boolean => this.goals[findDuty(name)] > 0;
    /** @param time Seconds of the match, @param dt of them since the last time, any number */
    run(time: number, dt: number, hasPower: boolean): void {
        const { unit, drawn, goals, clocks } = this, type: AnimationType = drawn.currentAnimType;
        const isDelivering = unit.factoryTrait?.status === FactoryStatus.Delivering || type === AnimationType.PRODUCTION;
        const isWorking = type >= AnimationType.SPECIAL_REPAIR_START && type <= AnimationType.SPECIAL_SHOOT ||
            !!unit.dockTrait?.unitsByDockNumber.some((guest: any) => guest?.harvesterTrait?.status === HarvesterStatus.Unloading);
        // The match switches every radar off when there is too little power, also on an airfield that needs none itself.
        if (unit.rules?.radar && unit.owner.powerTrait?.level === PowerLevel.Low) {
            hasPower = false;
        }
        this.now = time;
        goals[Duty.Free] = 1;
        goals[Duty.Powered] = hasPower ? 1 : 0;
        goals[Duty.Delivering] = hasPower && isDelivering ? 1 : 0;
        goals[Duty.Working] = isWorking ? 1 : 0;
        goals[Duty.Charging] = hasPower && drawn.lastSuperWeaponAlmostCharged ? 1 : 0;
        clocks.forEach((clock, duty) => clock.run(goals[duty], dt));
    }
}
