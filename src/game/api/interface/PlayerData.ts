export interface PlayerData {
    name: string;
    country: any;
    startLocation: any;
    isObserver: boolean;
    isAi: boolean;
    isCombatant: boolean;
    /** The dead of a zombie match. They have no base and began nowhere. */
    isHorde: boolean;
    credits: number;
    power: {
        total: number;
        drain: number;
        isLowPower: boolean;
    };
    radarDisabled: boolean;
}
