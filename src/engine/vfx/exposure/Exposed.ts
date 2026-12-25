/** A unit on the screen as the weather gets to it. It only reads from the match and writes to pictures. */
export interface Exposed {
    readonly unit: any;
    /** Its entity in the scene. */
    readonly drawn: any;
    /** Runs every frame while the unit is on the screen, also while the match is paused. */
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
