/** A unit on the screen as the weather gets to it. It only reads from the match and writes to pictures. */
export interface Exposed {
    readonly unit: any;
    /** Its entity in the scene. */
    readonly drawn: any;
    /** Seconds that may go by until the next `update`, as long as it `isStill`. 0 while more than a light wind moves it. */
    readonly patience: number;
    /** Whether it is where it was at the last update and does nothing new. Asked in every frame. */
    isStill(): boolean;
    /** Moves on by `Elements.dt`, also while the match is paused. */
    update(): void;
    /**
     * It fires.
     * @param heading Direction of the shot in radians
     * @param damage Of the weapon
     */
    fire(heading: number, damage: number): void;
    /** A hit or a blast shakes it. @param force 1 = shell of a tank */
    shake(force: number): void;
    /** It left the screen or is gone. Everything goes back to where the match has it. */
    leave(): void;
}
