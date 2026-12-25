import { MarkKind, Reaction } from "./HitState";
import { HitSource } from "./HitSource";
/** How hard a hit is. */
export enum Force {
    Graze = 0,
    Solid = 1,
    Heavy = 2
}
/** What one kind of weapon does. The three values of a list belong to a graze, a solid and a heavy hit. */
export interface HitRow {
    /** Left behind on armour and walls. */
    readonly marks: readonly [MarkKind, MarkKind, MarkKind];
    /** How many places one shot hits. */
    readonly count: number;
    /** World units from one of them to the next along the target, left out if they are scattered. */
    readonly step?: number;
    /** Size of the marks, 1 = usual for their kind. */
    readonly size: number;
    /** 0 to 1, how much the marks glow at first. */
    readonly heat: number;
    /** Size of the soot around the place, 0 = none. */
    readonly soot: number;
    /** Chance that a solid hit tears a plate or a piece of the wall off. */
    readonly tear: number;
    /** Push against springs, turret and walls, 1 = the shell of a tank. */
    readonly push: number;
    readonly soldier: readonly [Reaction, Reaction, Reaction];
    /** Blood compared to a rifle. */
    readonly blood: number;
    /** Seconds that the target burns or that electricity runs through it. */
    readonly burning?: number;
    readonly shocked?: number;
}
const { Graze, Pit, Scorch, Arc, Dent, Crack, Melt, Hole, Gap } = MarkKind;
const { Duck, Flinch, Retch, Stagger, Twitch, Burn, Fall } = Reaction;
/** The first dimension of the table: what hits. How hard and whom are the other two, see `getForce` and `Condition`. */
export const HIT_TABLE: Record<HitSource, HitRow> = {
    [HitSource.Rifle]: {
        marks: [Graze, Graze, Pit], count: 2, step: 22, size: 0.8, heat: 0.15, soot: 0, tear: 0, push: 0.05,
        soldier: [Flinch, Flinch, Stagger], blood: 1,
    },
    [HitSource.MachineGun]: {
        marks: [Graze, Graze, Pit], count: 3, step: 24, size: 0.95, heat: 0.25, soot: 0, tear: 0.03, push: 0.08,
        soldier: [Flinch, Stagger, Fall], blood: 1.2,
    },
    [HitSource.Sniper]: {
        marks: [Pit, Pit, Hole], count: 1, size: 0.75, heat: 0.4, soot: 0, tear: 0.02, push: 0.15,
        soldier: [Stagger, Fall, Fall], blood: 2,
    },
    [HitSource.Flak]: {
        marks: [Pit, Pit, Hole], count: 4, size: 0.75, heat: 0.35, soot: 0.25, tear: 0.08, push: 0.25,
        soldier: [Duck, Stagger, Fall], blood: 1.2,
    },
    [HitSource.Autocannon]: {
        marks: [Pit, Pit, Hole], count: 4, step: 26, size: 0.9, heat: 0.6, soot: 0.1, tear: 0.12, push: 0.2,
        soldier: [Stagger, Stagger, Fall], blood: 1.6,
    },
    [HitSource.Shell]: {
        marks: [Dent, Hole, Hole], count: 1, size: 1, heat: 1, soot: 0.6, tear: 0.4, push: 1,
        soldier: [Stagger, Fall, Fall], blood: 1.6,
    },
    [HitSource.Artillery]: {
        marks: [Pit, Dent, Hole], count: 3, size: 1.1, heat: 0.8, soot: 0.9, tear: 0.4, push: 1.2,
        soldier: [Duck, Fall, Fall], blood: 1.6,
    },
    [HitSource.Rocket]: {
        marks: [Scorch, Hole, Gap], count: 1, size: 1.05, heat: 0.9, soot: 1.3, tear: 0.5, push: 1.3,
        soldier: [Stagger, Fall, Fall], blood: 1.4,
    },
    [HitSource.Bomb]: {
        marks: [Scorch, Hole, Gap], count: 2, size: 1.3, heat: 1, soot: 1.3, tear: 0.65, push: 1.6,
        soldier: [Fall, Fall, Fall], blood: 1.6,
    },
    [HitSource.Torpedo]: {
        marks: [Dent, Hole, Gap], count: 1, size: 1.3, heat: 0.3, soot: 0.3, tear: 0.5, push: 1.5,
        soldier: [Stagger, Fall, Fall], blood: 1.4,
    },
    [HitSource.Flame]: {
        marks: [Scorch, Scorch, Scorch], count: 1, size: 0.9, heat: 0.75, soot: 0, tear: 0, push: 0,
        soldier: [Burn, Burn, Burn], blood: 0, burning: 2.4,
    },
    [HitSource.Tesla]: {
        marks: [Arc, Arc, Arc], count: 2, size: 1.1, heat: 0.8, soot: 0.3, tear: 0.06, push: 0.3,
        soldier: [Twitch, Twitch, Twitch], blood: 0, shocked: 2.2,
    },
    [HitSource.Beam]: {
        marks: [Melt, Melt, Hole], count: 1, size: 1, heat: 1.2, soot: 0.3, tear: 0.1, push: 0.1,
        soldier: [Flinch, Burn, Burn], blood: 0, burning: 0.9,
    },
    [HitSource.Radiation]: {
        marks: [Graze, Graze, Graze], count: 0, size: 1, heat: 0, soot: 0, tear: 0, push: 0,
        soldier: [Retch, Retch, Retch], blood: 0,
    },
    [HitSource.Sound]: {
        marks: [Dent, Crack, Gap], count: 2, size: 1, heat: 0, soot: 0, tear: 0.2, push: 0.5,
        soldier: [Stagger, Fall, Fall], blood: 0.4,
    },
    [HitSource.Bite]: {
        marks: [Graze, Graze, Dent], count: 2, size: 1.2, heat: 0, soot: 0, tear: 0.05, push: 0.3,
        soldier: [Stagger, Fall, Fall], blood: 2.2,
    },
    [HitSource.Saw]: {
        marks: [Graze, Pit, Gap], count: 2, size: 1.3, heat: 0.9, soot: 0.2, tear: 0.35, push: 0.4,
        soldier: [Stagger, Fall, Fall], blood: 2.2,
    },
    [HitSource.Contact]: {
        marks: [Graze, Dent, Gap], count: 1, size: 1.2, heat: 0, soot: 0, tear: 0.2, push: 0.8,
        soldier: [Stagger, Fall, Fall], blood: 1,
    },
    [HitSource.Blast]: {
        marks: [Scorch, Dent, Hole], count: 2, size: 1, heat: 0.7, soot: 1, tear: 0.35, push: 1,
        soldier: [Duck, Fall, Fall], blood: 1.4,
    },
    [HitSource.Acid]: {
        marks: [Graze, Pit, Pit], count: 2, size: 1, heat: 0.9, soot: 0, tear: 0, push: 0,
        soldier: [Retch, Retch, Burn], blood: 0,
    },
};
/** Damage in hit points that is hard for whoever takes it. */
const HARD_DAMAGE = 700;
/**
 * The second dimension: how hard a hit is, from 0 to 1. A tank takes the bullet that nearly kills a soldier as a graze.
 * @param share Part of the full strength of the target that the hit took, 0 to 1
 * @param damage Hit points
 */
export function getForce(share: number, damage: number): number {
    return Math.min(1, Math.sqrt(Math.max(0, share)) * 0.95 + Math.min(0.35, damage / HARD_DAMAGE));
}
export function getForceLevel(force: number): Force {
    return force < 0.3 ? Force.Graze : force < 0.62 ? Force.Solid : Force.Heavy;
}
