import { WeaponClass } from "./weaponClass";
export enum ReloadStep {
    /** The barrel or tube smokes. */
    Vent = 0,
    /** The empty cartridge comes out. */
    Casing = 1,
    /** The empty magazine falls down. */
    Magazine = 2,
    /** Gas escapes from the open breech. */
    Breech = 3,
    /** The new round is in. */
    Ready = 4
}
interface ReloadPlan {
    /** Shots before it has to reload. */
    shots: number;
    /** Share of the time until the next shot at which a step happens. */
    steps: readonly (readonly [number, ReloadStep])[];
}
const PLANS: Partial<Record<WeaponClass, ReloadPlan>> = {
    [WeaponClass.Rifle]: { shots: 8, steps: [[0.25, ReloadStep.Magazine], [0.8, ReloadStep.Ready]] },
    [WeaponClass.MachineGun]: { shots: 12, steps: [[0.25, ReloadStep.Magazine], [0.8, ReloadStep.Ready]] },
    [WeaponClass.Sniper]: { shots: 1, steps: [[0.25, ReloadStep.Casing], [0.6, ReloadStep.Ready]] },
    [WeaponClass.Flak]: { shots: 1, steps: [[0.3, ReloadStep.Casing]] },
    [WeaponClass.TankGun]: { shots: 1, steps: [[0.16, ReloadStep.Casing], [0.5, ReloadStep.Breech], [0.86, ReloadStep.Ready]] },
    [WeaponClass.NavalGun]: {
        shots: 1, steps: [[0, ReloadStep.Vent], [0.2, ReloadStep.Casing], [0.5, ReloadStep.Breech], [0.86, ReloadStep.Ready]],
    },
    [WeaponClass.Artillery]: {
        shots: 1, steps: [[0, ReloadStep.Vent], [0.2, ReloadStep.Casing], [0.52, ReloadStep.Breech], [0.86, ReloadStep.Ready]],
    },
    [WeaponClass.Rocket]: { shots: 1, steps: [[0, ReloadStep.Vent], [0.5, ReloadStep.Breech], [0.86, ReloadStep.Ready]] },
};
interface Task<T> {
    at: number;
    step: ReloadStep;
    shot: T;
}
/**
 * Works out what a shooter has to do until its next shot. Counts the shots per shooter
 * without keeping it alive, and never holds more than a fixed number of steps.
 */
export class ReloadBook<T extends { weapon: WeaponClass }> {
    private fired = new WeakMap<object, number>();
    private tasks: Task<T>[] = [];
    constructor(private capacity: number) { }
    get count(): number {
        return this.tasks.length;
    }
    /**
     * @param shooter Who fired
     * @param now Match ticks
     * @param cooldown Ticks until the next shot
     * @param burstOver False while more shots of the same burst follow
     */
    shoot(shooter: object, shot: T, now: number, cooldown: number, burstOver: boolean): void {
        const plan = PLANS[shot.weapon];
        if (!plan) {
            return;
        }
        const fired = (this.fired.get(shooter) ?? 0) + 1;
        if (!burstOver || fired < plan.shots) {
            this.fired.set(shooter, fired);
            return;
        }
        this.fired.delete(shooter);
        for (const [share, step] of plan.steps) {
            if (this.tasks.length < this.capacity) {
                this.tasks.push({ at: now + cooldown * share, step, shot });
            }
        }
    }
    /** Runs and removes every step whose time has come. */
    advance(now: number, run: (step: ReloadStep, shot: T) => void): void {
        for (let i = 0; i < this.tasks.length;) {
            const task = this.tasks[i];
            if (task.at > now) {
                i++;
                continue;
            }
            this.tasks.splice(i, 1);
            run(task.step, task.shot);
        }
    }
    clear(): void {
        this.tasks.length = 0;
    }
}
