export enum LobbyType {
    Singleplayer = 0,
    MultiplayerHost = 1,
    MultiplayerGuest = 2
}
export enum SlotType {
    Player = 1,
    Ai = 2,
    Observer = 3
}
export enum SlotOccupation {
    Open = 1,
    Closed = 2,
    Occupied = 3
}
export enum PlayerStatus {
    NotReady = 1,
    Ready = 2,
    Host = 3
}
/** Something a player can do with a seat besides filling it: take it, hand over the room, send somebody out. */
export interface SlotAction {
    label: string;
    run(): void;
}
