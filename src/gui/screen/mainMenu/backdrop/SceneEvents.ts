/** What happens in the scene and can be heard. */
export type SceneEventKind =
    // Bursts, `strength` is the number of rounds.
    | "rifle" | "machineGun" | "chainGun" | "flak"
    // Single shots of big weapons.
    | "tankGun" | "howitzer" | "farGun" | "rocket"
    /** All rockets of a truck, one after the other. */
    | "salvo"
    /** A shell on its way down, `INCOMING_SECONDS` before it hits. */
    | "incoming"
    // `strength` as in `Effects.explode`.
    | "blast" | "wreck"
    | "flakBurst" | "ricochet"
    /** A torn-off part hits the ground. */
    | "debris"
    | "coilCharge" | "coilStrike" | "beamCharge" | "beamStrike"
    | "lightning"
    /** Low pass of a bomber, `column` is the side it comes from. */
    | "jet"
    | "gunshipFalls"
    /** The flock takes off. */
    | "crows"
    /** Fire mission of the viewer, `column` is the side of the guns. */
    | "battery";
export interface SceneEvent {
    kind: SceneEventKind;
    /** -1 left edge .. 1 right edge of the picture */
    column: number;
    /** 0 right in front of the viewer .. 1 horizon */
    distance: number;
    /** 1 is usual */
    strength: number;
}
/** Seconds between the first sound of a falling shell and its impact. */
export const INCOMING_SECONDS = 1.2;
const MOST = 64;
/** The events of one frame. The entries are reused, so read them before the scene moves on. */
export class SceneEvents {
    length = 0;
    private readonly entries: SceneEvent[] = Array.from({ length: MOST }, () => ({ kind: "blast", column: 0, distance: 0, strength: 0 }));
    add(kind: SceneEventKind, column: number, distance: number, strength: number): void {
        if (this.length < MOST) {
            const entry = this.entries[this.length++];
            entry.kind = kind;
            entry.column = column;
            entry.distance = distance;
            entry.strength = strength;
        }
    }
    at(index: number): SceneEvent {
        return this.entries[index];
    }
    clear(): void {
        this.length = 0;
    }
}
