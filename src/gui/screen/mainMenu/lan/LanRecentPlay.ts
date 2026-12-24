export interface LanRecentPlayRecord {
    gameId: string;
    roomId: string;
    role: 'host' | 'guest';
    modeLabel: string;
    /** Missing in records from before 24 December 2026. */
    mapName?: string;
    mapTitle: string;
    mapOfficial: boolean;
    memberNames: string[];
    memberCount: number;
    timestamp: number;
}
