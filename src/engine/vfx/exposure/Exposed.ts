/** A unit that the weather acts on. */
export interface Exposed {
    readonly unit: any;
    /** Its entity in the scene. */
    readonly drawn: any;
    /** Seconds that may go by until the next `update`, as long as it `isStill`. 0 while more than a light wind moves it. */
    readonly patience: number;
    /** Whether it is where it was at the last update and does nothing new. Asked in every frame. */
    isStill(): boolean;
    /** Moves on by `Elements.dt`. */
    update(): void;
    /** @param heading Direction of the shot in radians */
    fire(heading: number, damage: number): void;
    /** @param force 1 = the shell of a tank */
    shake(force: number): void;
    /** The unit is gone or no longer looked after. */
    leave(): void;
}
