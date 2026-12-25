/** What the icon of a kind says about its repetition. The numbers are a part of the key of its picture. */
export enum RepeatState {
    /** Buildings and heroes are built once. */
    Impossible = 0,
    Off = 1,
    On = 2,
    /** Switched on, but nothing can be built at the moment. */
    Waiting = 3
}
